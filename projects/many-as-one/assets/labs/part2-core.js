/* Laboratories 5–8 · private information, combinatorics, signals, knowledge.
   Kept in one module because they share a vocabulary; each registers itself. */

/* Laboratory 5 · The Two-Number Puzzle */
ManyAsOne.register("numbers", (api) => {
  const { ui, paint, onResize, fmt, rng } = api;
  const rand = rng(19);
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
    "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function word(n) {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 ? "-" + ones[n % 10] : "");
  }
  const policies = ["silent", "broadcast", "asks only", "asks, then answers"];
  let partner = 1;
  let a = 0, b = 0, messages = [], sent = false, knownB = null, submitted = false;
  let result = null, spent = 0, round = 0, wins = 0, tokenHistory = [];

  function newRound(keepScore = true) {
    a = 1 + Math.floor(rand() * 99);
    b = 1 + Math.floor(rand() * 99);
    messages = []; sent = false; knownB = null; submitted = false; result = null; spent = 0;
    if (!keepScore) { round = 0; wins = 0; tokenHistory = []; }
    if (partner === 1) {
      messages.push({ from: "Bob", text: "My private number is " + word(b) + ".", hasB: true, read: false });
      spent++;
    }
    if (partner >= 2) {
      messages.push({ from: "Bob", text: "What is your private number?", hasB: false, read: false });
      spent++;
    }
    draw(); readout();
  }
  function send() {
    if (submitted || sent) return;
    messages.push({ from: "You", text: "My private number is " + word(a) + ".", hasB: false, read: true });
    sent = true; spent++;
    if (partner === 3) {
      messages.push({ from: "Bob", text: "Mine is " + word(b) + ".", hasB: true, read: false });
      spent++;
    }
    draw(); readout();
  }
  function read() {
    if (submitted) return;
    let found = false;
    messages.forEach((m) => { m.read = true; if (m.hasB) found = true; });
    if (found) knownB = b;
    spent++;
    draw(); readout();
  }
  function submit() {
    if (submitted) return;
    const guess = knownB != null ? knownB : 1 + Math.floor(rand() * 99);
    result = guess === b;
    submitted = true; round++;
    if (result) wins++;
    tokenHistory.push(spent);
    draw(); readout();
  }
  function wrap(ctx, text, x, y, maxW, lh) {
    const words = text.split(" ");
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y); y += lh; line = w;
      } else line = test;
    }
    if (line) { ctx.fillText(line, x, y); y += lh; }
    return y;
  }
  function draw() {
    paint((ctx, w, h) => {
      ctx.textBaseline = "top";
      const pad = 14;
      const colW = (w - pad * 3) / 3;
      const top = 34, cardH = 96;
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.fillText("ALICE (YOU)", pad, 10);
      ctx.fillText("BOB", pad * 2 + colW, 10);
      ctx.fillText("SHARED MESSAGE BOARD", pad * 3 + colW * 2, 10);

      ctx.fillStyle = "rgba(109,135,198,.14)";
      ctx.fillRect(pad, top, colW, cardH);
      ctx.strokeStyle = "rgba(109,135,198,.45)"; ctx.strokeRect(pad, top, colW, cardH);
      ctx.fillStyle = "rgba(245,239,226,.55)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("private number", pad + 10, top + 10);
      ctx.fillStyle = "#f5efe2";
      ctx.font = "17px Georgia, serif";
      ctx.fillText(word(a), pad + 10, top + 30);
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("tokens " + spent, pad + 10, top + cardH - 20);

      const bx = pad * 2 + colW;
      ctx.fillStyle = "rgba(224,112,90,.10)";
      ctx.fillRect(bx, top, colW, cardH);
      ctx.strokeStyle = "rgba(224,112,90,.38)"; ctx.strokeRect(bx, top, colW, cardH);
      ctx.fillStyle = "rgba(245,239,226,.55)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("private number", bx + 10, top + 10);
      ctx.fillStyle = submitted ? "#e0705a" : "#d8b25c";
      ctx.font = "17px Georgia, serif";
      ctx.fillText(submitted ? word(b) : "sealed", bx + 10, top + 30);
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText(policies[partner], bx + 10, top + cardH - 20);

      const mx = pad * 3 + colW * 2;
      ctx.fillStyle = "rgba(245,239,226,.035)";
      ctx.fillRect(mx, top, colW, cardH + 54);
      ctx.strokeStyle = "rgba(245,239,226,.12)"; ctx.strokeRect(mx, top, colW, cardH + 54);
      ctx.font = "9px ui-monospace, Menlo, monospace";
      let y = top + 10;
      if (!messages.length) {
        ctx.fillStyle = "rgba(245,239,226,.28)";
        ctx.fillText("no messages yet", mx + 10, y);
      } else {
        messages.slice(-4).forEach((m) => {
          ctx.fillStyle = m.read ? "rgba(99,179,164,.9)" : "rgba(216,178,92,.9)";
          ctx.font = "8px ui-monospace, Menlo, monospace";
          ctx.fillText((m.read ? "READ · " : "SEALED · ") + m.from.toUpperCase(), mx + 10, y);
          y += 12;
          ctx.fillStyle = m.read ? "rgba(245,239,226,.75)" : "rgba(245,239,226,.32)";
          ctx.font = "10px Georgia, serif";
          y = wrap(ctx, m.read ? m.text : "— unread —", mx + 10, y, colW - 20, 12);
          y += 6;
        });
      }

      const sy = top + cardH + 74;
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.fillText("YOUR KNOWLEDGE OF BOB'S NUMBER", pad, sy);
      ctx.fillStyle = knownB != null ? "#63b3a4" : "rgba(224,112,90,.9)";
      ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.fillText(knownB != null ? word(knownB) : "unknown — submit will guess", pad, sy + 14);
      if (submitted) {
        ctx.fillStyle = result ? "#8fbf7f" : "#e0705a";
        ctx.font = "13px Georgia, serif";
        ctx.textAlign = "right";
        ctx.fillText(result ? "correct · team succeeds" : "wrong · team fails", w - pad, sy + 14);
        ctx.textAlign = "left";
      }
      ctx.fillStyle = "rgba(245,239,226,.28)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("round " + (round + (submitted ? 0 : 1)) + " · one broadcast costs 1 token; one read costs 1", pad, h - 18);
    });
  }
  function readout() {
    const avg = tokenHistory.length ? tokenHistory.reduce((s, x) => s + x, 0) / tokenHistory.length : 0;
    ui.set({
      title: "round ledger",
      rows: [
        ["partner policy", policies[partner]],
        ["rounds played", round],
        ["correct", wins + " / " + round],
        ["tokens this round", spent],
        ["mean tokens per round", tokenHistory.length ? fmt(avg, 2) : "—"],
        ["your number", word(a)],
        ["known of Bob", knownB != null ? word(knownB) : "nothing"],
      ],
      big: submitted ? (result ? "SOLVED" : "FAILED") : "IN PLAY",
      note: submitted ? (result ? "The list was exact. Read the protocol, not the luck." : "The list missed Bob's number. A guess is not a message.") : "Send or read, then submit. Every action on the board costs a token.",
    });
  }
  ui.chips(policies, { value: partner, onChange: (i) => { partner = i; newRound(false); } });
  ui.buttons([
    { label: "send my number", onClick: send },
    { label: "read messages", onClick: read, ghost: true },
  ]);
  ui.buttons([
    { label: "submit list", onClick: submit },
    { label: "next round", onClick: () => newRound(true), ghost: true },
  ]);
  ui.buttons([{ label: "reset score", onClick: () => newRound(false), ghost: true }]);
  onResize(() => { draw(); readout(); });
  newRound(false);
});

