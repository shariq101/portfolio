// wad.js — minimal Freedoom WAD parser.
// Map data: THINGS, LINEDEFS, SIDEDEFS, VERTEXES, SECTORS per map.
// Graphics: PLAYPAL, TEXTURE1/2 + PNAMES + patches, flats, sprites.

const WAD = (() => {
  let buffer = null;
  let view = null;
  let directory = null;

  function loadWad(arrayBuffer) {
    buffer = arrayBuffer;
    view = new DataView(buffer);
    const magic = readStr(0, 4);
    if (magic !== "IWAD" && magic !== "PWAD") throw new Error("Not a WAD file");
    const numlumps = view.getInt32(4, true);
    const infotableofs = view.getInt32(8, true);
    directory = [];
    for (let i = 0; i < numlumps; i++) {
      const off = infotableofs + i * 16;
      directory.push({
        pos: view.getInt32(off, true),
        size: view.getInt32(off + 4, true),
        name: readStr(off + 8, 8),
      });
    }
    return buildMaps();
  }

  function readStr(offset, len) {
    let s = "";
    for (let i = 0; i < len; i++) {
      const c = view.getUint8(offset + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }

  function lump(name, startIndex) {
    // find lump `name` at or after startIndex (map lumps repeat per map)
    for (let i = startIndex; i < directory.length; i++) {
      if (directory[i].name === name) return directory[i];
    }
    return null;
  }

  const MONSTER_TYPES = new Set([3004, 9, 65, 3001, 3002, 3006, 3005, 16, 7, 69, 3, 28, 58, 64, 66, 67, 68, 71, 84]);
  const MONSTER_STATS = {
    3004: { name: "zombieman", hp: 20, speed: 8, ranged: true, dmg: 3, points: 10 },
    9: { name: "shotgunguy", hp: 30, speed: 8, ranged: true, dmg: 3, points: 15 },
    65: { name: "chaingunner", hp: 70, speed: 8, ranged: true, dmg: 3, points: 20 },
    3001: { name: "imp", hp: 60, speed: 8, ranged: true, dmg: 5, points: 20 },
    3002: { name: "demon", hp: 150, speed: 8, ranged: false, dmg: 8, points: 30 },
    3006: { name: "lost soul", hp: 100, speed: 8, ranged: false, dmg: 6, points: 20 },
    3005: { name: "cacodemon", hp: 400, speed: 8, ranged: true, dmg: 8, points: 60 },
    16: { name: "baron", hp: 1000, speed: 8, ranged: true, dmg: 12, points: 100 },
    7: { name: "spider mastermind", hp: 500, speed: 12, ranged: true, dmg: 10, points: 120 },
    69: { name: "hell knight", hp: 500, speed: 8, ranged: true, dmg: 10, points: 80 },
    3: { name: "pinky", hp: 150, speed: 10, ranged: false, dmg: 8, points: 30 },
    28: { name: "archvile", hp: 700, speed: 10, ranged: true, dmg: 10, points: 90 },
    58: { name: "mancubus", hp: 600, speed: 8, ranged: true, dmg: 10, points: 80 },
    64: { name: "archvile", hp: 700, speed: 10, ranged: true, dmg: 10, points: 90 },
    66: { name: "revenant", hp: 300, speed: 10, ranged: true, dmg: 8, points: 60 },
    67: { name: "revenant", hp: 300, speed: 10, ranged: true, dmg: 8, points: 60 },
    68: { name: "arachnotron", hp: 500, speed: 12, ranged: true, dmg: 8, points: 70 },
    71: { name: "pain elemental", hp: 400, speed: 8, ranged: true, dmg: 4, points: 70 },
    84: { name: "wolf ss", hp: 50, speed: 8, ranged: true, dmg: 3, points: 15 },
  };

  const PICKUP_HEALTH = new Set([2011, 2012, 2013, 2014, 2015, 2019, 83]);
  const PICKUP_ARMOR = new Set([2018, 2019, 83]);
  const PICKUP_AMMO = new Set([2007, 2008, 2010, 2046, 2047, 2048, 2049, 17, 8, 82]);
  const THING_TYPES = { PLAYER1_START: 1, EXIT: 11 }; // exit switch is a linedef special, not a thing

  function buildMaps() {
    const maps = [];
    for (let i = 0; i < directory.length; i++) {
      const e = directory[i];
      if (!/^E\dM\d$/.test(e.name)) continue;
      const m = parseMap(e.name, i + 1);
      if (m) maps.push(m);
    }
    maps.sort((a, b) => a.name.localeCompare(b.name));
    return maps;
  }

  function parseMap(mapName, startIdx) {
    const thingsL = lump("THINGS", startIdx);
    const linesL = lump("LINEDEFS", startIdx);
    const sidesL = lump("SIDEDEFS", startIdx);
    const vertsL = lump("VERTEXES", startIdx);
    const sectsL = lump("SECTORS", startIdx);
    if (!vertsL || !linesL || !sectsL) return null;

    // VERTEXES: x, y (int16 each)
    const nVerts = vertsL.size / 4;
    const verts = new Float32Array(nVerts * 2);
    for (let i = 0; i < nVerts; i++) {
      verts[i * 2] = view.getInt16(vertsL.pos + i * 4, true);
      verts[i * 2 + 1] = view.getInt16(vertsL.pos + i * 4 + 2, true);
    }

    // LINEDEFS: v1, v2, flags, special, tag, rightSide, leftSide (7 × int16)
    const nLines = linesL.size / 14;
    const lines = [];
    for (let i = 0; i < nLines; i++) {
      const o = linesL.pos + i * 14;
      const v1 = view.getInt16(o, true);
      const v2 = view.getInt16(o + 2, true);
      const flags = view.getUint16(o + 4, true);
      const special = view.getUint16(o + 6, true);
      const tag = view.getInt16(o + 8, true);
      const rightSide = view.getInt16(o + 10, true);
      const leftSide = view.getInt16(o + 12, true);
      const blocking = (flags & 1) !== 0;  // 0x1 blocks players and monsters
      const twoSided = (flags & 4) !== 0;  // 0x4 = two-sided line
      const isExit = special === 11 || special === 51 || special === 52 || special === 124;
      lines.push({ v1, v2, blocking, twoSided, isExit, special, tag, rightSide, leftSide });
    }

    // SIDEDEFS: xofs, yofs, upper[8], lower[8], middle[8], sector (30 bytes)
    const sides = [];
    if (sidesL) {
      const nSides = sidesL.size / 30;
      for (let i = 0; i < nSides; i++) {
        const o = sidesL.pos + i * 30;
        sides.push({
          xofs: view.getInt16(o, true),
          yofs: view.getInt16(o + 2, true),
          upper: readStr(o + 4, 8),
          lower: readStr(o + 12, 8),
          middle: readStr(o + 20, 8),
          sector: view.getInt16(o + 28, true),
        });
      }
    }

    // SECTORS: floorH, ceilH, floorTex(8), ceilTex(8), light, special, tag
    const nSects = sectsL.size / 26;
    const sectors = [];
    for (let i = 0; i < nSects; i++) {
      const o = sectsL.pos + i * 26;
      sectors.push({
        floorH: view.getInt16(o, true),
        ceilH: view.getInt16(o + 2, true),
        floorTex: readStr(o + 4, 8),
        ceilTex: readStr(o + 12, 8),
        light: view.getUint16(o + 20, true),
      });
    }

    // THINGS: x, y, angle, type, flags (5 × int16)
    const monsters = [];
    const pickups = [];
    let playerStart = null;
    if (thingsL) {
      const nThings = thingsL.size / 10;
      for (let i = 0; i < nThings; i++) {
        const o = thingsL.pos + i * 10;
        const x = view.getInt16(o, true);
        const y = view.getInt16(o + 2, true);
        const angle = view.getInt16(o + 4, true);
        const type = view.getInt16(o + 6, true);
        const flags = view.getInt16(o + 8, true);
        if ((flags & 16) !== 0) continue; // multiplayer-only thing
        if ((flags & 7) === 0) continue; // appears in no single-player skill
        if (type === 1 && !playerStart) {
          playerStart = { x, y, angle: (angle / 180) * Math.PI };
        } else if (MONSTER_TYPES.has(type)) {
          const st = MONSTER_STATS[type] || { name: "monster", hp: 30, speed: 6, ranged: false, dmg: 4, points: 10 };
          monsters.push({ x, y, angle, type, ...st, alive: true });
        } else if (PICKUP_HEALTH.has(type) || PICKUP_ARMOR.has(type) || PICKUP_AMMO.has(type)) {
          pickups.push({ x, y, type, taken: false });
        }
      }
    }

    // bounds
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < nVerts; i++) {
      minX = Math.min(minX, verts[i * 2]); maxX = Math.max(maxX, verts[i * 2]);
      minY = Math.min(minY, verts[i * 2 + 1]); maxY = Math.max(maxY, verts[i * 2 + 1]);
    }

    // exit point: centroid of exit lines' midpoints, fallback level center
    let ex = 0, ey = 0, en = 0;
    for (const l of lines) {
      if (l.isExit) {
        ex += (verts[l.v1 * 2] + verts[l.v2 * 2]) / 2;
        ey += (verts[l.v1 * 2 + 1] + verts[l.v2 * 2 + 1]) / 2;
        en++;
      }
    }
    if (en === 0) { ex = (minX + maxX) / 2; ey = (minY + maxY) / 2; }
    else { ex /= en; ey /= en; }

    return {
      name: mapName,
      verts, lines, sides, sectors,
      monsters, pickups,
      playerStart: playerStart || { x: (minX + maxX) / 2, y: (minY + maxY) / 2, angle: 0 },
      exit: { x: ex, y: ey },
      bounds: { minX, minY, maxX, maxY },
      lineCount: nLines,
      monsterCount: monsters.length,
      pickupCount: pickups.length,
    };
  }

  async function fetchWad(url, onProgress) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`WAD fetch failed: ${resp.status}`);
    const total = Number(resp.headers.get("content-length")) || 0;
    if (resp.body && onProgress) {
      const reader = resp.body.getReader();
      const chunks = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        onProgress(received, total);
      }
      const merged = new Uint8Array(received);
      let off = 0;
      for (const c of chunks) { merged.set(c, off); off += c.length; }
      return loadWad(merged.buffer);
    }
    const buf = await resp.arrayBuffer();
    if (onProgress) onProgress(buf.byteLength, buf.byteLength);
    return loadWad(buf);
  }

  // ==================== GRAPHICS ====================
  // Parses PLAYPAL, TEXTURE1/2 + PNAMES + patch lumps, flats and sprites
  // into palette-indexed buffers ready for a software renderer.

  function findLumpGlobal(name) {
    for (const e of directory) if (e.name === name) return e;
    return null;
  }

  function loadGraphics() {
    if (!directory) throw new Error("Load a WAD first");

    // --- palette (playpal 0) ---
    const palL = findLumpGlobal("PLAYPAL");
    const palette = new Uint8Array(768);
    for (let i = 0; i < 768; i++) palette[i] = view.getUint8(palL.pos + i);

    // --- 32 diminished-light tables: index 0 = full bright ---
    const lightTables = [];
    for (let l = 0; l < 32; l++) {
      const f = 1 - (l / 31) * 0.93;
      const table = new Uint32Array(256);
      for (let c = 0; c < 256; c++) {
        const r = Math.min(255, palette[c * 3] * f) | 0;
        const g = Math.min(255, palette[c * 3 + 1] * f) | 0;
        const b = Math.min(255, palette[c * 3 + 2] * f) | 0;
        table[c] = (255 << 24) | (b << 16) | (g << 8) | r; // ABGR for little-endian ImageData
      }
      lightTables.push(table);
    }

    // --- patch parser (wall patches and sprites share the format) ---
    // patch_t: int16 width, height, leftofs, topofs, then width × int32
    // column offsets, then column posts (topdelta, len, pad, pixels..., pad)
    function parsePatch(l) {
      const w = view.getInt16(l.pos, true);
      const h = view.getInt16(l.pos + 2, true);
      const leftoff = view.getInt16(l.pos + 4, true);
      const topoff = view.getInt16(l.pos + 6, true);
      const data = new Uint8Array(w * h); // 0 = transparent
      if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return { w, h, leftoff, topoff, data };
      const dirBase = l.pos + 8;
      for (let x = 0; x < w; x++) {
        let colPos = l.pos + view.getInt32(dirBase + x * 4, true);
        for (;;) {
          const topdelta = view.getUint8(colPos);
          if (topdelta === 0xff) break;
          const len = view.getUint8(colPos + 1);
          for (let i = 0; i < len; i++) {
            const y = topdelta + i;
            if (y < h) data[y * w + x] = view.getUint8(colPos + 3 + i);
          }
          colPos += 4 + len; // topdelta, length, pad, pixels, pad
        }
      }
      return { w, h, leftoff, topoff, data };
    }

    // --- PNAMES + texture definitions ---
    const pnL = findLumpGlobal("PNAMES");
    let pnames = [];
    if (pnL) {
      const cnt = view.getInt32(pnL.pos, true);
      for (let i = 0; i < cnt; i++) pnames.push(readStr(pnL.pos + 4 + i * 8, 8));
    }
    const patchNames = new Set(pnames);

    const texDefs = new Map(); // name -> { w, h, patches: [{patch, ox, oy}] }
    for (const tl of ["TEXTURE1", "TEXTURE2"]) {
      const l = findLumpGlobal(tl);
      if (!l) continue;
      const cnt = view.getInt32(l.pos, true);
      for (let i = 0; i < cnt; i++) {
        const off = l.pos + view.getInt32(l.pos + 4 + i * 4, true);
        const name = readStr(off, 8);
        if (texDefs.has(name)) continue;
        const w = view.getInt16(off + 12, true);
        const h = view.getInt16(off + 14, true);
        const patchcount = view.getInt16(off + 20, true);
        const plist = [];
        for (let p = 0; p < patchcount; p++) {
          const po = off + 22 + p * 10;
          plist.push({
            patch: pnames[view.getInt16(po + 4, true)],
            ox: view.getInt16(po, true),
            oy: view.getInt16(po + 2, true),
          });
        }
        texDefs.set(name, { w, h, patches: plist });
      }
    }

    // --- patch lumps by name (global) ---
    const patchImgs = new Map();
    for (const e of directory) {
      if (patchNames.has(e.name) && !patchImgs.has(e.name)) {
        patchImgs.set(e.name, parsePatch(e));
      }
    }

    // --- lazy texture compositing ---
    const texCache = new Map();
    function getTexture(name) {
      if (texCache.has(name)) return texCache.get(name);
      const def = texDefs.get(name);
      if (!def || def.w <= 0 || def.h <= 0) return null;
      const data = new Uint8Array(def.w * def.h); // 0 = transparent
      for (const p of def.patches) {
        const img = patchImgs.get(p.patch);
        if (!img) continue;
        for (let y = 0; y < img.h; y++) {
          const dy = p.oy + y;
          if (dy < 0 || dy >= def.h) continue;
          for (let x = 0; x < img.w; x++) {
            const dx = p.ox + x;
            if (dx < 0 || dx >= def.w) continue;
            const c = img.data[y * img.w + x];
            if (c !== 0) data[dy * def.w + dx] = c;
          }
        }
      }
      const tex = { w: def.w, h: def.h, data };
      texCache.set(name, tex);
      return tex;
    }

    // --- flats (64×64 raw palette indices) ---
    const flats = new Map();
    let inFlats = false;
    for (const e of directory) {
      if (e.name === "F_START" || e.name === "FF_START") { inFlats = true; continue; }
      if (e.name === "F_END" || e.name === "FF_END") { inFlats = false; continue; }
      if (inFlats && e.size === 4096) {
        const d = new Uint8Array(4096);
        for (let i = 0; i < 4096; i++) d[i] = view.getUint8(e.pos + i);
        flats.set(e.name, d);
      }
    }

    // --- sprites: parse all lumps between S_START/S_END ---
    const spriteImgs = new Map();   // lumpName -> parsed patch
    const spriteFrames = new Map(); // "TROOA" -> Map(rot -> {lump, mirror})
    let inSprites = false;
    for (const e of directory) {
      if (e.name === "S_START" || e.name === "SS_START") { inSprites = true; continue; }
      if (e.name === "S_END" || e.name === "SS_END") { inSprites = false; continue; }
      if (!inSprites) continue;
      const m = e.name.match(/^([A-Z]{4})([A-Z])(\d)([A-Z]?(\d))?$/);
      if (!m) continue;
      const key = m[1] + m[2];
      if (!spriteFrames.has(key)) spriteFrames.set(key, new Map());
      const rots = spriteFrames.get(key);
      rots.set(parseInt(m[3], 10), { lump: e.name, mirror: false });
      if (m[5] !== undefined) rots.set(parseInt(m[5], 10), { lump: e.name, mirror: true });
      if (!spriteImgs.has(e.name)) spriteImgs.set(e.name, parsePatch(e));
    }

    function getSprite(prefix, frame, rot) {
      const rots = spriteFrames.get(prefix + frame);
      if (!rots) return null;
      let entry = rots.get(rot);
      if (!entry) entry = rots.get(1);
      if (!entry) return null;
      const img = spriteImgs.get(entry.lump);
      if (!img) return null;
      return { img, mirror: entry.mirror };
    }

    return { palette, lightTables, flats, texDefs, getTexture, getSprite };
  }

  return { loadWad, fetchWad, loadGraphics, MONSTER_TYPES, MONSTER_STATS };
})();
