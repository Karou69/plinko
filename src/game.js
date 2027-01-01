"use strict";
(function () {
  const C = globalThis.PlinkoCore;
  const $ = (id) => document.getElementById(id);
  const canvas = $("board");
  const ctx = canvas.getContext("2d");
  const boardWrap = canvas.parentElement || canvas;
  // Plansza dopasowana do wolnego miejsca: sloty nigdy nie wychodzą poza ekran,
  // niezależnie od wysokości telefonu i paska statusu.
  function fitBoard() {
    const availW = boardWrap.clientWidth || 360;
    const availH = boardWrap.clientHeight || 480;
    const w = Math.max(180, Math.min(availW, availH * 420 / 640));
    canvas.style.width = w + "px";
    canvas.style.height = (w * 640 / 420) + "px";
    canvas.__cw = w; canvas.__ch = w * 640 / 420;
  }
  window.addEventListener("resize", fitBoard);
  window.addEventListener("orientationchange", () => setTimeout(fitBoard, 60));
  // Audyt layoutu do symulacji: wysokości chrome z CSS, reszta dla planszy.
  globalThis.__plinkoLayout = function (vw, vh, insetTop, insetBottom) {
    const short = vh <= 760;
    // Domyślnie symulowany pasek statusu + gesty POCO; na urządzeniu insets
    // dokłada natywny shell i env(safe-area-inset-*).
    const padTop = 6 + (insetTop == null ? 26 : insetTop);
    const padBottom = 6 + (insetBottom == null ? 16 : insetBottom), gap = 6;
    const topbar = short ? 36 : 42, resources = 46, heat = short ? 34 : 52;
    const banner = short ? 52 : 66, controls = vh <= 950 ? (short ? 92 : 102) : 132, tabs = short ? 42 : 46;
    const chrome = padTop + padBottom + topbar + resources + heat + banner + controls + tabs + gap * 7;
    const boardH = Math.max(0, vh - chrome);
    const boardW = Math.min(vw - 16, boardH * 420 / 640);
    const usedBoardH = boardW * 640 / 420;
    const boardTop = padTop + topbar + resources + heat + banner + gap * 4;
    return { vw, vh, titleTop: padTop, boardW: Math.round(boardW), boardH: Math.round(usedBoardH),
      boardTop, boardBottom: Math.round(boardTop + usedBoardH),
      controlsBottom: vh - padBottom - tabs - gap, tabsBottom: vh - padBottom,
      fits: boardTop + usedBoardH + controls + tabs + gap * 3 + padBottom <= vh + 1 };
  };

  // ---------- Zapis i migracja ----------
  function loadGame() {
    let legacyText = null;
    for (const key of C.LEGACY_KEYS) {
      try {
        const v = localStorage.getItem(key);
        if (v) { legacyText = v; break; }
      } catch (_) {}
    }
    let raw = null;
    try { raw = localStorage.getItem(C.SAVE_KEY); } catch (_) {}
    const state = C.parseSave(raw, legacyText, Date.now());
    if (!raw && legacyText && state.migratedFrom) {
      try { localStorage.setItem(C.LEGACY_KEYS[0] + "_backup", legacyText); } catch (_) {}
    }
    return state;
  }

  let state = loadGame();
  const offlineReport = C.applyOffline(state, Date.now());
  let board = C.createBoard(state);
  let balls = [];
  let particles = [];
  let floats = [];
  let runtime = { bubbles: {}, rng: Math.random };
  let selectedMaterial = "standard";
  let aimX = 210;
  let charging = false;
  let chargeStarted = 0;
  let power = 0;
  let dropCooldown = 0;
  let autoTimer = 0;
  let _matSig = "", _bannerSig = "", _grad = null, _gradH = 0;
  let dropCounter = 0;
  let activeTab = "contracts";
  let activeTree = "research";
  let selectedModuleType = "bumper";
  let selectedSocket = "s0";
  let muted = false;
  try { muted = localStorage.getItem("plinko_rebuild_muted") === "1"; } catch (_) {}
  let saveTimer = 0;
  let toastTimer = 0;

  function save(force) {
    const now = Date.now();
    if (!force && now - saveTimer < 1500) return;
    saveTimer = now;
    state.lastSavedAt = now;
    try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  // ---------- Motyw: minimalistyczny Dark / prawdziwy AMOLED (#000) ----------
  const PALETTES = {
    dark: { bg:"#0d1117", aim:"rgba(148,163,184,.45)", emitter:"#161c26", emitterLine:"#3d4a61",
      peg:"#5b6b82", socket:"rgba(22,28,38,.9)", socketEmpty:"rgba(13,17,23,.6)", socketLine:"#46536a",
      socketEmptyLine:"#232b38", hpBg:"#0b0e13", slotCenter:"rgba(232,169,61,.14)", slotEdge:"rgba(251,113,133,.07)",
      slot:"rgba(148,163,184,.05)", slotLine:"#232b38", slotText:"#c9d1d9", slotMuted:"#7d8590",
      accent:"#e8a93d", shadow:6 },
    amoled: { bg:"#000000", aim:"rgba(125,133,144,.5)", emitter:"#000000", emitterLine:"#2a2f36",
      peg:"#3d444d", socket:"#000000", socketEmpty:"#000000", socketLine:"#2a2f36",
      socketEmptyLine:"#171a1f", hpBg:"#000000", slotCenter:"rgba(232,169,61,.10)", slotEdge:"rgba(251,113,133,.05)",
      slot:"rgba(255,255,255,.02)", slotLine:"#171a1f", slotText:"#c9d1d9", slotMuted:"#6e7681",
      accent:"#e8a93d", shadow:0 }
  };
  let palette = PALETTES[state.theme === "amoled" ? "amoled" : "dark"];
  function applyTheme() {
    const amoled = state.theme === "amoled";
    palette = amoled ? PALETTES.amoled : PALETTES.dark;
    const rootEl = document.documentElement;
    if (rootEl) {
      if (rootEl.dataset) rootEl.dataset.theme = amoled ? "amoled" : "dark";
      if (rootEl.setAttribute) rootEl.setAttribute("data-theme", amoled ? "amoled" : "dark");
    }
    if (document.querySelector) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", amoled ? "#000000" : "#0b0e13");
    }
    const btn = $("themeBtn");
    if (btn) {
      btn.textContent = amoled ? "AMOLED" : "Dark";
      if (btn.setAttribute) btn.setAttribute("aria-pressed", amoled ? "true" : "false");
    }
  }

  function toast(text, ms) {
    const el = $("toast");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms || 3400);
  }

  // ---------- Dźwięk ----------
  let audioCtx = null;
  function beep(freq, dur, gain) {
    if (muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = freq;
      o.type = "sine";
      g.gain.value = gain || 0.035;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (dur || 0.08));
      o.stop(audioCtx.currentTime + (dur || 0.08));
    } catch (_) {}
  }

  // ---------- Natywny rdzeń WASM (C++20) z fallbackiem JS ----------
  const nativeCore = { ready: false, exports: null, memory: null };
  function initNativeCore() {
    const b64 = globalThis.PlinkoNativeWasmBase64;
    if (!b64 || typeof WebAssembly === "undefined") return;
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      WebAssembly.instantiate(bytes, {}).then((result) => {
        nativeCore.exports = result.instance.exports;
        nativeCore.memory = result.instance.exports.memory;
        nativeCore.ready = true;
        syncNativePegs();
      }).catch(() => { nativeCore.ready = false; });
    } catch (_) { nativeCore.ready = false; }
  }
  function syncNativePegs() {
    if (!nativeCore.ready) return;
    const ex = nativeCore.exports;
    const pegPtr = ex.plinko_pegs_ptr();
    const stride = ex.plinko_peg_stride();
    const view = new DataView(nativeCore.memory.buffer);
    board.pegs.slice(0, ex.plinko_max_pegs()).forEach((peg, i) => {
      const off = pegPtr + i * stride;
      view.setFloat32(off, peg.x, true);
      view.setFloat32(off + 4, peg.y, true);
      view.setFloat32(off + 8, peg.r, true);
    });
  }
  function nativeStep(dt) {
    const ex = nativeCore.exports;
    const ballPtr = ex.plinko_balls_ptr();
    const stride = ex.plinko_ball_stride() >> 2;
    const f32 = new Float32Array(nativeCore.memory.buffer);
    const i32 = new Int32Array(nativeCore.memory.buffer);
    const base = ballPtr >> 2;
    const galaxy = C.GALAXIES[state.galaxy] || C.GALAXIES.none;
    const heavyAir = state.activeContract && state.activeContract.rule === "heavy_air" ? 1.3 : 1;
    const mutGrav = state.activeMutation === "heavy_air_rich" ? 1.25 : 1;
    let n = 0;
    const maxB = ex.plinko_max_balls();
    for (let i = 0; i < balls.length && n < maxB; i++) {
      const ball = balls[i];
      if (ball.settled || ball.captured > 0) { ball._nativeIndex = -1; continue; }
      const off = base + n * stride;
      const mat = C.MATERIALS[ball.material];
      f32[off] = ball.x; f32[off + 1] = ball.y; f32[off + 2] = ball.vx; f32[off + 3] = ball.vy;
      f32[off + 4] = ball.r;
      f32[off + 5] = mat.restitution * galaxy.restitution;
      f32[off + 6] = mat.gravity * galaxy.gravity * heavyAir * mutGrav;
      i32[off + 7] = 1; i32[off + 8] = 0;
      ball._nativeIndex = n++;
    }
    ex.plinko_set_counts(n, Math.min(board.pegs.length, ex.plinko_max_pegs()));
    let magnetic = state.galaxy === "magnetic" ? (state.stage % 2 ? 34 : -34) : 0;
    if (state.activeMutation === "magnetic_drift") magnetic += 42;
    ex.plinko_step(dt, 620, magnetic, C.BOARD.width);
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i];
      if (ball._nativeIndex < 0) continue;
      const off = base + ball._nativeIndex * stride;
      ball.x = f32[off]; ball.y = f32[off + 1]; ball.vx = f32[off + 2]; ball.vy = f32[off + 3];
      ball._pegHits = i32[off + 8];
      if (ball.material === "light") ball.vx += Math.sin(ball.age * 5.1) * 18 * dt;
      if (state.activeMutation === "gravity_well" && ball.y > 400) ball.vx += (210 - ball.x) * 1.1 * dt;
    }
  }

  // ---------- Rozgrywka ----------
  function rebuildBoard() {
    board = C.createBoard(state);
    syncNativePegs();
  }

  function dropBall(automated) {
    if (balls.filter((b) => !b.settled).length >= C.maxActiveBalls(state)) {
      if (!automated) toast("Za dużo aktywnych kulek. Poczekaj, aż spadną.");
      return false;
    }
    if (dropCooldown > 0 && !automated) return false;
    const material = automated ? "standard" : selectedMaterial;
    const usePower = automated ? 0.3 : power;
    const result = C.consumeDrop(state, material, usePower, automated);
    if (!result.ok) {
      if (!automated) toast(result.reason);
      return false;
    }
    dropCooldown = automated ? 0 : 1.15;
    dropCounter += 1;
    const ball = C.createBall(state, {
      x: automated && C.hasNode(state, "cores", "smart_auto") ? 210 + (Math.random() * 2 - 1) * 55 : aimX,
      material, power: usePower, automated, rng: Math.random
    });
    ball.overheated = !!result.overheated;
    balls.push(ball);
    const twin = state.galaxy === "twin" ? dropCounter % 3 === 0
      : C.hasNode(state, "cores", "twin_core") && dropCounter % 4 === 0;
    if (twin && balls.length < C.maxActiveBalls(state) + 1) {
      const child = C.createBall(state, { x: C.BOARD.width - ball.x, material, power: usePower, automated, rng: Math.random, countsForContract: false });
      child.valueMult *= 0.65;
      child.overheated = ball.overheated;
      balls.push(child);
      toast("Bliźniacza kulka!");
    }
    if (state.activeMutation === "splitter_echo" && dropCounter % 5 === 0) {
      const echo = C.createBall(state, { x: ball.x + 24, material: "standard", power: usePower * 0.8, automated, rng: Math.random, countsForContract: false });
      echo.valueMult *= 0.55;
      balls.push(echo);
      state.heat = Math.min(100, state.heat + 3);
    }
    if (result.overheated) {
      const over = C.triggerOverheat(state);
      toast(`PRZEGRZANIE! Reaktor zablokowany na ${over.lock} s, moduły uszkodzone.`, 4600);
      beep(120, 0.35, 0.07);
      burst(ball.x, 80, "#fb7185", 26);
    } else {
      beep(automated ? 320 : 440 + usePower * 260, 0.07, 0.03);
    }
    power = 0;
    save(false);
    refreshUI();
    return true;
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < Math.min(count, 28); i++) {
      if (particles.length > 90) particles.shift();
      particles.push({
        x, y, vx: (Math.random() * 2 - 1) * 130, vy: -Math.random() * 150,
        life: 0.55 + Math.random() * 0.4, color
      });
    }
  }

  function settleBall(ball) {
    const coins = C.payoutForBall(state, ball);
    const result = C.settleBall(state, {
      coins, slotIndex: ball.slotIndex, events: ball.events,
      material: ball.material, heatAtSettle: state.heat, overheated: !!ball.overheated,
      contractId: ball.contractId, countsForContract: ball.countsForContract !== false
    });
    const slotX = (ball.slotIndex + 0.5) * (C.BOARD.width / 7);
    floats.push({ x: slotX, y: 600, text: "+" + result.coins, life: 1.1, color: ball.slotIndex === 3 ? "#f5b841" : "#e2e8f0" });
    if (floats.length > 18) floats.shift();
    burst(slotX, 596, ball.slotIndex === 3 ? "#f5b841" : "#38bdf8", ball.slotIndex === 3 ? 22 : 9);
    beep(ball.slotIndex === 3 ? 880 : 520, 0.09, 0.04);
    for (const msg of result.messages) toast(msg);
    if (result.contractResult) {
      toast(result.contractResult.message, 5200);
      if (result.contractResult.success) beep(990, 0.18, 0.05);
      rebuildBoard();
    }
    save(true);
    refreshUI();
  }

  function stepPhysics(dt) {
    if (nativeCore.ready) nativeStep(dt);
    const spawned = [];
    for (const ball of balls) {
      if (ball.settled) continue;
      const events = C.stepBall(state, board, ball, dt, runtime, nativeCore.ready && ball.captured <= 0
        ? { externalIntegrate: true, pegHits: ball._pegHits || 0 }
        : undefined);
      ball._pegHits = 0;
      for (const ev of events) {
        if (ev === "bumper") beep(660, 0.05, 0.025);
        if (ev === "bubble") burst(ball.x, ball.y, "#38bdf8", 8);
        if (ev === "portal") burst(ball.x, ball.y, "#c084fc", 10);
      }
      if (ball.spawnChild) {
        ball.spawnChild = false;
        const child = { ...ball, x: ball.x + 14, vx: -ball.vx * 0.7 + 60, vy: Math.abs(ball.vy) * 0.5, valueMult: ball.valueMult, bonusCoins: 0, countsForContract: false, events: [...ball.events], hitCooldowns: {}, splitDone: true, settled: false };
        spawned.push(child);
      }
      if (ball.settled) settleBall(ball);
    }
    balls.push(...spawned);
    balls = balls.filter((b) => !b.settled);
    if (state.heat >= 100 && state.overheatLock <= 0) {
      const over = C.triggerOverheat(state);
      toast(`PRZEGRZANIE! Reaktor zablokowany na ${over.lock} s, moduły uszkodzone.`, 4600);
    }
  }

  // ---------- Render planszy ----------
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 420;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssW * (640 / 420) * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW; canvas.height = targetH;
    }
    ctx.setTransform(canvas.width / 420, 0, 0, canvas.height / 640, 0, 0);
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, 420, 640);

    // Emitter i celownik
    ctx.strokeStyle = palette.aim;
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.moveTo(aimX, 66); ctx.lineTo(aimX, 150); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = palette.emitter;
    ctx.strokeStyle = palette.emitterLine;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(aimX - 24, 34, 48, 24, 9); else ctx.rect(aimX - 24, 34, 48, 24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.MATERIALS[selectedMaterial].color;
    ctx.beginPath(); ctx.arc(aimX, 46, 8 + power * 3, 0, Math.PI * 2); ctx.fill();
    if (charging) {
      ctx.fillStyle = palette.accent;
      ctx.fillRect(aimX - 24, 28, 48 * power, 4);
    }

    // Kołki
    ctx.fillStyle = palette.peg;
    for (const peg of board.pegs) {
      ctx.beginPath(); ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2); ctx.fill();
    }

    // Gniazda i moduły
    for (const socket of C.SOCKETS) {
      const placed = state.placedModules[socket.id];
      ctx.beginPath();
      ctx.arc(socket.x, socket.y, 21, 0, Math.PI * 2);
      ctx.fillStyle = placed ? palette.socket : palette.socketEmpty;
      ctx.fill();
      ctx.strokeStyle = activeTab === "table" && selectedSocket === socket.id ? palette.accent : placed ? palette.socketLine : palette.socketEmptyLine;
      ctx.setLineDash(placed ? [] : [4, 5]);
      ctx.stroke(); ctx.setLineDash([]);
      if (placed) {
        const def = C.MODULES[placed.type];
        const broken = placed.hp <= 0;
        ctx.font = "19px system-ui";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.globalAlpha = broken ? 0.35 : 1;
        ctx.fillText(def.icon, socket.x, socket.y - 2);
        ctx.globalAlpha = 1;
        const maxHp = C.moduleMaxHp(state, placed.type);
        ctx.fillStyle = palette.hpBg; ctx.fillRect(socket.x - 16, socket.y + 15, 32, 4);
        ctx.fillStyle = broken ? "#fb7185" : "#34d399";
        ctx.fillRect(socket.x - 16, socket.y + 15, 32 * Math.max(0, placed.hp / maxHp), 4);
        if (placed.type === "bubble" && (runtime.bubbles[socket.id] || 0) > 0) {
          ctx.fillStyle = "rgba(56,189,248,.25)";
          ctx.beginPath(); ctx.arc(socket.x, socket.y, 17, 0, Math.PI * 2); ctx.fill();
        }
      } else if (activeTab === "table") {
        ctx.fillStyle = palette.slotMuted; ctx.font = "16px system-ui";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("+", socket.x, socket.y);
      }
    }

    // Sloty
    const slotW = 420 / 7;
    for (let i = 0; i < 7; i++) {
      const center = i === 3;
      ctx.fillStyle = center ? palette.slotCenter : i === 0 || i === 6 ? palette.slotEdge : palette.slot;
      ctx.fillRect(i * slotW + 2, 586, slotW - 4, 48);
      ctx.strokeStyle = center ? palette.accent : palette.slotLine;
      ctx.strokeRect(i * slotW + 2, 586, slotW - 4, 48);
      ctx.fillStyle = center ? palette.accent : palette.slotText;
      ctx.font = "bold 13px system-ui"; ctx.textAlign = "center";
      ctx.fillText("×" + C.BOARD.slotMultipliers[i], i * slotW + slotW / 2, 606);
      ctx.font = "10px system-ui"; ctx.fillStyle = palette.slotMuted;
      ctx.fillText(center ? "ŚRODEK" : i === 0 || i === 6 ? "krawędź" : "", i * slotW + slotW / 2, 622);
    }

    // Kulki
    for (const ball of balls) {
      const mat = C.MATERIALS[ball.material];
      ctx.fillStyle = mat.color;
      ctx.shadowColor = mat.color; ctx.shadowBlur = palette.shadow;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.beginPath(); ctx.arc(ball.x - ball.r * 0.3, ball.y - ball.r * 0.3, ball.r * 0.28, 0, Math.PI * 2); ctx.fill();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.font = "bold 16px system-ui"; ctx.textAlign = "center";
    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    if (state.overheatLock > 0) {
      ctx.fillStyle = "rgba(80,10,20,.42)";
      ctx.fillRect(0, 0, 420, 640);
      ctx.fillStyle = "#fecdd3"; ctx.font = "bold 22px system-ui"; ctx.textAlign = "center";
      ctx.fillText("PRZEGRZANIE " + state.overheatLock.toFixed(1) + " s", 210, 320);
    }
  }

  // ---------- UI ----------
  function fmt(n) {
    n = Math.floor(n);
    if (n < 10000) return String(n);
    const units = ["", "K", "M", "B", "T", "Qa", "Qi"];
    let i = 0;
    while (n >= 10000 && i < units.length - 1) { n /= 1000; i++; }
    return n.toFixed(n >= 100 ? 0 : 1) + units[i];
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function refreshHUD() {
    $("stageLabel").textContent = state.stage;
    $("signalLabel").textContent = state.signals + "/3";
    $("coinsLabel").textContent = fmt(state.coins);
    $("partsLabel").textContent = fmt(state.parts);
    $("ballsLabel").textContent = state.balls + "/" + C.maxBalls(state);
    $("regenLabel").textContent = state.balls >= C.maxBalls(state) ? "kulki pełne" :
      "kulka za " + Math.max(0, C.regenSeconds(state) - state.regenTimer).toFixed(0) + " s";
    $("sparksLabel").textContent = fmt(state.sparks);
    $("coresLabel").textContent = fmt(state.cores);
    $("heatLabel").textContent = Math.round(state.heat) + "%";
    $("heatFill").style.width = state.heat + "%";
    $("heatBonus").textContent = "premia ×" + C.heatPayoutMultiplier(state, state.heat).toFixed(2);
    $("heatHint").textContent = state.overheatLock > 0
      ? "Reaktor zablokowany po przegrzaniu. Chłodnice i czas pomagają."
      : state.heat >= 75 ? "Uwaga: rozrzut jest duży, przegrzanie blisko."
      : state.heat >= 45 ? "Strefa ryzyka: dobra premia, ale celowanie trudniejsze."
      : "Gorący reaktor płaci więcej, ale rozrzuca kulki. 100% = przegrzanie.";
    $("soundBtn").textContent = muted ? "—" : "♪";
    const dropBtn = $("dropBtn");
    dropBtn.disabled = state.balls <= 0 || state.overheatLock > 0;
    $("powerLabel").textContent = charging ? "moc " + Math.round(power * 100) + "% — puść!" :
      state.overheatLock > 0 ? "blokada " + state.overheatLock.toFixed(1) + " s" :
      dropCooldown > 0 ? "podajnik…" : "moc 0%";
    renderMaterials();
    renderContractBanner();
  }

  function renderMaterials() {
    const sig = selectedMaterial + "|" + state.materials.heavy + "," + state.materials.light + "," + state.materials.copper + "|" + (state.stage >= 2);
    if (sig === _matSig) return;
    _matSig = sig;
    const row = $("materialRow");
    row.innerHTML = Object.values(C.MATERIALS).map((mat) => {
      const count = mat.id === "standard" ? "∞" : (state.materials[mat.id] || 0);
      const locked = mat.id === "copper" && state.stage < 2;
      return `<button type="button" class="material-btn ${selectedMaterial === mat.id ? "active" : ""}"
        data-action="material" data-id="${mat.id}" ${locked || (mat.id !== "standard" && count <= 0) ? "disabled" : ""}>
        <strong>${mat.icon} ${esc(mat.name)}</strong>${locked ? "etap 2" : "zapas: " + count}
      </button>`;
    }).join("");
  }

  function contractProgressText(c) {
    if (!c) return "";
    if (c.type === "sequence") return `Sekwencja ${c.progress}/${c.target} · kulki ${c.ballsLeft}/${c.totalBalls}`;
    if (c.type === "precision") return `Środek ${c.progress}/${c.target} · krawędzie ${c.edges}/${c.edgeLimit} · kulki ${c.ballsLeft}`;
    return `Postęp ${Math.floor(c.progress)}/${c.target} monet · kulki ${c.ballsLeft}/${c.totalBalls}`;
  }

  function renderContractBanner() {
    const c = state.activeContract;
    const sig = c ? c.id + "|" + c.progress + "|" + c.ballsLeft + "|" + c.edges : "none|" + state.signals;
    if (sig === _bannerSig) return;
    _bannerSig = sig;
    const el = $("contractBanner");
    if (c) {
      const pct = Math.min(100, (c.progress / Math.max(1, c.target)) * 100);
      el.innerHTML = `<div class="kicker">${c.boss ? "👑 Boss-kontrakt" : "📜 Aktywny kontrakt"} · stawka ${c.stake} monet</div>
        <h2>${esc(c.title)}</h2><p>${esc(c.desc)}</p>
        <p><strong>${esc(contractProgressText(c))}</strong> · nagroda ${c.rewardCoins} monet + ${c.rewardParts} części</p>
        <div class="progress"><i style="width:${pct}%"></i></div>`;
    } else {
      const next = state.signals >= 3 ? "Boss jest dostępny w kontraktach. Stół zablokuje się na czas bossa."
        : `Zdobądź ${3 - state.signals} sygnały z kontraktów, żeby odblokować bossa etapu ${state.stage}.`;
      el.innerHTML = `<div class="kicker">🎯 Cel etapu ${state.stage}</div>
        <h2>${state.signals >= 3 ? "Czas na bossa" : "Wybierz kontrakt"}</h2>
        <p>${esc(next)} Bez kontraktu możesz farmić monety, ale bez części i sygnałów.</p>`;
    }
  }

  function panelContracts() {
    if (state.activeContract) {
      const c = state.activeContract;
      return `<h2>Aktywny kontrakt</h2><p class="sub">Stawka już zapłacona. Porażka ją zabiera, sukces daje części i sygnał do bossa.</p>
        <div class="card ${c.boss ? "boss" : ""}"><h4>${esc(c.title)}</h4><p>${esc(c.desc)}</p>
        <div class="meta"><span class="pill">${esc(contractProgressText(c))}</span>
        <span class="pill">Nagroda ${c.rewardCoins} 🪙 + ${c.rewardParts} ⚙️</span></div>
        <button class="danger-btn" data-action="abandon">Porzuć kontrakt (tracisz stawkę)</button></div>
        ${masteryHtml()}`;
    }
    return `<h2>Kontrakty</h2><p class="sub">Wybierz 1 z 3. Anomalie są trudniejsze, ale płacą lepiej. Trzy sygnały odblokowują bossa.</p>
      ${state.offers.map((c) => `<div class="card ${c.boss ? "boss" : ""}">
        <h4>${c.boss ? "👑 " : ""}${esc(c.title)}${c.anomaly ? " · anomalia" : ""}</h4><p>${esc(c.desc)}</p>
        <div class="meta"><span class="pill">Stawka ${c.stake} 🪙</span><span class="pill">${c.totalBalls} kulek</span>
        <span class="pill">Nagroda ${c.rewardCoins} 🪙 + ${c.rewardParts} ⚙️</span></div>
        <button class="primary-btn" data-action="start-contract" data-id="${c.id}" ${state.coins < c.stake ? "disabled" : ""}>
          ${state.coins < c.stake ? "Brakuje monet na stawkę" : "Przyjmij kontrakt"}</button></div>`).join("")}
      <button class="ghost-btn" data-action="reroll" ${state.coins < 6 + state.stage * 4 ? "disabled" : ""}>Losuj inne kontrakty (${6 + state.stage * 4} monet)</button>
      ${masteryHtml()}`;
  }

  function masteryHtml() {
    const moduleRows = Object.values(C.MODULES)
      .map((m) => ({ m, lvl: C.masteryLevel(state, "modules", m.id), xp: (state.mastery.modules || {})[m.id] || 0 }))
      .filter((x) => x.xp > 0);
    const materialRows = Object.values(C.MATERIALS)
      .map((m) => ({ m, lvl: C.masteryLevel(state, "materials", m.id), xp: (state.mastery.materials || {})[m.id] || 0 }))
      .filter((x) => x.xp > 0);
    if (!moduleRows.length && !materialRows.length) return "";
    return `<h3>Mistrzostwo</h3><div class="card"><p>${
      [...moduleRows, ...materialRows].map((x) => `${x.m.icon} ${esc(x.m.name)}: poziom ${x.lvl} (${x.xp} XP)`).join("<br>")
    }</p></div>`;
  }

  function panelIdle() {
    const rates = C.idleRates(state);
    return `<h2>Idle / generatory</h2>
      <p class="sub">Generatory zarabiają w tle i offline, ale nie robią kontraktów. Aktywne kulki, ciepło i bossowie nadal dają przewagę.</p>
      <div class="rate-line"><span>Produkcja teraz</span><strong>${rates.coinsPerSec.toFixed(2)} monet/s · ${rates.partsPerMin.toFixed(2)} części/min</strong></div>
      <p class="sub" style="margin-top:8px">Offline: ${Math.round(C.offlineEfficiency(state) * 100)}% wydajności, limit ${Math.round(C.offlineCapSeconds(state) / 3600)} h. Po powrocie zobaczysz raport.</p>
      ${Object.values(C.GENERATORS).map((g) => {
        const owned = state.generators[g.id] || 0;
        const cost = C.generatorCost(state, g.id);
        const locked = state.highestStage < g.unlockStage;
        return `<div class="card"><h4>${g.icon} ${esc(g.name)} ${owned ? "×" + owned : ""}</h4><p>${esc(g.desc)}</p>
          <div class="meta"><span class="pill">${g.coinsPerSec} monet/s${g.partsPerMin ? " · " + g.partsPerMin + " części/min" : ""}</span>
          <span class="pill">Kamienie milowe ×2 przy 10/25/50/100</span></div>
          <button class="primary-btn" data-action="buy-generator" data-id="${g.id}" ${locked || state.coins < cost ? "disabled" : ""}>
            ${locked ? "Odblokowanie: etap " + g.unlockStage : "Kup za " + fmt(cost) + " monet"}</button></div>`;
      }).join("")}
      <h3>Automatyzacja zrzutu</h3>
      <div class="card"><p>${state.automation.unlocked
        ? "Auto-zrzut działa wolno, tylko standardowe kulki, wypłata -28%. Ustaw limit ciepła i rezerwę kulek."
        : "Odblokuj w drzewie badań (Auto-zrzut) albo drzewie Rdzeni. To późna nagroda, nie zamiennik gry."}</p>
        ${state.automation.unlocked ? `<div class="meta">
          <span class="pill">Stan: ${state.automation.on ? "WŁĄCZONY" : "wyłączony"}</span>
          <span class="pill">Limit ciepła ${state.automation.heatCap}%</span>
          <span class="pill">Rezerwa ${state.automation.reserve} kulek</span></div>
          <button class="primary-btn" data-action="toggle-auto">${state.automation.on ? "Wyłącz auto-zrzut" : "Włącz auto-zrzut"}</button>
          <button class="ghost-btn" data-action="auto-heat">Zmień limit ciepła</button>
          <button class="ghost-btn" data-action="auto-reserve">Zmień rezerwę</button>` : ""}
      </div>`;
  }

  function panelTable() {
    const placed = state.placedModules[selectedSocket];
    return `<h2>Budowa stołu</h2>
      <p class="sub">Wybierz moduł, potem gniazdo na planszy albo poniżej. Przestawianie jest darmowe między kontraktami; podczas bossa stół jest zablokowany. Moduły zużywają się i trzeba je naprawiać.</p>
      <div class="socket-grid">${C.SOCKETS.map((s) => {
        const p = state.placedModules[s.id];
        return `<button type="button" class="socket-btn ${p ? "filled" : ""} ${selectedSocket === s.id ? "selected" : ""} ${p && p.hp <= 0 ? "broken" : ""}"
          data-action="socket" data-id="${s.id}">${p ? C.MODULES[p.type].icon + "<br>" + esc(C.MODULES[p.type].name) + "<br>HP " + Math.ceil(p.hp) : "+<br>puste"}</button>`;
      }).join("")}</div>
      <div class="card"><h4>Wybrane gniazdo</h4><p>${placed
        ? `${C.MODULES[placed.type].icon} ${esc(C.MODULES[placed.type].name)} — ${esc(C.MODULES[placed.type].desc)}`
        : "Puste. Wybierz moduł z listy i postaw go tutaj."}</p>
        ${placed ? `<button class="ghost-btn" data-action="remove-module">Zdejmij moduł</button>
          <button class="ghost-btn" data-action="repair-module">Napraw za monety</button>
          <button class="danger-btn" data-action="scrap-module">Rozbierz na części</button>`
        : `<button class="primary-btn" data-action="place-module">Postaw: ${esc(C.MODULES[selectedModuleType].name)}</button>`}
      </div>
      <h3>Moduły</h3>
      ${Object.values(C.MODULES).map((m) => {
        const owned = state.ownedModules[m.id] || 0;
        const free = C.availableModuleCount(state, m.id);
        const cost = C.moduleCostParts(state, m.id);
        const locked = state.highestStage < m.unlockStage;
        return `<div class="card"><h4>${m.icon} ${esc(m.name)} · wolne ${free}/${owned}</h4><p>${esc(m.desc)}</p>
          <div class="meta"><span class="pill">Koszt ${cost} części</span><span class="pill">HP ${C.moduleMaxHp(state, m.id)}</span>
          <span class="pill">Mistrzostwo ${C.masteryLevel(state, "modules", m.id)}</span></div>
          <button class="ghost-btn" data-action="select-module" data-id="${m.id}" ${selectedModuleType === m.id ? "disabled" : ""}>
            ${selectedModuleType === m.id ? "Wybrany do postawienia" : "Wybierz do postawienia"}</button>
          <button class="primary-btn" data-action="buy-module" data-id="${m.id}" ${locked || state.parts < cost ? "disabled" : ""}>
            ${locked ? "Etap " + m.unlockStage : "Kup moduł"}</button></div>`;
      }).join("")}
      <h3>Kulki specjalne</h3>
      ${["heavy", "light", "copper"].map((id) => {
        const mat = C.MATERIALS[id];
        const cost = C.materialCraftCost(state, id);
        return `<div class="card"><h4>${mat.icon} ${esc(mat.name)} · zapas ${state.materials[id] || 0}</h4><p>${esc(mat.desc)}</p>
          <button class="primary-btn" data-action="craft" data-id="${id}" ${state.parts < cost || (id === "copper" && state.highestStage < 2) ? "disabled" : ""}>
            Wytwórz 2 za ${cost} części</button></div>`;
      }).join("")}`;
  }

  function panelTrees() {
    const treeButtons = [
      ["build", "🧭 Build"], ["research", "🔬 Badania"], ["sparks", "⚡ Iskry"],
      ["cores", "💠 Rdzenie"], ["challenges", "🏆 Wyzwania"]
    ];
    let body = "";
    if (activeTree === "build") {
      body = `<p class="sub">Wybory wykluczające się w biegu. Zmiana buildu kosztuje monety i 2 części.</p>` +
        C.UPGRADE_PAIRS.map((pair) => `<h3>${esc(pair.title)}</h3><div class="choice-grid">${
          pair.options.map((o) => {
            const selected = state.upgrades[pair.id] === o.id;
            const switching = state.upgrades[pair.id] && !selected;
            const cost = switching ? Math.ceil(o.cost * 0.45) : o.cost;
            return `<div class="choice-card ${selected ? "selected" : ""}"><h4>${o.icon} ${esc(o.name)}</h4><p>${esc(o.desc)}</p>
              <button class="primary-btn" data-action="upgrade" data-pair="${pair.id}" data-id="${o.id}"
                ${selected || state.coins < cost ? "disabled" : ""}>${selected ? "Wybrane" : (switching ? "Zmień za " : "Wybierz za ") + cost + " monet"}</button></div>`;
          }).join("")}</div>`).join("");
    } else {
      const tree = C.TREES[activeTree];
      const balance = state[tree.currency] || 0;
      body = `<p class="sub">${esc(tree.name)} · ${esc(tree.reset)} · masz ${fmt(balance)} ${esc(tree.currencyLabel)}.</p>` +
        tree.nodes.map((node) => {
          const owned = C.hasNode(state, activeTree, node.id);
          const reqMet = node.req.every((r) => C.hasNode(state, activeTree, r));
          return `<div class="card node ${owned ? "owned" : reqMet ? "" : "locked"}">
            <div class="branch">${esc(node.branch)}</div>
            <h4>${node.icon} ${esc(node.name)} ${owned ? "✓" : ""}</h4><p>${esc(node.desc)}</p>
            ${node.req.length ? `<div class="meta"><span class="pill">Wymaga: ${node.req.map((r) => esc(tree.nodes.find((n) => n.id === r).name)).join(", ")}</span></div>` : ""}
            <button class="primary-btn" data-action="tree-node" data-tree="${activeTree}" data-id="${node.id}"
              ${owned || !reqMet || balance < node.cost ? "disabled" : ""}>
              ${owned ? "Kupione" : !reqMet ? "Zablokowane" : "Kup za " + node.cost + " " + esc(tree.currencyLabel)}</button></div>`;
        }).join("");
    }
    return `<h2>Drzewa rozwoju</h2>
      <div class="tree-tabs">${treeButtons.map(([id, label]) =>
        `<button type="button" data-action="tree-tab" data-id="${id}" class="${activeTree === id ? "active" : ""}">${label}</button>`).join("")}</div>
      ${body}`;
  }

  function panelPrestige() {
    const gain = C.prestigeGain(state);
    return `<h2>Prestiż, doktryny i galaktyki</h2>
      <p class="sub">Prestiż resetuje etap, monety, generatory, badania i build. Zostają moduły, mistrzostwo, drzewo Iskier/Rdzeni/wyzwań. Wybierasz doktrynę na następny bieg.</p>
      <div class="card"><h4>Prestiż teraz: ${gain > 0 ? "+" + gain + " Iskier" : "niedostępny"}</h4>
        <p>${gain > 0 ? "Wybierz doktrynę poniżej, żeby wykonać prestiż." : "Wymaga etapu 5 albo 20000 monet zdobytych w biegu. Teraz: etap " + state.stage + ", monety biegu " + fmt(state.runCoins) + "."}</p>
        <div class="meta"><span class="pill">Prestiże: ${state.prestiges}</span><span class="pill">Doktryna: ${state.doctrine ? esc(C.DOCTRINES[state.doctrine].name) : "brak"}</span></div>
      </div>
      <div class="grid2">${Object.values(C.DOCTRINES).map((d) => `
        <div class="choice-card ${state.doctrine === d.id ? "selected" : ""}"><h4>${d.icon} ${esc(d.name)}</h4>
          <p>${esc(d.desc)}</p><p>Biegów: ${(state.doctrineRuns || {})[d.id] || 0}</p>
          <button class="primary-btn" data-action="prestige" data-id="${d.id}" ${gain <= 0 ? "disabled" : ""}>Prestiż jako ${esc(d.name)}</button></div>`).join("")}
      </div>
      <h3>Galaktyka biegu</h3>
      <p class="sub">Galaktykę wybierasz na początku biegu po pierwszym prestiżu. Boss etapu 5 w galaktyce daje Rdzeń.</p>
      ${Object.values(C.GALAXIES).map((g) => `<div class="card ${state.galaxy === g.id ? "node owned" : ""}">
        <h4>${g.icon} ${esc(g.name)} ${state.galaxiesDone.includes(g.id) ? "✓ ukończona" : ""}</h4><p>${esc(g.desc)}</p>
        <button class="ghost-btn" data-action="galaxy" data-id="${g.id}" ${state.galaxy === g.id ? "disabled" : ""}>
          ${state.galaxy === g.id ? "Aktywna" : "Wybierz na ten bieg"}</button></div>`).join("")}
      <h3>Zapis</h3>
      <div class="card"><p>Reset kasuje tylko zapis przebudowy. Stary zapis sprzed przebudowy zostaje.</p>
      <button class="danger-btn" data-action="reset-save">Reset zapisu przebudowy</button></div>
      <h3>Statystyki</h3>
      <div class="card"><p>Zrzuty: ${state.drops} · środek: ${state.centerHits} · kontrakty: ${state.contractsDone} wygranych / ${state.contractsFailed} oblane<br>
      Bossowie: ${state.bossesDone} · przegrzania: ${state.overheats} · najwyższy etap: ${state.highestStage}<br>
      Rdzeń fizyki: ${nativeCore.ready ? "C++20 / WebAssembly" : "JS (fallback)"}</p></div>`;
  }

  let panelOpen = false;
  function setPanel(open) {
    panelOpen = open;
    $("panel").classList.toggle("open", open);
    document.querySelectorAll(".tabs button").forEach((b) =>
      b.classList.toggle("active", open && b.dataset.tab === activeTab));
  }
  function renderPanel() {
    const panel = $("panel");
    if (activeTab === "contracts") panel.innerHTML = panelContracts();
    else if (activeTab === "idle") panel.innerHTML = panelIdle();
    else if (activeTab === "table") panel.innerHTML = panelTable();
    else if (activeTab === "trees") panel.innerHTML = panelTrees();
    else panel.innerHTML = panelPrestige();
    panel.innerHTML = '<button type="button" class="panel-close" data-action="close-panel" aria-label="Zamknij panel">✕</button>' + panel.innerHTML;
    document.querySelectorAll(".tabs button").forEach((b) =>
      b.classList.toggle("active", panelOpen && b.dataset.tab === activeTab));
  }

  function refreshUI() {
    refreshHUD();
    renderPanel();
  }

  function handleResult(result, successText) {
    if (!result.ok) { toast(result.reason || "Nie da się."); return false; }
    if (successText) toast(successText);
    rebuildBoard();
    save(true);
    refreshUI();
    return true;
  }

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (action === "close-panel") setPanel(false);
    else if (action === "material") { selectedMaterial = id; refreshHUD(); }
    else if (action === "start-contract") {
      if (handleResult(C.startContract(state, id), "Kontrakt przyjęty. Powodzenia.")) setPanel(false);
    }
    else if (action === "abandon") handleResult(C.abandonContract(state), "Kontrakt porzucony.");
    else if (action === "reroll") {
      const cost = 6 + state.stage * 4;
      if (state.coins < cost) toast("Brakuje monet.");
      else { state.coins -= cost; C.refreshOffers(state); save(true); refreshUI(); }
    }
    else if (action === "buy-generator") handleResult(C.buyGenerator(state, id), "Generator kupiony. Idle pracuje w tle.");
    else if (action === "toggle-auto") { state.automation.on = !state.automation.on; save(true); refreshUI(); }
    else if (action === "auto-heat") {
      const caps = [30, 45, 60, 75];
      const idx = caps.indexOf(state.automation.heatCap);
      state.automation.heatCap = caps[(idx + 1) % caps.length];
      save(true); refreshUI();
    }
    else if (action === "auto-reserve") {
      state.automation.reserve = (state.automation.reserve + 1) % 6;
      save(true); refreshUI();
    }
    else if (action === "socket") { selectedSocket = id; renderPanel(); }
    else if (action === "select-module") { selectedModuleType = id; renderPanel(); }
    else if (action === "buy-module") handleResult(C.buyModule(state, id), "Moduł kupiony. Postaw go w gnieździe.");
    else if (action === "place-module") handleResult(C.placeModule(state, selectedSocket, selectedModuleType), "Moduł postawiony. Tor kulki się zmienił.");
    else if (action === "remove-module") handleResult(C.removeModule(state, selectedSocket, false), "Moduł zdjęty.");
    else if (action === "scrap-module") {
      const r = C.removeModule(state, selectedSocket, true);
      handleResult(r, r.ok ? "Rozebrano na +" + r.refund + " części." : null);
    }
    else if (action === "repair-module") handleResult(C.repairModule(state, selectedSocket), "Moduł naprawiony.");
    else if (action === "craft") handleResult(C.craftMaterial(state, id), "Wytworzono kulki specjalne.");
    else if (action === "tree-tab") { activeTree = id; renderPanel(); }
    else if (action === "tree-node") handleResult(C.buyTreeNode(state, btn.dataset.tree, id), "Węzeł drzewa kupiony.");
    else if (action === "upgrade") handleResult(C.chooseUpgrade(state, btn.dataset.pair, id), "Build zaktualizowany.");
    else if (action === "prestige") {
      if (!confirm("Wykonać prestiż? Etap, monety, generatory, badania i build zostaną zresetowane.")) return;
      const r = C.doPrestige(state, id);
      if (handleResult(r, r.ok ? `Prestiż! +${r.gain} Iskier. Doktryna: ${r.doctrine.name}.` : null)) {
        balls = []; activeTab = "contracts"; refreshUI();
      }
    }
    else if (action === "galaxy") handleResult(C.selectGalaxy(state, id), "Galaktyka wybrana na ten bieg.");
    else if (action === "reset-save") $("resetBtn").click();
  });

  document.querySelectorAll(".tabs button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (panelOpen && activeTab === btn.dataset.tab) { setPanel(false); return; }
      activeTab = btn.dataset.tab; renderPanel(); setPanel(true);
    });
  });
  $("contractBanner").addEventListener("click", () => {
    activeTab = "contracts"; renderPanel(); setPanel(true);
  });

  // ---------- Wejście ----------
  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * 420,
      y: (event.clientY - rect.top) / rect.height * 640
    };
  }
  canvas.addEventListener("pointerdown", (event) => {
    const pos = canvasPos(event);
    if (activeTab === "table") {
      let best = null, bestDist = 1e9;
      for (const s of C.SOCKETS) {
        const d = Math.hypot(s.x - pos.x, s.y - pos.y);
        if (d < bestDist) { bestDist = d; best = s; }
      }
      if (best && bestDist < 46) {
        selectedSocket = best.id;
        if (!state.placedModules[best.id] && C.availableModuleCount(state, selectedModuleType) > 0) {
          handleResult(C.placeModule(state, best.id, selectedModuleType), "Moduł postawiony na planszy.");
        } else renderPanel();
        return;
      }
    }
    aimX = C.clamp(pos.x, 36, 384);
    $("aimSlider").value = aimX;
    updateAimLabel();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.buttons && activeTab !== "table") {
      aimX = C.clamp(canvasPos(event).x, 36, 384);
      $("aimSlider").value = aimX;
      updateAimLabel();
    }
  });
  function updateAimLabel() {
    $("aimLabel").textContent = aimX < 150 ? "lewa" : aimX > 270 ? "prawa" : "środek";
  }
  $("aimSlider").addEventListener("input", (e) => { aimX = Number(e.target.value); updateAimLabel(); });

  const dropBtn = $("dropBtn");
  dropBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    charging = true; chargeStarted = performance.now(); power = 0;
    dropBtn.setPointerCapture(event.pointerId);
  });
  function releaseDrop() {
    if (!charging) return;
    charging = false;
    dropBall(false);
    refreshHUD();
  }
  dropBtn.addEventListener("pointerup", releaseDrop);
  dropBtn.addEventListener("pointercancel", () => { charging = false; power = 0; refreshHUD(); });
  $("ventBtn").addEventListener("click", () => {
    const r = C.ventHeat(state);
    handleResult(r, r.ok ? "Upust ciepła: -" + r.cooled + "%." : null);
  });
  $("themeBtn").addEventListener("click", () => {
    state.theme = state.theme === "amoled" ? "dark" : "amoled";
    applyTheme(); save(true); draw();
  });
  $("soundBtn").addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem("plinko_rebuild_muted", muted ? "1" : "0"); } catch (_) {}
    refreshHUD();
  });
  $("resetBtn").addEventListener("click", () => {
    if (!confirm("Zresetować zapis przebudowy? Stary zapis sprzed przebudowy nie zostanie skasowany.")) return;
    try { localStorage.removeItem(C.SAVE_KEY); } catch (_) {}
    const keepTheme = state.theme;
    state = C.defaultState(Date.now());
    state.theme = keepTheme;
    balls = []; rebuildBoard(); save(true); refreshUI();
    toast("Nowa gra. Pierwszy kontrakt czeka.");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") save(true);
    else {
      const report = C.applyOffline(state, Date.now());
      if (report.seconds > 120) {
        toast(`Dyżur ${Math.round(report.seconds / 60)} min: +${fmt(report.coins)} monet, +${report.parts} części, +${report.researchData || 0} danych.`, 9000);
        rebuildBoard();
      }
      save(true); refreshUI();
    }
  });
  window.addEventListener("pagehide", () => save(true));

  // ---------- Pętla ----------
  let lastTime = performance.now();
  let accumulator = 0;
  let uiTimer = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    if (charging) power = Math.min(1, (now - chargeStarted) / 900);
    if (dropCooldown > 0) dropCooldown -= dt;
    C.tick(state, dt);
    for (const key of Object.keys(runtime.bubbles)) {
      runtime.bubbles[key] = Math.max(0, runtime.bubbles[key] - dt);
    }
    if (state.automation.unlocked && state.automation.on) {
      autoTimer -= dt;
      if (autoTimer <= 0) {
        autoTimer = 4.5;
        if (!state.activeContract && state.heat < state.automation.heatCap && state.balls > state.automation.reserve) dropBall(true);
      }
    }
    accumulator += dt;
    const step = 1 / 120;
    let steps = 0;
    while (accumulator >= step && steps < 10) {
      stepPhysics(step);
      accumulator -= step;
      steps++;
    }
    if (steps >= 10) accumulator = 0;
    particles = particles.filter((p) => (p.life -= dt) > 0);
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
    floats = floats.filter((f) => (f.life -= dt) > 0);
    for (const f of floats) f.y -= 34 * dt;
    draw();
    uiTimer -= dt;
    if (uiTimer <= 0) { uiTimer = 0.25; refreshHUD(); save(false); }
    requestAnimationFrame(frame);
  }

  // ---------- Start ----------
  applyTheme();
  initNativeCore();
  rebuildBoard();
  refreshUI();
  fitBoard();
  requestAnimationFrame(fitBoard);
  updateAimLabel();
  if (offlineReport.seconds > 120 && (offlineReport.coins > 0 || offlineReport.parts > 0 || offlineReport.balls > 0 || offlineReport.researchData > 0)) {
    const mins = Math.round(offlineReport.seconds / 60);
    const hist = offlineReport.histogram && offlineReport.histogram.some((n) => n > 0)
      ? " Sloty: " + offlineReport.histogram.join("/") + "." : "";
    const seq = offlineReport.bestSequence ? ` Najlepsza sekwencja: slot ${offlineReport.bestSequence.slot + 1} ×${offlineReport.bestSequence.length}.` : "";
    const anomaly = offlineReport.anomaly ? " Anomalia: " + offlineReport.anomaly + "." : "";
    toast(`Dyżur ${mins} min (${Math.round(offlineReport.efficiency * 100)}%): +${fmt(offlineReport.coins)} monet, +${offlineReport.parts} części, +${offlineReport.researchData || 0} danych, +${offlineReport.balls} kulek${offlineReport.capped ? " (limit czasu)" : ""}.${hist}${seq}${anomaly} Mutacje czekają w Kontraktach.`, 12000);
    if (offlineReport.calibrationTarget > 0 && !state.activeContract) {
      state.offers.unshift({
        id: "calibration_" + Date.now(), type: "earn", boss: false, rule: null,
        title: "Seria kalibracyjna", desc: `Pobij wynik dyżuru: zarób ${offlineReport.calibrationTarget} monet w 5 kulkach.`,
        stake: 0, rewardCoins: Math.round(offlineReport.calibrationTarget * 0.5), rewardParts: 2,
        ballsLeft: 5, ballsTotal: 5, progress: 0, target: offlineReport.calibrationTarget,
        material: null, sequence: null, zone: null, edges: 0, edgeLimit: 99, stage: state.stage
      });
      refreshUI();
    }
  } else if (state.migratedFrom && state.drops === 0) {
    toast("Przeniesiono część postępu ze starego zapisu. Stary zapis został zachowany.", 5200);
  } else if (state.drops === 0) {
    toast("Wybierz kontrakt, celuj przeciąganiem i przytrzymaj zrzut, żeby naładować moc.", 5200);
  }
  save(true);
  requestAnimationFrame(frame);

  // Hak testowy do weryfikacji headless; nie wpływa na rozgrywkę.
  globalThis.__plinkoTest = {
    get state() { return state; },
    get balls() { return balls; },
    get nativeReady() { return nativeCore.ready; },
    drop: () => { power = 0.35; return dropBall(false); },
    toggleTheme: () => { $("themeBtn").click && $("themeBtn").click(); return state.theme; },
    setAim: (x) => { aimX = x; }
  };
})();