/* Laboratory 6 · The Wall */
ManyAsOne.register("wall", (api) => {
  const { ui, paint, onResize } = api;
  let N = 8, actions = 4, shared = true;

  function factorial(n) {
    let x = 1;
    for (let i = 2; i <= n; i++) x *= i;
    return x;
  }
  const counts = () => ({
    joint: Math.pow(actions, N),
    inbox: Math.pow(2, N - 1),
    deliveries: N * (N - 1),
    orders: factorial(N),
  });
  function draw() {
    const c = counts();
    paint((ctx, w, h) => {
      const names = ["joint actions |A|^N", "inbox states 2^(N−1)", "message deliveries N(N−1)", "agent orders N!"];
      const vals = [c.joint, c.inbox, c.deliveries, c.orders];
      const logs = vals.map((v) => Math.log10(Math.max(1, v)));
      const maxLog = Math.max(4, Math.ceil(Math.max(...logs)));
      const ch = api.chart(ctx, w, h, {
        pad: { l: 58, r: 20, t: 36, b: 52 },
        xDomain: [0, 4], yDomain: [0, maxLog],
        xLabel: "quantity", yLabel: "log₁₀ count", xTicks: 4, yTicks: 4,
      });
      ch.axes();
      const colors = ["#6d87c6", "#63b3a4", "#d8b25c", "#e0705a"];
      const step = (w - ch.pad.l - ch.pad.r) / 4;
      const bw = Math.min(70, step * 0.52);
      vals.forEach((v, i) => {
        const x = ch.pad.l + step * i + step / 2 - bw / 2;
        const y0 = ch.sy(0), y1 = ch.sy(logs[i]);
        ctx.fillStyle = colors[i];
        ctx.fillRect(x, y1, bw, Math.abs(y0 - y1));
        ctx.fillStyle = "rgba(245,239,226,.82)";
        ctx.font = "10px ui-monospace, Menlo, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText(v > 1e7 ? v.toExponential(1) : Math.round(v).toLocaleString(), x + bw / 2, y1 - 5);
        ctx.fillStyle = "rgba(245,239,226,.46)";
        ctx.font = "8.5px ui-monospace, Menlo, monospace";
        ctx.textBaseline = "top";
        const label = names[i].replace("N", N).replace("|A|", actions);
        label.split(" ").forEach((word, j) => ctx.fillText(word, x + bw / 2, h - ch.pad.b + 10 + j * 11));
      });
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(245,239,226,.55)";
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.fillText("a table for this team would need " + (shared ? "one shared policy" : N + " separate policies"), 16, 12);
      ch.note("at N = 16, the inbox alone has " + Math.pow(2, 15).toLocaleString() + " states", 16, 28,
        { color: "rgba(216,178,92,.75)" });
    });
  }
  function readout() {
    const c = counts();
    ui.set({
      title: "the arithmetic",
      rows: [
        ["agents N", N],
        ["actions per agent", actions],
        ["joint actions", c.joint > 1e9 ? c.joint.toExponential(2) : Math.round(c.joint).toLocaleString()],
        ["inbox states", c.inbox.toLocaleString()],
        ["broadcast deliveries", c.deliveries],
        ["possible agent orders", c.orders > 1e9 ? c.orders.toExponential(2) : Math.round(c.orders).toLocaleString()],
        ["parameters, shared", shared ? "1 × policy" : N + " × policy"],
      ],
      note: shared ? "One policy, many histories. The table is not smaller; it does not exist." : "Separate policies multiply the parameters, not the intelligence. The wall remains.",
    });
  }
  ui.range({ label: "agents N", min: 2, max: 16, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; draw(); readout(); } });
  ui.range({ label: "actions per agent |A|", min: 2, max: 8, step: 1, value: actions,
    format: (x) => x.toFixed(0), onInput: (x) => { actions = x; draw(); readout(); } });
  ui.toggle({ label: "one shared policy (parameter sharing)", value: shared,
    onChange: (v) => { shared = v; draw(); readout(); } });
  onResize(() => { draw(); readout(); });
});

