// env.js — Doom environment over parsed WAD map data.
// Simulates the agent, monsters, combat, pickups and exit detection.
// 8 discrete actions, vector observations, shaped rewards.

const ACTIONS = ["TURN L", "TURN R", "FORWARD", "BACK", "STRAFE L", "STRAFE R", "FIRE", "USE"];

class DoomEnv {
  // tryMove() operates on entities with x/y; alias the player position
  get x() { return this.px; }
  set x(v) { this.px = v; }
  get y() { return this.py; }
  set y(v) { this.py = v; }

  constructor(mapData, opts = {}) {
    this.map = mapData;
    this.frameSkip = opts.frameSkip || 4;
    this.timeout = opts.timeout || 3000; // agent decisions before timeout
    this.buildSpatialIndex();
    this.reset();
  }

  buildSpatialIndex() {
    // uniform grid over blocking lines for fast collision + raycast
    const cell = 256;
    const b = this.map.bounds;
    this.cellSize = cell;
    this.gx0 = Math.floor(b.minX / cell) - 1;
    this.gy0 = Math.floor(b.minY / cell) - 1;
    this.gw = Math.ceil((b.maxX - b.minX) / cell) + 3;
    this.gh = Math.ceil((b.maxY - b.minY) / cell) + 3;
    const cells = new Map();
    this.blocking = [];
    this.portalCells = new Map();
    for (let i = 0; i < this.map.lines.length; i++) {
      const l = this.map.lines[i];
      const ax = this.map.verts[l.v1 * 2], ay = this.map.verts[l.v1 * 2 + 1];
      const bx = this.map.verts[l.v2 * 2], by = this.map.verts[l.v2 * 2 + 1];
      if (l.twoSided && !l.blocking) {
        const seg = { ax, ay, bx, by, idx: i };
        const cx0 = Math.floor(Math.min(ax, bx) / cell) - this.gx0;
        const cx1 = Math.floor(Math.max(ax, bx) / cell) - this.gx0;
        const cy0 = Math.floor(Math.min(ay, by) / cell) - this.gy0;
        const cy1 = Math.floor(Math.max(ay, by) / cell) - this.gy0;
        for (let cx = cx0; cx <= cx1; cx++) {
          for (let cy = cy0; cy <= cy1; cy++) {
            const key = cx * 10000 + cy;
            if (!this.portalCells.has(key)) this.portalCells.set(key, []);
            this.portalCells.get(key).push(seg);
          }
        }
      }
      if (!l.blocking) continue;
      const seg = { ax, ay, bx, by, idx: i };
      this.blocking.push(seg);
      const cx0 = Math.floor(Math.min(ax, bx) / cell) - this.gx0;
      const cx1 = Math.floor(Math.max(ax, bx) / cell) - this.gx0;
      const cy0 = Math.floor(Math.min(ay, by) / cell) - this.gy0;
      const cy1 = Math.floor(Math.max(ay, by) / cell) - this.gy0;
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const key = cx * 10000 + cy;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(seg);
        }
      }
    }
    this.cells = cells;
    this.buildSectorGrid();
  }

  // one-time point-in-sector parity fill on a coarse grid
  buildSectorGrid() {
    const cell = 64;
    this.secCell = cell;
    const b = this.map.bounds;
    // per-sector edge lists + bbox
    const nSec = this.map.sectors.length;
    const edges = Array.from({ length: nSec }, () => []);
    const bbox = Array.from({ length: nSec }, () => ({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }));
    for (let i = 0; i < this.map.lines.length; i++) {
      const l = this.map.lines[i];
      const ax = this.map.verts[l.v1 * 2], ay = this.map.verts[l.v1 * 2 + 1];
      const bx = this.map.verts[l.v2 * 2], by = this.map.verts[l.v2 * 2 + 1];
      const edge = { ax, ay, bx, by };
      for (const sideIdx of [l.rightSide, l.leftSide]) {
        if (sideIdx < 0 || sideIdx >= this.map.sides.length) continue;
        const si = this.map.sides[sideIdx].sector;
        if (si < 0 || si >= nSec) continue;
        edges[si].push(edge);
        const bb = bbox[si];
        if (Math.min(ax, bx) < bb.minX) bb.minX = Math.min(ax, bx);
        if (Math.min(ay, by) < bb.minY) bb.minY = Math.min(ay, by);
        if (Math.max(ax, bx) > bb.maxX) bb.maxX = Math.max(ax, bx);
        if (Math.max(ay, by) > bb.maxY) bb.maxY = Math.max(ay, by);
      }
    }
    this.sectorEdges = edges;
    const grid = new Map();
    for (let gx = Math.floor(b.minX / cell) - 1; gx <= Math.floor(b.maxX / cell) + 1; gx++) {
      for (let gy = Math.floor(b.minY / cell) - 1; gy <= Math.floor(b.maxY / cell) + 1; gy++) {
        const x = gx * cell + cell / 2, y = gy * cell + cell / 2;
        for (let si = 0; si < nSec; si++) {
          const bb = bbox[si];
          if (x < bb.minX || x > bb.maxX || y < bb.minY || y > bb.maxY) continue;
          if (this.pointInSectorEdges(edges[si], x, y)) { grid.set(gx * 10000 + gy, si); break; }
        }
      }
    }
    this.cellSector = grid;
  }

  pointInSectorEdges(edges, x, y) {
    let crossings = 0;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if ((e.ay > y) !== (e.by > y)) {
        const tX = e.ax + ((y - e.ay) * (e.bx - e.ax)) / (e.by - e.ay);
        if (tX > x) crossings++;
      }
    }
    return crossings % 2 === 1;
  }

  sectorAtCell(x, y) {
    return this.cellSector.get(Math.floor(x / this.secCell) * 10000 + Math.floor(y / this.secCell));
  }

  // sector containing a point: nearest line crossing along +x ray
  sectorAt(x, y) {
    const si = this.sectorAtCell(x, y);
    if (si !== undefined) return this.map.sectors[si];
    let bestT = Infinity, bestSeg = null;
    for (const l of this.map.lines) {
      const ax = this.map.verts[l.v1 * 2], ay = this.map.verts[l.v1 * 2 + 1];
      const bx = this.map.verts[l.v2 * 2], by = this.map.verts[l.v2 * 2 + 1];
      if (ay === by) continue;
      const t = (ax - x) + ((bx - ax) * (y - ay)) / (by - ay);
      if (t <= 0.001) continue;
      const u = (y - ay) / (by - ay);
      if (u < 0 || u > 1) continue;
      if (t < bestT) {
        bestT = t;
        bestSeg = { ax, ay, bx, by, line: l };
      }
    }
    if (!bestSeg) return null;
    const cross = (x - bestSeg.ax) * (bestSeg.by - bestSeg.ay) - (y - bestSeg.ay) * (bestSeg.bx - bestSeg.ax);
    const sideIdx = cross > 0 ? bestSeg.line.rightSide : bestSeg.line.leftSide;
    if (sideIdx < 0 || sideIdx >= this.map.sides.length) return null;
    const si2 = this.map.sides[sideIdx].sector;
    return si2 >= 0 && si2 < this.map.sectors.length ? this.map.sectors[si2] : null;
  }

  linesNear(x, y, r = 1) {
    const cx = Math.floor(x / this.cellSize) - this.gx0;
    const cy = Math.floor(y / this.cellSize) - this.gy0;
    const out = [];
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const key = (cx + dx) * 10000 + (cy + dy);
        const c = this.cells.get(key);
        if (c) for (const s of c) if (!out.includes(s)) out.push(s);
      }
    }
    return out;
  }

  portalsNear(x, y, r = 1) {
    const cx = Math.floor(x / this.cellSize) - this.gx0;
    const cy = Math.floor(y / this.cellSize) - this.gy0;
    const out = [];
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const key = (cx + dx) * 10000 + (cy + dy);
        const c = this.portalCells.get(key);
        if (c) for (const s of c) if (!out.includes(s)) out.push(s);
      }
    }
    return out;
  }

  // sector containing a point: nearest line crossing along +x ray
  sectorAt(x, y) {
    let bestT = Infinity, bestSeg = null;
    for (const l of this.map.lines) {
      const ax = this.map.verts[l.v1 * 2], ay = this.map.verts[l.v1 * 2 + 1];
      const bx = this.map.verts[l.v2 * 2], by = this.map.verts[l.v2 * 2 + 1];
      if (ay === by) continue;
      const t = (ax - x) + ((bx - ax) * (y - ay)) / (by - ay);
      if (t <= 0.001) continue;
      const u = (y - ay) / (by - ay);
      if (u < 0 || u > 1) continue;
      if (t < bestT) {
        bestT = t;
        bestSeg = { ax, ay, bx, by, line: l };
      }
    }
    if (!bestSeg) return null;
    const cross = (x - bestSeg.ax) * (bestSeg.by - bestSeg.ay) - (y - bestSeg.ay) * (bestSeg.bx - bestSeg.ax);
    const sideIdx = cross > 0 ? bestSeg.line.rightSide : bestSeg.line.leftSide;
    if (sideIdx < 0 || sideIdx >= this.map.sides.length) return null;
    const si = this.map.sides[sideIdx].sector;
    return si >= 0 && si < this.map.sectors.length ? this.map.sectors[si] : null;
  }

  // move an entity, refusing to enter void sectors or climb > 24 units
  tryMove(ent, vx, vy, radius) {
    const [nx, ny] = this.moveCircle(ent.x, ent.y, vx, vy, radius);
    const mx = nx - ent.x, my = ny - ent.y;
    const moveLen = Math.hypot(mx, my);
    if (moveLen < 0.001) return;
    // destination cell must not be void or an unclimbable step
    const destSi = this.sectorAtCell(nx, ny);
    if (destSi !== undefined) {
      const dest = this.map.sectors[destSi];
      if (dest.floorH >= dest.ceilH) return;
      if (ent.floorZ !== undefined && dest.floorH - ent.floorZ > 24) return;
    }
    // find crossed portals along the move
    let sectorIdx = ent.sectorIdx, floorZ = ent.floorZ;
    const candidates = this.portalsNear((ent.x + nx) / 2, (ent.y + ny) / 2, 1);
    const crossed = [];
    for (const s of candidates) {
      const hit = segCross(s, ent.x, ent.y, nx, ny);
      if (hit !== null) crossed.push([hit, s]);
    }
    crossed.sort((a, b) => a[0] - b[0]);
    for (const [, s] of crossed) {
      const l = this.map.lines[s.idx];
      const cross0 = (ent.x - s.ax) * (s.by - s.ay) - (ent.y - s.ay) * (s.bx - s.ax);
      const sideIdx = cross0 > 0 ? l.leftSide : l.rightSide;
      if (sideIdx < 0 || sideIdx >= this.map.sides.length) continue;
      const si = this.map.sides[sideIdx].sector;
      if (si < 0 || si >= this.map.sectors.length) continue;
      const sec = this.map.sectors[si];
      if (sec.floorH >= sec.ceilH) return;            // void — blocked
      if (sec.floorH - floorZ > 24) return;           // too high to climb
      sectorIdx = si;
      floorZ = sec.floorH;
    }
    ent.x = nx; ent.y = ny;
    if (sectorIdx !== undefined) { ent.sectorIdx = sectorIdx; ent.floorZ = floorZ; }
  }

  reset() {
    const s = this.map.playerStart;
    this.px = s.x; this.py = s.y; this.pangle = s.angle;
    const startSec = this.sectorAt(this.px, this.py);
    this.sectorIdx = startSec ? this.map.sectors.indexOf(startSec) : -1;
    this.floorZ = startSec ? startSec.floorH : 0;
    this.health = 100; this.armor = 0;
    this.bullets = 50; this.shells = 0; this.rockets = 0; this.cellAmmo = 0;
    this.tic = 0;
    this.muzzle = 0;
    this.painFlash = 0;
    this.moving = false;
    this.done = false;
    this.outcome = null;
    this.totalReward = 0;
    this.kills = 0;
    this.exits = 0;
    this.deaths = 0;
    this.startDist = this.distToExit();
    this.monsters = this.map.monsters.map((m) => {
      const msec = this.sectorAt(m.x, m.y);
      return {
        ...m, hp: m.hp, alive: true, active: false, cooldown: 0,
        face: (m.angle * Math.PI) / 180,
        sectorIdx: msec ? this.map.sectors.indexOf(msec) : -1,
        floorZ: msec ? msec.floorH : 0,
      };
    });
    this.pickups = this.map.pickups.map((p) => ({ ...p, taken: false }));
    this.trail = [{ x: this.px, y: this.py }];
    this.events = [];
    return this.observe();
  }

  distToExit() {
    return Math.hypot(this.map.exit.x - this.px, this.map.exit.y - this.py);
  }

  // ---- geometry helpers ----
  raycast(ox, oy, dx, dy, maxDist) {
    // returns distance to nearest blocking line (or maxDist)
    let best = maxDist;
    const segs = this.raySegments(ox, oy, dx, dy, maxDist);
    for (const s of segs) {
      const d = segRayDist(s, ox, oy, dx, dy, best);
      if (d !== null && d < best) best = d;
    }
    return best;
  }

  raySegments(ox, oy, dx, dy, maxDist) {
    // collect segments in cells along the ray
    const out = [];
    const seen = new Set();
    const step = this.cellSize * 0.5;
    const n = Math.ceil(maxDist / step);
    for (let i = 0; i <= n; i++) {
      const x = ox + dx * i * step;
      const y = oy + dy * i * step;
      const cx = Math.floor(x / this.cellSize) - this.gx0;
      const cy = Math.floor(y / this.cellSize) - this.gy0;
      for (let ddx = -1; ddx <= 1; ddx++) {
        for (let ddy = -1; ddy <= 1; ddy++) {
          const key = (cx + ddx) * 10000 + (cy + ddy);
          if (seen.has(key)) continue;
          seen.add(key);
          const c = this.cells.get(key);
          if (c) for (const s of c) if (!out.includes(s)) out.push(s);
        }
      }
    }
    return out;
  }

  hasLOS(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return true;
    return this.raycast(x1, y1, dx / dist, dy / dist, dist) >= dist - 1;
  }

  moveCircle(x, y, vx, vy, radius) {
    // move with push-out against blocking segments near (x,y)
    let nx = x + vx, ny = y + vy;
    for (let iter = 0; iter < 2; iter++) {
      const segs = this.linesNear(nx, ny, 1);
      for (const s of segs) {
        const d = pointSegDist(nx, ny, s);
        if (d < radius) {
          // push out along segment normal
          const ex = s.bx - s.ax, ey = s.by - s.ay;
          const len = Math.hypot(ex, ey) || 1;
          let nxx = -ey / len, nyy = ex / len;
          const px = nx - s.ax, py = ny - s.ay;
          if (px * nxx + py * nyy < 0) { nxx = -nxx; nyy = -nyy; }
          const push = radius - d + 0.1;
          nx += nxx * push; ny += nyy * push;
        }
      }
    }
    return [nx, ny];
  }

  // ---- observation ----
  observe() {
    const obs = new Float32Array(26);
    obs[0] = this.health / 100;
    obs[1] = this.armor / 200;
    obs[2] = this.bullets / 200;
    const ex = this.map.exit.x - this.px, ey = this.map.exit.y - this.py;
    const ed = Math.hypot(ex, ey) || 1;
    const ea = Math.atan2(ey, ex) - this.pangle;
    obs[3] = Math.sin(ea); obs[4] = Math.cos(ea);
    obs[5] = Math.min(ed / 2000, 1);
    // 3 nearest visible monsters
    const mons = [];
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - this.px, m.y - this.py);
      if (d > 900) continue;
      mons.push({ m, d });
    }
    mons.sort((a, b) => a.d - b.d);
    for (let k = 0; k < 3; k++) {
      const base = 6 + k * 4;
      if (k < mons.length) {
        const { m, d } = mons[k];
        const ma = Math.atan2(m.y - this.py, m.x - this.px) - this.pangle;
        const vis = this.hasLOS(this.px, this.py, m.x, m.y) ? 1 : 0;
        obs[base] = Math.sin(ma); obs[base + 1] = Math.cos(ma);
        obs[base + 2] = Math.min(d / 900, 1); obs[base + 3] = vis;
      }
    }
    // 8 raycasts
    for (let i = 0; i < 8; i++) {
      const a = this.pangle + ((i / 7) - 0.5) * (Math.PI * 1.2);
      const d = this.raycast(this.px, this.py, Math.cos(a), Math.sin(a), 700);
      obs[18 + i] = d / 700;
    }
    return obs;
  }

  // ---- step ----
  step(action) {
    if (this.done) return { obs: this.observe(), reward: 0, done: true, info: {} };
    let reward = 0;
    this.events = [];
    const prevDist = this.distToExit();

    for (let t = 0; t < this.frameSkip && !this.done; t++) {
      this.tic++;
      reward += this.simTic(action);
    }
    if (!this.done) {
      // potential-based shaping toward exit
      const newDist = this.distToExit();
      reward += ((prevDist - newDist) / 1000) * 2.0;
      reward -= 0.001; // time cost
    }
    this.totalReward += reward;
    return { obs: this.observe(), reward, done: this.done, info: this.info() };
  }

  simTic(action) {
    let reward = 0;
    const speed = 3.2;
    const turn = 0.09;
    let vx = 0, vy = 0;
    if (this.muzzle > 0) this.muzzle--;
    if (this.painFlash > 0) this.painFlash--;

    switch (action) {
      case 0: this.pangle -= turn; break;
      case 1: this.pangle += turn; break;
      case 2: vx += Math.cos(this.pangle) * speed; vy += Math.sin(this.pangle) * speed; break;
      case 3: vx -= Math.cos(this.pangle) * speed * 0.7; vy -= Math.sin(this.pangle) * speed * 0.7; break;
      case 4: vx += Math.cos(this.pangle - Math.PI / 2) * speed * 0.8; vy += Math.sin(this.pangle - Math.PI / 2) * speed * 0.8; break;
      case 5: vx += Math.cos(this.pangle + Math.PI / 2) * speed * 0.8; vy += Math.sin(this.pangle + Math.PI / 2) * speed * 0.8; break;
      case 6: reward += this.fire(); break;
      case 7: break; // USE (doors) — no-op in v1
    }

    this.moving = vx !== 0 || vy !== 0;
    if (this.moving) {
      this.tryMove(this, vx, vy, 16);
    }

    // pickups
    for (const p of this.pickups) {
      if (p.taken) continue;
      if (Math.hypot(p.x - this.px, p.y - this.py) < 24) {
        p.taken = true;
        reward += 0.5;
        this.events.push({ type: "pickup" });
        if (PICKUP_HEALTH_TYPES.has(p.type)) this.health = Math.min(100, this.health + 25);
        else if (PICKUP_ARMOR_TYPES.has(p.type)) this.armor = Math.min(200, this.armor + 50);
        else this.bullets = Math.min(200, this.bullets + 20);
      }
    }

    // exit
    for (const s of this.blocking) {
      const l = this.map.lines[s.idx];
      if (!l.isExit) continue;
      if (pointSegDist(this.px, this.py, s) < 28) {
        this.done = true;
        this.outcome = "exit";
        this.exits++;
        reward += 10;
        this.events.push({ type: "exit", return: this.totalReward + reward });
        return reward;
      }
    }

    // timeout
    if (this.tic >= this.timeout * this.frameSkip) {
      this.done = true;
      this.outcome = "timeout";
    }

    reward += this.simMonsters();
    return reward;
  }

  fire() {
    if (this.bullets <= 0) return 0;
    this.bullets--;
    this.muzzle = 6;
    // hitscan: nearest monster within small angle and LOS
    let best = null, bestD = Infinity;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = m.x - this.px, dy = m.y - this.py;
      const d = Math.hypot(dx, dy);
      if (d > 800) continue;
      const ang = normAng(Math.atan2(dy, dx) - this.pangle);
      if (Math.abs(ang) > 0.12) continue;
      if (!this.hasLOS(this.px, this.py, m.x, m.y)) continue;
      if (d < bestD) { bestD = d; best = m; }
    }
    if (best) {
      best.hp -= 12;
      if (best.hp <= 0) {
        best.alive = false;
        this.kills++;
        const r = best.points / 10;
        this.events.push({ type: "kill", monster: best.name, reward: r });
        return r;
      }
      best.active = true;
    }
    return 0;
  }

  simMonsters() {
    let reward = 0;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = this.px - m.x, dy = this.py - m.y;
      const d = Math.hypot(dx, dy);

      if (!m.active) {
        if (d < 500 && this.hasLOS(m.x, m.y, this.px, this.py)) m.active = true;
        else continue;
      }
      if (m.cooldown > 0) m.cooldown--;

      if (d > 40) {
        const sp = m.speed * 0.4;
        this.tryMove(m, (dx / d) * sp, (dy / d) * sp, 20);
        m.face = Math.atan2(this.py - m.y, this.px - m.x);
      }

      if (m.cooldown <= 0 && d < 600 && this.hasLOS(m.x, m.y, this.px, this.py)) {
        if (!m.ranged && d < 80) {
          if (Math.random() < 0.3) reward += this.damagePlayer(m.dmg);
          m.cooldown = 30;
        } else if (m.ranged && d < 600) {
          if (Math.random() < 0.08) reward += this.damagePlayer(m.dmg);
          m.cooldown = 45;
        }
      }
    }
    return reward;
  }

  damagePlayer(dmg) {
    this.painFlash = 8;
    let d = dmg;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, d / 3);
      this.armor -= absorbed;
      d -= absorbed;
    }
    this.health -= d;
    if (this.health <= 0) {
      this.health = 0;
      this.done = true;
      this.outcome = "death";
      this.deaths++;
      return -1.0;
    }
    return -dmg * 0.01;
  }

  info() {
    return {
      tic: this.tic,
      kills: this.kills,
      health: this.health,
      armor: this.armor,
      bullets: this.bullets,
      outcome: this.outcome,
      totalReward: this.totalReward,
      distToExit: this.distToExit(),
      progress: Math.max(0, Math.min(1, 1 - this.distToExit() / (this.startDist || 1))),
    };
  }
}

