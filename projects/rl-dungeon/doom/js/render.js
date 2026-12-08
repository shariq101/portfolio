// render.js — top-down canvas renderer over WAD map data.
// Walls are shaded by distance and visibility; this is a custom renderer,
// not the original engine.

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.zoom = 0.42;
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = r.width * dpr;
    this.canvas.height = r.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = r.width;
    this.h = r.height;
  }

  draw(env, showFov = true) {
    const ctx = this.ctx;
    const { px, py, pangle } = env;
    const map = env.map;
    ctx.fillStyle = "#0b0d0e";
    ctx.fillRect(0, 0, this.w, this.h);

    const zoom = this.zoom;
    const cx = this.w / 2, cy = this.h / 2;
    const tx = (x) => cx + (x - px) * zoom;
    const ty = (y) => cy + (y - py) * zoom;
    const viewR = Math.max(this.w, this.h) / zoom;

    ctx.lineWidth = 1;

    // walls
    for (const l of map.lines) {
      const ax = map.verts[l.v1 * 2], ay = map.verts[l.v1 * 2 + 1];
      const bx = map.verts[l.v2 * 2], by = map.verts[l.v2 * 2 + 1];
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const d = Math.hypot(mx - px, my - py);
      if (d > viewR) continue;
      const x1 = tx(ax), y1 = ty(ay), x2 = tx(bx), y2 = ty(by);
      const vis = d < 520 && env.hasLOS(px, py, mx, my);
      if (l.isExit) {
        ctx.strokeStyle = vis ? "rgba(94,125,106,0.95)" : "rgba(94,125,106,0.3)";
      } else if (vis) {
        const k = Math.max(0.25, 1 - d / 520);
        ctx.strokeStyle = l.blocking
          ? `rgba(255,255,255,${(0.75 * k).toFixed(3)})`
          : `rgba(255,255,255,${(0.3 * k).toFixed(3)})`;
      } else {
        ctx.strokeStyle = "rgba(220,218,210,0.08)";
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // pickups (only visible ones)
    for (const p of env.pickups) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - px, p.y - py);
      if (d > 520 || !env.hasLOS(px, py, p.x, p.y)) continue;
      const k = Math.max(0.3, 1 - d / 520);
      ctx.fillStyle = `rgba(255,176,0,${(0.9 * k).toFixed(3)})`;
      ctx.fillRect(tx(p.x) - 2, ty(p.y) - 2, 4, 4);
    }

    // monsters (only visible ones — fog of war)
    for (const m of env.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - px, m.y - py);
      if (d > 560) continue;
      const vis = env.hasLOS(px, py, m.x, m.y);
      if (!vis) continue;
      const k = Math.max(0.35, 1 - d / 560);
      const size = m.hp > 300 ? 6 : m.hp > 100 ? 5 : 4;
      ctx.fillStyle = m.active ? `rgba(255,42,42,${(0.95 * k).toFixed(3)})` : `rgba(150,60,60,${(0.8 * k).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(tx(m.x), ty(m.y), size * (zoom / 0.42), 0, Math.PI * 2);
      ctx.fill();
    }

    // agent trail
    if (env.trail.length > 1) {
      ctx.strokeStyle = "rgba(180,85,45,0.3)";
      ctx.beginPath();
      const step = Math.max(1, Math.floor(env.trail.length / 400));
      ctx.moveTo(tx(env.trail[0].x), ty(env.trail[0].y));
      for (let i = step; i < env.trail.length; i += step) {
        ctx.lineTo(tx(env.trail[i].x), ty(env.trail[i].y));
      }
      ctx.stroke();
    }

    // FOV cone
    if (showFov) {
      const fov = 1.1;
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 520 * zoom, pangle - fov / 2, pangle + fov / 2);
      ctx.closePath();
      ctx.fill();
    }

    // agent
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pangle);
    ctx.fillStyle = "#b4552d";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // exit marker if offscreen-ish: direction hint
    const exd = Math.hypot(map.exit.x - px, map.exit.y - py);
    if (exd > viewR * 0.55) {
      const a = Math.atan2(map.exit.y - py, map.exit.x - px);
      const hx = cx + Math.cos(a) * Math.min(cx, cy) * 0.88;
      const hy = cy + Math.sin(a) * Math.min(cx, cy) * 0.88;
      ctx.fillStyle = "rgba(94,125,106,0.9)";
      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("EXIT", hx + 7, hy + 3);
    }
  }
}

// full-level minimap
class MiniMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = r.width * dpr;
    this.canvas.height = r.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = r.width;
    this.h = r.height;
  }

  draw(env) {
    const ctx = this.ctx;
    const map = env.map;
    const b = map.bounds;
    ctx.fillStyle = "#0b0d0e";
    ctx.fillRect(0, 0, this.w, this.h);
    const pad = 10;
    const s = Math.min((this.w - pad * 2) / (b.maxX - b.minX), (this.h - pad * 2) / (b.maxY - b.minY));
    const ox = pad - b.minX * s + (this.w - pad * 2 - (b.maxX - b.minX) * s) / 2;
    const oy = pad - b.minY * s + (this.h - pad * 2 - (b.maxY - b.minY) * s) / 2;

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(220,218,210,0.24)";
    ctx.beginPath();
    for (const l of map.lines) {
      const ax = map.verts[l.v1 * 2], ay = map.verts[l.v1 * 2 + 1];
      const bx = map.verts[l.v2 * 2], by = map.verts[l.v2 * 2 + 1];
      ctx.moveTo(ox + ax * s, oy + ay * s);
      ctx.lineTo(ox + bx * s, oy + by * s);
    }
    ctx.stroke();

    // exit
    ctx.strokeStyle = "rgba(94,125,106,0.95)";
    ctx.beginPath();
    for (const l of map.lines) {
      if (!l.isExit) continue;
      const ax = map.verts[l.v1 * 2], ay = map.verts[l.v1 * 2 + 1];
      const bx = map.verts[l.v2 * 2], by = map.verts[l.v2 * 2 + 1];
      ctx.moveTo(ox + ax * s, oy + ay * s);
      ctx.lineTo(ox + bx * s, oy + by * s);
    }
    ctx.stroke();

    // trail
    if (env.trail.length > 1) {
      ctx.strokeStyle = "rgba(180,85,45,0.55)";
      ctx.beginPath();
      const step = Math.max(1, Math.floor(env.trail.length / 600));
      ctx.moveTo(ox + env.trail[0].x * s, oy + env.trail[0].y * s);
      for (let i = step; i < env.trail.length; i += step) {
        ctx.lineTo(ox + env.trail[i].x * s, oy + env.trail[i].y * s);
      }
      ctx.stroke();
    }

    // agent
    const ax = ox + env.px * s, ay = oy + env.py * s;
    ctx.fillStyle = "#b4552d";
    ctx.beginPath();
    ctx.arc(ax, ay, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,42,42,0.7)";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + Math.cos(env.pangle) * 8, ay + Math.sin(env.pangle) * 8);
    ctx.stroke();
  }
}