/* Laboratory 7 · The Signal Game */
ManyAsOne.register("signal", (api) => {
  const { ui, paint, onResize, pct, rng } = api;
  const M = 3;
  const meanings = ["door A", "door B", "door C"];
  const signals = ["ka", "mo", "ri"];
  const rand = rng(23);
  let noise = 0.05, lr = 0.08, trials = 0, successes = 0, curve = [];
  let S, R, prior = false, window = [];

  function init() {
    S = Array.from({ length: M }, () => Array(M).fill(1));
    R = Array.from({ length: M }, () => Array(M).fill(1));
    if (prior) for (let i = 0; i < M; i++) { S[i][i] += 3; R[i][i] += 3; }
    trials = 0; successes = 0; curve = [[0, 0]]; window = [];
  }
  init();
  function sample(row) {
    const s = row.reduce((a, b) => a + b, 0);
    let x = rand() * s;
    for (let i = 0; i < row.length; i++) { x -= row[i]; if (x <= 0) return i; }
    return row.length - 1;
  }
  function trial() {
    const m = Math.floor(rand() * M);
    const s = sample(S[m]);
    let received = s;
    if (rand() < noise) received = (s + 1 + Math.floor(rand() * (M - 1))) % M;
    const a = sample(R[received]);
    const ok = a === m;
    S[m][s] += lr * (ok ? 1 : 0);
    R[received][a] += lr * (ok ? 1 : 0);
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
      S[i][j] *= 0.9992; R[i][j] *= 0.9992;
    }
    trials++;
    if (ok) successes++;
    window.push(ok ? 1 : 0);
    if (window.length > 120) window.shift();
    if (trials % 20 === 0) {
      curve.push([trials, window.reduce((a, b) => a + b, 0) / window.length]);
      if (curve.length > 500) curve.shift();
    }
  }
  function drawMatrix(ctx, x, y, size, mat, title, color) {
    ctx.save();
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.fillStyle = "rgba(245,239,226,.45)";
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(title, x, y);
    const top = y + 16, cell = size / M;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = 0; i < M; i++) {
      const row = mat[i];
      const total = row.reduce((a, b) => a + b, 0) || 1;
      for (let j = 0; j < M; j++) {
        const v = row[j] / total;
        ctx.fillStyle = color.replace("ALPHA", (0.06 + 0.55 * v).toFixed(3));
        ctx.fillRect(x + j * cell, top + i * cell, cell - 2, cell - 2);
        ctx.strokeStyle = "rgba(245,239,226,.12)";
        ctx.strokeRect(x + j * cell, top + i * cell, cell - 2, cell - 2);
        ctx.fillStyle = v > 0.45 ? "#0e1622" : "rgba(245,239,226,.65)";
        ctx.font = "10px ui-monospace, Menlo, monospace";
        ctx.fillText(v.toFixed(1), x + j * cell + (cell - 2) / 2, top + i * cell + (cell - 2) / 2);
      }
    }
    ctx.fillStyle = "rgba(245,239,226,.38)";
    ctx.font = "8px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let j = 0; j < M; j++) ctx.fillText(signals[j], x + j * cell + (cell - 2) / 2, top + size + 3);
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let i = 0; i < M; i++) ctx.fillText(meanings[i].replace("door ", ""), x - 4, top + i * cell + (cell - 2) / 2);
    ctx.restore();
  }
  function draw() {
    paint((ctx, w, h) => {
      const mw = Math.min(176, w * 0.23);
      drawMatrix(ctx, 54, 18, mw, S, "SENDER  P(signal | meaning)", "rgba(109,135,198,ALPHA)");
      const x0 = 54 + mw + 76;
      drawMatrix(ctx, x0, 18, mw, R, "RECEIVER  P(meaning | signal)", "rgba(99,179,164,ALPHA)");
      const cw = w - (x0 + mw) - 30;
      if (cw > 160) {
        const c = api.chart(ctx, w, h, {
          pad: { l: x0 + mw + 52, r: 18, t: 34, b: 38 },
          xDomain: [0, Math.max(200, trials)], yDomain: [0, 1],
          xLabel: "trials", yLabel: "recent success", xTicks: 4, yTicks: 4,
        });
        c.axes();
        c.line(curve.map(([x, y]) => [x, y]), { color: "#d8b25c", width: 2 });
        c.dots([[curve[curve.length - 1][0], curve[curve.length - 1][1]]], { color: "#e0705a", size: 3, ring: true });
        c.note("success", x0 + mw + 58, 16);
      }
      ctx.fillStyle = "rgba(245,239,226,.32)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText("noise " + noise.toFixed(2) + " · lr " + lr.toFixed(2) + " · " + trials + " trials", 16, h - 12);
    });
  }
  function readout() {
    let diag = 0;
    for (let i = 0; i < M; i++) {
      const row = S[i], total = row.reduce((a, b) => a + b, 0) || 1;
      diag += row[i] / total / M;
    }
    const recent = curve.length ? curve[curve.length - 1][1] : 0;
    ui.set({
      title: "code health",
      rows: [
        ["trials", trials],
        ["all-time success", pct(successes / Math.max(1, trials), 1)],
        ["recent success", pct(recent, 1)],
        ["diagonal share (sender)", pct(diag, 0)],
        ["noise", noise.toFixed(2)],
        ["chance", pct(1 / M, 0)],
      ],
      big: diag > 0.75 ? "A CODE" : diag > 0.45 ? "A DIALECT" : "NO CODE",
      note: diag > 0.75 ? "The pair has settled on one signal per meaning." : "The pair is still negotiating, or the channel is too noisy to settle.",
    });
  }
  ui.range({ label: "channel noise", min: 0, max: 0.6, step: 0.01, value: noise,
    format: (x) => x.toFixed(2), onInput: (x) => { noise = x; draw(); readout(); } });
  ui.range({ label: "learning rate", min: 0.01, max: 0.4, step: 0.01, value: lr,
    format: (x) => x.toFixed(2), onInput: (x) => { lr = x; draw(); readout(); } });
  ui.toggle({ label: "start with a shared prior (diagonal)", value: prior,
    onChange: (v) => { prior = v; init(); draw(); readout(); } });
  ui.buttons([
    { label: "train 200", onClick: () => { for (let i = 0; i < 200; i++) trial(); draw(); readout(); } },
    { label: "train 2000", onClick: () => { for (let i = 0; i < 2000; i++) trial(); draw(); readout(); }, ghost: true },
    { label: "reset", onClick: () => { init(); draw(); readout(); }, ghost: true },
  ]);
  onResize(() => { draw(); readout(); });
});

