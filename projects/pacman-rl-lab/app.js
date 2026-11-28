/* PAC-MAN RL LAB — static telemetry client.
   No framework and no build step. Data contract: runs/index.json plus each
   run's manifest, maze, metrics.jsonl, episodes.jsonl, live.json,
   snapshot_latest.json and replay_latest.json. */
(function () {
  "use strict";

  const RUNS_ROOT = location.pathname.includes("/web/") ? "../runs" : "./runs";
  const $ = (id) => document.getElementById(id);
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const COLORS = {
    yellow: "#ffdd57", cyan: "#5ce1e6", pink: "#ff5c8a", violet: "#9788ff",
    green: "#7bf1a8", blue: "#4f8cff", muted: "#657390", red: "#ff5470",
  };

  const ALGO_META = {
    tabular_q: {
      label: "TABULAR Q", stage: 1, family: "value / tabular",
      desc: "A bounded discrete feature key and an online Q-learning update. This is the control experiment: what can be learned without function approximation, and where does the table stop generalising?",
      mech: [["UPDATE", "online TD(0)"], ["TARGET", "max Q(s′, ·)"], ["EXPLORATION", "ε-greedy"], ["CREDIT", "eligibility view"]],
    },
    tabular_expected_sarsa: {
      label: "EXPECTED SARSA", stage: 1, family: "value / tabular",
      desc: "Expected SARSA replaces the max with the expectation under the current ε-greedy policy. It is a lower-variance tabular target and a useful on-policy contrast to Q-learning.",
      mech: [["UPDATE", "expected TD"], ["TARGET", "Σπ(a|s′)Q"], ["EXPLORATION", "ε-greedy"], ["CREDIT", "online TD"]],
    },
    dqn: {
      label: "DQN", stage: 2, family: "value / deep",
      desc: "A convolutional semantic-grid encoder with replay, a target network and ε-greedy exploration. Double Q is enabled by default; the run targets stable bootstrapping on a CPU budget.",
      mech: [["UPDATE", "Double DQN"], ["REPLAY", "uniform"], ["TARGET", "hard sync"], ["EXPLORATION", "ε-greedy"]],
    },
    double_dqn: {
      label: "DOUBLE DQN", stage: 2, family: "value / deep",
      desc: "The online network selects the next action and the target network evaluates it, reducing maximisation bias in sparse-reward corridors.",
      mech: [["UPDATE", "Double DQN"], ["REPLAY", "uniform"], ["TARGET", "hard sync"], ["EXPLORATION", "ε-greedy"]],
    },
    dueling_dqn: {
      label: "DUELING DQN", stage: 3, family: "value / deep",
      desc: "A dueling value/advantage decomposition lets the agent learn the value of a corridor before it knows which action is best there—useful in maze states where most actions share the same outcome.",
      mech: [["UPDATE", "Double DQN"], ["HEAD", "dueling V + A"], ["REPLAY", "uniform"], ["TARGET", "hard sync"]],
    },
    rainbow: {
      label: "RAINBOW", stage: 4, family: "value / distributional",
      desc: "Double Q, dueling, n-step returns, prioritized replay, C51 distributional values and noisy exploration are assembled in one agent. The dashboard exposes the expected Q from the categorical distribution.",
      mech: [["VALUE", "C51 · 51 atoms"], ["REPLAY", "prioritized"], ["RETURNS", "3-step"], ["EXPLORATION", "noisy + ε"]],
    },
    bbf: {
      label: "BBF", stage: 5, family: "frontier / sample-efficient",
      desc: "A CPU-scale BBF configuration: Rainbow ingredients plus a self-predictive representation auxiliary objective and periodic head reinitialisation. It is an explicit, ablated implementation, not a claim of paper-scale benchmark parity.",
      mech: [["BASE", "Rainbow"], ["AUX", "SPR contrastive"], ["PLASTICITY", "periodic reset"], ["BUDGET", "CPU"]],
    },
    ppo: {
      label: "PPO", stage: 4, family: "policy gradient",
      desc: "A clipped actor-critic with GAE, 8 synchronous environments and an entropy bonus. PPO learns a stochastic policy and a critic; there is deliberately no fabricated Q head for this run.",
      mech: [["UPDATE", "clipped PPO"], ["ADVANTAGE", "GAE(λ=.95)"], ["WORKERS", "8 envs"], ["ENTROPY", ".01"]],
    },
  };

  const LADDER = [
    { key: "tabular_q", idx: "01", name: "Tabular Q", desc: "Discrete features, online TD. The wall is generalisation.", algo: "tabular_q" },
    { key: "tabular_expected_sarsa", idx: "02", name: "Expected SARSA", desc: "Expectation under the behaviour policy. Lower variance, on-policy.", algo: "tabular_expected_sarsa" },
    { key: "dqn", idx: "03", name: "DQN", desc: "Replay + target net + convolution. The wall is bias and stability.", algo: "dqn" },
    { key: "double_dqn", idx: "04", name: "Double DQN", desc: "Decouple action selection from evaluation to cut maximisation bias.", algo: "double_dqn" },
    { key: "dueling_dqn", idx: "05", name: "Dueling", desc: "Factor V and A. The wall is slow value propagation.", algo: "dueling_dqn" },
    { key: "rainbow", idx: "06", name: "Rainbow", desc: "Six changes, one stack. The wall is sample efficiency.", algo: "rainbow" },
    { key: "bbf", idx: "07", name: "BBF", desc: "Self-prediction + plasticity resets. The frontier configuration.", algo: "bbf" },
    { key: "ppo", idx: "08", name: "PPO", desc: "Clipped policy gradient with GAE and 8 workers.", algo: "ppo" },
  ];

  const state = {
    runs: [], runId: null, manifest: null, maze: null,
    metrics: [], episodes: [], live: null, snapshot: null, replay: null, levels: null,
    mode: "live", overlay: "none", replayIndex: 0, playing: false, playTimer: null,
    speed: 1, showTargets: false, pollTimer: null, pollBusy: false,
    charts: {}, snapshotStep: null, replayStep: null,
  };

  // ----------------------------------------------------------------- helpers
  const fmt = window.chartFormat || ((v) => String(v));
  const num = (v, d = 1) => (v === null || v === undefined || Number.isNaN(Number(v)) ? "—" : Number(v).toFixed(d).replace(/\.0$/, ""));
  const int = (v) => (v === null || v === undefined ? "—" : Math.round(Number(v)).toLocaleString());
  const pct = (v) => (v === null || v === undefined ? "—" : `${Math.round(Number(v) * 100)}%`);
  const dateTime = (s) => {
    if (!s) return "—";
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };
  const fileNameFor = (id, file) => `${RUNS_ROOT}/${encodeURIComponent(id)}/${file}`;
  const runUrl = (id) => fileNameFor(id, "manifest.json");

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2300);
  }

  async function fetchJson(url, optional = false) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status + " " + res.statusText);
      return await res.json();
    } catch (err) {
      if (optional) return null;
      throw err;
    }
  }

  async function fetchJsonl(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return [];
      const text = await res.text();
      const rows = [];
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try { rows.push(JSON.parse(line)); } catch (_) { /* tolerate a killed tail */ }
      }
      return rows;
    } catch (_) { return []; }
  }

  function latestEval() {
    for (let i = state.metrics.length - 1; i >= 0; i--) if (state.metrics[i].kind === "eval") return state.metrics[i];
    if (state.manifest && state.manifest.summary && state.manifest.summary.final_eval) return state.manifest.summary.final_eval;
    return null;
  }

  function latestMetric(field) {
    for (let i = state.metrics.length - 1; i >= 0; i--) {
      const v = state.metrics[i][field];
      if (v !== null && v !== undefined) return v;
    }
    return null;
  }

  function bestEvalScore() {
    let best = 0;
    for (const m of state.metrics) if (m.kind === "eval" && Number.isFinite(Number(m.score))) best = Math.max(best, Number(m.score));
    const le = latestEval();
    if (le && Number.isFinite(Number(le.score))) best = Math.max(best, Number(le.score));
    return best;
  }

  function algoMeta(algorithm) {
    return ALGO_META[algorithm] || { label: String(algorithm || "UNKNOWN").toUpperCase(), stage: 0, family: "—", desc: "No algorithm description is registered for this run.", mech: [] };
  }

  // ------------------------------------------------------------------- boot
  document.addEventListener("DOMContentLoaded", async () => {
    setupInteractions();
    await loadRunIndex();
  });

  async function loadRunIndex() {
    try {
      const index = await fetchJson(`${RUNS_ROOT}/index.json`);
      state.runs = index.runs || [];
      if (!state.runs.length) {
        showEmpty("No run artifacts found in ../runs. Train an agent, then refresh.");
        return;
      }
      const wanted = new URLSearchParams(location.search).get("run");
      const chosen = state.runs.find((r) => r.id === wanted) || state.runs[0];
      renderRunMenu();
      await selectRun(chosen.id);
    } catch (err) {
      console.error(err);
      showEmpty("Could not load runs/index.json. Serve the project root, not the web folder in isolation.");
      toast("Run index not found. Start with: pacman-rl serve");
    }
  }

  function showEmpty(message) {
    $("headerRunName").textContent = "No run";
    $("heroRun").textContent = "No run";
    $("boardBadge").textContent = "IDLE";
    $("lastUpdate").textContent = message;
    toast(message);
  }

  async function selectRun(id) {
    if (state.pollTimer) { clearTimeout(state.pollTimer); state.pollTimer = null; }
    stopPlayback();
    state.runId = id;
    history.replaceState(null, "", `?run=${encodeURIComponent(id)}`);
    closeRunMenu();
    const files = {
      manifest: runUrl(id),
      maze: fileNameFor(id, "maze.json"),
      metrics: fileNameFor(id, "metrics.jsonl"),
      episodes: fileNameFor(id, "episodes.jsonl"),
      live: fileNameFor(id, "live.json"),
      snapshot: fileNameFor(id, "snapshot_latest.json"),
      replay: fileNameFor(id, "replay_latest.json"),
      levels: fileNameFor(id, "levels.json"),
    };
    const [manifest, maze, metrics, episodes, live, snapshot, replay, levels] = await Promise.all([
      fetchJson(files.manifest).catch(() => null),
      fetchJson(files.maze).catch(() => null),
      fetchJsonl(files.metrics),
      fetchJsonl(files.episodes),
      fetchJson(files.live, true),
      fetchJson(files.snapshot, true),
      fetchJson(files.replay, true),
      fetchJson(files.levels, true),
    ]);
    state.manifest = manifest;
    state.maze = maze;
    state.metrics = metrics;
    state.episodes = episodes;
    state.live = live;
    state.snapshot = snapshot;
    state.replay = replay;
    state.levels = levels;
    state.snapshotStep = snapshot ? snapshot.step : null;
    state.replayStep = replay ? replay.step : null;
    state.mode = "live";
    state.overlay = "none";
    state.replayIndex = 0;
    state.showTargets = false;
    $("ghostTargetToggle").style.color = "";
    if (!manifest || !maze) {
      showEmpty("The selected run is missing manifest.json or maze.json.");
      return;
    }
    document.title = `${manifest.title || manifest.id} · Pac-Man RL Lab`;
    renderAll();
    if (live && live.status === "running") schedulePoll();
  }

  function schedulePoll() {
    if (state.pollTimer) clearTimeout(state.pollTimer);
    state.pollTimer = setTimeout(poll, 1400);
  }

  async function poll() {
    if (!state.runId || state.pollBusy) return;
    state.pollBusy = true;
    try {
      const [live, metrics, episodes, manifest] = await Promise.all([
        fetchJson(fileNameFor(state.runId, "live.json"), true),
        fetchJsonl(fileNameFor(state.runId, "metrics.jsonl")),
        fetchJsonl(fileNameFor(state.runId, "episodes.jsonl")),
        fetchJson(fileNameFor(state.runId, "manifest.json"), true),
      ]);
      if (live) state.live = live;
      if (metrics.length) state.metrics = metrics;
      if (episodes.length) state.episodes = episodes;
      if (manifest) state.manifest = manifest;
      const evalRow = latestEval();
      if (evalRow && evalRow.step !== undefined && evalRow.step !== state.snapshotStep) {
        const snap = await fetchJson(fileNameFor(state.runId, "snapshot_latest.json"), true);
        const rep = await fetchJson(fileNameFor(state.runId, "replay_latest.json"), true);
        if (snap) { state.snapshot = snap; state.snapshotStep = snap.step; }
        if (rep) { state.replay = rep; state.replayStep = rep.step; if (state.mode === "replay") { state.replayIndex = Math.min(state.replayIndex, Math.max(0, (rep.frames || []).length - 1)); renderReplayFrame(); } }
      }
      renderHeader();
      renderMetrics();
      renderCharts();
      renderSnapshotInspector();
      if (state.mode === "live") renderBoard();
      if (live && live.status !== "running") {
        state.pollTimer = null;
        toast(`Run ${live.status}`);
      } else {
        schedulePoll();
      }
    } catch (err) {
      console.warn("poll failed", err);
      schedulePoll();
    } finally {
      state.pollBusy = false;
    }
  }

  // ------------------------------------------------------------- interactions
  function setupInteractions() {
    $("runPicker").addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = $("runMenu");
      const open = menu.classList.toggle("open");
      $("runPicker").setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".topbar-center")) closeRunMenu();
    });
    $("jumpReplay").addEventListener("click", () => {
      $("replay").scrollIntoView({ behavior: "smooth", block: "start" });
      if (state.replay) {
        state.mode = "replay";
        state.replayIndex = 0;
        renderBoard();
        renderReplayFrame();
      }
    });
    qsa("#overlayTabs .seg").forEach((button) => {
      button.addEventListener("click", () => {
        qsa("#overlayTabs .seg").forEach((b) => b.classList.remove("active"));
        button.classList.add("active");
        state.overlay = button.dataset.overlay;
        renderBoard();
        renderMapLegend();
      });
    });

    // Initialize with q overlay active if snapshot exists
    if (state.snapshot && state.snapshot.counterfactual && state.snapshot.counterfactual.q_map) {
      state.overlay = "q";
      $("#overlayTabs .seg[data-overlay=\"q\"]").classList.add("active");
    }
    $("modeLive").addEventListener("click", () => {
      state.mode = "live";
      stopPlayback();
      $("modeLive").classList.add("active");
      $("modeReplay").classList.remove("active");
      renderBoard();
    });
    $("modeReplay").addEventListener("click", () => {
      if (!state.replay) { toast("No evaluation replay yet."); return; }
      state.mode = "replay";
      state.overlay = "none";
      qsa("#overlayTabs .seg").forEach((b) => b.classList.toggle("active", b.dataset.overlay === "none"));
      $("modeLive").classList.remove("active");
      $("modeReplay").classList.add("active");
      if (state.replayIndex >= (state.replay.frames || []).length) state.replayIndex = 0;
      renderBoard();
      renderReplayFrame();
    });
    $("ghostTargetToggle").addEventListener("click", () => {
      state.showTargets = !state.showTargets;
      $("ghostTargetToggle").style.color = state.showTargets ? COLORS.yellow : "";
      renderBoard();
    });
    $("replaySlider").addEventListener("input", (e) => {
      state.mode = "replay";
      state.replayIndex = Number(e.target.value);
      $("modeReplay").classList.add("active");
      $("modeLive").classList.remove("active");
      renderBoard();
      renderReplayFrame();
    });
    $("replayPlay").addEventListener("click", togglePlayback);
    $("replayPrev").addEventListener("click", () => setReplayIndex(state.replayIndex - 1));
    $("replayNext").addEventListener("click", () => setReplayIndex(state.replayIndex + 1));
    $("replayStart").addEventListener("click", () => setReplayIndex(0));
    $("replayEnd").addEventListener("click", () => setReplayIndex((state.replay?.frames || []).length - 1));
    $("replaySpeed").addEventListener("change", (e) => { state.speed = Number(e.target.value); if (state.playing) { stopPlayback(); startPlayback(); } });
    $("copyResume").addEventListener("click", async () => {
      const command = $("resumeCommand").textContent;
      if (!command || command === "—") { toast("No run selected."); return; }
      try { await navigator.clipboard.writeText(command); toast("Continue command copied"); } catch (_) { toast(command); }
    });
    $("board").addEventListener("mousemove", onBoardHover);
    $("board").addEventListener("mouseleave", () => { $("boardTooltip").style.display = "none"; });
    qsa(".copy-button").forEach((b) => b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast("Command copied"); } catch (_) { toast(b.dataset.copy); }
    }));
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, textarea, select")) return;
      if (e.key === " " && state.mode === "replay") { e.preventDefault(); togglePlayback(); }
      if (e.key === "ArrowRight" && state.mode === "replay") { e.preventDefault(); setReplayIndex(state.replayIndex + 1); }
      if (e.key === "ArrowLeft" && state.mode === "replay") { e.preventDefault(); setReplayIndex(state.replayIndex - 1); }
    });
  }

  function closeRunMenu() {
    $("runMenu").classList.remove("open");
    $("runPicker").setAttribute("aria-expanded", "false");
  }

  function renderRunMenu() {
    const menu = $("runMenu");
    menu.innerHTML = "";
    for (const run of state.runs) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = run.id;
      b.className = run.id === state.runId ? "selected" : "";
      const best = run.summary?.final_eval?.score ?? "—";
      b.innerHTML = `<span class="rm-name">${escapeHtml(run.title || run.id)}</span><span class="rm-status">${escapeHtml(String(run.status || "").toUpperCase())}</span><span class="rm-meta">${escapeHtml(algoMeta(run.algorithm).label)} · seed ${escapeHtml(String(run.config?.train?.seed ?? "—"))} · best eval ${best}</span>`;
      b.addEventListener("click", () => selectRun(run.id));
      menu.appendChild(b);
    }
  }

  // --------------------------------------------------------------- main render
  function renderAll() {
    renderHeader();
    renderRunMenu();
    renderMetrics();
    renderCharts();
    renderSnapshotInspector();
    renderBoard();
    renderReplay();
    renderLevels();
    renderLadder();
    renderMethod();
  }

  function renderHeader() {
    const m = state.manifest;
    const meta = algoMeta(m?.algorithm);
    const liveStatus = state.live?.status || m?.status || "unknown";
    $("headerRunName").textContent = m?.title || m?.id || "—";
    $("heroRun").textContent = m?.id || "—";
    $("heroAlgo").textContent = meta.label;
    $("heroSeed").textContent = m?.config?.train?.seed ?? "—";
    $("topbarMeta").textContent = state.live?.status === "running" ? "KAGGLE CPU · LIVE STREAM" : "STATIC ARTIFACT · NO SERVER";
    const pill = $("globalStatus");
    pill.className = "status-pill " + String(liveStatus).toLowerCase();
    pill.innerHTML = `<i></i><span>${escapeHtml(String(liveStatus).toUpperCase())}</span>`;
    $("lastUpdate").textContent = state.live ? `LAST WRITE ${dateTime(state.live.updated_at)}` : "NO LIVE SOCKET";
    $("footerRun").textContent = m?.id || "—";
  }

  function renderMetrics() {
    const m = state.manifest;
    const evalRow = latestEval();
    const best = bestEvalScore();
    const meta = algoMeta(m?.algorithm);
    const step = state.live?.progress?.step ?? m?.summary?.step ?? latestMetric("step") ?? 0;
    const total = state.live?.progress?.total_steps ?? m?.config?.train?.total_steps ?? 0;
    const fraction = total ? Math.min(1, step / total) : 0;
    const latestTrain = [...state.metrics].reverse().find((r) => r.kind === "train") || {};
    const baseline = state.metrics.find((r) => r.kind === "eval");
    $("metricBest").textContent = best ? int(best) : "—";
    $("metricBestFoot").textContent = baseline ? `baseline ${int(baseline.score)} · ${state.metrics.filter((r) => r.kind === "eval").length} evaluations` : "waiting for evaluation";
    $("metricSteps").textContent = `${int(step)} / ${total ? int(total) : "—"}`;
    $("progressBar").style.width = `${fraction * 100}%`;
    $("metricStageTag").textContent = meta.stage ? `STAGE ${String(meta.stage).padStart(2, "0")}` : "RUN";
    $("metricFrames").textContent = `${int(latestTrain.frames ?? state.live?.metrics?.frames ?? 0)} frames`;
    const achieved = latestTrain.speed_achieved ?? state.live?.metrics?.speed_achieved;
    const targetSpeed = latestTrain.speed_target ?? state.live?.metrics?.speed_target;
    $("metricSps").textContent = `${num(latestTrain.sps ?? state.live?.metrics?.sps ?? 0, 1)} sps` +
      (achieved !== undefined ? ` · ${num(achieved, 1)}×${targetSpeed ? ` / ${num(targetSpeed, 0)}×` : ""}` : "");
    const eps = latestTrain.epsilon ?? state.live?.metrics?.epsilon ?? m?.config?.agent?.epsilon_start ?? 0;
    $("metricEpsilon").textContent = num(eps, 3);
    $("epsilonBar").style.width = `${Math.max(0, Math.min(1, Number(eps))) * 100}%`;
    $("metricEpsilonFoot").textContent = latestTrain.replay_size ? `replay ${int(latestTrain.replay_size)}` : "online";
    $("metricPellets").textContent = num(evalRow?.pellets_eaten ?? latestTrain.pellets_mean ?? 0, 1);
    $("metricGhosts").textContent = `${int(evalRow?.ghosts_eaten ?? latestTrain.ghosts_mean ?? 0)} ghosts eaten`;
    $("metricDeaths").textContent = `${int(evalRow?.deaths ?? latestTrain.deaths_mean ?? 0)} deaths`;
    const currentLevel = evalRow?.level ?? latestTrain.level ?? state.live?.state?.level ?? 1;
    const maxLevel = Math.max(
      1,
      ...state.metrics.filter((r) => r.kind === "train").map((r) => Number(r.level) || 0),
      ...state.episodes.filter((r) => r.kind === "train").map((r) => Number(r.level) || 0),
      Number(state.live?.state?.level ?? 0),
    );
    $("metricLevel").textContent = `L${currentLevel}`;
    $("metricMaxLevel").textContent = `max L${maxLevel}`;
    const delta = baseline && best ? best - Number(baseline.score) : null;
    $("scoreDelta").textContent = delta === null ? "Δ —" : `Δ ${delta >= 0 ? "+" : ""}${int(delta)}`;
    $("valueNow").textContent = latestTrain.q_max !== undefined ? `Qmax ${num(latestTrain.q_max, 2)}` : "—";
    $("updatesNow").textContent = latestTrain.updates !== undefined ? `${int(latestTrain.updates)} updates` : "—";
    $("behaviourNow").textContent = `len ${num(latestTrain.length_mean, 0)} · ghosts ${num(latestTrain.ghosts_mean, 1)}`;
  }

  // ------------------------------------------------------------------ charts
  function chartSeriesFor(name) {
    switch (name) {
      case "score": return [
        { key: "score_mean", label: "train mean", color: COLORS.yellow, fill: true, smooth: 4, width: 1.8 },
        { key: "eval_score", label: "held-out eval", color: COLORS.cyan, dots: true, width: 1.2 },
      ];
      case "value": return state.manifest?.algorithm === "ppo" ? [
        { key: "v_mean", label: "critic V", color: COLORS.violet, smooth: 3, fill: true, width: 1.5 },
        { key: "entropy", label: "policy entropy", color: COLORS.cyan, axis: "right", width: 1.1, dashed: true },
      ] : [
        { key: "q_max", label: "Q max", color: COLORS.cyan, smooth: 3, fill: true, width: 1.5 },
        { key: "v", label: "V mean", color: COLORS.violet, smooth: 3, width: 1.3 },
        { key: "td_abs", label: "|TD|", color: COLORS.pink, axis: "right", width: 1.1, dashed: true },
      ];
      case "dynamics": return state.manifest?.algorithm === "ppo" ? [
        { key: "policy_loss", label: "policy loss", color: COLORS.yellow, smooth: 3, fill: true, width: 1.5 },
        { key: "value_loss", label: "value loss", color: COLORS.pink, smooth: 3, width: 1.2 },
        { key: "approx_kl", label: "KL (right)", color: COLORS.cyan, axis: "right", width: 1.1, dashed: true },
      ] : [
        { key: "loss", label: "loss", color: COLORS.yellow, smooth: 3, fill: true, width: 1.5 },
        { key: "epsilon", label: "ε", color: COLORS.cyan, axis: "right", width: 1.2 },
      ];
      case "behaviour": return [
        { key: "pellets_mean", label: "pellets", color: COLORS.yellow, smooth: 4, fill: true, width: 1.7 },
        { key: "ghosts_mean", label: "ghosts eaten", color: COLORS.pink, smooth: 4, width: 1.3 },
        { key: "length_mean", label: "episode length", color: COLORS.cyan, axis: "right", width: 1.1, dashed: true },
      ];
      default: return [];
    }
  }

  function chartRows() {
    return state.metrics
      .filter((r) => Number.isFinite(Number(r.step)))
      .map((r) => (r.kind === "eval" ? { ...r, eval_score: r.score } : r));
  }

  function initChart(name, canvasId, tooltipId, rightAxis = false) {
    const canvas = $(canvasId);
    if (!canvas || state.charts[name]) return;
    state.charts[name] = new window.NeonChart(canvas, $(tooltipId), {
      series: chartSeriesFor(name),
      rightAxis,
      xKey: "step",
      yFormat: (v) => fmt(v, 2),
      xFormat: (v) => fmt(v, 0),
      empty: "The run has not emitted this signal yet.",
    });
  }

  function renderCharts() {
    initChart("score", "chartScore", "tipScore", false);
    initChart("value", "chartValue", "tipValue", true);
    initChart("dynamics", "chartDynamics", "tipDynamics", true);
    initChart("behaviour", "chartBehaviour", "tipBehaviour", true);
    const rows = chartRows();
    const series = { score: chartSeriesFor("score"), value: chartSeriesFor("value"), dynamics: chartSeriesFor("dynamics"), behaviour: chartSeriesFor("behaviour") };
    for (const key of ["score", "value", "dynamics", "behaviour"]) {
      if (!state.charts[key]) continue;
      state.charts[key].options.series = series[key];
      state.charts[key].setData(rows);
    }
    renderLegends();
  }

  function renderLegends() {
    const ppo = state.manifest?.algorithm === "ppo";
    const map = {
      legendScore: [["train mean", COLORS.yellow], ["held-out eval", COLORS.cyan]],
      legendValue: ppo ? [["critic V", COLORS.violet], ["entropy (right)", COLORS.cyan]] : [["Q max", COLORS.cyan], ["V mean", COLORS.violet], ["|TD| (right)", COLORS.pink]],
      legendDynamics: ppo ? [["policy loss", COLORS.yellow], ["value loss", COLORS.pink], ["KL (right)", COLORS.cyan]] : [["loss", COLORS.yellow], ["ε (right)", COLORS.cyan]],
      legendBehaviour: [["pellets", COLORS.yellow], ["ghosts eaten", COLORS.pink], ["length (right)", COLORS.cyan]],
    };
    for (const [id, items] of Object.entries(map)) {
      const el = $(id);
      if (!el) continue;
      el.innerHTML = items.map(([label, color]) => `<span><i style="background:${color}"></i>${label}</span>`).join("");
    }
  }

  // --------------------------------------------------------------- snapshot
  function renderSnapshotInspector() {
    const snap = state.snapshot;
    if (!snap) {
      $("snapshotTitle").textContent = "No evaluation snapshot";
      $("snapshotStep").textContent = "—";
      $("probeKind").textContent = "—";
      $("snapScore").textContent = "—";
      $("snapLives").textContent = "—";
      $("snapMode").textContent = "—";
      $("snapValues").textContent = "—";
      $("snapTiles").textContent = "—";
      $("actionBars").innerHTML = '<div class="fineprint">No probe has been written yet.</div>';
      return;
    }
    const ps = snap.probe_state || {};
    const cf = snap.counterfactual || {};
    $("snapshotTitle").textContent = `${algoMeta(snap.algorithm).label} · counterfactual probe`;
    $("snapshotStep").textContent = `STEP ${int(snap.step)}`;
    $("probeKind").textContent = cf.probe_kind ? (cf.agent_kind === "policy" ? "critic + policy" : "Q/V probe") : "—";
    $("snapScore").textContent = int(ps.score ?? 0);
    $("snapLives").textContent = `${ps.lives ?? "—"} / L${ps.level ?? "—"}`;
    $("snapMode").textContent = `${String(ps.mode || "—").toUpperCase()} · ${ps.pellets_eaten ?? 0}/${ps.total_pellets ?? 244}`;
    $("snapValues").textContent = `${cf.q_value_current === null || cf.q_value_current === undefined ? "no Q" : num(cf.q_value_current, 2)} / ${cf.v_value_current === null || cf.v_value_current === undefined ? "—" : num(cf.v_value_current, 2)}`;
    $("snapTiles").textContent = cf.reachable_tiles ?? "—";
    const av = cf.action_values;
    if (av) {
      $("actionKind").textContent = av.kind === "policy" ? "POLICY π(a|s)" : "Q(s,a)";
      const max = Math.max(...av.values.map((v) => Math.abs(Number(v))), 1e-9);
      $("actionBars").innerHTML = av.labels.map((label, i) => {
        const v = Number(av.values[i]);
        const w = Math.min(100, Math.abs(v) / max * 100);
        return `<div class="action-row"><span>${label[0]}</span><div class="bar-track"><i style="width:${w}%"></i></div><span>${av.kind === "policy" ? pct(v) : num(v, 2)}</span></div>`;
      }).join("");
    } else {
      $("actionKind").textContent = "—";
      $("actionBars").innerHTML = '<div class="fineprint">This agent does not expose action values.</div>';
    }
    $("creditMeta").textContent = snap.meta ? `${snap.meta.steps} decisions · γ${snap.meta.gamma} · λ${snap.meta.lambda}` : "—";
    $("replayEvalTag").textContent = snap.eval ? `SCORE ${snap.eval.score} · ${snap.eval.length} STEPS` : "—";
    renderMapLegend();
  }

  function renderMapLegend() {
    const overlay = state.overlay;
    const visible = ["q", "v", "credit", "visits"].includes(overlay);
    $("mapLegend").style.display = visible ? "" : "none";
    if (!visible) return;
    const ramps = {
      q: "linear-gradient(90deg,#0b1431,#284bca,#5ce1e6,#ffdd57)",
      v: "linear-gradient(90deg,#0b1431,#284bca,#5ce1e6,#ffdd57)",
      credit: "linear-gradient(90deg,#ff5470,#101b35 50%,#ffdd57)",
      visits: "linear-gradient(90deg,#0e1730,#ff5c8a,#ffdd57)",
    };
    $("mapRamp").style.background = ramps[overlay];
    const desc = {
      q: "Q(s,·) maximum across each reachable tile. Ghosts, pellets and phase timers frozen at the snapshot; Pac-Man teleported. For distributional agents this is the expectation over C51 atoms.",
      v: "V(s) = maxₐ Q(s,a) for value-based agents; the critic head for PPO. Brighter means the agent expects more future arcade score from that tile.",
      credit: "Discounted eligibility attribution of rewards to the visited path. Red is negative attribution, yellow positive. This is descriptive, not a causal identifiability claim.",
      visits: "How often each tile was visited during the selected evaluation episode. Log colour scale; sparse coverage is a feature of the policy, not missing data.",
    };
    $("mapDescription").textContent = desc[overlay];
    $("rampMin").textContent = overlay === "credit" ? "negative" : "low";
    $("rampMid").textContent = overlay === "credit" ? "zero" : "";
    $("rampMax").textContent = overlay === "credit" ? "positive" : "high";
  }

  // ------------------------------------------------------------------- board
  const board = {
    canvas: null, ctx: null, W: 560, H: 620, pad: 10, hud: 34,
  };

  function renderBoard() {
    const canvas = $("board");
    if (!canvas || !state.maze) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || 560;
    const cssH = cssW * (620 / 560);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    board.ctx = ctx; board.W = cssW; board.H = cssH;
    drawMaze(ctx, cssW, cssH);
    const replayMode = state.mode === "replay" && state.replay;
    let gameState;
    let badge;
    if (["q", "v", "credit", "visits", "policy"].includes(state.overlay) && state.snapshot) {
      gameState = state.snapshot.probe_state;
      badge = "PROBE";
      $("boardKicker").textContent = "COUNTERFACTUAL PROBE";
      $("boardTitle").textContent = `Frozen at evaluation step ${int(state.snapshot.step)}`;
    } else if (replayMode) {
      gameState = replayGameState(state.replayIndex);
      badge = "REPLAY";
      $("boardKicker").textContent = "EVALUATION REPLAY";
      $("boardTitle").textContent = `Frame ${state.replayIndex} / ${Math.max(0, (state.replay.frames || []).length - 1)}`;
    } else {
      gameState = state.live?.state || state.snapshot?.probe_state || (state.replay ? replayGameState(state.replayIndex) : null);
      badge = state.live?.status === "running" ? "LIVE" : "SNAPSHOT";
      $("boardKicker").textContent = state.live?.status === "running" ? "LIVE TRAINING STATE" : "LAST EVALUATION SNAPSHOT";
      $("boardTitle").textContent = state.live?.status === "running" ? "The current training rollout" : "Frozen at the latest evaluation snapshot";
    }
    $("boardBadge").textContent = badge;
    $("replayControls").style.opacity = state.mode === "replay" ? "1" : ".55";
    if (!gameState) {
      drawBoardEmpty(ctx, cssW, cssH);
      return;
    }
    const geom = boardGeometry(cssW, cssH);
    drawOverlay(ctx, geom, state.overlay);
    drawPellets(ctx, geom, pelletsFor(gameState, replayMode ? state.replayIndex : null));
    drawFruit(ctx, geom, gameState);
    if (state.showTargets) drawGhostTargets(ctx, geom, gameState);
    drawGhosts(ctx, geom, gameState);
    drawPacman(ctx, geom, gameState);
    drawHud(ctx, geom, gameState, badge);
    if (replayMode) {
      $("replaySlider").max = Math.max(0, (state.replay.frames || []).length - 1);
      $("replaySlider").value = state.replayIndex;
      $("replayFrameLabel").textContent = `${state.replayIndex} / ${Math.max(0, (state.replay.frames || []).length - 1)}`;
    }
  }

  function boardGeometry(W, H) {
    const cell = Math.min((W - 20) / 28, (H - 20 - board.hud) / 31);
    const ox = (W - cell * 28) / 2;
    const oy = board.hud + (H - board.hud - cell * 31) / 2;
    return { W, H, cell, ox, oy };
  }

  function drawMaze(ctx, W, H) {
    const g = boardGeometry(W, H);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#05080f";
    ctx.fillRect(0, 0, W, H);
    const maze = state.maze;
    const { cell, ox, oy } = g;
    // floor lattice
    ctx.fillStyle = "#080d18";
    ctx.fillRect(ox, oy, cell * 28, cell * 31);
    for (let r = 0; r < 31; r++) {
      for (let c = 0; c < 28; c++) {
        const x = ox + c * cell, y = oy + r * cell;
        if (maze.walls[r][c]) {
          const inset = Math.max(0.6, cell * .055);
          ctx.fillStyle = "#0d1832";
          roundRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, Math.max(1, cell * .1));
          ctx.fill();
          ctx.strokeStyle = "rgba(53,87,160,.72)";
          ctx.lineWidth = Math.max(.6, cell * .055);
          ctx.stroke();
          // top edge light
          ctx.beginPath();
          ctx.moveTo(x + inset + .5, y + inset + .5);
          ctx.lineTo(x + cell - inset - .5, y + inset + .5);
          ctx.strokeStyle = "rgba(92,137,224,.35)";
          ctx.lineWidth = .7;
          ctx.stroke();
        } else if (maze.doors[r][c]) {
          ctx.fillStyle = "#ff9de2";
          ctx.fillRect(x + cell * .12, y + cell * .4, cell * .76, Math.max(1.5, cell * .16));
        }
      }
    }
    // outer glow frame
    ctx.strokeStyle = "rgba(64,108,190,.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox - 1, oy - 1, cell * 28 + 2, cell * 31 + 2);
  }

  function drawPellets(ctx, g, pellets) {
    if (!pellets) return;
    const { cell, ox, oy } = g;
    for (let r = 0; r < 31; r++) {
      for (let c = 0; c < 28; c++) {
        const p = pellets[r]?.[c] ?? 0;
        if (!p) continue;
        const x = ox + (c + .5) * cell, y = oy + (r + .5) * cell;
        if (p === 2) {
          const radius = Math.max(2.4, cell * .21);
          const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.2);
          glow.addColorStop(0, "rgba(255,238,150,.65)");
          glow.addColorStop(.35, "rgba(255,221,87,.25)");
          glow.addColorStop(1, "rgba(255,221,87,0)");
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = "#fff1ac"; ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.1, cell * .09), 0, Math.PI * 2);
          ctx.fillStyle = "#f2d7a3"; ctx.fill();
        }
      }
    }
  }

  function drawPacman(ctx, g, gameState) {
    const p = gameState.pacman;
    if (!p) return;
    const { cell, ox, oy } = g;
    const x = ox + p.x * cell, y = oy + p.y * cell, r = cell * .46;
    const angleByDir = { 0: -Math.PI / 2, 1: Math.PI, 2: Math.PI / 2, 3: 0 };
    const angle = angleByDir[p.dir] ?? 0;
    const mouth = .24 + .14 * (Math.sin(performance.now() / 95) * .5 + .5);
    ctx.save();
    ctx.shadowColor = "rgba(255,221,87,.7)"; ctx.shadowBlur = cell * .5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, angle + mouth, angle + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fillStyle = "#ffdd57"; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(x - Math.sin(angle) * r * .15, y - Math.cos(angle) * r * .32, Math.max(.7, cell * .035), 0, Math.PI * 2);
    ctx.fillStyle = "#6b4e08"; ctx.fill();
  }

  function drawGhosts(ctx, g, gameState) {
    const { cell, ox, oy } = g;
    for (const ghost of (gameState.ghosts || [])) {
      const x = ox + ghost.x * cell, y = oy + ghost.y * cell, r = cell * .43;
      if (ghost.state === "eaten") {
        drawEyes(ctx, x, y, r, 1);
        continue;
      }
      const frightened = ghost.frightened;
      const flashing = frightened && gameState.fright_timer !== undefined && gameState.fright_timer < 2 && Math.floor(performance.now() / 150) % 2 === 0;
      const color = frightened ? (flashing ? "#e9edf8" : "#324dcc") : ghost.color;
      ctx.save();
      ctx.shadowColor = frightened ? "rgba(76,113,255,.45)" : hexA(color, .5);
      ctx.shadowBlur = cell * .35;
      ctx.beginPath();
      ctx.arc(x, y - r * .05, r, Math.PI, 0);
      ctx.lineTo(x + r, y + r * .72);
      const feet = 3;
      for (let i = feet; i >= 0; i--) {
        const bx = x + r - (2 * r) * (i / feet);
        const by = y + r * .72 + (i % 2 === 0 ? r * .18 : -r * .08);
        ctx.lineTo(bx, by);
      }
      ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
      ctx.restore();
      if (frightened) {
        ctx.fillStyle = flashing ? "#18224d" : "#e9edf8";
        ctx.beginPath(); ctx.arc(x - r * .32, y - r * .12, Math.max(.7, r * .12), 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + r * .32, y - r * .12, Math.max(.7, r * .12), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = flashing ? "#e9edf8" : "#dfe7ff"; ctx.lineWidth = Math.max(.7, r * .09);
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const zx = x - r * .55 + i * r * .36;
          ctx.lineTo(zx, y + r * .28 + (i % 2 ? -1 : 1) * r * .1);
        }
        ctx.stroke();
      } else {
        drawEyes(ctx, x, y, r, 1);
      }
    }
  }

  function drawEyes(ctx, x, y, r, scale) {
    const dx = 0;
    const eyeR = r * .2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * r * .31 + dx * r * .12, y - r * .12, eyeR, eyeR * 1.25, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#eef3ff"; ctx.fill();
      ctx.beginPath();
      ctx.arc(x + side * r * .31 + dx * r * .3, y - r * .1, eyeR * .48, 0, Math.PI * 2);
      ctx.fillStyle = "#17244f"; ctx.fill();
    }
  }

  function drawFruit(ctx, g, gameState) {
    const f = gameState.fruit;
    if (!f?.active) return;
    const { cell, ox, oy } = g;
    const x = ox + f.x * cell, y = oy + f.y * cell;
    ctx.fillStyle = "#ff5c8a";
    ctx.beginPath(); ctx.arc(x - cell * .12, y + cell * .1, cell * .17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + cell * .14, y + cell * .14, cell * .14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7bf1a8"; ctx.lineWidth = Math.max(1, cell * .06);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + cell * .2, y - cell * .3, x + cell * .38, y - cell * .35); ctx.stroke();
  }

  function drawGhostTargets(ctx, g, gameState) {
    const { cell, ox, oy } = g;
    for (const ghost of (gameState.ghosts || [])) {
      if (!ghost.target) continue;
      const x1 = ox + ghost.x * cell, y1 = oy + ghost.y * cell;
      const tx = Math.max(0, Math.min(27, ghost.target[0] - .5));
      const ty = Math.max(0, Math.min(30, ghost.target[1] - .5));
      const x2 = ox + (tx + .5) * cell, y2 = oy + (ty + .5) * cell;
      ctx.save();
      ctx.strokeStyle = hexA(ghost.color, .5);
      ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA(ghost.color, .7);
      ctx.strokeRect(x2 - cell * .2, y2 - cell * .2, cell * .4, cell * .4);
      ctx.restore();
    }
  }

  function drawOverlay(ctx, g, overlay) {
    if (!state.snapshot || overlay === "none" || overlay === "policy") {
      if (overlay === "policy") drawPolicy(ctx, g);
      return;
    }
    const snap = state.snapshot;
    const cf = snap.counterfactual || {};
    let map, palette, min, max, mode;
    if (overlay === "q") { map = cf.q_map; palette = "sequential"; mode = "q"; }
    else if (overlay === "v") { map = cf.v_map; palette = "sequential"; mode = "v"; }
    else if (overlay === "credit") { map = snap.normalized_credit; palette = "diverging"; mode = "credit"; }
    else if (overlay === "visits") { map = snap.visit_map; palette = "sequential"; mode = "visits"; }
    if (!map) return;
    const vals = [];
    for (const row of map) for (const v of row) if (v !== null && v !== undefined && Number.isFinite(Number(v))) vals.push(Number(v));
    if (!vals.length) return;
    if (mode === "visits") {
      min = 0; max = Math.log1p(Math.max(...vals)); 
    } else if (mode === "credit") {
      max = Math.max(...vals.map((v) => Math.abs(v)), 1e-9); min = -max;
    } else {
      min = Math.min(...vals); max = Math.max(...vals);
      if (max - min < 1e-9) { min = 0; max = Math.max(1, Math.abs(max) * .01); }
    }
    const { cell, ox, oy } = g;
    for (let r = 0; r < 31; r++) {
      for (let c = 0; c < 28; c++) {
        const raw = map[r]?.[c];
        if (raw === null || raw === undefined) continue;
        let v = Number(raw);
        if (mode === "visits") v = Math.log1p(v);
        const t = Math.max(0, Math.min(1, (v - min) / (max - min || 1)));
        ctx.fillStyle = palette === "diverging" ? divergingColor(t) : sequentialColor(t);
        ctx.globalAlpha = .62;
        ctx.fillRect(ox + c * cell + .5, oy + r * cell + .5, cell - 1, cell - 1);
        ctx.globalAlpha = 1;
      }
    }
    if (overlay === "policy") drawPolicy(ctx, g);
  }

  function drawPolicy(ctx, g) {
    const cf = state.snapshot?.counterfactual;
    if (!cf || !cf.best_action) return;
    const { cell, ox, oy } = g;
    const map = cf.best_action;
    const angles = [ -Math.PI / 2, Math.PI, Math.PI / 2, 0 ];
    for (let r = 0; r < 31; r++) {
      for (let c = 0; c < 28; c++) {
        const a = map[r]?.[c];
        if (a === null || a === undefined || a < 0) continue;
        const x = ox + (c + .5) * cell, y = oy + (r + .5) * cell;
        const ang = angles[a] ?? 0;
        const size = cell * .22;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = "rgba(92,225,230,.8)";
        ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * .55, -size * .65); ctx.lineTo(-size * .55, size * .65); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawHud(ctx, g, gameState, badge) {
    const { W, ox, oy, cell } = g;
    ctx.save();
    ctx.font = '10px "SFMono-Regular", Menlo, monospace';
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f2d7a3";
    ctx.fillText("SCORE", ox, 14);
    ctx.fillStyle = "#ffdd57";
    ctx.font = '600 15px "SFMono-Regular", Menlo, monospace';
    ctx.fillText(String(gameState.score ?? 0).padStart(6, "0"), ox, 28);
    ctx.font = '10px "SFMono-Regular", Menlo, monospace';
    ctx.fillStyle = "#f2d7a3";
    const midX = ox + cell * 9;
    ctx.fillText(`LEVEL ${gameState.level ?? 1}`, midX, 14);
    ctx.fillStyle = "#ffdd57";
    for (let i = 0; i < Math.min(5, gameState.lives ?? 0); i++) {
      ctx.beginPath(); ctx.arc(midX + i * 14, 29, 4.2, .3, Math.PI * 2 - .3); ctx.fill();
    }
    ctx.fillStyle = "#f2d7a3";
    ctx.textAlign = "right";
    ctx.fillText(String(gameState.mode || "").toUpperCase(), ox + cell * 28, 14);
    ctx.fillStyle = gameState.fright_timer > 0 ? "#5ce1e6" : "#657390";
    ctx.fillText(gameState.fright_timer > 0 ? `FRIGHT ${gameState.fright_timer.toFixed(1)}` : `${gameState.pellets_eaten ?? 0}/244`, ox + cell * 28, 29);
    ctx.restore();
  }

  function drawBoardEmpty(ctx, W, H) {
    ctx.fillStyle = "#05080f"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#657390"; ctx.font = '11px "SFMono-Regular", Menlo, monospace'; ctx.textAlign = "center";
    ctx.fillText("No state artifact yet", W / 2, H / 2);
  }

  function onBoardHover(e) {
    if (!state.maze) return;
    const canvas = $("board");
    const rect = canvas.getBoundingClientRect();
    const g = boardGeometry(rect.width, rect.width * (620 / 560));
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const c = Math.floor((x - g.ox) / g.cell), r = Math.floor((y - g.oy) / g.cell);
    if (c < 0 || c >= 28 || r < 0 || r >= 31) { $("boardTooltip").style.display = "none"; return; }
    const snap = state.snapshot;
    const cf = snap?.counterfactual;
    const q = cf?.q_map?.[r]?.[c], v = cf?.v_map?.[r]?.[c], credit = snap?.normalized_credit?.[r]?.[c], visits = snap?.visit_map?.[r]?.[c];
    const pp = pelletsFor(state.mode === "replay" && state.replay ? replayGameState(state.replayIndex) : (state.live?.state || snap?.probe_state), state.mode === "replay" ? state.replayIndex : null)?.[r]?.[c];
    let html = `<div class="tt-title">TILE ${c},${r}</div>`;
    if (q !== null && q !== undefined) html += `<div class="tt-row"><span>Q max</span><strong>${num(q, 2)}</strong></div>`;
    if (v !== null && v !== undefined) html += `<div class="tt-row"><span>V</span><strong>${num(v, 2)}</strong></div>`;
    if (credit !== null && credit !== undefined) html += `<div class="tt-row"><span>credit</span><strong>${num(credit, 2)}</strong></div>`;
    if (visits !== null && visits !== undefined) html += `<div class="tt-row"><span>visits</span><strong>${int(visits)}</strong></div>`;
    if (pp) html += `<div class="tt-row"><span>pellet</span><strong>${pp === 2 ? "power" : "dot"}</strong></div>`;
    const tip = $("boardTooltip");
    tip.innerHTML = html; tip.style.display = "block";
    tip.style.left = `${Math.min(rect.width - 130, x + 12)}px`;
    tip.style.top = `${Math.max(0, y - 10)}px`;
  }

  // ----------------------------------------------------------------- replay
  function replayGameState(index) {
    if (!state.replay) return null;
    const frames = state.replay.frames || [];
    const f = frames[Math.max(0, Math.min(index, frames.length - 1))];
    if (!f) return null;
    return {
      score: f.score, lives: f.lives, level: f.level, mode: f.mode,
      fright_timer: f.fright, pellets_eaten: f.pellets,
      pacman: { x: f.x, y: f.y, dir: f.dir },
      ghosts: f.ghosts || [],
      fruit: { active: false },
    };
  }

  function pelletsFor(gameState, replayIndex) {
    if (!state.maze) return null;
    if (replayIndex !== null && state.replay) {
      const pellets = state.maze.initial_pellets.map((row) => row.slice());
      for (const ev of state.replay.events || []) {
        if (ev.step > replayIndex) break;
        if ((ev.type === "dot" || ev.type === "energizer") && ev.col !== undefined) {
          if (pellets[ev.row]) pellets[ev.row][ev.col] = 0;
        }
      }
      return pellets;
    }
    return gameState?.pellets || state.snapshot?.probe_state?.pellets || state.maze.initial_pellets;
  }

  function renderReplay() {
    const replay = state.replay;
    if (!replay) {
      $("replaySummary").innerHTML = '<div class="fineprint">No evaluation replay has been written.</div>';
      $("replayFrameLabel").textContent = "0 / 0";
      return;
    }
    const s = replay.summary || {};
    const gameEnd = s.truncated ? "CAPPED" : s.terminated ? "GAME OVER" : "OPEN";
    const cells = [
      ["SCORE", s.score], ["RETURN", s.return], ["DECISIONS", s.length], ["PELLETS", s.pellets_eaten],
      ["GHOSTS", s.ghosts_eaten], ["DEATHS", s.deaths], ["LEVEL", s.level], ["GAME END", gameEnd], ["DECISION CAP", s.full_game === false ? s.decision_cap : "none"],
    ];
    $("replaySummary").innerHTML = cells.map(([k, v]) => `<div><span>${k}</span><strong>${v ?? "—"}</strong></div>`).join("");
    $("replayEvalTag").textContent = `STEP ${int(replay.step)}${s.full_game === false ? " · CAPPED" : " · FULL GAME"}`;
    $("replaySlider").max = Math.max(0, (replay.frames || []).length - 1);
    $("replaySlider").value = state.replayIndex;
    $("replayFrameLabel").textContent = `${state.replayIndex} / ${Math.max(0, (replay.frames || []).length - 1)}`;
    const f0 = replay.frames?.[0];
    $("timelineNow").textContent = f0 ? `frame 0 · ${f0.action_name || "—"} · r ${num(f0.reward, 1)}` : "frame —";
    drawTimeline();
    drawCreditMap();
  }

  function renderReplayFrame() {
    if (!state.replay) return;
    renderBoard();
    const f = state.replay.frames?.[state.replayIndex];
    if (!f) return;
    $("replayFrameLabel").textContent = `${state.replayIndex} / ${Math.max(0, (state.replay.frames || []).length - 1)}`;
    $("timelineNow").textContent = `frame ${state.replayIndex} · ${f.action_name || ""} · r ${num(f.reward, 1)}`;
    drawTimeline();
  }

  function drawTimeline() {
    const canvas = $("timelineChart");
    if (!canvas || !state.replay) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width, H = rect.height;
    const frames = state.replay.frames || [];
    ctx.clearRect(0, 0, W, H);
    if (!frames.length) return;
    const m = { top: 12, right: 8, bottom: 18, left: 26 };
    const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    const rewards = frames.map((f) => Number(f.reward) || 0);
    const vals = frames.map((f) => (f.v === null || f.v === undefined ? null : Number(f.v))).filter((v) => Number.isFinite(v));
    let rmax = Math.max(1, ...rewards.map(Math.abs));
    let vmin = Math.min(0, ...vals), vmax = Math.max(1, ...vals);
    const vpad = (vmax - vmin) * .1 || 1; vmin -= vpad; vmax += vpad;
    const X = (i) => m.left + (frames.length === 1 ? iw / 2 : i * iw / (frames.length - 1));
    const YR = (v) => m.top + ih / 2 - (v / rmax) * (ih / 2);
    const YV = (v) => m.top + ih - ((v - vmin) / (vmax - vmin)) * ih;
    ctx.strokeStyle = "rgba(90,112,150,.3)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(m.left, YR(0)); ctx.lineTo(m.left + iw, YR(0)); ctx.stroke();
    // reward stems
    for (let i = 0; i < frames.length; i++) {
      const r = rewards[i];
      if (!r) continue;
      ctx.strokeStyle = r >= 0 ? "rgba(123,241,168,.55)" : "rgba(255,84,112,.55)";
      ctx.beginPath(); ctx.moveTo(X(i), YR(0)); ctx.lineTo(X(i), YR(r)); ctx.stroke();
    }
    // V line
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < frames.length; i++) {
      const v = frames[i].v === null || frames[i].v === undefined ? NaN : Number(frames[i].v);
      if (!Number.isFinite(v)) { started = false; continue; }
      const x = X(i), y = YV(v);
      started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
    }
    ctx.strokeStyle = "rgba(92,225,230,.9)"; ctx.lineWidth = 1.2; ctx.stroke();
    // playhead
    if (state.mode === "replay" && frames.length) {
      const x = X(state.replayIndex);
      ctx.strokeStyle = "rgba(255,221,87,.9)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, m.top); ctx.lineTo(x, m.top + ih); ctx.stroke();
      ctx.fillStyle = "#ffdd57"; ctx.beginPath(); ctx.arc(x, m.top, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#657390"; ctx.font = '9px "SFMono-Regular", Menlo, monospace'; ctx.textAlign = "left";
    ctx.fillText("reward / V(s)", m.left, m.top - 1);
  }

  function drawCreditMap() {
    const canvas = $("creditMap");
    if (!canvas || !state.maze) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.width * (464 / 420) * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width, H = W * (464 / 420);
    ctx.clearRect(0, 0, W, H);
    const cell = Math.min((W - 12) / 28, (H - 12) / 31);
    const ox = (W - cell * 28) / 2, oy = (H - cell * 31) / 2;
    ctx.fillStyle = "#070b14"; ctx.fillRect(ox, oy, cell * 28, cell * 31);
    const map = state.snapshot?.normalized_credit || null;
    const visits = state.snapshot?.visit_map || null;
    let max = 1e-9;
    if (map) for (const row of map) for (const v of row) if (v !== null) max = Math.max(max, Math.abs(Number(v)));
    for (let r = 0; r < 31; r++) {
      for (let c = 0; c < 28; c++) {
        const x = ox + c * cell, y = oy + r * cell;
        if (state.maze.walls[r][c]) {
          ctx.fillStyle = "#0e1832";
          ctx.fillRect(x + .4, y + .4, cell - .8, cell - .8);
          continue;
        }
        const v = map?.[r]?.[c];
        if (v !== null && v !== undefined && Math.abs(v) > 1e-8) {
          const t = v / max;
          ctx.fillStyle = t >= 0 ? `rgba(255,221,87,${Math.min(.9, .15 + Math.abs(t) * .8)})` : `rgba(255,84,112,${Math.min(.9, .15 + Math.abs(t) * .8)})`;
          ctx.fillRect(x, y, cell, cell);
        } else if (visits?.[r]?.[c]) {
          ctx.fillStyle = "rgba(55,77,125,.3)"; ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    // path line
    const frames = state.replay?.frames || [];
    if (frames.length) {
      ctx.beginPath();
      frames.forEach((f, i) => {
        const x = ox + f.x * cell, y = oy + f.y * cell;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.strokeStyle = "rgba(213,228,252,.4)"; ctx.lineWidth = .8; ctx.stroke();
    }
    $("creditMeta").textContent = map ? "normalised · episode path" : "none";
  }

  // ---------------------------------------------------------------- playback
  function togglePlayback() {
    if (!state.replay) { toast("No replay available."); return; }
    if (state.playing) { stopPlayback(); return; }
    if (state.mode !== "replay") {
      state.mode = "replay"; $("modeReplay").classList.add("active"); $("modeLive").classList.remove("active");
    }
    if (state.replayIndex >= (state.replay.frames || []).length - 1) state.replayIndex = 0;
    startPlayback();
  }

  function startPlayback() {
    if (!state.replay) return;
    state.playing = true;
    $("replayPlay").textContent = "❚❚";
    const max = (state.replay.frames || []).length - 1;
    const baseMs = 180; // 1x reads one decision every 180 ms
    const started = performance.now();
    const startIndex = state.replayIndex;
    state.playTimer = setInterval(() => {
      if (!state.playing) return;
      const advanced = Math.floor(((performance.now() - started) / baseMs) * state.speed);
      const next = Math.min(max, startIndex + advanced);
      if (next !== state.replayIndex) {
        state.replayIndex = next;
        renderBoard(); renderReplayFrame();
      }
      if (next >= max) stopPlayback();
    }, 16);
  }

  function stopPlayback() {
    state.playing = false;
    if (state.playTimer) clearInterval(state.playTimer);
    state.playTimer = null;
    const btn = $("replayPlay"); if (btn) btn.textContent = "▶";
  }

  function setReplayIndex(i) {
    if (!state.replay) return;
    state.mode = "replay";
    $("modeReplay").classList.add("active"); $("modeLive").classList.remove("active");
    const max = Math.max(0, (state.replay.frames || []).length - 1);
    state.replayIndex = Math.max(0, Math.min(max, i));
    renderBoard(); renderReplayFrame();
  }

  // ------------------------------------------------------------ level ladder
  function renderLevels() {
    const el = $("levelLadder");
    if (!el) return;
    const latestByLevel = new Map();
    for (const row of state.metrics) {
      if (row.kind !== "eval" || row.level === undefined) continue;
      const level = Number(row.level);
      const prior = latestByLevel.get(level);
      if (!prior || Number(row.step) >= Number(prior.step)) latestByLevel.set(level, row);
    }
    const recorded = state.levels?.levels || [];
    for (const row of recorded) latestByLevel.set(Number(row.level), { ...latestByLevel.get(Number(row.level)), ...row });
    const liveLevel = Number(state.live?.state?.level ?? latestEval()?.level ?? 1);
    const maxLevel = Math.max(
      1,
      ...state.metrics.filter((r) => r.kind === "train").map((r) => Number(r.level) || 0),
      ...state.episodes.filter((r) => r.kind === "train").map((r) => Number(r.level) || 0),
      liveLevel,
    );
    const shown = 21;
    const evaluated = [...latestByLevel.keys()].length;
    const cleared = [...latestByLevel.values()].filter((row) => row.cleared).length;
    const best = Math.max(0, ...[...latestByLevel.values()].map((row) => Number(row.score) || 0));
    $("levelMeta").textContent = `LEVEL SWEEP · ${evaluated} EVALUATED · ${cleared} CLEARED`;
    $("levelSummary").innerHTML = `
      <div>MAX TRAINING LEVEL <strong>L${maxLevel}</strong></div>
      <div>LEVELS EVALUATED <strong>${evaluated}</strong></div>
      <div>BOARDS CLEARED <strong>${cleared}</strong></div>
      <div>BEST LEVEL SCORE <strong>${best ? int(best) : "—"}</strong></div>
      <div>SPEED TARGET <strong>${state.manifest?.config?.train?.speed ? state.manifest.config.train.speed + "×" : "MAX"}</strong></div>`;
    const tiles = [];
    for (let level = 1; level <= shown; level++) {
      const row = latestByLevel.get(level);
      const pellets = row ? Number(row.pellets_eaten ?? 0) : 0;
      const fill = Math.max(0, Math.min(100, (pellets / 244) * 100));
      const current = level === liveLevel ? " current" : "";
      const evaluatedClass = row ? " evaluated" : " locked";
      tiles.push(`<div class="level-tile${evaluatedClass}${current}" style="--fill:${fill}%" title="Level ${level}">
        <div class="lt-num">L${String(level).padStart(2, "0")}</div>
        ${row ? `<div class="lt-score">${int(row.score)}</div><div class="lt-pellets">${pellets}/244 · ${row.deaths ?? 0} deaths</div>` : `<div class="lt-pellets">not evaluated</div>`}
        ${row && row.cleared ? '<span class="lt-tag">CLEARED</span>' : ""}
      </div>`);
    }
    el.innerHTML = tiles.join("");
  }

  // ---------------------------------------------------------------- ladder
  function renderLadder() {
    const el = $("ladder");
    const current = state.manifest?.algorithm;
    el.innerHTML = LADDER.map((r) => {
      const runs = state.runs.filter((run) => run.algorithm === r.algo);
      const best = runs.reduce((acc, run) => Math.max(acc, Number(run.summary?.final_eval?.score ?? 0)), 0);
      const active = current === r.algo;
      const complete = runs.some((run) => run.status === "completed");
      const e = runs.find((run) => run.status === "completed") || runs[0];
      return `<div class="rung ${active ? "active" : ""} ${complete ? "complete" : ""}">
        <div class="rung-top"><span>${r.idx}</span><span>${complete ? "LOGGED" : "PLANNED"}</span></div>
        <h4>${r.name}</h4><p>${r.desc}</p>
        <div class="rung-score">eval ${best ? int(best) : "—"}</div>
        <div class="rung-bar"><i style="width:${best ? Math.min(100, best / 20) : 0}%"></i></div>
        <small>${e ? `${escapeHtml(e.id)} · ${int(e.summary?.step)} steps · L${e.summary?.max_level ?? "—"}` : "no run artifact yet"}</small>
      </div>`;
    }).join("");
    // Attach click-to-run on rungs with a recorded run.
    qsa(".rung", el).forEach((node, i) => {
      const r = LADDER[i];
      const run = state.runs.find((x) => x.algorithm === r.algo);
      if (run) { node.style.cursor = "pointer"; node.addEventListener("click", () => selectRun(run.id)); }
    });
  }

  // ---------------------------------------------------------------- method
  function renderMethod() {
    const m = state.manifest;
    if (!m) return;
    const meta = algoMeta(m.algorithm);
    $("algoTitle").textContent = meta.label;
    $("algoTag").textContent = meta.family.toUpperCase();
    $("algoDescription").textContent = meta.desc;
    $("mechanismGrid").innerHTML = meta.mech.map(([k, v]) => `<div class="mechanism"><span>${k}</span><strong>${v}</strong></div>`).join("");
    const cfg = m.config || {};
    const agent = cfg.agent || {};
    const train = cfg.train || {};
    const env = cfg.env || {};
    const rows = [
      ["algorithm", m.algorithm], ["seed", train.seed], ["reward mode", env.reward_mode],
      ["level pool", train.levels || train.start_level], ["eval levels", train.eval_levels],
      ["speed target", train.speed ? `${train.speed}x` : "unthrottled"],
      ["learning rate", agent.lr], ["gamma", agent.gamma], ["batch", agent.batch_size],
      ["replay", agent.replay_capacity], ["target sync", agent.target_update],
      ["n-step", agent.n_step], ["dueling", boolLabel(agent.dueling)], ["distributional", boolLabel(agent.distributional)],
      ["device", cfg.device], ["torch", cfg.torch], ["host", cfg.host],
    ].filter(([, v]) => v !== undefined && v !== null && v !== "");
    $("configTable").innerHTML = rows.map(([k, v]) => `<div class="config-row"><span>${escapeHtml(k)}</span><strong>${escapeHtml(String(v))}</strong></div>`).join("");
    const levels = train.levels || train.start_level || 1;
    const speed = train.speed ? train.speed : "unthrottled";
    $("resumeCommand").textContent = `pacman-rl continue --run-id ${m.id} --steps 100000 --levels ${levels} --speed ${speed} --minutes 480`;
  }

  function boolLabel(v) {
    if (v === true) return "yes";
    if (v === false) return "no";
    return v;
  }

  // ---------------------------------------------------------------- palette
  function sequentialColor(t) {
    const stops = [[8, 17, 48], [34, 68, 180], [92, 225, 230], [255, 221, 87]];
    return rampColor(t, stops);
  }
  function divergingColor(t) {
    const stops = [[255, 84, 112], [32, 49, 83], [10, 18, 38], [33, 77, 111], [255, 221, 87]];
    return rampColor(t, stops);
  }
  function rampColor(t, stops) {
    t = Math.max(0, Math.min(1, t));
    const x = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    const f = x - i;
    const a = stops[i], b = stops[i + 1];
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
  }
  function hexA(hex, a) {
    if (!hex || !hex.startsWith("#")) return hex || "transparent";
    const h = hex.slice(1);
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // Expose a tiny diagnostic surface for browser tests and the console.
  window.PACLAB = { state, selectRun, renderBoard, renderCharts, replayGameState };
})();