const PICKUP_HEALTH_TYPES = new Set([2011, 2012, 2013, 2014, 2015, 2019, 83]);
const PICKUP_ARMOR_TYPES = new Set([2018, 2019, 83]);

function pointSegDist(px, py, s) {
  const ex = s.bx - s.ax, ey = s.by - s.ay;
  const len2 = ex * ex + ey * ey || 1;
  let t = ((px - s.ax) * ex + (py - s.ay) * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (s.ax + t * ex), py - (s.ay + t * ey));
}

function segRayDist(s, ox, oy, dx, dy, maxDist) {
  // distance from (ox,oy) along ray (dx,dy) to segment s, or null
  const ex = s.bx - s.ax, ey = s.by - s.ay;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return null;
  const ax = s.ax - ox, ay = s.ay - oy;
  const t = (ax * ey - ay * ex) / denom; // along ray
  const u = (ax * dy - ay * dx) / denom; // along segment
  if (t < 0 || t > maxDist) return null;
  if (u < 0 || u > 1) return null;
  return t;
}

// intersection parameter t along (x1,y1)->(x2,y2) where it crosses segment s, or null
function segCross(s, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const ex = s.bx - s.ax, ey = s.by - s.ay;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return null;
  const wx = x1 - s.ax, wy = y1 - s.ay;
  const t = (wx * ey - wy * ex) / denom;
  const u = (wx * dy - wy * dx) / denom;
  if (t < 0 || t > 1) return null;
  if (u < 0 || u > 1) return null;
  return t;
}

function normAng(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
