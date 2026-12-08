// fp-render.js — first-person software renderer over WAD map data.
// Authentic 320×200 framebuffer, column-based portal raycasting:
// real wall textures, sector floor/ceiling flats, sky, diminished
// palette lighting, monster sprites as billboards, pistol on screen.

const FP_W = 320, FP_H = 200;
const FP_HORIZON = 100;
const FP_PROJ = 160;          // screen distance for 90° FOV at 320 px
const FP_EYE = 41;            // player eye height (Doom)
const FP_MAXDIST = 2400;

const MONSTER_SPRITE = {
  3004: "POSS", 9: "SPOS", 65: "CPOS", 3001: "TROO", 3002: "SARG", 3: "SARG",
  3006: "SKUL", 3005: "HEAD", 16: "BOSS", 69: "BOS2", 58: "FATT", 66: "SKEL",
  67: "SKEL", 68: "BSPI", 7: "SPID", 28: "VILE", 64: "VILE", 71: "PAIN", 84: "SSWV",
};

class FPRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.off = document.createElement("canvas");
    this.off.width = FP_W;
    this.off.height = FP_H;
    this.offCtx = this.off.getContext("2d");
    this.img = this.offCtx.createImageData(FP_W, FP_H);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.gfx = null;
    this.map = null;
    this.wallDist = new Float32Array(FP_W);
    this.playerFloorZ = 0;
    this._stamp = 0;
  }

  setGraphics(gfx) { this.gfx = gfx; }

  setMap(map) {
    this.map = map;
    // spatial grid over ALL renderable lines (solid + portal)
    const cell = 256;
    this.cellSize = cell;
    const b = map.bounds;
    this.gx0 = Math.floor(b.minX / cell) - 1;
    this.gy0 = Math.floor(b.minY / cell) - 1;
    this.cells = new Map();
    this.segs = [];
    for (let i = 0; i < map.lines.length; i++) {
      const l = map.lines[i];
      if (!l.twoSided && !l.blocking) continue;
      const ax = map.verts[l.v1 * 2], ay = map.verts[l.v1 * 2 + 1];
      const bx = map.verts[l.v2 * 2], by = map.verts[l.v2 * 2 + 1];
      const seg = { ax, ay, bx, by, idx: i, len: Math.hypot(bx - ax, by - ay) || 1, _s: 0 };
      this.segs.push(seg);
      const cx0 = Math.floor(Math.min(ax, bx) / cell) - this.gx0;
      const cx1 = Math.floor(Math.max(ax, bx) / cell) - this.gx0;
      const cy0 = Math.floor(Math.min(ay, by) / cell) - this.gy0;
      const cy1 = Math.floor(Math.max(ay, by) / cell) - this.gy0;
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const key = cx * 10000 + cy;
          let arr = this.cells.get(key);
          if (!arr) { arr = []; this.cells.set(key, arr); }
          arr.push(seg);
        }
      }
    }
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(2, r.width * dpr);
    this.canvas.height = Math.max(2, r.height * dpr);
    this.ctx.imageSmoothingEnabled = false;
  }

  draw(env) {
    if (!this.gfx || !this.map) return;
    const px = env.px, py = env.py, pa = env.pangle;
    const dirX = Math.cos(pa), dirY = Math.sin(pa);
    const planeX = -dirY, planeY = dirX;

    for (let x = 0; x < FP_W; x++) {
      this.castColumn(x, env, px, py, dirX, dirY, planeX, planeY, ++this._stamp);
    }

    this.drawSprites(env, px, py, dirX, dirY, planeX, planeY);
    this.drawWeapon(env);
    this.drawDamageFlash(env);

    this.offCtx.putImageData(this.img, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.off, 0, 0, this.canvas.width, this.canvas.height);
  }

  // ---------- one screen column ----------
  castColumn(x, env, px, py, dirX, dirY, planeX, planeY, stamp) {
    const buf = this.buf;
    const map = this.map;
    const camX = (2 * x) / FP_W - 1;
    let rdx = dirX + planeX * camX;
    let rdy = dirY + planeY * camX;
    const rlen = Math.hypot(rdx, rdy) || 1;
    rdx /= rlen; rdy /= rlen;
    const cosA = rdx * dirX + rdy * dirY;
    this._rdx = rdx; this._rdy = rdy; this._cosA = Math.max(cosA, 0.2);

    // gather segments along the ray
    const segs = this.gatherSegs(px, py, rdx, rdy, FP_MAXDIST, stamp);

    // intersect + sort by distance
    const hits = [];
    for (const s of segs) {
      const r = segRay(s, px, py, rdx, rdy);
      if (r === null) continue;
      const t = r[0];
      if (t < 0 || t > FP_MAXDIST) continue;
      hits.push([t, s, r[1]]);
    }
    hits.sort((a, b) => a[0] - b[0]);

    let clipTop = 0, clipBot = FP_H;
    let curSector = null, curFloor = 0, curCeil = 0;
    let solidDist = FP_MAXDIST;
    let done = false;

    const ceilBand = (yFrom, yTo) => this.paintCeilBand(x, env, curSector, yFrom, yTo);
    const floorBand = (yFrom, yTo) => this.paintFloorBand(x, env, curSector, yFrom, yTo);

    for (const [t, s, u] of hits) {
      if (done) break;
      const d = t * cosA;
      if (d > FP_MAXDIST) break;
      const line = map.lines[s.idx];

      // which side faces the ray origin?
      const dx = s.bx - s.ax, dy = s.by - s.ay;
      const onRight = (px - s.ax) * dy - (py - s.ay) * dx > 0;
      const frontIdx = onRight ? line.rightSide : line.leftSide;
      const backIdx = onRight ? line.leftSide : line.rightSide;
      const frontSide = frontIdx >= 0 && frontIdx < map.sides.length ? map.sides[frontIdx] : null;
      const backSide = backIdx >= 0 && backIdx < map.sides.length ? map.sides[backIdx] : null;

      if (!curSector) {
        curSector = frontSide ? map.sectors[frontSide.sector] : map.sectors[0];
        curFloor = curSector.floorH;
        curCeil = curSector.ceilH;
      }

      const solid = !line.twoSided || !backSide || line.blocking;
      if (solid) {
        const texName = frontSide && frontSide.middle && frontSide.middle !== "-"
          ? frontSide.middle
          : (frontSide ? frontSide.upper : "");
        const dd = Math.max(d, 12);
        const yTopW = FP_HORIZON - ((curCeil - FP_EYE) * FP_PROJ) / dd;
        const yBotW = FP_HORIZON - ((curFloor - FP_EYE) * FP_PROJ) / dd;
        ceilBand(clipTop, Math.min(Math.ceil(yTopW), clipBot));
        floorBand(Math.max(Math.floor(yBotW), clipTop), clipBot);
        this.drawSlab(x, d, curCeil, curFloor, texName, frontSide, curSector.light, u, s, clipTop, clipBot);
        solidDist = d;
        done = true;
        break;
      }

      const backSector = map.sectors[backSide.sector];
      const dd = Math.max(d, 12);

      // void sector (floor >= ceiling) closes the view like a solid wall
      if (backSector.floorH >= backSector.ceilH) {
        const yTopW = FP_HORIZON - ((curCeil - FP_EYE) * FP_PROJ) / dd;
        const yBotW = FP_HORIZON - ((curFloor - FP_EYE) * FP_PROJ) / dd;
        ceilBand(clipTop, Math.min(Math.ceil(yTopW), clipBot));
        floorBand(Math.max(Math.floor(yBotW), clipTop), clipBot);
        const texName = frontSide.upper && frontSide.upper !== "-" ? frontSide.upper : frontSide.lower;
        this.drawSlab(x, d, curCeil, curFloor, texName, frontSide, curSector.light, u, s, clipTop, clipBot);
        solidDist = d;
        done = true;
        break;
      }

      // ceiling band of the current sector ends where its surface meets this line
      const yCeilEdge = FP_HORIZON - ((Math.max(curCeil, backSector.ceilH) - FP_EYE) * FP_PROJ) / dd;
      ceilBand(clipTop, Math.min(Math.ceil(yCeilEdge), clipBot));

      // floor band of the current sector starts where its surface meets this line
      const yFloorEdge = FP_HORIZON - ((Math.min(curFloor, backSector.floorH) - FP_EYE) * FP_PROJ) / dd;
      floorBand(Math.max(Math.floor(yFloorEdge), clipTop), clipBot);

      // upper wall (back ceiling lower than current)
      if (backSector.ceilH < curCeil) {
        const yTopU = FP_HORIZON - ((curCeil - FP_EYE) * FP_PROJ) / dd;
        const yBotU = FP_HORIZON - ((backSector.ceilH - FP_EYE) * FP_PROJ) / dd;
        this.drawSlab(x, d, curCeil, backSector.ceilH, frontSide.upper, frontSide, curSector.light, u, s,
          Math.max(clipTop, Math.ceil(yTopU)), Math.min(clipBot, Math.ceil(yBotU) + 1));
        clipTop = Math.max(clipTop, Math.ceil(yBotU));
      }
      // lower wall (back floor higher than current)
      if (backSector.floorH > curFloor) {
        const yTopL = FP_HORIZON - ((backSector.floorH - FP_EYE) * FP_PROJ) / dd;
        const yBotL = FP_HORIZON - ((curFloor - FP_EYE) * FP_PROJ) / dd;
        this.drawSlab(x, d, backSector.floorH, curFloor, frontSide.lower, frontSide, curSector.light, u, s,
          Math.max(clipTop, Math.floor(yTopL)), Math.min(clipBot, Math.floor(yBotL) + 1));
        clipBot = Math.min(clipBot, Math.floor(yTopL));
      }
      // solid middle texture (e.g. door track / glass)
      if (frontSide.middle && frontSide.middle !== "-") {
        this.drawSlab(x, d, curCeil, curFloor, frontSide.middle, frontSide, curSector.light, u, s, clipTop, clipBot);
        solidDist = d;
        done = true;
        break;
      }
      if (clipTop >= clipBot) { done = true; break; }
      curSector = backSector;
      curFloor = backSector.floorH;
      curCeil = backSector.ceilH;
    }

    if (x === 160 && curSector) this.playerFloorZ = curFloor;
    this.wallDist[x] = solidDist;

    // final sector's bands fill whatever the march left open
    if (!done || solidDist >= FP_MAXDIST) {
      if (!curSector) {
        for (let y = clipTop; y < clipBot; y++) buf[y * FP_W + x] = 0xff000000;
        return;
      }
      const dd = FP_MAXDIST;
      const yCeilEnd = FP_HORIZON - ((curCeil - FP_EYE) * FP_PROJ) / dd;
      const yFloorEnd = FP_HORIZON - ((curFloor - FP_EYE) * FP_PROJ) / dd;
      ceilBand(clipTop, Math.min(Math.ceil(yCeilEnd), clipBot));
      floorBand(Math.max(Math.floor(yFloorEnd), clipTop), clipBot);
    }
  }

  // sector ceiling band: flat projection, or sky
  paintCeilBand(x, env, sector, yFrom, yTo) {
    const buf = this.buf;
    const isSky = sector.ceilTex.startsWith("F_SKY");
    const skyTex = this.gfx.getTexture("SKY1") || this.gfx.getTexture("SKY2");
    const flat = this.gfx.flats.get(sector.ceilTex);
    if (isSky && skyTex) {
      const uSky = Math.floor(((env.pangle / (Math.PI * 2)) % 1 + 1) * skyTex.w * 2);
      for (let y = Math.max(0, yFrom); y < Math.min(FP_H, yTo); y++) {
        const v = Math.floor((y / FP_H) * skyTex.h * 2) % skyTex.h;
        const uu = (uSky + x) % skyTex.w;
        buf[y * FP_W + x] = this.gfx.lightTables[0][skyTex.data[v * skyTex.w + uu]];
      }
      return;
    }
    if (flat && sector.ceilH > FP_EYE) {
      const lt = this.gfx.lightTables[Math.max(0, Math.min(31, Math.round(((255 - sector.light) / 255) * 31)))];
      for (let y = Math.max(0, yFrom); y < Math.min(FP_H, yTo); y++) {
        const rowDist = ((sector.ceilH - FP_EYE) * FP_PROJ) / (FP_HORIZON - y);
        const wx = env.px + (this._rdx * rowDist) / this._cosA;
        const wy = env.py + (this._rdy * rowDist) / this._cosA;
        const c = flat[(Math.floor(wy) & 63) * 64 + (Math.floor(wx) & 63)];
        buf[y * FP_W + x] = lt[c];
      }
      return;
    }
    for (let y = Math.max(0, yFrom); y < Math.min(FP_H, yTo); y++) buf[y * FP_W + x] = 0xff000000;
  }

  // sector floor band: flat projection
  paintFloorBand(x, env, sector, yFrom, yTo) {
    const buf = this.buf;
    const flat = this.gfx.flats.get(sector.floorTex);
    if (flat && sector.floorH < FP_EYE) {
      const lt = this.gfx.lightTables[Math.max(0, Math.min(31, Math.round(((255 - sector.light) / 255) * 31)))];
      for (let y = Math.max(0, yFrom); y < Math.min(FP_H, yTo); y++) {
        const rowDist = ((FP_EYE - sector.floorH) * FP_PROJ) / (y - FP_HORIZON);
        const wx = env.px + (this._rdx * rowDist) / this._cosA;
        const wy = env.py + (this._rdy * rowDist) / this._cosA;
        const c = flat[(Math.floor(wy) & 63) * 64 + (Math.floor(wx) & 63)];
        buf[y * FP_W + x] = lt[c];
      }
      return;
    }
    for (let y = Math.max(0, yFrom); y < Math.min(FP_H, yTo); y++) buf[y * FP_W + x] = 0xff000000;
  }

  gatherSegs(ox, oy, dx, dy, maxDist, stamp) {
    const out = [];
    const cell = this.cellSize;
    const step = cell * 0.7;
    const n = Math.ceil(maxDist / step);
    for (let i = 0; i <= n; i++) {
      const x = ox + dx * i * step;
      const y = oy + dy * i * step;
      const cx = Math.floor(x / cell) - this.gx0;
      const cy = Math.floor(y / cell) - this.gy0;
      for (let ddx = -1; ddx <= 1; ddx++) {
        for (let ddy = -1; ddy <= 1; ddy++) {
          const arr = this.cells.get((cx + ddx) * 10000 + (cy + ddy));
          if (!arr) continue;
          for (const s of arr) {
            if (s._s === stamp) continue;
            s._s = stamp;
            out.push(s);
          }
        }
      }
    }
    return out;
  }

  // returns new clip edge (clipTop for upper walls, clipBot for lower)
  drawSlab(x, d, zTop, zBot, texName, side, light, u, seg, clipTop, clipBot, isUpper) {
    const buf = this.buf;
    const tex = this.gfx.getTexture(texName);
    if (d < 12) d = 12;
    const yTopF = FP_HORIZON - ((zTop - FP_EYE) * FP_PROJ) / d;
    const yBotF = FP_HORIZON - ((zBot - FP_EYE) * FP_PROJ) / d;
    const yStart = Math.max(Math.ceil(yTopF), clipTop);
    const yEnd = Math.min(Math.floor(yBotF) - 1, clipBot - 1);

    if (tex) {
      // texture u along the wall in world units (+ sidedef x offset)
      const hitX = seg.ax + (seg.bx - seg.ax) * u;
      const hitY = seg.ay + (seg.by - seg.ay) * u;
      const along = Math.hypot(hitX - seg.ax, hitY - seg.ay) + (side ? side.xofs : 0);
      const uPix = ((Math.floor(along) % tex.w) + tex.w) % tex.w;
      const lightIdx = lightLevel(light, d);
      const lt = this.gfx.lightTables[lightIdx];
      for (let y = yStart; y <= yEnd; y++) {
        const worldZ = FP_EYE - ((y - FP_HORIZON) * d) / FP_PROJ;
        let vPix = Math.floor(zTop - worldZ);
        vPix = ((vPix % tex.h) + tex.h) % tex.h;
        const c = tex.data[vPix * tex.w + uPix];
        if (c !== 0) buf[y * FP_W + x] = lt[c];
      }
    } else {
      // missing texture: flat dark red (classic marker)
      for (let y = yStart; y <= yEnd; y++) buf[y * FP_W + x] = 0xff2a2a5a;
    }
    if (isUpper === true) return Math.max(clipTop, Math.min(FP_H, Math.ceil(yBotF)));
    if (isUpper === false) return Math.min(clipBot, Math.max(0, Math.floor(yTopF)));
    return clipTop;
  }

  // ---------- sprites ----------
  drawSprites(env, px, py, dirX, dirY, planeX, planeY) {
    const buf = this.buf;
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    const list = [];
    for (const m of env.monsters) {
      if (!m.alive) continue;
      const dx = m.x - px, dy = m.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist > 1600 || dist < 20) continue;
      if (!env.hasLOS(px, py, m.x, m.y)) continue;
      list.push({ m, dx, dy, dist });
    }
    list.sort((a, b) => b.dist - a.dist); // far to near

    const floorZ = env.floorZ !== undefined ? env.floorZ : this.playerFloorZ;
    for (const { m, dx, dy, dist } of list) {
      const transX = invDet * (dirY * dx - dirX * dy);
      const transY = invDet * (-planeY * dx + planeX * dy);
      if (transY < 24) continue;

      // sprite rotation: 1 = monster faces the viewer
      const viewAng = Math.atan2(dy, dx) + Math.PI; // angle from monster to player
      let rel = normAngle2(m.face - viewAng);
      const rot = Math.floor((normAngle2(rel) + Math.PI / 8) / (Math.PI / 4)) % 8 + 1;

      const frame = "ABCD"[(env.tic >> 3) & 3];
      const prefix = MONSTER_SPRITE[m.type] || "POSS";
      const spr = this.gfx.getSprite(prefix, frame, rot);
      if (!spr) continue;
      const img = spr.img;

      const scale = FP_PROJ / transY;
      const wPix = img.w * scale;
      const hPix = img.h * scale;
      const screenX = (FP_W / 2) * (1 + transX / transY);
      const bottomF = FP_HORIZON - ((floorZ - FP_EYE) * FP_PROJ) / transY;
      const topF = bottomF - hPix;
      const xStart = Math.floor(screenX - wPix / 2);
      const lightIdx = Math.max(0, Math.min(31, Math.round(2 + transY / 110)));
      const lt = this.gfx.lightTables[lightIdx];

      const yStart = Math.max(0, Math.ceil(topF));
      const yEnd = Math.min(FP_H - 1, Math.floor(bottomF) - 1);
      const hSpan = Math.max(1, Math.floor(bottomF) - Math.ceil(topF));
      for (let sx = Math.max(0, xStart); sx < Math.min(FP_W, xStart + Math.ceil(wPix)); sx++) {
        if (transY >= this.wallDist[sx]) continue;
        let tx = Math.floor(((sx - xStart) * img.w) / wPix);
        if (spr.mirror) tx = img.w - 1 - tx;
        if (tx < 0 || tx >= img.w) continue;
        for (let sy = yStart; sy <= yEnd; sy++) {
          const ty = Math.floor(((sy - topF) * img.h) / hSpan);
          if (ty < 0 || ty >= img.h) continue;
          const c = img.data[ty * img.w + tx];
          if (c !== 0) buf[sy * FP_W + sx] = lt[c];
        }
      }
    }
  }

  // ---------- weapon ----------
  drawWeapon(env) {
    const buf = this.buf;
    const spr = this.gfx.getSprite("PISG", env.muzzle > 0 ? "D" : "A", 0);
    if (!spr) return;
    const img = spr.img;
    const scale = 130 / img.w;
    const wPix = Math.ceil(img.w * scale);
    const hPix = Math.ceil(img.h * scale);
    const bobX = env.moving ? Math.round(Math.sin(env.tic * 0.12) * 3) : 0;
    const bobY = env.moving ? Math.round(Math.abs(Math.cos(env.tic * 0.12)) * 2) : 0;
    const x0 = Math.floor(FP_W / 2 - wPix / 2 + 10 + bobX);
    const y0 = FP_H - hPix + bobY;
    const lt = this.gfx.lightTables[0];
    for (let y = Math.max(0, y0); y < Math.min(FP_H, y0 + hPix); y++) {
      for (let x = Math.max(0, x0); x < Math.min(FP_W, x0 + wPix); x++) {
        const tx = Math.floor(((x - x0) / wPix) * img.w);
        const ty = Math.floor(((y - y0) / hPix) * img.h);
        const c = img.data[ty * img.w + tx];
        if (c !== 0) buf[y * FP_W + x] = lt[c];
      }
    }
  }

  drawDamageFlash(env) {
    if (!env.painFlash) return;
    const buf = this.buf;
    const k = Math.min(0.45, env.painFlash * 0.09);
    for (let i = 0; i < buf.length; i++) {
      const c = buf[i];
      const r = Math.min(255, (c & 0xff) + 255 * k) | 0;
      buf[i] = (c & 0xffffff00) | r;
    }
  }
}

function lightLevel(sectorLight, dist) {
  // sector light 255 = bright -> low table index; add distance dimming
  const inv = ((255 - sectorLight) / 255) * 31;
  const dim = dist / 150;
  return Math.max(0, Math.min(31, Math.round(inv + dim)));
}

function normAngle2(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function segRay(s, ox, oy, dx, dy) {
  const ex = s.bx - s.ax, ey = s.by - s.ay;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return null;
  const ax = s.ax - ox, ay = s.ay - oy;
  const t = (ax * ey - ay * ex) / denom; // along ray (normalized)
  const u = (ax * dy - ay * dx) / denom; // along segment (0..1)
  if (u < 0 || u > 1) return null;
  return [t, u];
}
