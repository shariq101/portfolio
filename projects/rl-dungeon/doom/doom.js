// doom.js — Freedoom page controller.
// Real WAD geometry, first-person software renderer, and two points of view:
// the learning agent's camera, or the player's own.

(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var maps = null;
  var env = null;
  var agent = null;
  var renderer = null;
  var minimap = null;
  var charts = {};

  var mode = "agent";
  var algo = "PPO";
  var stage = "E1M1";
  var speed = 2;

  var episode = 0;
  var epReturn = 0;
  var avgReturn = 0;
  var returnHistory = [];
  var exits = 0;
  var deaths = 0;
  var bestReturn = -Infinity;

  var liveV = 0;
  var liveA = 0;
  var liveProbs = new Float32Array(8);

  var lastFrame = 0;
  var lastUi = 0;
  var lastChart = 0;
  var lastRender = 0;
  var playerAccum = 0;
  var PLAYER_TIC = 1000 / 35;

  var keys = Object.create(null);
  var firePulse = false;
  var fireCooldown = 0;
  var pointerLocked = false;
  var sessionEnded = false;
  var resetTimer = 0;
  /* ---------------------------------------------------------------- boot */

  function boot() {
    renderer = new FPRenderer($("viewport"));
    minimap = new MiniMap($("minimap"));
    charts.return = new Chart($("chartReturn"), [
      { key: "ret", label: "RETURN", color: "#b4552d", width: 1.5, data: [] },
      { key: "avg", label: "MEAN", color: "#7f8b93", width: 1, data: [] },
    ]);
    charts.va = new Chart($("chartVA"), [
      { key: "v", label: "V", color: "#b99253", width: 1.2, data: [] },
      { key: "a", label: "A", color: "#5e7d6a", width: 1.2, data: [] },
    ]);

    window.addEventListener("resize", resizeAll);
    bindControls();
    loadWad();
  }

  async function loadWad() {
    try {
      maps = await WAD.fetchWad("data/freedoom1.wad", function (done, total) {
        var pct = total ? Math.round((done / total) * 100) : 0;
        $("loadFill").style.width = pct + "%";
        $("loadPct").textContent = pct + "% · " + (done / 1048576).toFixed(1) + " MB";
      });
      $("loadPct").textContent = "Building texture tables…";
      await nextFrame();
      renderer.setGraphics(WAD.loadGraphics());
      buildStageSelect();
      startSession();
      resizeAll();
      $("loadPct").textContent = "Ready.";
      $("loader").style.display = "none";
      $("runMeta").textContent = "TRAINING · LIVE";
      lastFrame = performance.now();
      loop();
      setInterval(loop, 16);
    } catch (err) {
      $("loadPct").textContent = "";
      var box = $("loadError");
      box.hidden = false;
      box.textContent = "Could not load the Freedoom WAD: " + err.message;
    }
  }

  function nextFrame() {
    return new Promise(function (resolve) { setTimeout(resolve, 40); });
  }

  function resizeAll() {
    if (renderer) renderer.resize();
    if (minimap) minimap.resize();
    if (charts.return) charts.return.resize();
    if (charts.va) charts.va.resize();
    if (env) {
      renderer.draw(env);
      minimap.draw(env);
    }
  }

  /* ------------------------------------------------------------- session */

  function startSession() {
    var map = maps.filter(function (m) { return m.name === stage; })[0] || maps[0];
    stage = map.name;
    env = new DoomEnv(map, { frameSkip: 4, timeout: 2600 });
    agent = new AGENTS[algo](26, 8, { lr: 8e-4, gamma: 0.99, entropyCoef: 0.04 });
    renderer.setMap(map);

    episode = 0;
    epReturn = 0;
    avgReturn = 0;
    returnHistory.length = 0;
    exits = 0;
    deaths = 0;
    bestReturn = -Infinity;
    liveV = 0;
    liveA = 0;
    liveProbs = new Float32Array(8);
    sessionEnded = false;
    firePulse = false;
    fireCooldown = 0;
    clearTimeout(resetTimer);

    charts.return.clear();
    charts.va.clear();
    $("eventFeed").innerHTML = '<p class="empty">Waiting for the first episode.</p>';
    $("sessionOutcome").textContent = "—";
    $("deathNote").hidden = true;
    $("stageSelect").value = map.name;
    $("stageName").textContent = map.name;
    $("mapMeta").textContent = map.name + " · " + map.lineCount.toLocaleString() + " lines";
    $("algoSelect").value = algo;
    syncMode();
    updateUI(true);
    drawCharts();
  }

  function syncMode() {
    var isPlayer = mode === "player";
    document.body.classList.toggle("is-player", isPlayer);
    $("modeAgent").classList.toggle("is-active", !isPlayer);
    $("modeAgent").setAttribute("aria-selected", String(!isPlayer));
    $("modePlayer").classList.toggle("is-active", isPlayer);
    $("modePlayer").setAttribute("aria-selected", String(isPlayer));
    $("povBadge").textContent = isPlayer ? "YOUR POV · LIVE" : "AGENT POV · LIVE";
    $("algoSelect").disabled = isPlayer;
    $("speedSelect").disabled = isPlayer;
    $("runMeta").textContent = isPlayer ? "AGENT PAUSED" : "TRAINING · LIVE";
    $("liveDot").classList.toggle("on", !isPlayer);
    if (!isPlayer && document.pointerLockElement) document.exitPointerLock();
  }

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    keys = Object.create(null);
    firePulse = false;
    if (env) env.reset();
    epReturn = 0;
    sessionEnded = false;
    clearTimeout(resetTimer);
    $("deathNote").hidden = true;
    syncMode();
    updateUI(true);
  }

  /* --------------------------------------------------------------- agent */

  function agentStep() {
    if (!env || env.done) return;
    var obs = env.observe();
    var out = agent.act(obs);
    var res = env.step(out.action);

    liveV = out.value || 0;
    if (out.probs) liveProbs = out.probs;
    epReturn += res.reward;

    var vNext = 0;
    if (!res.done) {
      if (algo === "DQN") {
        var q = agent.net.forward(res.obs);
        vNext = -Infinity;
        for (var i = 0; i < q.length; i++) if (q[i] > vNext) vNext = q[i];
      } else {
        vNext = agent.net.forward(res.obs).value;
      }
    }
    liveA = res.reward + (res.done ? 0 : 0.99 * vNext) - liveV;

    agent.observe(obs, out.action, res.reward, res.obs, res.done, out.raw);
    if (env.tic % 8 === 0) env.trail.push({ x: env.px, y: env.py });

    if (res.done) finishEpisode();
  }

  function finishEpisode() {
    var info = env.info();
    episode++;
    returnHistory.push(info.totalReward);
    if (returnHistory.length > 400) returnHistory.shift();
    var recent = returnHistory.slice(-20);
    avgReturn = recent.reduce(function (s, v) { return s + v; }, 0) / recent.length;

    charts.return.push({ ret: info.totalReward, avg: avgReturn });
    var m = agent.metrics() || {};
    charts.va.push({
      v: algo === "DQN" ? (m.q !== undefined ? m.q : liveV) : (m.value !== undefined ? m.value : liveV),
      a: m.advantage !== undefined ? m.advantage : liveA,
    });

    if (info.outcome === "exit") exits++;
    else if (info.outcome === "death") deaths++;
    bestReturn = Math.max(bestReturn, info.totalReward);
    logEvent(info);

    env.reset();
    epReturn = 0;
    firePulse = false;
    drawCharts();
  }

  /* --------------------------------------------------------------- player */

  function playerTic() {
    if (!env || env.done) return;
    if (fireCooldown > 0) fireCooldown--;

    var action = 7;
    if (firePulse && fireCooldown <= 0) {
      action = 6;
      firePulse = false;
      fireCooldown = 9;
    } else if (keys.KeyW || keys.ArrowUp) action = 2;
    else if (keys.KeyS || keys.ArrowDown) action = 3;
    else if (keys.KeyA) action = 4;
    else if (keys.KeyD) action = 5;
    else if (keys.ArrowLeft || keys.KeyQ) action = 0;
    else if (keys.ArrowRight || keys.KeyE) action = 1;
    else if (keys.KeyF) action = 7;

    env.tic++;
    env.simTic(action);
    env.moving = action === 2 || action === 3 || action === 4 || action === 5;
    if (env.tic % 8 === 0) env.trail.push({ x: env.px, y: env.py });

    if (env.done) endPlayerEpisode();
  }

  function endPlayerEpisode() {
    if (sessionEnded) return;
    sessionEnded = true;
    var note = $("deathNote");
    note.hidden = false;
    if (env.outcome === "exit") {
      note.textContent = "Exit reached.";
      exits++;
    } else if (env.outcome === "death") {
      note.textContent = "You died.";
      deaths++;
    } else {
      note.textContent = "Out of time.";
    }
    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () {
      if (mode !== "player") return;
      env.reset();
      epReturn = 0;
      sessionEnded = false;
      note.hidden = true;
      keys = Object.create(null);
    }, 2400);
  }

  /* ----------------------------------------------------------------- loop */

  function loop() {
    var now = performance.now();
    if (!lastFrame) lastFrame = now;
    var dt = Math.min(80, now - lastFrame);
    lastFrame = now;

    if (env) {
      if (mode === "agent") {
        for (var i = 0; i < speed; i++) {
          if (!env || env.done) break;
          agentStep();
        }
      } else if (!sessionEnded) {
        playerAccum += dt;
        var guard = 0;
        while (playerAccum >= PLAYER_TIC && guard < 5) {
          playerTic();
          playerAccum -= PLAYER_TIC;
          guard++;
        }
      }

      if (!lastRender || now - lastRender > 32) {
        renderer.draw(env);
        lastRender = now;
      }
      if (now - lastUi > 110) {
        updateUI();
        minimap.draw(env);
        lastUi = now;
      }
      if (now - lastChart > 520) {
        drawCharts();
        lastChart = now;
      }
    }
  }

  /* ------------------------------------------------------------------- ui */

  function updateUI(force) {
    if (!env) return;
    var info = env.info();
    var m = agent ? agent.metrics() || {} : {};

    $("ticLabel").textContent = "TIC " + info.tic;
    $("hudHealth").textContent = Math.max(0, Math.round(info.health));
    $("hudArmor").textContent = Math.round(info.armor);
    $("hudBullets").textContent = info.bullets;
    $("hudKills").textContent = info.kills;
    $("hudDist").textContent = Math.round(info.distToExit) + " u";
    $("hudStatus").textContent = env.done ? (env.outcome || "done") : "Alive";

    $("epLabel").textContent = mode === "player" ? "MANUAL" : "EP " + episode;
    $("mReturn").textContent = epReturn.toFixed(1);
    $("mAvg").textContent = avgReturn.toFixed(1);
    $("mValue").textContent = fmt(algo === "DQN" && m.q !== undefined ? m.q : liveV, 3);
    $("mAdv").textContent = fmt(liveA, 3);
    $("mLoss").textContent = m.loss !== undefined ? fmt(m.loss, 4) : "—";
    $("mEntropy").textContent = m.entropy !== undefined ? fmt(m.entropy, 2) : "—";
    $("mUpdates").textContent = m.updateCount !== undefined ? m.updateCount : 0;
    $("policyMeta").textContent = algo === "DQN"
      ? "ε-greedy " + (m.eps !== undefined ? m.eps.toFixed(2) : "—")
      : "softmax";

    $("sEpisodes").textContent = episode;
    $("sExits").textContent = exits;
    $("sDeaths").textContent = deaths;
    $("sBest").textContent = isFinite(bestReturn) ? bestReturn.toFixed(1) : "—";
    $("sessionOutcome").textContent = (env.outcome || "alive").toUpperCase();

    var hi = 0;
    for (var i = 1; i < liveProbs.length; i++) if (liveProbs[i] > liveProbs[hi]) hi = i;
    var rows = document.querySelectorAll("#actionRows .d-action");
    for (var j = 0; j < rows.length; j++) {
      var p = liveProbs[j] || 0;
      rows[j].querySelector("i").style.width = (p * 100).toFixed(1) + "%";
      rows[j].querySelector("b").textContent = Math.round(p * 100) + "%";
      rows[j].classList.toggle("is-taken", j === hi);
    }
    $("actionName").textContent = ACTIONS[hi] || "—";
    if (force) {
      renderer.draw(env);
      minimap.draw(env);
    }
  }

  function fmt(n, d) {
    if (n === undefined || n === null || !isFinite(n)) return "—";
    if (Math.abs(n) >= 100) return n.toFixed(0);
    if (Math.abs(n) >= 10) return n.toFixed(1);
    return n.toFixed(d === undefined ? 2 : d);
  }

  function drawCharts() {
    if (charts.return) charts.return.draw();
    if (charts.va) charts.va.draw();
  }

  function logEvent(info) {
    var feed = $("eventFeed");
    var empty = feed.querySelector(".empty");
    if (empty) empty.remove();
    var div = document.createElement("div");
    div.className = "event " + (info.outcome || "timeout");
    var label = info.outcome === "exit" ? "Exit" : info.outcome === "death" ? "Death" : "Timeout";
    div.innerHTML = "<span>E" + episode + " · " + label + "</span><b>" +
      info.totalReward.toFixed(1) + "</b><em>" + info.kills + " kills</em>";
    feed.insertBefore(div, feed.firstChild);
    while (feed.children.length > 6) feed.removeChild(feed.lastChild);
  }

  /* --------------------------------------------------------------- setup */

  function buildStageSelect() {
    var sel = $("stageSelect");
    sel.innerHTML = "";
    for (var i = 0; i < maps.length; i++) {
      var opt = document.createElement("option");
      opt.value = maps[i].name;
      opt.textContent = maps[i].name + " · " + maps[i].monsterCount + " monsters";
      sel.appendChild(opt);
    }
  }

  function buildActionRows() {
    var host = $("actionRows");
    host.innerHTML = "";
    for (var i = 0; i < ACTIONS.length; i++) {
      var row = document.createElement("div");
      row.className = "d-action";
      row.innerHTML = '<span class="d-name">' + ACTIONS[i] + '</span>' +
        '<span class="d-track"><i></i></span><b>0%</b>';
      host.appendChild(row);
    }
  }

  function bindControls() {
    buildActionRows();

    $("modeAgent").addEventListener("click", function () { setMode("agent"); });
    $("modePlayer").addEventListener("click", function () { setMode("player"); });

    $("algoSelect").addEventListener("change", function (e) {
      algo = e.target.value;
      if (maps) startSession();
    });

    $("speedSelect").addEventListener("change", function (e) {
      speed = parseInt(e.target.value, 10) || 2;
    });

    $("restartBtn").addEventListener("click", function () {
      if (!env) return;
      env.reset();
      epReturn = 0;
      sessionEnded = false;
      $("deathNote").hidden = true;
      keys = Object.create(null);
    });

    $("stageSelect").addEventListener("change", function (e) {
      stage = e.target.value;
      if (maps) startSession();
    });

    $("prevStage").addEventListener("click", function () { stepStage(-1); });
    $("nextStage").addEventListener("click", function () { stepStage(1); });
    var view = $("viewport");
    view.addEventListener("click", function () {
      if (mode !== "player") return;
      if (document.pointerLockElement === view) {
        firePulse = true;
      } else if (view.requestPointerLock) {
        view.requestPointerLock();
      }
    });
    view.addEventListener("mousedown", function () {
      if (mode === "player" && document.pointerLockElement === view) firePulse = true;
    });

    document.addEventListener("pointerlockchange", function () {
      pointerLocked = document.pointerLockElement === view;
      $("lockHint").hidden = pointerLocked;
    });

    document.addEventListener("mousemove", function (e) {
      if (mode !== "player" || !pointerLocked || !env) return;
      env.pangle += e.movementX * 0.0022;
    });

    window.addEventListener("keydown", function (e) {
      if (mode !== "player") return;
      if (e.code === "Space" || e.code.indexOf("Arrow") === 0) e.preventDefault();
      keys[e.code] = true;
      if (e.code === "Space") firePulse = true;
    });

    window.addEventListener("keyup", function (e) {
      keys[e.code] = false;
    });

    window.addEventListener("blur", function () { keys = Object.create(null); });

    document.addEventListener("visibilitychange", function () {
      lastFrame = performance.now();
    });
  }

  function stepStage(dir) {
    var idx = 0;
    for (var i = 0; i < maps.length; i++) if (maps[i].name === stage) idx = i;
    idx = (idx + dir + maps.length) % maps.length;
    stage = maps[idx].name;
    startSession();
  }

  boot();
})();
