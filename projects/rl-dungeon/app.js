/* ==========================================================================
   DUNGEON//RL — page controller
   Renders the live dungeon, the per-algorithm telemetry and the charts.
   Everything is computed from window.RL running in this tab.
   ========================================================================== */
(function () {
  "use strict";

  var RL = window.RL;
  var SEED = 20261129;
  var RUN_SEED = 731;
  var $ = function (id) {
    return document.getElementById(id);
  };

  var CFG = {
    td: {
      color: "#b99253",
      valueName: "V(s)",
      stat5: ["mean |TD|", function (m) { return fmt(m.td, 3); }],
      metric: [{ key: "td", label: "|TD| error", color: "#b99253", width: 2, area: true }],
      domain: null,
    },
    sarsa: {
      color: "#7fa58c",
      valueName: "max Q",
      stat5: ["epsilon ε", function (m) { return fmt(m.epsilon, 2); }],
      metric: [{ key: "td", label: "|TD| error", color: "#7fa58c", width: 2, area: true }],
      domain: null,
    },
    qlearning: {
      color: "#b4552d",
      valueName: "max Q",
      stat5: ["epsilon ε", function (m) { return fmt(m.epsilon, 2); }],
      metric: [{ key: "td", label: "|TD| error", color: "#b4552d", width: 2, area: true }],
      domain: null,
    },
    "actor-critic": {
      color: "#6a8798",
      valueName: "V(s)",
      stat5: ["entropy", function (m) { return fmt(m.entropy, 2); }],
      metric: [{ key: "entropy", label: "policy entropy", color: "#6a8798", width: 2, area: true }],
      domain: [0, Math.log(4)],
    },
    ppo: {
      color: "#6b8e9a",
      valueName: "V(s)",
      stat5: ["clip fraction", function (m) { return fmt(m.clip, 3); }],
      metric: [{ key: "clip", label: "clip fraction", color: "#6b8e9a", width: 2, area: true }],
      domain: [0, 0.5],
    },
    grpo: {
      color: "#b9693f",
      valueName: "π(a*|s)",
      stat5: ["group σ", function (m) { return fmt(m.spread, 2); }],
      metric: [{ key: "spread", label: "group return σ", color: "#b9693f", width: 2, area: true }],
      domain: null,
    },
    pbt: {
      color: "#7d6a8c",
      valueName: "leader max Q",
      stat5: ["generation", function (m) { return fmt(m.generation, 0); }],
      metric: [
        { key: "best", label: "best fitness", color: "#b99253", width: 2 },
        { key: "mean", label: "population mean", color: "#7d6a8c", width: 1.5 },
      ],
      domain: null,
    },
    mcts: {
      color: "#5b7c86",
      valueName: "V(s)",
      stat5: ["tree depth", function (m) { return fmt(m.depth, 1); }],
      metric: [{ key: "entropy", label: "policy entropy", color: "#5b7c86", width: 2, area: true }],
      domain: [0, Math.log(4)],
    },
  };

  var S = null;
  var lastDraw = 0;
  var lastChart = 0;

  function fmt(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    d = d === undefined ? 2 : d;
    if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString();
    return v.toFixed(d);
  }

  function fmtAxis(v) {
    if (!isFinite(v)) return "";
    if (Math.abs(v) >= 100) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    if (Math.abs(v) >= 1) return v.toFixed(1);
    return v.toFixed(2);
  }

  function entropyOf(p) {
    var h = 0;
    for (var k = 0; k < p.length; k++) if (p[k] > 1e-9) h -= p[k] * Math.log(p[k]);
    return h;
  }

  function mixHex(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    var ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
    var br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
    return (
      "rgb(" +
      Math.round(ar + (br - ar) * t) + "," +
      Math.round(ag + (bg - ag) * t) + "," +
      Math.round(ab + (bb - ab) * t) + ")"
    );
  }

  /* --------------------------------------------------------------- charts */

  function drawChart(canvas, series, data, fixedDomain) {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || 360;
    var h = rect.height || 170;
    if (!w || !h) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cw = Math.round(w * dpr);
    var ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var L = 40, R = 10, T = 12, B = 22;
    var pw = w - L - R;
    var ph = h - T - B;
    ctx.font = "9px ui-monospace, Menlo, Consolas, monospace";

    if (!data || data.length < 2) {
      ctx.fillStyle = "#6f6f6f";
      ctx.fillText("collecting data…", L, T + ph / 2);
      return;
    }

    var pts = [];
    var stride = Math.max(1, Math.ceil(data.length / 320));
    for (var i = 0; i < data.length; i += stride) pts.push(data[i]);
    if (pts[pts.length - 1] !== data[data.length - 1]) pts.push(data[data.length - 1]);

    var x0 = data[0].ep;
    var x1 = data[data.length - 1].ep;
    if (x1 === x0) x1 = x0 + 1;

    var ymin = Infinity;
    var ymax = -Infinity;
    series.forEach(function (s) {
      for (var j = 0; j < pts.length; j++) {
        var v = pts[j][s.key];
        if (v === null || v === undefined || !isFinite(v)) continue;
        if (v < ymin) ymin = v;
        if (v > ymax) ymax = v;
      }
    });
    if (fixedDomain) {
      ymin = fixedDomain[0];
      ymax = fixedDomain[1];
    } else {
      if (!isFinite(ymin)) {
        ymin = 0;
        ymax = 1;
      }
      if (ymin > 0) ymin = 0;
      if (ymax < 0) ymax = 0;
      if (ymax - ymin < 1e-9) {
        var pad0 = Math.max(0.25, Math.abs(ymax) * 0.2);
        ymin -= pad0;
        ymax += pad0;
      } else {
        var pad = (ymax - ymin) * 0.1;
        ymin -= pad;
        ymax += pad;
      }
    }

    var X = function (ep) {
      return L + ((ep - x0) / (x1 - x0)) * pw;
    };
    var Y = function (v) {
      return T + ph - ((v - ymin) / (ymax - ymin)) * ph;
    };

    ctx.textAlign = "right";
    for (var g = 0; g <= 3; g++) {
      var yv = ymin + ((ymax - ymin) * g) / 3;
      var yy = Y(yv);
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath();
      ctx.moveTo(L, yy);
      ctx.lineTo(L + pw, yy);
      ctx.stroke();
      ctx.fillStyle = "#6f6f6f";
      ctx.fillText(fmtAxis(yv), L - 6, yy + 3);
    }
    if (ymin < 0 && ymax > 0) {
      var yz = Y(0);
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.beginPath();
      ctx.moveTo(L, yz);
      ctx.lineTo(L + pw, yz);
      ctx.stroke();
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#6f6f6f";
    ctx.fillText("EP " + x0, L, h - 7);
    ctx.textAlign = "right";
    ctx.fillText("EP " + x1, L + pw, h - 7);

    series.forEach(function (s) {
      var path = [];
      for (var j = 0; j < pts.length; j++) {
        var v = pts[j][s.key];
        if (v === null || v === undefined || !isFinite(v)) continue;
        path.push([X(pts[j].ep), Y(v)]);
      }
      if (!path.length) return;
      if (s.area) {
        ctx.beginPath();
        ctx.moveTo(path[0][0], T + ph);
        for (var a = 0; a < path.length; a++) ctx.lineTo(path[a][0], path[a][1]);
        ctx.lineTo(path[path.length - 1][0], T + ph);
        ctx.closePath();
        ctx.fillStyle = mixHex("#141415", s.color, 0.22);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(path[0][0], path[0][1]);
      for (var b = 1; b < path.length; b++) ctx.lineTo(path[b][0], path[b][1]);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 1.5;
      ctx.globalAlpha = s.faint ? 0.4 : 1;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.globalAlpha = 1;
      var last = path[path.length - 1];
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(last[0], last[1], 2.4, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(L + 0.5, T + 0.5, pw, ph);
  }

  /* ------------------------------------------------------------------ map */

  function dungeonPaint(ctx, W, H, T, cell, opts) {
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var i = y * W + x;
        var px = x * T;
        var py = y * T;
        if (!cell.floor[i]) {
          ctx.fillStyle = cell.seen[i] ? "#232427" : "#0e0f11";
          ctx.fillRect(px, py, T, T);
          if (cell.seen[i]) {
            ctx.fillStyle = "rgba(255,255,255,0.05)";
            ctx.fillRect(px, py, T, 3);
            ctx.fillStyle = "rgba(0,0,0,0.28)";
            ctx.fillRect(px, py + T - 4, T, 4);
          }
          continue;
        }
        var base = "#0a0b0c";
        if (cell.seen[i]) base = "#22262a";
        if (opts.visited && cell.visited[i]) base = "#2c2b26";
        if (opts.mode === "coverage") {
          if (cell.visited[i]) base = "#57451f";
          else if (cell.seen[i]) base = "#24282b";
          else base = "#0a0b0c";
        } else if (opts.mode === "value" && cell.seen[i]) {
          base = opts.valueColor(i);
        } else if (opts.mode === "visits" && cell.seen[i]) {
          base = opts.visitColor(i);
        } else if (opts.mode === "policy" && cell.seen[i]) {
          base = "#191a1c";
        }
        ctx.fillStyle = base;
        ctx.fillRect(px, py, T, T);
        if (cell.seen[i] && cell.visited[i]) {
          ctx.fillStyle = "rgba(255,255,255,0.035)";
          ctx.fillRect(px + 5, py + 5, 4, 4);
        }
      }
    }
  }

  function drawFeature(ctx, d, i, x, y, T, env) {
    var f = d.feature[i];
    if (!f) return;
    var cx = x * T + T / 2;
    var cy = y * T + T / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (f === RL.FEATURE.exit) {
      ctx.fillStyle = "#b99253";
      ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
      ctx.fillStyle = "#0b0b0b";
      ctx.font = "800 26px ui-monospace, Menlo, monospace";
      ctx.fillText(">", cx, cy + 1);
    } else if (f === RL.FEATURE.potion && (!env || !env.taken[i])) {
      ctx.fillStyle = "#7fa58c";
      ctx.font = "800 25px ui-monospace, Menlo, monospace";
      ctx.fillText("+", cx, cy + 1);
    } else if (f === RL.FEATURE.relic && (!env || !env.taken[i])) {
      ctx.fillStyle = "#c9a35a";
      ctx.font = "800 25px ui-monospace, Menlo, monospace";
      ctx.fillText("*", cx, cy + 1);
    } else if (f === RL.FEATURE.acid) {
      if (env && env.taken[i]) {
        ctx.fillStyle = "#4a5040";
        ctx.font = "700 18px ui-monospace, Menlo, monospace";
        ctx.fillText("·", cx, cy);
      } else {
        ctx.fillStyle = "rgba(163,168,107,0.14)";
        ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
        ctx.fillStyle = "#a3a86b";
        ctx.font = "800 24px ui-monospace, Menlo, monospace";
        ctx.fillText("~", cx, cy + 1);
      }
    }
    ctx.textBaseline = "alphabetic";
  }

  function drawMap() {
    var canvas = $("map");
    if (!canvas || !S) return;
    var d = S.dungeon;
    var env = S.env;
    var agent = S.agent;
    var W = RL.W, H = RL.H, T = 40;
    var ctx = canvas.getContext("2d");
    var mode = S.overlay;
    var i, x, y;

    var vmin = 0, vmax = 0;
    if (mode === "value") {
      vmin = Infinity;
      vmax = -Infinity;
      for (i = 0; i < W * H; i++) {
        if (!d.floor[i] || !env.seen[i]) continue;
        var v = agent.mapValue(i);
        if (!isFinite(v)) continue;
        if (v < vmin) vmin = v;
        if (v > vmax) vmax = v;
      }
      if (!isFinite(vmin)) { vmin = 0; vmax = 1; }
    }
    var maxVisits = 1;
    if (mode === "visits") {
      for (i = 0; i < W * H; i++) if (env.visits[i] > maxVisits) maxVisits = env.visits[i];
    }

    var isProb = agent.valueLabel() === "π(a*|s)";
    var floorColor = function (idx) {
      if (isProb) return mixHex("#14161a", "#b9693f", vmax > 0 ? agent.mapValue(idx) / Math.max(vmax, 1e-6) : 0);
      var maxAbs = Math.max(Math.abs(vmin), Math.abs(vmax), 1e-6);
      var z = agent.mapValue(idx) / maxAbs;
      return z >= 0 ? mixHex("#15161a", "#b99253", z) : mixHex("#15161a", "#b4552d", -z);
    };
    var visitColor = function (idx) {
      var t = Math.log1p(env.visits[idx]) / Math.log1p(maxVisits);
      return mixHex("#141518", "#b99253", t * 0.85);
    };

    ctx.fillStyle = "#080a0b";
    ctx.fillRect(0, 0, W * T, H * T);

    dungeonPaint(ctx, W, H, T, { floor: d.floor, seen: env.seen, visited: env.visited }, {
      mode: mode,
      valueColor: floorColor,
      visitColor: visitColor,
    });

    /* trail */
    if (env.trail && env.trail.length > 1) {
      ctx.strokeStyle = "rgba(180,85,45,0.18)";
      ctx.lineWidth = 7;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (var t = 0; t < env.trail.length; t++) {
        var cell = env.trail[t];
        var tx = (cell % W) * T + T / 2;
        var ty = ((cell / W) | 0) * T + T / 2;
        if (t === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      }
      ctx.stroke();
    }

    /* features, only where seen */
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        if (!env.seen[i]) continue;
        drawFeature(ctx, d, i, x, y, T, env);
      }
    }

    /* entrance */
    var sx = d.start % W;
    var sy = (d.start / W) | 0;
    if (env.seen[d.start]) {
      ctx.fillStyle = "#6f8694";
      ctx.fillRect(sx * T + 4, sy * T + 4, 9, 9);
    }

    /* policy arrows */
    if (mode === "policy") {
      var uniform = S.algo === "td";
      for (y = 0; y < H; y++) {
        for (x = 0; x < W; x++) {
          i = y * W + x;
          if (!d.floor[i] || !env.seen[i]) continue;
          var cx = x * T + T / 2;
          var cy = y * T + T / 2;
          var p = agent.policy(i);
          var probs = [p[0], p[1], p[2], p[3]];
          var best = 0;
          for (var k = 1; k < 4; k++) if (probs[k] > probs[best]) best = k;
          var conf = probs[best];
          if (uniform || conf - Math.min(probs[0], probs[1], probs[2], probs[3]) < 1e-4) {
            ctx.fillStyle = "rgba(185,146,83,0.38)";
            ctx.beginPath();
            ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }
          var angle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][best];
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.fillStyle = "rgba(245,197,66," + (0.35 + conf * 0.45).toFixed(2) + ")";
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(-5, 5.5);
          ctx.lineTo(-5, -5.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }

    /* agent */
    var ax = (env.s % W) * T + T / 2;
    var ay = ((env.s / W) | 0) * T + T / 2;
    var pulse = (Math.sin(performance.now() / 210) + 1) / 2;
    ctx.strokeStyle = "rgba(255,51,51," + (0.45 - pulse * 0.25).toFixed(2) + ")";
    ctx.lineWidth = 2;
    var r = T * 0.42 + pulse * 6;
    ctx.strokeRect(ax - r, ay - r, r * 2, r * 2);
    ctx.fillStyle = "#b4552d";
    ctx.fillRect(ax - T * 0.28, ay - T * 0.28, T * 0.56, T * 0.56);
    ctx.strokeStyle = "#0b0b0b";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ax - T * 0.28, ay - T * 0.28, T * 0.56, T * 0.56);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(ax - 3, ay - 3, 6, 6);

    /* hud */
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(6,6,7,0.78)";
    ctx.fillRect(10, 10, 360, 38);
    ctx.fillStyle = "#b99253";
    ctx.font = "700 19px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText("DEPTH 01 · " + mode.toUpperCase(), 22, 36);
    ctx.textAlign = "right";
    ctx.fillStyle = "#e8d9b8";
    ctx.font = "700 17px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText("COVERAGE " + env.coveragePct().toFixed(1) + "%", 1300, 35);
    ctx.textAlign = "left";

    S.valueDomain = { min: vmin, max: vmax };
    updateMapLegend();
  }

  function drawPreview() {
    var canvas = $("preview-map");
    if (!canvas) return;
    var d = RL.generateDungeon(SEED);
    var W = RL.W, H = RL.H, T = 40;
    var ctx = canvas.getContext("2d");
    var allSeen = new Uint8Array(W * H);
    var allVisited = new Uint8Array(W * H);
    for (var i = 0; i < W * H; i++) {
      if (d.floor[i]) { allSeen[i] = 1; allVisited[i] = 1; }
    }
    ctx.fillStyle = "#080a0b";
    ctx.fillRect(0, 0, W * T, H * T);
    dungeonPaint(ctx, W, H, T, { floor: d.floor, seen: allSeen, visited: allVisited }, {
      mode: "preview",
      valueColor: function () { return "#24282b"; },
      visitColor: function () { return "#24282b"; },
    });

    /* shortest path as a dotted line */
    var path = [];
    var cur = d.exit;
    var guard = 0;
    while (cur !== d.start && guard++ < 2000) {
      path.push(cur);
      var cx = cur % W;
      var cy = (cur / W) | 0;
      var next = -1;
      for (var k = 0; k < 4; k++) {
        var nx = cx + RL.DX[k];
        var ny = cy + RL.DY[k];
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        var ni = ny * W + nx;
        if (d.floor[ni] && d.dist[ni] === d.dist[cur] - 1) { next = ni; break; }
      }
      if (next < 0) break;
      cur = next;
    }
    path.push(d.start);
    path.reverse();
    ctx.strokeStyle = "rgba(245,197,66,0.45)";
    ctx.setLineDash([6, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var p = 0; p < path.length; p++) {
      var px = (path[p] % W) * T + T / 2;
      var py = ((path[p] / W) | 0) * T + T / 2;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        drawFeature(ctx, d, y * W + x, x, y, T, null);
      }
    }

    var sx = d.start % W;
    var sy = (d.start / W) | 0;
    ctx.fillStyle = "#6f8694";
    ctx.fillRect(sx * T + 6, sy * T + 6, 12, 12);
    ctx.fillStyle = "#fff";
    ctx.font = "800 12px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S", sx * T + 12, sy * T + 13);

    ctx.fillStyle = "rgba(6,6,7,0.78)";
    ctx.fillRect(10, 10, 470, 38);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#b99253";
    ctx.font = "700 19px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText("FLOOR PLAN · " + d.rooms.length + " ROOMS", 22, 36);

    fillCounts(d);
  }

  function fillCounts(d) {
    var cols = 0, potions = 0, relics = 0, acid = 0;
    for (var i = 0; i < d.feature.length; i++) {
      if (d.feature[i] === RL.FEATURE.potion) potions++;
      if (d.feature[i] === RL.FEATURE.relic) relics++;
      if (d.feature[i] === RL.FEATURE.acid) acid++;
    }
    var map = {
      rooms: d.rooms.length,
      floor: d.floorCount,
      path: d.shortestPath,
      potions: potions,
      relics: relics,
      acid: acid,
    };
    Object.keys(map).forEach(function (k) {
      var nodes = document.querySelectorAll('[data-dungeon="' + k + '"]');
      for (var n = 0; n < nodes.length; n++) nodes[n].textContent = map[k];
    });
    var pathNodes = document.querySelectorAll('[data-dungeon-path]');
    for (var p = 0; p < pathNodes.length; p++) pathNodes[p].textContent = d.shortestPath + " tiles";
  }

  /* ------------------------------------------------------------- telemetry */

  function avgReturn() {
    if (!S || !S.recent.length) return 0;
    var sum = 0;
    for (var i = 0; i < S.recent.length; i++) sum += S.recent[i];
    return sum / S.recent.length;
  }

  function statDefs() {
    var cfg = S.cfg;
    return [
      ["episode", function () { return fmt(S.episode, 0); }],
      ["agent steps", function () { return S.totalSteps.toLocaleString(); }],
      ["coverage", function () { return fmt(S.env.coveragePct(), 1) + "%"; }, function () { return S.env.coveragePct(); }],
      ["avg return · 50", function () { return fmt(avgReturn(), 2); }],
      [cfg.stat5[0], cfg.stat5[1]],
      ["updates", function () { return fmt(S.agent.metrics().updates, 0); }],
    ];
  }

  function buildStats() {
    var host = $("stats");
    if (!host) return;
    var defs = statDefs();
    var html = "";
    for (var i = 0; i < defs.length; i++) {
      html +=
        '<div class="stat"><span class="stat__label">' + defs[i][0] + "</span>" +
        '<span class="stat__value" data-stat="' + i + '">—</span>' +
        (defs[i][2] ? '<div class="stat__bar"><i data-bar="' + i + '"></i></div>' : "") +
        "</div>";
    }
    host.innerHTML = html;
  }

  function updateStats() {
    if (!S) return;
    var defs = statDefs();
    var m = S.agent.metrics();
    for (var i = 0; i < defs.length; i++) {
      var el = document.querySelector('[data-stat="' + i + '"]');
      if (el) el.textContent = defs[i][1](m);
      var bar = document.querySelector('[data-bar="' + i + '"]');
      if (bar && defs[i][2]) bar.style.width = Math.max(0, Math.min(100, defs[i][2](m))) + "%";
    }
  }

  function buildSide() {
    var host = $("side");
    if (!host) return;
    var html = "";

    if (S.algo === "grpo") {
      html +=
        '<section class="panel-block">' +
        '<div class="panel__head"><span>last group</span><span class="mono" id="groupMeta">—</span></div>' +
        '<div class="group-bars" id="groupBars"><p class="empty">Collecting 8 episodes…</p></div>' +
        '<p class="panel-note">Each bar is one episode in the group. The advantage is its return minus the group mean, divided by the group spread.</p>' +
        "</section>";
    }
    if (S.algo === "pbt") {
      html +=
        '<section class="panel-block">' +
        '<div class="panel__head"><span>population</span><span class="mono" id="pbtMeta">gen 0</span></div>' +
        '<div class="table-wrap"><table class="pbt"><thead><tr><th>#</th><th>α</th><th>γ</th><th>ε</th><th>score</th></tr></thead><tbody id="pbtBody"></tbody></table></div>' +
        '<p class="panel-note">Every three episodes each member is scored. The bottom half copies a leader’s Q-table and hyperparameters, then mutates them.</p>' +
        "</section>";
    }

    html +=
      '<section class="panel-block">' +
      '<div class="panel__head"><span>state inspector</span><span class="mono" id="insCell">—</span></div>' +
      '<div class="ins-grid">' +
      '<div class="ins"><span>position · x,y</span><b id="insPos">—</b></div>' +
      '<div class="ins"><span id="insValueLabel">V(s)</span><b id="insV">—</b></div>' +
      '<div class="ins"><span>last reward</span><b id="insR">—</b></div>' +
      '<div class="ins"><span>episode</span><b id="insEp">—</b></div>' +
      "</div>" +
      '<div class="bars-head"><span id="barTitle">π(·|s)</span><span class="mono" id="barSub">—</span></div>' +
      '<div class="bars" id="bars"></div>' +
      '<div class="chosen"><span>taken action</span><b id="insAction">—</b></div>' +
      "</section>";

    html +=
      '<section class="panel-block">' +
      '<div class="panel__head"><span>readout</span><span class="mono" id="readoutSub">LIVE</span></div>' +
      '<dl class="readout" id="readout"></dl>' +
      "</section>";

    host.innerHTML = html;

    var bars = $("bars");
    var names = ["N", "E", "S", "W"];
    var wh = "";
    for (var k = 0; k < 4; k++) {
      wh +=
        '<div class="bar-row" data-a="' + k + '">' +
        '<span class="k">' + names[k] + "</span>" +
        '<div class="track"><i></i></div>' +
        '<span class="v">—</span></div>';
    }
    bars.innerHTML = wh;
  }

  function readoutRows() {
    var a = S.agent;
    var m = a.metrics();
    var algo = S.algo;
    if (algo === "td") {
      return [
        ["α · learning rate", fmt(a.alpha, 2)],
        ["γ · discount", fmt(a.gamma, 2)],
        ["behaviour", "uniform random"],
        ["TD updates", fmt(m.updates, 0)],
        ["mean |TD|", fmt(m.td, 4)],
        ["tiles with V ≠ 0", fmt(nonzero(a.V), 0)],
      ];
    }
    if (algo === "sarsa" || algo === "qlearning") {
      return [
        ["α · learning rate", fmt(a.alpha, 2)],
        ["γ · discount", fmt(a.gamma, 2)],
        ["ε · exploration", fmt(a.eps, 2)],
        ["target", algo === "sarsa" ? "Q(s′, a′), on-policy" : "max Q(s′, ·), off-policy"],
        ["TD updates", fmt(m.updates, 0)],
        ["tiles with Q ≠ 0.5", fmt(nonzeroShift(a.Q, 0.5), 0)],
      ];
    }
    if (algo === "actor-critic") {
      return [
        ["α policy", fmt(a.alphaP, 2)],
        ["α value", fmt(a.alphaV, 2)],
        ["γ · discount", fmt(a.gamma, 2)],
        ["entropy · H", fmt(m.entropy, 3)],
        ["TD updates", fmt(m.updates, 0)],
        ["entropy bonus", fmt(a.entropyCoef, 2)],
      ];
    }
    if (algo === "ppo") {
      return [
        ["clip ε", fmt(a.clip, 2)],
        ["GAE λ", fmt(a.lambda, 2)],
        ["epochs / batch", a.epochs + " / " + a.rollout],
        ["clip fraction", fmt(m.clip, 3)],
        ["approx KL", fmt(m.kl, 4)],
        ["value loss", fmt(m.valueLoss, 4)],
      ];
    }
    if (algo === "grpo") {
      return [
        ["group size", fmt(a.groupSize, 0)],
        ["β · reference KL", fmt(a.beta, 3)],
        ["epochs", fmt(a.epochs, 0)],
        ["last group μ", fmt(a.groupMean, 2)],
        ["last group σ", fmt(a.groupStd, 2)],
        ["approx KL", fmt(m.kl, 4)],
      ];
    }
    if (algo === "pbt") {
      return [
        ["population", a.P + " Q-learners"],
        ["episodes / member / gen", fmt(a.perMember, 0)],
        ["generation", fmt(a.gen, 0)],
        ["best score", fmt(m.best, 2)],
        ["population mean", fmt(m.mean, 2)],
        ["last exploit", a.lastStatus || "—"],
      ];
    }
    if (algo === "mcts") {
      return [
        ["simulations / move", fmt(a.sims, 0)],
        ["c · PUCT", fmt(a.cPuct, 2)],
        ["α value", fmt(a.alphaV, 2)],
        ["α prior", fmt(a.alphaP, 2)],
        ["ε · random moves", fmt(a.eps, 3)],
        ["γ · discount", fmt(a.gamma, 2)],
        ["root value", fmt(m.root, 2)],
      ];
    }
    return [];
  }

  function nonzero(arr) {
    var n = 0;
    for (var i = 0; i < arr.length; i++) if (Math.abs(arr[i]) > 1e-4) n++;
    return n;
  }
  function nonzeroShift(arr, base) {
    var n = 0;
    for (var i = 0; i < arr.length; i++) if (Math.abs(arr[i] - base) > 1e-4) n++;
    return n;
  }

  function updateSide() {
    if (!S) return;
    var a = S.agent;
    var env = S.env;
    var m = a.metrics();
    var s = env.s;
    var x = s % RL.W;
    var y = (s / RL.W) | 0;

    if ($("insCell")) $("insCell").textContent = "cell " + s;
    if ($("insPos")) $("insPos").textContent = x + "," + y;
    if ($("insValueLabel")) $("insValueLabel").textContent = a.valueLabel();
    if ($("insV")) $("insV").textContent = fmt(a.valueOf(s), 2);
    if ($("insR")) $("insR").textContent = fmt(S.lastR, 2);
    if ($("insEp")) $("insEp").textContent = S.episode;

    var av = a.actionValues ? a.actionValues(s) : null;
    var probs = a.policy(s);
    var p = [probs[0], probs[1], probs[2], probs[3]];
    var vals = av ? [av[0], av[1], av[2], av[3]] : p;
    var isQ = !!av;
    var mn = Math.min.apply(null, vals);
    var mx = Math.max.apply(null, vals);
    var rows = document.querySelectorAll(".bar-row");
    for (var k = 0; k < rows.length && k < 4; k++) {
      var row = rows[k];
      var fill = row.querySelector("i");
      var val = row.querySelector(".v");
      var width = isQ ? (mx > mn ? ((vals[k] - mn) / (mx - mn)) * 100 : 50) : vals[k] * 100;
      fill.style.width = Math.max(0, Math.min(100, width)) + "%";
      val.textContent = isQ ? fmt(vals[k], 2) : (vals[k] * 100).toFixed(0) + "%";
      row.classList.toggle("is-taken", k === S.lastAction);
    }
    if ($("barTitle")) $("barTitle").textContent = isQ ? "Q(s, ·)" : "π(· | s)";
    if ($("barSub")) {
      $("barSub").textContent = isQ
        ? "max " + fmt(mx, 2) + (S.algo === "pbt" ? " · member #" + m.member : "")
        : "H " + fmt(entropyOf(p), 2);
    }
    if ($("insAction")) {
      $("insAction").textContent =
        S.lastAction >= 0 ? RL.ACTION_NAME[S.lastAction] + " · " + ["north", "east", "south", "west"][S.lastAction] : "—";
    }

    var rowsHtml = "";
    var rr = readoutRows();
    for (var r = 0; r < rr.length; r++) {
      rowsHtml += "<div><dt>" + rr[r][0] + "</dt><dd>" + rr[r][1] + "</dd></div>";
    }
    if ($("readout")) $("readout").innerHTML = rowsHtml;
    if ($("readoutSub")) $("readoutSub").textContent = S.running ? "LIVE" : "PAUSED";

    if (S.algo === "grpo") drawGroup(a);
    if (S.algo === "pbt") drawPopulation(a);
  }

  function drawGroup(a) {
    var host = $("groupBars");
    if (!host) return;
    var group = a.lastGroup;
    if ($("groupMeta")) {
      $("groupMeta").textContent = "μ " + fmt(a.groupMean, 2) + " · σ " + fmt(a.groupStd, 2);
    }
    if (!group || !group.length) return;
    var mn = Infinity, mx = -Infinity;
    for (var i = 0; i < group.length; i++) {
      if (group[i].ret < mn) mn = group[i].ret;
      if (group[i].ret > mx) mx = group[i].ret;
    }
    var html = "";
    for (var g = 0; g < group.length; g++) {
      var row = group[g];
      var w = mx > mn ? 6 + ((row.ret - mn) / (mx - mn)) * 94 : 50;
      var adv = row.adv;
      html +=
        '<div class="group-row"><span class="idx">' + (g + 1) + "</span>" +
        '<div class="track"><i style="width:' + w.toFixed(1) + "%;background:" + (adv >= 0 ? "#b99253" : "#ff5c5c") + '"></i></div>' +
        '<span class="ret">' + fmt(row.ret, 1) + "</span>" +
        '<span class="adv ' + (adv >= 0 ? "pos" : "neg") + '">' + (adv >= 0 ? "+" : "") + fmt(adv, 2) + "σ</span></div>";
    }
    host.innerHTML = html;
  }

  function drawPopulation(a) {
    var body = $("pbtBody");
    if (!body) return;
    if ($("pbtMeta")) $("pbtMeta").textContent = "gen " + a.gen + " · leader #" + a.leader;
    var html = "";
    for (var i = 0; i < a.members.length; i++) {
      var m = a.members[i];
      var cls = (i === a.active ? "is-active " : "") + (i === a.leader ? "is-leader" : "");
      html +=
        '<tr class="' + cls + '"><td>' + i + "</td><td>" + fmt(m.alpha, 2) + "</td><td>" +
        fmt(m.gamma, 3) + "</td><td>" + fmt(m.eps, 2) + "</td><td>" + fmt(m.score, 1) + "</td></tr>";
    }
    body.innerHTML = html;
  }

  function updateMapLegend() {
    var host = $("mapLegend");
    if (!host || !S) return;
    var mode = S.overlay;
    var key = function (color, label) {
      return '<span class="key"><i style="background:' + color + '"></i>' + label + "</span>";
    };
    if (mode === "coverage") {
      host.innerHTML =
        key("#57451f", "visited") +
        key("#24282b", "seen") +
        key("#0a0b0c", "unexplored") +
        key("#b99253", "stairs") +
        key("#a3a86b", "acid") +
        key("#7fa58c", "potion") +
        key("#c9a35a", "relic") +
        '<span class="key"><i style="background:#6f8694"></i>entrance</span>';
    } else if (mode === "value") {
      var d = S.valueDomain || { min: 0, max: 1 };
      host.innerHTML =
        '<span class="key"><i class="ramp" style="background:linear-gradient(90deg,#b4552d,#15161a,#b99253)"></i>' +
        S.agent.valueLabel() + "</span>" +
        '<span class="key">min ' + fmt(d.min, 2) + "</span>" +
        '<span class="key">max ' + fmt(d.max, 2) + "</span>" +
        '<span class="key">one tile = one state</span>';
    } else if (mode === "policy") {
      host.innerHTML =
        (S.algo === "td"
          ? '<span class="key">fixed uniform policy · every action 25%</span>'
          : '<span class="key"><i style="background:#b99253"></i>greedy action</span>') +
        '<span class="key">arrow length ∝ confidence</span>' +
        '<span class="key">only seen tiles</span>';
    } else if (mode === "visits") {
      host.innerHTML =
        '<span class="key"><i class="ramp" style="background:linear-gradient(90deg,#141518,#b99253)"></i>visits · log scale</span>' +
        '<span class="key">darker = untouched</span>' +
        '<span class="key">resets never clear the tally</span>';
    }
  }

  /* --------------------------------------------------------------- charts */

  function chartSeries(kind) {
    if (kind === "return") {
      return [
        { key: "ret", label: "episode return", color: "#8f8466", width: 1, faint: true },
        { key: "avg", label: "mean of 50", color: S.cfg.color, width: 2 },
      ];
    }
    if (kind === "coverage") {
      return [{ key: "cov", label: "floor explored", color: "#7fa58c", width: 2, area: true }];
    }
    return S.cfg.metric;
  }

  function drawCharts() {
    if (!S) return;
    var canvasReturn = document.querySelector('[data-chart="return"]');
    var canvasCoverage = document.querySelector('[data-chart="coverage"]');
    var canvasMetric = document.querySelector('[data-chart="metric"]');
    drawChart(canvasReturn, chartSeries("return"), S.history, null);
    drawChart(canvasCoverage, chartSeries("coverage"), S.history, [0, 100]);
    drawChart(canvasMetric, chartSeries("metric"), S.history, S.cfg.domain);
  }

  function fillLegends() {
    var nodes = document.querySelectorAll("[data-legend]");
    for (var i = 0; i < nodes.length; i++) {
      var kind = nodes[i].getAttribute("data-legend");
      var series = chartSeries(kind);
      var html = "";
      for (var s = 0; s < series.length; s++) {
        html += '<span class="key"><i style="background:' + series[s].color + '"></i>' + series[s].label + "</span>";
      }
      nodes[i].innerHTML = html;
    }
  }

  /* ------------------------------------------------------------------ run */

  function resetRun(initial) {
    var dungeon = S.dungeon;
    S.env = new RL.Env(dungeon, SEED, { randomSpawn: true, spawnRate: 0.6 });
    S.agent = RL.create(S.algo, RUN_SEED);
    if (S.agent.attach) S.agent.attach(S.env);
    S.episode = 0;
    S.totalSteps = 0;
    S.recent = [];
    S.history = [];
    S.lastAction = -1;
    S.lastR = 0;
    S.running = true;
    if (initial) {
      S.overlay = "coverage";
      S.speed = S.algo === "mcts" ? 16 : 64;
    }
    var btn = $("runBtn");
    if (btn) btn.textContent = "❚❚ PAUSE";
    var dot = $("liveDot");
    if (dot) dot.classList.add("on");
    updateRunMeta();
  }

  function updateRunMeta() {
    var el = $("runMeta");
    if (!el) return;
    el.innerHTML = S.running
      ? "<b>RUNNING</b> · " + S.speed + " STEPS / FRAME"
      : "<b>PAUSED</b> · " + S.speed + " STEPS / FRAME";
  }

  function step() {
    if (!S.running) return;
    if (S.env.done) {
      finishEpisode();
      return;
    }
    var s = S.env.s;
    var a = S.agent.act(s);
    var out = S.env.step(a);
    S.agent.learn(s, a, out.r, out.s, out.done);
    S.lastAction = a;
    S.lastR = out.r;
    S.totalSteps++;
    if (out.done) finishEpisode();
  }

  function finishEpisode() {
    var ret = S.env.episodeReturn;
    S.agent.endEpisode(ret);
    S.episode++;
    S.recent.push(ret);
    if (S.recent.length > 50) S.recent.shift();
    var m = S.agent.metrics();
    S.history.push({
      ep: S.episode,
      ret: ret,
      avg: avgReturn(),
      cov: S.env.coveragePct(),
      td: m.td || 0,
      entropy: m.entropy || 0,
      epsilon: m.epsilon || 0,
      clip: m.clip || 0,
      kl: m.kl || 0,
      spread: m.spread || 0,
      best: m.best || 0,
      mean: m.mean || 0,
    });
    if (S.history.length > 2400) S.history.shift();
    S.env.reset();
  }

  function renderAll() {
    if (!S) return;
    drawMap();
    updateStats();
    updateSide();
  }

  function loop() {
    var ts = performance.now();
    if (S.running) {
      for (var i = 0; i < S.speed; i++) {
        step();
        if (!S.running) break;
      }
    }
    if (ts - lastDraw > 80) {
      renderAll();
      lastDraw = ts;
    }
    if (ts - lastChart > 420) {
      drawCharts();
      lastChart = ts;
    }
    setTimeout(loop, document.hidden ? 120 : 33);
  }

  function bindControls() {
    var run = $("runBtn");
    if (run) {
      run.addEventListener("click", function () {
        S.running = !S.running;
        run.textContent = S.running ? "❚❚ PAUSE" : "▶ RUN";
        var dot = $("liveDot");
        if (dot) dot.classList.toggle("on", S.running);
        updateRunMeta();
      });
    }
    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function () {
        resetRun(false);
        drawCharts();
        renderAll();
      });
    }
    var speed = $("speed");
    if (speed) {
      speed.value = String(S.speed);
      speed.addEventListener("change", function () {
        S.speed = parseInt(speed.value, 10) || 64;
        updateRunMeta();
      });
    }
    var tabs = $("overlayTabs");
    if (tabs) {
      tabs.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-overlay]");
        if (!btn) return;
        S.overlay = btn.getAttribute("data-overlay");
        var all = tabs.querySelectorAll("button");
        for (var i = 0; i < all.length; i++) all[i].classList.toggle("is-active", all[i] === btn);
        drawMap();
      });
    }
    window.addEventListener("resize", function () {
      drawCharts();
    });
  }

  function initLab(algo) {
    if (!CFG[algo]) return;
    S = { algo: algo, cfg: CFG[algo], dungeon: RL.generateDungeon(SEED) };
    document.documentElement.style.setProperty("--accent", S.cfg.color);
    resetRun(true);
    buildStats();
    buildSide();
    bindControls();
    fillLegends();
    updateRunMeta();
    updateMapLegend();
    drawCharts();
    setTimeout(loop, 0);
  }

  function initHome() {
    drawPreview();
  }

  if (document.body.getAttribute("data-algo")) {
    initLab(document.body.getAttribute("data-algo"));
  } else {
    initHome();
  }
})();