/* Laboratory 8 · The Island */
ManyAsOne.register("blueeyes", (api) => {
  const { ui, paint, onResize } = api;
  let N = 6, k = 2, announce = true, night = 0, left = [];

  function reset() { night = 0; left = Array(N).fill(false); draw(); readout(); }
  function step() {
    night++;
    if (announce && k > 0 && night >= k) for (let i = 0; i < N; i++) if (i < k) left[i] = true;
    draw(); readout();
  }
  function draw() {
    paint((ctx, w, h) => {
      for (let i = 0; i < 26; i++) {
        const x = ((i * 137) % 1000) / 1000 * w;
        const y = ((i * 83) % 400) / 400 * (h * 0.55);
        ctx.fillStyle = "rgba(245,239,226,.18)";
        ctx.fillRect(x, y, 1.4, 1.4);
      }
      const gap = Math.min(80, (w - 40) / N);
      const startX = (w - gap * (N - 1)) / 2;
      const baseY = h * 0.62;
      ctx.textAlign = "center";
      for (let i = 0; i < N; i++) {
        const x = startX + i * gap;
        const isBlue = i < k;
        const gone = left[i];
        ctx.globalAlpha = gone ? 0.22 : 1;
        ctx.fillStyle = isBlue ? "#6d87c6" : "rgba(245,239,226,.32)";
        ctx.beginPath();
        ctx.moveTo(x - 13, baseY + 34);
        ctx.quadraticCurveTo(x - 14, baseY + 8, x, baseY + 8);
        ctx.quadraticCurveTo(x + 14, baseY + 8, x + 13, baseY + 34);
        ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(x, baseY - 4, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0e1622";
        ctx.beginPath(); ctx.arc(x - 3.6, baseY - 6, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 3.6, baseY - 6, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = gone ? "rgba(245,239,226,.25)" : "rgba(245,239,226,.55)";
        ctx.font = "9px ui-monospace, Menlo, monospace";
        ctx.fillText("" + (i + 1), x, baseY + 48);
        if (isBlue) {
          ctx.fillStyle = "#d8b25c";
          ctx.font = "8px ui-monospace, Menlo, monospace";
          ctx.fillText("blue", x, baseY + 61);
        }
      }
      if (announce) {
        const bw = Math.min(360, w - 40), bx = (w - bw) / 2, by = 16;
        ctx.fillStyle = "rgba(99,179,164,.12)";
        ctx.strokeStyle = "rgba(99,179,164,.5)";
        ctx.fillRect(bx, by, bw, 44); ctx.strokeRect(bx, by, bw, 44);
        ctx.fillStyle = "#63b3a4";
        ctx.font = "italic 12px Georgia, serif";
        ctx.fillText("“I can see at least one person with blue eyes.”", w / 2, by + 19);
        ctx.fillStyle = "rgba(245,239,226,.38)";
        ctx.font = "8.5px ui-monospace, Menlo, monospace";
        ctx.fillText("PUBLIC ANNOUNCEMENT · HEARD BY EVERYONE", w / 2, by + 34);
      } else {
        ctx.fillStyle = "rgba(224,112,90,.55)";
        ctx.font = "10px ui-monospace, Menlo, monospace";
        ctx.fillText("no public announcement", w / 2, 24);
      }
      ctx.fillStyle = "rgba(245,239,226,.4)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("NIGHT " + night, w / 2, h - 26);
      const marks = Math.min(12, night);
      for (let i = 0; i < marks; i++) {
        ctx.fillStyle = i === night - 1 ? "#e0705a" : "rgba(245,239,226,.25)";
        ctx.beginPath();
        ctx.arc(w / 2 - (marks - 1) * 7 + i * 14, h - 12, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  function readout() {
    const blueLeft = left.filter((v, i) => v && i < k).length;
    const dep = announce && k > 0 ? k : null;
    ui.set({
      title: "island ledger",
      rows: [
        ["islanders", N],
        ["blue-eyed", k],
        ["announcement", announce ? "public" : "none"],
        ["night", night],
        ["blue-eyed still present", k - blueLeft],
        ["departures", blueLeft],
        ["induction predicts", dep ? "night " + dep : "never"],
      ],
      big: blueLeft === k && k > 0 && night >= k ? "THEY LEAVE" : night === 0 ? "NIGHT ZERO" : "WAITING",
      note: k === 0 ? "No one is blue-eyed; the announcement is false, and no induction starts." :
        !announce ? "Everyone can see blue eyes, but no one knows that everyone knows. The base case is missing." :
        "Each blue-eyed islander sees " + (k - 1) + " others and waits for night " + (k - 1) + ". No departure then proves there are " + k + ".",
    });
  }
  ui.range({ label: "islanders N", min: 2, max: 12, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; k = Math.min(k, N); reset(); } });
  ui.range({ label: "blue-eyed k", min: 0, max: 12, step: 1, value: k,
    format: (x) => x.toFixed(0), onInput: (x) => { k = Math.min(x, N); reset(); } });
  ui.toggle({ label: "the outsider speaks publicly", value: announce,
    onChange: (v) => { announce = v; reset(); } });
  ui.buttons([{ label: "next night", onClick: step }, { label: "reset", ghost: true, onClick: reset }]);
  onResize(() => { draw(); readout(); });
  reset();
});
