"use strict";
(function () {
  const C = globalThis.PlinkoCore;
  const ownCat=(o,k)=>typeof k==="string"&&Object.hasOwn(o,k)?o[k]:undefined;
  const _elCache = new Map();
  const $ = (id) => { let el = _elCache.get(id); if (!el) { el = document.getElementById(id); if (el) _elCache.set(id, el); } return el; };
  // 120 Hz: textContent tylko przy zmianie (brak layout/style invalidation co HUD tick).
  const _setText = (el, v) => { v = String(v); if (el && el.textContent !== v) el.textContent = v; };
  const canvas = $("board");
  const ctx = canvas.getContext("2d");
  const boardWrap = canvas.parentElement || canvas;
  // Plansza dopasowana do wolnego miejsca: sloty nigdy nie wychodzą poza ekran,
  // niezależnie od wysokości telefonu i paska statusu.
  function fitBoard() {
    const availW = Math.max(0, (boardWrap.clientWidth || 360) - 2);
    const availH = Math.max(0, (boardWrap.clientHeight || 480) - 2);
    const w = Math.min(availW, availH * 420 / 640); // bez dolnego min: przy duzych insetach plansza ma sie zmniejszyc, nie wyjsc poza wrap
    canvas.style.width = w + "px";
    canvas.style.height = (w * 640 / 420) + "px";
    canvas.__cw = w; canvas.__ch = w * 640 / 420; _canvasRect = null;
  }
  window.addEventListener("resize", fitBoard);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fitBoard).observe(boardWrap);
  window.addEventListener("orientationchange", () => setTimeout(fitBoard, 60));
  // Layout mierzy harness screenshotow na prawdziwym DOM (CSSOM), nie stala tabela.

  // ---------- Zapis i migracja ----------
  function loadGame() {
    let legacyText = null, legacyKey = null;
    for (const key of C.LEGACY_KEYS) {
      try {
        const v = localStorage.getItem(key);
        if (v) { legacyText = v; legacyKey = key; break; }
      } catch (_) {}
    }
    let raw = null;
    try { raw = localStorage.getItem(C.SAVE_KEY); } catch (_) {}
    let state;
    const rawValid = (() => { try { return !!raw && C.isCompleteSave(JSON.parse(raw)); }
      catch (_) { return false; } })();
    if (raw && !rawValid) {
      // Uszkodzony zapis glowny: kopia do odzyskania + fallback na backup A/B,
      // nie cicha nowa gra, jesli backup istnieje.
      try { localStorage.setItem(C.SAVE_KEY + "_corrupt_backup", raw); } catch (_) {}
      let backup = null;
      try { backup = localStorage.getItem(C.SAVE_KEY + "_backup"); } catch (_) {}
      state = C.parseSave(backup, legacyText, Date.now(), legacyKey);
      state.saveRecoveredFromCorrupt = true;
      state.saveRecoveredFromBackup = !!backup;
    } else {
      try { state = C.parseSave(raw, legacyText, Date.now(), legacyKey); }
      catch (_) {
        let backup = null;
        try { backup = localStorage.getItem(C.SAVE_KEY + "_backup"); } catch (_) {}
        state = C.parseSave(backup, legacyText, Date.now(), legacyKey);
        state.saveRecoveredFromCorrupt = true;
        state.saveRecoveredFromBackup = !!backup;
      }
    }
    if (raw && raw.length > 2000000) {
      try { localStorage.setItem(C.SAVE_KEY + "_oversize_backup", raw.slice(0, 2000000)); } catch (_) {}
    }
    if (!raw && legacyText && state.migratedFrom) {
      try { localStorage.setItem((legacyKey || C.LEGACY_KEYS[0]) + "_backup", legacyText); } catch (_) {}
    }
    return state;
  }

  let state = loadGame();
  const _backupGuardDrops = state.saveRecoveredFromBackup ? state.drops : null;
  const exhaustedContract = C.settleExhaustedContract(state);
  const offlineReport = C.applyOffline(state, Date.now());
  // Zapis od razu po offline (save zdefiniowane nizej, wywolane po definicji):
  // kill aplikacji przed pierwszym tickiem nie rozlicza offline drugi raz.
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
  let toastTimer = 0; const _toastQ=[]; let _toastCur=null;
  let fieldPreview = null;
  let topologyPreview = "funnel"; let _topoHistSig=""; let _topoBefore=null; let _topoAfter=null;
  let _histSig = "", _histBefore = null, _histAfter = null;
  let innerBall = null, innerBoard = null, innerAimX = 315, recursionZoomAt = 0;
  let _canvasRect = null, _drawNow = 0, _resEl = null, _resCols = -1;
  const _socketById = {}; for (const s of C.SOCKETS) _socketById[s.id] = s;
  const _topoEdgeById = {}; for (const e of C.TOPOLOGY_EDGES || []) _topoEdgeById[e.id] = e;

  function save(force) {
    const now = Date.now();
    if (!force && now - saveTimer < 4000) return; // 120Hz: zapis okresowy bez hitcha
    saveTimer = now;
    state.lastSavedAt = Math.max(state.lastSavedAt || 0, now); // high-water: zegar wstecz nie cofa offline
    const text = JSON.stringify(C.sanitizeState(state, now));
    try {
      // Backup A/B: poprzedni poprawny zapis glowny laduje w slocie backup
      // przed nadpisaniem; uszkodzony glowny nie kasuje konta.
      const prev = localStorage.getItem(C.SAVE_KEY);
      if (prev && prev !== text && prev !== save._lastText && !(_backupGuardDrops !== null && state.drops === _backupGuardDrops)) { try { if (C.isCompleteSave(JSON.parse(prev))) localStorage.setItem(C.SAVE_KEY + "_backup", prev); } catch (_) {} }
      save._lastText = text;
      try { localStorage.setItem(C.SAVE_KEY, text); }
      catch (_) {
        // Quota: main ma pierwszenstwo przed kopiami pobocznymi (audyt P1-4).
        for (const k of [C.SAVE_KEY + "_corrupt_backup", C.SAVE_KEY + "_oversize_backup", C.SAVE_KEY + "_pre_import"])
          try { localStorage.removeItem(k); } catch (_) {}
        localStorage.setItem(C.SAVE_KEY, text);
      }
      save._quotaToast = false;
    }
    catch (_) { if (typeof toast === "function" && !save._quotaToast) { save._quotaToast = true; toast("Zapis nie zmieścił się w pamięci przeglądarki. Wyeksportuj zapis w zakładce Prestiż.", 6000); } }
  }

  save(true); // offline rozliczone i zapisane przed pierwszym tickiem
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

  function _toastNext() {
    const el = $("toast"); clearTimeout(toastTimer);
    _toastCur = _toastQ.shift() || null;
    if (!_toastCur) { el.classList.remove("show"); el.textContent=""; return; }
    el.textContent = _toastCur.text;
    el.classList.toggle("long", _toastCur.text.length > 170);
    el.classList.add("show"); el.scrollTop = 0;
    if (!el._qWired && el.addEventListener) { el._qWired = true; el.addEventListener("click", () => _toastNext()); }
    toastTimer = setTimeout(_toastNext, _toastCur.ms);
  }
  function toast(text, ms, prio) {
    if (!text) return;
    text = String(text);
    if ((_toastCur && _toastCur.text === text) || _toastQ.some((q) => q.text === text)) return;
    // Kolejka zamiast nadpisywania: synchroniczna seria komunikatow
    // (wynik glebi + wiadomosci + kontrakt) pokazuje sie po kolei.
    // Cap 6 chroni przed zalewem; najstarszy oczekujacy wypada, biezacy zostaje.
    if (_toastQ.length >= 3) _toastQ.shift();
    const item = { text, ms: Math.max(1400, Math.min(ms || 2600, text.length > 170 ? 6000 : 4200)) };
    if (prio && _toastCur) { _toastQ.unshift(_toastCur); _toastQ.unshift(item); while(_toastQ.length>3)_toastQ.pop(); _toastCur = null; _toastNext(); return; }
    _toastQ.push(item);
    if (!_toastCur) _toastNext();
  }

  // ---------- Stopniowe odblokowywanie i potwierdzenia ----------
  const TAB_LAYERS = { contracts: "contracts", idle: "idle", table: "table", trees: "research", prestige: "prestige" };
  const TAB_LABELS = { contracts: "Kontrakty", idle: "Generatory", table: "Stół", trees: "Drzewa", prestige: "Prestiż" };
  // layerUnlocks buduje ~35 obiektów; draw() pytał o "fields" co klatkę.
  // Cache 200 ms, unieważniany w refreshUI (akcje gracza) — puls slotu może
  // spóźnić się o 200 ms, decyzje UI zawsze widzą świeży stan po akcji.
  let _unlockCache = null, _unlockCacheAt = -1e9;
  function _unlocks() {
    const now = performance.now();
    if (!_unlockCache || now - _unlockCacheAt > 200) { _unlockCache = C.layerUnlocks(state); _unlockCacheAt = now; }
    return _unlockCache;
  }
  function layer(id) { return _unlocks().find((l) => l.id === id); }
  function unlocked(id) { const l = layer(id); return !!(l && l.unlocked); }
  let _unlockTimer = 0;
  function checkUnlocks() {
    if (!Array.isArray(state.seenUnlocks)) state.seenUnlocks = ["contracts"];
    const fresh = _unlocks().filter((l) => l.unlocked && !state.seenUnlocks.includes(l.id));
    if (!fresh.length) return;
    for (const l of fresh) state.seenUnlocks.push(l.id);
    save(true);
    clearTimeout(_unlockTimer);
    _unlockTimer = setTimeout(() => {
      toast("Nowa warstwa odblokowana: " + fresh.map((l) => l.name).join(", ") + ". Cel na górze pokazuje następny krok.", 6200, true);
      beep(880, 0.16, 0.045);
    }, 650);
  }
  let _confirmCallback = null;
  // Historia Android Back: osobny wpis panelu i modala, synchronizacja przy
  // recznym zamknieciu (X/backdrop/Escape/anuluj) bez petli popstate.
  const _histStack = []; let _histSyncPops = 0;
  function _histPush(kind) {
    if (typeof history === "undefined" || !history.pushState) return;
    try { history.pushState({ plinko: kind }, ""); _histStack.push({ kind, stale: false }); } catch (e) {}
  }
  function _histConsume(kind) { // reczne zamkniecie: zdejmij wlasny wpis
    for (let i = _histStack.length - 1; i >= 0; i--) {
      if (_histStack[i].kind !== kind || _histStack[i].stale) continue;
      if (i === _histStack.length - 1) {
        // Zdejmij wpis od razu: history.back() jest async, a callback modala
        // moze synchronicznie zamknac panel pod nim (race: panel robil sie
        // stale i pierwszy Back uzytkownika byl no-op).
        _histStack.pop(); _histSyncPops++;
        try { history.back(); } catch (e) { _histSyncPops--; }
      } else _histStack[i].stale = true; // wpis pod modalem: popstate go pominie
      return;
    }
  }
  function _onPopState() {
    if (_histSyncPops > 0) { _histSyncPops--; return; } // wpis juz zdjety w _histConsume
    const entry = _histStack.pop();
    if (!entry) return;
    if (entry.stale) return; // wpis już skonsumowany przez ten Back: drugi back() wyszedłby z gry
    if (entry.kind === "modal") closeConfirm(false, true);
    else if (entry.kind === "panel") setPanel(false, true);
  }
  if ($("confirmOverlay")) $("confirmOverlay").hidden = true;
  function askConfirm(title, bodyHtml, okText, onOk) {
    const overlay = $("confirmOverlay");
    if (!overlay) { toast(title); return; }
    $("confirmTitle").textContent = title;
    $("confirmBody").innerHTML = bodyHtml;
    $("confirmOk").textContent = okText || "Potwierdzam";
    if (!_confirmCallback) _histPush("modal");
    _confirmCallback = onOk;
    overlay.hidden = false;
    if (overlay.classList) overlay.classList.add("open");
    const _cb = $("confirmCancel"); if (_cb && _cb.focus) _cb.focus();
  }
  function closeConfirm(run, fromPop) {
    const overlay = $("confirmOverlay");
    if (overlay) { overlay.hidden = true; if (overlay.classList) overlay.classList.remove("open"); }
    const cb = _confirmCallback; _confirmCallback = null;
    if (cb && !fromPop) _histConsume("modal");
    if (run && cb) cb();
  }
  function lockedCard(layerId, extra) {
    const l = layer(layerId);
    return `<div class="locked-card"><h4>🔒 ${esc(l ? l.name : layerId)}</h4>
      <p>${esc(l ? l.condition : "")}${extra ? " " + esc(extra) : ""}</p></div>`;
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
    const galaxy = ownCat(C.GALAXIES,state.galaxy) || C.GALAXIES.none;
    const heavyAir = state.activeContract && state.activeContract.rule === "heavy_air" ? 1.3 : 1;
    const mutGrav = state.activeMutation === "heavy_air_rich" ? 1.25 : 1;
    let n = 0;
    const maxB = ex.plinko_max_balls();
    for (let i = 0; i < balls.length && n < maxB; i++) {
      const ball = balls[i];
      if (ball.settled || ball.captured > 0) { ball._nativeIndex = -1; continue; }
      const off = base + n * stride;
      const mat = ownCat(C.MATERIALS,ball.material);
      ball._prevX = ball.x; ball._prevY = ball.y;
      f32[off] = ball.x; f32[off + 1] = ball.y; f32[off + 2] = ball.vx; f32[off + 3] = ball.vy;
      f32[off + 4] = ball.r;
      f32[off + 5] = C.pegRestitution(state, ball.material, galaxy);
      f32[off + 6] = mat.gravity * galaxy.gravity * heavyAir * mutGrav * (ball.gravityScale || 1) *
        (1 + Math.max(0, ball.age - 3.5) * 0.55);
      i32[off + 7] = 1; i32[off + 8] = 0;
      i32[off + 9] = ball.fieldInside ? 1 : 0; i32[off + 10] = 0;
      f32[off + 11] = ball.fieldTime || 0;
      f32[off + 12] = ball.fieldCooldown || 0;
      if (stride > 13) i32[off + 13] = ball._verticalContacts || 0;
      ball._nativeIndex = n++;
    }
    ex.plinko_set_counts(n, Math.min(board.pegs.length, ex.plinko_max_pegs()));
    if (ex.plinko_set_field) {
      const cfg = C.fieldConfig(state);
      const type = !cfg ? 0 : cfg.law.id === "sticky" ? 1 : cfg.law.id === "mirror" ? 2 : 3;
      ex.plinko_set_field(type, cfg ? cfg.zone.x0 : 0, cfg ? cfg.zone.x1 : 0,
        cfg ? cfg.zone.y0 : 0, cfg ? cfg.zone.y1 : 0, cfg ? cfg.direction : 1, state.heat || 0);
    }
    let magnetic = state.galaxy === "magnetic" ? (state.stage % 2 ? 34 : -34) : 0;
    if (state.activeMutation === "magnetic_drift") magnetic += 42;
    ex.plinko_step(dt, C.PHYSICS.gravity, magnetic, C.BOARD.width);
    for (let i = 0; i < balls.length; i++) {
      const ball = balls[i];
      if (ball._nativeIndex < 0) continue;
      const off = base + ball._nativeIndex * stride;
      ball.x = f32[off]; ball.y = f32[off + 1]; ball.vx = f32[off + 2]; ball.vy = f32[off + 3];
      ball._pegHits = i32[off + 8];
      ball._fieldHits = i32[off + 10];
      const newFieldTime = f32[off + 11];
      ball._fieldTimeDelta = Math.max(0, newFieldTime - (ball.fieldTime || 0));
      ball.fieldTime = newFieldTime;
      ball.fieldInside = i32[off + 9] !== 0;
      ball.fieldCooldown = f32[off + 12];
      if (stride > 13) ball._verticalContacts = i32[off + 13];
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
    ball.overheated = !!result.overheated; ball.reserved = !!result.reserved;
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
    save(true); // rezerwacja limitu kontraktu musi przezyc force-kill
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

  function handleRecursionFinal(result) {
    if (!result || result.ok === false) { toast(result && result.reason ? result.reason : "Nie da się rozliczyć głębi."); return false; }
    const rec = result.recursion || {};
    floats.push({ x: 210, y: 600, text: "+" + result.coins, life: 1.2, color: "#f5b841" });
    burst(210, 596, "#f5b841", 18);
    beep(rec.mult >= 1.15 ? 990 : 420, 0.12, 0.045);
    toast(rec.message || ("Powrót z głębi: +" + result.coins + " monet."), 5200);
    for (const msg of result.messages || []) {
      if (!rec.message || !msg.includes(rec.message)) toast(msg);
    }
    if (result.contractResult) {
      toast(result.contractResult.message, 5200);
      if (result.contractResult.success) beep(990, 0.18, 0.05);
      rebuildBoard();
    }
    innerBall = null;
    save(true);
    refreshUI();
    return true;
  }
  function settleBall(ball) {
    if (ball._settledOnce) return;
    ball._settledOnce = true;
    const coins = C.payoutForBall(state, ball);
    const result = C.settleBall(state, {
      ballId: ball.id, coins, slotIndex: ball.slotIndex, events: ball.events,
      material: ball.material, heatAtSettle: state.heat, overheated: !!ball.overheated,
      contractId: ball.contractId, countsForContract: ball.countsForContract !== false,
      automated: !!ball.automated, reserved: !!ball.reserved, fieldCrossings: ball.fieldCrossings || 0,
      topologyEdges: ball.topologyEdges || [], topologyNodes: ball.topologyNodes || [],
      topologyHits: ball.topologyHits || 0, topologyOverloads: ball.topologyOverloads || 0
    });
    const slotX = (ball.slotIndex + 0.5) * (C.BOARD.width / 7);
    if (result.recursionPending) {
      floats.push({ x: slotX, y: 600, text: "▼ GŁĘBIA?", life: 1.3, color: "#f5b841" });
      burst(slotX, 596, "#f5b841", 24);
      beep(740, 0.14, 0.045);
      toast(result.recursion.message, 5200);
      if (result.pending && result.pending.phase === "innerReady") {
        innerBoard = C.createBoard(state, C.tableBlueprint(state, 1));
        recursionZoomAt = performance.now();
      }
      save(true);
      refreshUI();
      return;
    }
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
    if (innerBall && !innerBall.settled) {
      if (!innerBoard) innerBoard = C.createBoard(state, C.tableBlueprint(state, 1));
      const events = C.stepBall(state, innerBoard, innerBall, dt, runtime);
      for (const ev of events) if (ev === "field_boundary") beep(740, 0.05, 0.02);
      if (innerBall.settled) {
        const settledInner = innerBall;
        innerBall = null;
        const result = C.settleInnerBall(state, settledInner);
        if (result.autoDeep) handleRecursionFinal(result);
        else if (result.ok) {
          toast(`Mini-stół: ${result.slot.glyph} ${result.slot.name} ×${result.slot.mult}. Wstrzymano ${result.heldCoins} monet: wypłać albo poziom 2.`, 5200);
          beep(result.slot.mult >= 1.15 ? 920 : 460, 0.11, 0.04);
          save(true); refreshUI();
        } else toast(result.reason || "Mini-stół nie rozliczył kulki.");
      }
    }
    if (nativeCore.ready) nativeStep(dt);
    const spawned = [];
    for (const ball of balls) {
      if (ball.settled) continue;
      const events = C.stepBall(state, board, ball, dt, runtime, nativeCore.ready && ball.captured <= 0
        ? { externalIntegrate: true, pegHits: ball._pegHits || 0,
            fieldHits: ball._fieldHits || 0, fieldTimeDelta: ball._fieldTimeDelta || 0 }
        : undefined);
      ball._pegHits = 0; ball._fieldHits = 0; ball._fieldTimeDelta = 0;
      for (const ev of events) {
        if (ev === "bumper") beep(660, 0.05, 0.025);
        if (ev === "bubble") burst(ball.x, ball.y, "#38bdf8", 8);
        if (ev === "portal") burst(ball.x, ball.y, "#c084fc", 10);
        if (ev === "field_boundary" && !ball.automated) { burst(ball.x, ball.y, "#a78bfa", 7); beep(740, 0.05, 0.02); }
        if (ev === "topology_edge" && !ball.automated) { burst(ball.x, ball.y, "#e8a93d", 6); beep(620, 0.05, 0.02); }
        if (ev === "topology_overload" && !ball.automated) toast("Trasa przeciążona: impuls słabszy i ciepło rośnie. Zmień blueprint albo odciąż trasy.", 3600);
      }
      if (ball.spawnChild) {
        ball.spawnChild = false;
        const child = { ...ball, x: ball.x + 14, vx: -ball.vx * 0.7 + 60, vy: Math.abs(ball.vy) * 0.5, valueMult: ball.valueMult, bonusCoins: 0, countsForContract: false, events: [...ball.events], hitCooldowns: {}, splitDone: true, settled: false,
          fieldInside: false, fieldCrossings: 0, fieldCharge: 0, fieldTime: 0, fieldCooldown: 0,
          topologyEdges: [], topologyNodes: [], topologyHits: 0, topologyOverloads: 0, topologyCooldowns: {} };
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
  function drawInnerBoard() {
    const bp = C.tableBlueprint(state, 1);
    if (!innerBoard) innerBoard = C.createBoard(state, bp);
    const zoom = Math.min(1, Math.max(0, (performance.now() - recursionZoomAt) / 450));
    const inset = (1 - zoom) * 70;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(10 + inset, 86 + inset * 0.4, 400 - inset * 2, 548 - inset * 0.8);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.fillStyle = palette.accent;
    ctx.font = "bold 17px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("▼ WNĘTRZE GŁĘBOKIEGO SLOTU", 210, 58);
    ctx.fillStyle = palette.slotMuted;
    ctx.font = "12px system-ui";
    const pending = C.recursionConfig(state).pending;
    ctx.fillText(pending ? pending.heldCoins + " monet w grze · cel: " +
      (innerAimX < 150 ? "lewa" : innerAimX > 270 ? "prawa" : "środek") : "", 210, 78);
    // Pole z blueprintu w odwróconej strefie.
    if (bp.field) {
      const zoneId = bp.field.zone === "left" ? "right" : bp.field.zone === "right" ? "left" : "center";
      const z = ownCat(C.FIELD_ZONES,zoneId);
      const law = ownCat(C.FIELD_LAWS,bp.field.law);
      ctx.strokeStyle = palette.accent;
      ctx.setLineDash(bp.field.law === "mirror" ? [8, 5] : bp.field.law === "well" ? [2, 4] : []);
      ctx.strokeRect(z.x0 + 1, z.y0, z.x1 - z.x0 - 2, z.y1 - z.y0);
      ctx.setLineDash([]);
      ctx.fillStyle = palette.accent;
      ctx.font = "bold 11px system-ui";
      ctx.fillText(law.glyph + " " + law.name.toUpperCase() + " " + (bp.field.direction > 0 ? "←" : "→"),
        (z.x0 + z.x1) / 2, z.y0 + 13);
    }
    ctx.fillStyle = palette.peg; ctx.beginPath();
    for (const peg of innerBoard.pegs) { ctx.moveTo(peg.x + peg.r, peg.y); ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2); }
    ctx.fill();
    // Emitter mini-stołu.
    ctx.strokeStyle = palette.aim;
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.moveTo(innerAimX, 92); ctx.lineTo(innerAimX, 150); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = palette.emitter;
    ctx.strokeStyle = palette.emitterLine;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(innerAimX - 22, 92, 44, 22, 8); else ctx.rect(innerAimX - 22, 92, 44, 22);
    ctx.fill(); ctx.stroke();
    const slotW = 420 / 5;
    bp.innerSlots.forEach((slot, i) => {
      ctx.fillStyle = slot.id === "heart" || slot.id === "echo" ? palette.slotCenter
        : slot.id === "void" ? palette.slotEdge : palette.slot;
      ctx.fillRect(i * slotW + 2, 586, slotW - 4, 48);
      ctx.strokeStyle = slot.mult >= 1.15 ? palette.accent : palette.slotLine;
      ctx.strokeRect(i * slotW + 2, 586, slotW - 4, 48);
      ctx.fillStyle = slot.mult >= 1.15 ? palette.accent : palette.slotText;
      ctx.font = "bold 12px system-ui"; ctx.textAlign = "center";
      ctx.fillText(slot.glyph + " ×" + slot.mult, i * slotW + slotW / 2, 603);
      ctx.font = "10px system-ui"; ctx.fillStyle = palette.slotMuted;
      ctx.fillText(slot.name.toUpperCase(), i * slotW + slotW / 2, 621);
    });
    if (innerBall) {
      const mat = ownCat(C.MATERIALS,innerBall.material);
      if (palette.shadow) { ctx.globalAlpha = 0.28; ctx.fillStyle = mat.color;
        ctx.beginPath(); ctx.arc(innerBall.x, innerBall.y, innerBall.r + 4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.fillStyle = mat.color;
      ctx.beginPath(); ctx.arc(innerBall.x, innerBall.y, innerBall.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = palette.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(innerBall.x, innerBall.y, innerBall.r + 3, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
  function draw() {
    // Bez clientWidth co klatkę (layout read); fitBoard cache'uje __cw.
    // DPR cap 1.75: plansza ~187 css px, fill-rate -23% vs 2.0 bez widocznej straty.
    const dpr = Math.min(1.75, window.devicePixelRatio || 1);
    const cssW = canvas.__cw || canvas.clientWidth || 420;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssW * (640 / 420) * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW; canvas.height = targetH;
    }
    ctx.setTransform(canvas.width / 420, 0, 0, canvas.height / 640, 0, 0);
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, 420, 640);
    const recursionCfg = C.recursionConfig(state);
    const innerMode = recursionCfg.enabled && recursionCfg.pending &&
      (recursionCfg.pending.phase === "innerReady" ||
       recursionCfg.pending.phase === "innerFlying" ||
       recursionCfg.pending.phase === "choice2" || !!innerBall);
    if (innerMode) {
      drawInnerBoard();
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
      }
      ctx.globalAlpha = 1;
      return;
    }

    // Emitter i celownik
    ctx.strokeStyle = palette.aim;
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.moveTo(aimX, 66); ctx.lineTo(aimX, 150); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = palette.emitter;
    ctx.strokeStyle = palette.emitterLine;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(aimX - 24, 34, 48, 24, 9); else ctx.rect(aimX - 24, 34, 48, 24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ownCat(C.MATERIALS,selectedMaterial).color;
    ctx.beginPath(); ctx.arc(aimX, 46, 8 + power * 3, 0, Math.PI * 2); ctx.fill();
    if (charging) {
      ctx.fillStyle = palette.accent;
      ctx.fillRect(aimX - 24, 28, 48 * power, 4);
    }

    // Pole lokalne P1: kontur + glif + strzałki, informacja nie tylko kolorem.
    const fieldCfg = C.fieldConfig(state);
    if (fieldCfg) {
      const z = fieldCfg.zone;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(fieldCfg.law.id === "mirror" ? [8, 5] : fieldCfg.law.id === "well" ? [2, 4] : []);
      ctx.strokeRect(z.x0 + 1, z.y0, z.x1 - z.x0 - 2, z.y1 - z.y0);
      ctx.setLineDash([]);
      ctx.fillStyle = palette.accent;
      ctx.font = "bold 12px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const arrow = fieldCfg.direction > 0 ? "→" : "←";
      ctx.fillText(fieldCfg.law.glyph + " " + fieldCfg.law.name.toUpperCase() + " " + arrow,
        (z.x0 + z.x1) / 2, z.y0 + 13);
      ctx.font = "15px system-ui";
      for (let y = z.y0 + 52; y < z.y1 - 18; y += 72) {
        ctx.fillText(fieldCfg.law.id === "well" ? (fieldCfg.direction > 0 ? "›‹" : "‹›")
          : fieldCfg.law.id === "mirror" ? "⇋" : arrow, (z.x0 + z.x1) / 2, y);
      }
      ctx.lineWidth = 1;
    }

    // Topologia P3: krawędzie, membrana i obciążenie tras (glif + grubość, nie tylko kolor).
    const topoCfg = C.topologyConfig(state);
    if (topoCfg.enabled && topoCfg.unlocked && topoCfg.edges.length) {
      for (const edgeId of topoCfg.edges) {
        const edge = _topoEdgeById[edgeId]; if (!edge) continue;
        const a = _socketById[edge.from], b = _socketById[edge.to]; if (!a || !b) continue;
        const load = topoCfg.loads[edgeId] || 0;
        ctx.strokeStyle = load >= 4 ? "#fb7185" : palette.accent;
        ctx.globalAlpha = load >= 4 ? 0.95 : 0.62;
        ctx.lineWidth = 1.5 + Math.min(3, load * 0.55);
        ctx.setLineDash(topoCfg.membrane === edgeId ? [7,4] : []);
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
        const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        ctx.fillStyle = load >= 4 ? "#fb7185" : palette.accent;
        ctx.font = "bold 12px system-ui"; ctx.textAlign="center"; ctx.textBaseline="middle";
        const dir = topoCfg.membrane === edgeId && topoCfg.membraneDir < 0 ? -1 : 1;
        ctx.fillText(topoCfg.membrane === edgeId ? (dir>0?"⇥":"⇤") : "›", mx, my-7);
        if (load >= 2) ctx.fillText("obc. " + load.toFixed(0), mx, my+9);
      }
      ctx.lineWidth = 1;
    }

    // Kołki
    ctx.fillStyle = palette.peg; ctx.beginPath();
    for (const peg of board.pegs) { ctx.moveTo(peg.x + peg.r, peg.y); ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2); }
    ctx.fill();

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
        const def = ownCat(C.MODULES,placed.type);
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
      const isDeep = recursionCfg.enabled && recursionCfg.unlocked && recursionCfg.slotChosen && recursionCfg.deepSlot === i;
      const isPulse = !recursionCfg.unlocked && unlocked("fields") && i === 3;
      if (isDeep || isPulse) {
        const pulse = 0.55 + 0.45 * Math.sin(_drawNow / 280);
        ctx.globalAlpha = isPulse ? pulse : 1;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash(isPulse ? [5, 4] : []);
        ctx.strokeRect(i * slotW + 4, 588, slotW - 8, 44);
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
      }
      ctx.fillText(isDeep ? (recursionCfg.seal ? "PIECZĘĆ " + recursionCfg.seal : "▼ GŁĘBIA")
        : isPulse ? "▼ ?" : center ? "ŚRODEK" : i === 0 || i === 6 ? "krawędź" : "",
        i * slotW + slotW / 2, 622);
    }

    // Kulki
    for (const ball of balls) {
      const mat = ownCat(C.MATERIALS,ball.material);
      // Glow bez shadowBlur (najdroższa operacja canvas na mobile GPU).
      if (palette.shadow) { ctx.globalAlpha = 0.28; ctx.fillStyle = mat.color;
        ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r + 4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.fillStyle = mat.color;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.beginPath(); ctx.arc(ball.x - ball.r * 0.3, ball.y - ball.r * 0.3, ball.r * 0.28, 0, Math.PI * 2); ctx.fill();
      if ((ball.fieldCharge || 0) > 0.01) {
        ctx.strokeStyle = palette.accent; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r + 3, -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * Math.min(1, ball.fieldCharge / 0.18)); ctx.stroke();
        ctx.lineWidth = 1;
      }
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
    if (!Number.isFinite(n)) return "—";
    const sign = n < 0 ? "-" : "";
    n = Math.abs(Math.floor(n));
    if (n < 10000) return sign + String(n);
    const units = ["", "tys.", "mln", "mld", "bln", "bld", "trl"];
    let i = 0;
    while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
    return sign + n.toFixed(n >= 100 ? 0 : 1).replace(".", ",") + " " + units[i];
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  let _batteryAt=0;
  function refreshBattery(){ const el=$("batteryLabel"); if(!el||Date.now()-_batteryAt<15000)return; _batteryAt=Date.now();
    const show=(b)=>{const lvl=b&&Number(b.level); if(!Number.isFinite(lvl)||lvl<0||lvl>1){el.hidden=true;return;} el.hidden=false; el.textContent=(b.charging?"⚡":"🔋")+" "+Math.round(lvl*100)+"%";};
    try{ if(window.PlinkoNative&&PlinkoNative.getBattery){show(JSON.parse(PlinkoNative.getBattery())); return;} }catch(e){}
    if(typeof navigator!=="undefined"&&navigator.getBattery)navigator.getBattery().then(show).catch(()=>{el.hidden=true;});
    else el.hidden=true;
  }
  function refreshHUD() { refreshBattery();
    _setText($("stageLabel"), state.stage);
    _setText($("signalLabel"), state.signals + "/3");
    _setText($("coinsLabel"), fmt(state.coins));
    _setText($("partsLabel"), fmt(state.parts));
    const _maxB = C.maxBalls(state);
    _setText($("ballsLabel"), state.balls + "/" + _maxB);
    _setText($("regenLabel"), state.balls >= _maxB ? "kulki pełne" :
      "kulka za " + Math.max(0, C.regenSeconds(state) - state.regenTimer).toFixed(0) + " s");
    _setText($("sparksLabel"), fmt(state.sparks));
    _setText($("coresLabel"), fmt(state.cores));
    const showSparks = unlocked("sparksTree") || unlocked("doctrines");
    const showCores = unlocked("galaxies") || unlocked("coresTree");
    if ($("sparksWrap") && $("sparksWrap").hidden === showSparks) $("sparksWrap").hidden = !showSparks;
    if ($("coresWrap") && $("coresWrap").hidden === showCores) $("coresWrap").hidden = !showCores;
    const _cols = 3 + (showSparks ? 1 : 0) + (showCores ? 1 : 0);
    if (_cols !== _resCols) { _resCols = _cols;
      if (!_resEl && document.querySelector) _resEl = document.querySelector(".resources");
      if (_resEl && _resEl.style) _resEl.style.gridTemplateColumns = "repeat(" + _cols + ",1fr)"; }
    refreshTabs();
    const _heat = Math.round(state.heat);
    _setText($("heatLabel"), _heat + "% · " +
      (state.overheatLock > 0 ? "blokada" : state.heat >= 75 ? "niebezpiecznie" : state.heat >= 45 ? "ryzyko" : "bezpiecznie"));
    const _heatW = _heat + "%";
    if ($("heatFill").style.width !== _heatW) $("heatFill").style.width = _heatW;
    _setText($("heatBonus"), "premia ×" + C.heatPayoutMultiplier(state, state.heat).toFixed(2));
    _setText($("heatHint"), state.overheatLock > 0
      ? "Reaktor zablokowany po przegrzaniu. Chłodnice i czas pomagają."
      : state.heat >= 75 ? "Uwaga: rozrzut jest duży, przegrzanie blisko."
      : state.heat >= 45 ? "Strefa ryzyka: dobra premia, ale celowanie trudniejsze."
      : "Gorący reaktor płaci więcej, ale rozrzuca kulki. 100% = przegrzanie.");
    _setText($("soundBtn"), muted ? "—" : "♪");
    const dropBtn = $("dropBtn");
    const _dropDis = state.balls <= 0 || state.overheatLock > 0 ||
      !!C.ensureLayers(state).recursion.pending || !!innerBall;
    if (dropBtn.disabled !== _dropDis) dropBtn.disabled = _dropDis;
    _setText($("powerLabel"), charging ? "moc " + Math.round(power * 100) + "% — puść!" :
      state.overheatLock > 0 ? "blokada " + state.overheatLock.toFixed(1) + " s" :
      C.ensureLayers(state).recursion.pending ? "decyzja głębi" :
      dropCooldown > 0 ? "podajnik…" : "moc 0%");
    renderMaterials();
    renderContractBanner();
  }

  let _tabsSig = "";
  function refreshTabs() {
    const states = Object.entries(TAB_LAYERS).map(([tab, layerId]) =>
      tab + ":" + (tab === "trees" ? (unlocked("build") || unlocked("research")) : unlocked(layerId))).join("|");
    if (states === _tabsSig) return;
    _tabsSig = states;
    document.querySelectorAll(".tabs button").forEach((btn) => {
      const tab = btn.dataset.tab;
      const isUnlocked = tab === "trees" ? (unlocked("build") || unlocked("research")) : unlocked(ownCat(TAB_LAYERS,tab));
      btn.classList.toggle("locked", !isUnlocked);
      btn.setAttribute && btn.setAttribute("aria-disabled", isUnlocked ? "false" : "true");
      btn.setAttribute && btn.setAttribute("aria-label", ownCat(TAB_LABELS,tab) + (isUnlocked ? "" : " — zablokowane, kliknij po warunek"));
      btn.innerHTML = `<span>${ownCat(TAB_LABELS,tab)}${isUnlocked ? "" : '<span class="lock">🔒</span><small class="lock-text">zablokowane</small>'}</span>`;
    });
  }

  function renderMaterials() {
    const sig = selectedMaterial + "|" + state.materials.heavy + "," + state.materials.light + "," + state.materials.copper + "|" + (state.stage >= 2) + "|" + unlocked("materials");
    if (sig === _matSig) return;
    _matSig = sig;
    const row = $("materialRow");
    const visibleMats = unlocked("materials") ? Object.values(C.MATERIALS) : [C.MATERIALS.standard];
    if (row.style) row.style.gridTemplateColumns = `repeat(${visibleMats.length},1fr)`;
    row.innerHTML = visibleMats.map((mat) => {
      const count = mat.id === "standard" ? "bez limitu" : (state.materials[mat.id] || 0);
      const locked = mat.id === "copper" && state.stage < 2;
      return `<button type="button" class="material-btn ${selectedMaterial === mat.id ? "active" : ""}"
        data-action="material" data-id="${mat.id}" ${locked || (mat.id !== "standard" && count <= 0) ? "disabled" : ""}>
        <strong>${selectedMaterial === mat.id ? "✓ " : ""}${mat.icon} ${esc(mat.name)}</strong>${locked ? "🔒 etap 2" : "zapas: " + count}
      </button>`;
    }).join("");
  }

  function contractProgressText(c) {
    if (!c) return "";
    if (c.type === "sequence") return `Sekwencja ${c.progress}/${c.target} · kulki ${c.ballsLeft}/${c.totalBalls || c.ballsLeft}`;
    if (c.type === "precision") return `Środek ${c.progress}/${c.target} · krawędzie ${c.edges}/${c.edgeLimit} · kulki ${c.ballsLeft}`;
    return `Postęp ${Math.floor(c.progress)}/${c.target} monet · kulki ${c.ballsLeft}/${c.totalBalls || c.ballsLeft}`;
  }

  function chainHtml() {
    if (!unlocked("fields")) return "";
    if (!C.ensureLayers(state).chain.enabled) {
      return `<div class="chain-bar"><div class="chain-head"><strong>⛓ Łańcuch wyłączony</strong>
        <span>archiwum wraca po włączeniu</span></div>
        <p>Warstwa łańcucha jest wyłączona w prototypie. Serie i pola działają bez interwencji.</p></div>`;
    }
    const layers = C.ensureLayers(state);
    const chain = layers.chain;
    const condition = ownCat(C.CHAIN_CONDITIONS,chain.condition);
    const field = C.fieldConfig(state);
    const order = ["left", "center", "right"];
    const zoneIdx = field ? order.indexOf(field.zone.id) : 1;
    const canMoveLeft = field && zoneIdx > 0 && chain.value >= 4;
    const canMoveRight = field && zoneIdx < 2 && chain.value >= 4;
    return `<div class="chain-bar" aria-label="Łańcuch Rezonansu">
      <div class="chain-head"><strong>⛓ Łańcuch ${chain.value}/12${chain.shield ? " · tarcza" : ""}</strong>
      <span>${field ? esc(field.law.glyph + " " + field.law.name + " · " + field.zone.name + " " + (field.direction > 0 ? "→" : "←")) : "brak pola"} · ◈ ${layers.fields.shards} Odłamków Prawa</span></div>
      <p><strong>Warunek serii: ${esc(condition.name)}.</strong> ${esc(condition.desc)} ${esc(chain.lastReason || "")}</p>
      <div class="chain-actions">
        <button type="button" data-action="chain-rotate" ${field && chain.value >= 3 ? "" : "disabled"}>↻ Obróć pole · 3</button>
        <button type="button" data-action="chain-move" data-id="left" ${canMoveLeft ? "" : "disabled"}>← Strefa · 4</button>
        <button type="button" data-action="chain-move" data-id="right" ${canMoveRight ? "" : "disabled"}>Strefa → · 4</button>
        <button type="button" data-action="chain-shield" ${chain.value >= 4 && !chain.shield ? "" : "disabled"}>🛡 Tarcza · 4</button>
        <button type="button" data-action="chain-condition" ${chain.value >= 3 ? "" : "disabled"}>⇄ Warunek · 3</button>
        <button type="button" data-action="chain-reroute" ${layers.topology.membrane && chain.value >= 4 ? "" : "disabled"}>⇤⇥ Membrana · 4</button>
      </div></div>`;
  }
  function layerToggleHtml() {
    const layers = C.ensureLayers(state);
    const rows = [
      ["fields", "Pola lokalne", layers.fields.enabled,
        "Wyłączenie: Odłamki Prawa konwertują się 4:1 na części, przypisanie prawa/strefy trafia do archiwum i wraca po włączeniu bez duplikacji."],
      ["chain", "Łańcuch Rezonansu", layers.chain.enabled,
        "Wyłączenie: wartość łańcucha trafia do archiwum i wraca po włączeniu. Serie działają jak baza."],
      ["recursion", "Rekurencja lite", layers.recursion.enabled,
        "Wyłączenie: wstrzymana wypłata rozlicza się od razu, Głębia konwertuje się 10:1 na Iskry, reszta Głębi oraz głęboki slot/polityka trafiają do archiwum i wracają po włączeniu bez duplikacji."],
      ["topology", "Topologia stołu", layers.topology.enabled,
        "Wyłączenie: Spoiwo konwertuje się 5:1 na części, reszta Spoiwa oraz krawędzie, membrana, blueprinty i kontrakt trasy trafiają do archiwum i wracają po włączeniu bez duplikacji."],
      ["scale", "Skala prestiżu i polityki", layers.scale.enabled,
        "Wyłączenie: Cykle konwertują się 5:1 na Iskry, reszta Cykli oraz polityka, próg i aktywna paczka trafiają do archiwum i wracają po włączeniu bez duplikacji."],
      ["liveTable", "Żywy stół lite", layers.liveTable.enabled,
        "Wyłączenie: Więź konwertuje się 5:1 na części, reszta Więzi oraz nastrój, odcisk, prośba i plan snu trafiają do archiwum i wracają po włączeniu bez duplikacji."],
      ["evolution", "Ewolucja lite", layers.evolution.enabled,
        "Wyłączenie: biomasa konwertuje się 5:1 na części, reszta biomasy oraz cechy, rodowód i zapowiedziany wybór trafiają do archiwum i wracają po włączeniu bez duplikacji."],
      ["contractClauses", "Klauzule kontraktów", layers.contractClauses.enabled,
        "Wyłączenie: Precedensy konwertują się 5:1 na części, reszta oraz aktywne/oferowane klauzule trafiają do archiwum; aktywny kontrakt dokańcza się na bazowych zasadach."],
      ["factions", "Frakcje i reaktory", layers.factions.enabled,
        "Wyłączenie: Wpływ konwertuje się 5:1 na części, reszta oraz frakcja, zobowiązanie i reaktor trafiają do archiwum; terytorium wraca do neutralnego."],
      ["factory", "Fabryka stołów lite", layers.factory.enabled,
        "Wyłączenie: Marka konwertuje się 5:1 na części, reszta oraz linia, blueprint i partia trafiają do archiwum; taśma stoi."],
      ["dreams", "Sny i hipotezy", layers.dreams.enabled,
        "Wyłączenie: Świadomość snu konwertuje się 5:1 na części, reszta oraz raport, propozycje i test trafiają do archiwum; wglądy zostają trwałe."],
      ["policyCompiler", "Kompilator polityk", layers.policyCompiler.enabled,
        "Wyłączenie: reguły z ładunkami trafiają do archiwum bez konwersji walut; ręczna gra działa od razu."],
      ["constitution", "Konstytucja", layers.constitution.enabled,
        "Wyłączenie: Legitymacja konwertuje się 5:1 na części, reszta i artykuły trafiają do archiwum; świat bez konstytucji."],
      ["time", "Czas lite", layers.time.enabled,
        "Wyłączenie: tryb czasu i pozostałe kulki trafiają do archiwum bez konwersji walut; seria zwykła."],
      ["collapse", "Kolaps", layers.collapse.enabled,
        "Wyłączenie: aktywne prawo kolapsu trafia do archiwum bez konwersji walut; atlas i build zostają."],
      ["atlas", "Atlas", layers.atlas.enabled,
        "Wyłączenie: wpisy i aktywny wpis atlasu trafiają do archiwum bez konwersji walut i wrócą po włączeniu bez duplikacji."],
      ["market", "Rynek", layers.market.enabled,
        "Wyłączenie: epoka, transakcje i zabezpieczenie rynku trafiają do archiwum bez konwersji walut."],
      ["weather", "Pogoda", layers.weather.enabled,
        "Wyłączenie: epoka i postawa pogodowa trafiają do archiwum bez konwersji walut."],
      ["orbits", "Orbity", layers.orbits.enabled,
        "Wyłączenie: aktywna orbita trafia do archiwum bez konwersji walut."],
      ["echoes", "Echa", layers.echoes.enabled,
        "Wyłączenie: aktywne echo trafia do archiwum bez konwersji walut."],
      ["universes", "Wszechświaty", layers.universes.enabled,
        "Wyłączenie: aktywny wszechświat trafia do archiwum, prawa wracają do domowych."],
      ["bossRegulator", "Boss Regulatora", layers.bossRegulator.enabled,
        "Wyłączenie: aktywna seria Regulatora i ulga celu trafiają do archiwum bez konwersji walut."]
    ].filter(([id]) => (id !== "recursion" || unlocked("recursion") || layers.recursion.depth > 0 || layers.recursion.archived) &&
      (id !== "topology" || unlocked("topology") || layers.topology.binder > 0 || layers.topology.archived) &&
      (id !== "scale" || unlocked("scale") || layers.scale.cycles > 0 || layers.scale.archived) &&
      (id !== "liveTable" || unlocked("liveTable") || layers.liveTable.bond > 0 || layers.liveTable.archived) &&
      (id !== "evolution" || unlocked("evolution") || layers.evolution.biomass > 0 || layers.evolution.archived) &&
      (id !== "contractClauses" || unlocked("contractClauses") || layers.contractClauses.precedent > 0 || layers.contractClauses.archived) &&
      (id !== "factions" || unlocked("factions") || layers.factions.archived) &&
      (id !== "factory" || unlocked("factory") || layers.factory.archived) &&
      (id !== "dreams" || unlocked("dreams") || layers.dreams.archived) &&
      (id !== "policyCompiler" || unlocked("policyCompiler") || layers.policyCompiler.archived) &&
      (id !== "constitution" || unlocked("constitution") || layers.constitution.archived) &&
      (id !== "time" || unlocked("time") || layers.time.archived) &&
      (id !== "collapse" || unlocked("collapse") || layers.collapse.archived) &&
      (id !== "atlas" || unlocked("atlas") || layers.atlas.archived) &&
      (id !== "market" || unlocked("market") || layers.market.archived) &&
      (id !== "weather" || unlocked("weather") || layers.weather.archived) &&
      (id !== "orbits" || unlocked("orbits") || layers.orbits.archived) &&
      (id !== "echoes" || unlocked("echoes") || layers.echoes.archived) &&
      (id !== "universes" || unlocked("universes") || layers.universes.archived) &&
      (id !== "bossRegulator" || unlocked("bossRegulator") || layers.bossRegulator.archived));
    return `<h3>Warstwy prototypu</h3><div class="card"><p>Możesz wyłączyć warstwę bez kasowania zapisu. Baza, kontrakty i wcześniejsze warstwy zostają grywalne.</p>
      ${rows.map(([id, name, enabled, desc]) => `<p><strong>${esc(name)}: ${enabled ? "WŁĄCZONA" : "wyłączona"}</strong><br>${esc(desc)}</p>
        <button type="button" class="${enabled ? "danger-btn" : "primary-btn"}" data-action="layer-toggle" data-id="${id}">
          ${enabled ? "Wyłącz warstwę: " + esc(name) + "…" : "Włącz warstwę: " + esc(name)}</button>`).join("")}
      </div>`;
  }
  function histogramHtml(before, after, beforeLabel, afterLabel) {
    const maxP = Math.max(0.01, ...before.probabilities, ...after.probabilities);
    const bars = (dist, label) => `<div class="hist-row" aria-label="${esc(label)}">
      <span class="hist-label">${esc(label)}</span>
      <span class="hist-bars">${dist.probabilities.map((p, i) =>
        `<span class="hist-col"><i style="height:${Math.max(3, Math.round(p / maxP * 42))}px"></i><b>${Math.round(p * 100)}%</b><small>×${C.BOARD.slotMultipliers[i]}</small></span>`).join("")}</span></div>`;
    return `<div class="histogram">
      ${bars(before, beforeLabel)}
      ${bars(after, afterLabel)}
      <p>Sampler: ${before.samples} widm na kopii stołu, ten sam seed ${before.seed}. Średnia wypłata ${before.meanPayout.toFixed(1)} → ${after.meanPayout.toFixed(1)} monet, środek ${Math.round(before.centerRate * 100)}% → ${Math.round(after.centerRate * 100)}%, krawędzie ${Math.round(before.edgeRate * 100)}% → ${Math.round(after.edgeRate * 100)}%. To prognoza rozkładu, nie gwarancja pojedynczej kulki.</p>
    </div>`;
  }
  function fieldHistogramHtml(active) {
    const layers = C.ensureLayers(state);
    if (!layers.fields.enabled) return "";
    if (!fieldPreview) {
      fieldPreview = active ? { law: active.law.id, zone: active.zone.id } : { law: "sticky", zone: "center" };
    }
    const previewLaw = ownCat(C.FIELD_LAWS,fieldPreview.law) || C.FIELD_LAWS.sticky;
    const previewZone = ownCat(C.FIELD_ZONES,fieldPreview.zone) || C.FIELD_ZONES.center;
    const sig = JSON.stringify([
      active ? [active.law.id, active.zone.id, active.direction] : null,
      previewLaw.id, previewZone.id, Math.round(state.heat), state.stage,
      state.lastEmitterX, state.lastEmitterPower, state.lastMaterial,
      state.placedModules, state.activeMutation, state.galaxy
    ]);
    if (sig !== _histSig) {
      _histSig = sig;
      const common = { samples: 160, seed: 4242, aimX: state.lastEmitterX || 210,
        power: state.lastEmitterPower == null ? 0.35 : state.lastEmitterPower,
        material: state.lastMaterial || "standard" };
      _histBefore = C.sampleDistribution(state, { ...common,
        field: active ? { law: active.law.id, zone: active.zone.id, direction: active.direction } : null });
      _histAfter = C.sampleDistribution(state, { ...common,
        field: { law: previewLaw.id, zone: previewZone.id,
          direction: active ? active.direction : 1 } });
    }
    const isActivePreview = active && active.law.id === previewLaw.id && active.zone.id === previewZone.id;
    const cost = !active ? 0 : (active.law.id === previewLaw.id ? 0 : 8) +
      (active.zone.id === previewZone.id ? 0 : 5);
    return `<div class="card"><h4>Histogram przed / po zmianie prawa</h4>
      <p>Podgląd: <strong>${esc(previewLaw.glyph + " " + previewLaw.name)}</strong>, strefa <strong>${esc(previewZone.name)}</strong>. Kliknij prawo i strefę poniżej, żeby zmienić podgląd; dopiero przycisk potwierdzenia zmienia fizykę.</p>
      ${histogramHtml(_histBefore, _histAfter,
        active ? "teraz" : "bez pola", "podgląd")}
      <button type="button" class="primary-btn" data-action="field-law" data-id="${previewLaw.id}" data-zone="${previewZone.id}"
        ${isActivePreview || layers.fields.shards < cost ? "disabled" : ""}>
        ${isActivePreview ? "✓ To pole jest aktywne" : layers.fields.shards < cost
          ? `Brakuje Odłamków Prawa: potrzeba ${cost}, masz ${layers.fields.shards}`
          : `Zastosuj podgląd: ${esc(previewLaw.name)} / ${esc(previewZone.name)}${cost ? " za " + cost + " ◈" : " za darmo"}`}</button></div>`;
  }
  function recursionHtml() {
    const cfg = C.recursionConfig(state);
    if (!cfg.unlocked) {
      return `<h3>Rekurencja lite</h3>${lockedCard("recursion", "Wcześniej jeden slot pulsuje jako zapowiedź.")}`;
    }
    if (!cfg.enabled) {
      return `<h3>Rekurencja lite</h3><div class="card"><p>Warstwa jest wyłączona. Głęboki slot płaci normalnie, a archiwum wróci po ponownym włączeniu.</p></div>${layerToggleHtml()}`;
    }
    const bp = C.tableBlueprint(state, 1);
    const slotButtons = C.BOARD.slotMultipliers.map((mult, i) => {
      const selected = cfg.slotChosen && cfg.deepSlot === i;
      const cost = cfg.slotChosen && !selected ? 3 : 0;
      return `<button type="button" class="deep-slot-btn ${selected ? "active" : ""}" data-action="deep-slot" data-id="${i}"
        ${selected || cfg.depth < cost || !!cfg.pending ? "disabled" : ""}>
        ${selected ? "▼ " : ""}Slot ${i + 1}<br>×${mult}${cost ? "<br>" + cost + " Głębi" : selected ? "<br>głęboki" : "<br>darmowy"}</button>`;
    }).join("");
    const policies = Object.values(C.RECURSION_POLICIES).map((p) =>
      `<button type="button" class="policy-btn ${cfg.policy.id === p.id ? "active" : ""}" data-action="recursion-policy" data-id="${p.id}"
        ${cfg.policy.id === p.id ? "disabled" : ""}>${cfg.policy.id === p.id ? "✓ " : ""}${esc(p.name)}</button>`).join("");
    return `<h3>Rekurencja lite — stół w stole</h3>
      <div class="card"><p><strong>▼ Głębia: ${cfg.depth}</strong> · głęboki slot: <strong>${cfg.slotChosen ? "slot " + (cfg.deepSlot + 1) + " ×" + C.BOARD.slotMultipliers[cfg.deepSlot] : "nie wybrany"}</strong>
      ${cfg.seal ? ` · <strong>pieczęć: ${cfg.seal} ręczne kulki</strong>` : ""}${cfg.echo ? " · <strong>echo gotowe +18%</strong>" : ""}<br>
      Ręczna kulka w głębokim slocie wstrzymuje wypłatę. <strong>Wypłać</strong>: monety +1 Głębia, slot zostaje otwarty, ciepło -3%.
      <strong>Nurkuj</strong>: fizyczny mini-stół z blueprintu twojego stołu (${bp.field ? esc(ownCat(C.FIELD_LAWS,bp.field.law).name) + " w odwróconej strefie" : "bez pola"}),
      potem wypłata albo statystyczny poziom 2. Po nurkowaniu slot jest zapieczętowany na 2 ręczne kulki, więc następny cel musi się zmienić.
      Automatyka i offline nigdy nie nurkują ani nie farmią Głębi.</p>
      <p>Mini-stół od lewej: ${bp.innerSlots.map((s) => `${s.glyph} ${esc(s.name)} ×${s.mult}`).join(" · ")}.</p>
      <p>${esc(cfg.lastOutcome || "")}</p>
      <div class="meta"><span class="pill">Wejścia ${cfg.entries}</span><span class="pill">Wypłaty ${cfg.cashes}</span>
      <span class="pill">Nurkowania ${cfg.dives}</span><span class="pill">Poziom 2 ${cfg.deepDives}</span>
      <span class="pill">Porażki ${cfg.failures}</span><span class="pill">Powroty ${cfg.recoveries}</span></div>
      <h4>${cfg.slotChosen ? "Przenieś głęboki slot (3 Głębie)" : "Wybierz głęboki slot za darmo"}</h4>
      <div class="deep-slot-row">${slotButtons}</div>
      <h4>Polityka decyzji</h4><p>${esc(cfg.policy.desc)}</p>
      <div class="policy-row">${policies}</div>
      <h4>Wydaj Głębię</h4>
      <button type="button" class="ghost-btn" data-action="depth-spend" data-id="echo" ${cfg.depth < 3 || cfg.echo ? "disabled" : ""}>
        Echo Głębi za 4: następna ręczna kulka +18% wartości</button>
      <button type="button" class="ghost-btn" data-action="depth-spend" data-id="stabilize" ${cfg.depth < 2 ? "disabled" : ""}>
        Stabilizacja za 3: -25% ciepła i tarcza łańcucha</button>
      </div>`;
  }
  function topologyHtml() {
    const cfg=C.topologyConfig(state);
    if (!cfg.unlocked) return `<h3>Topologia stołu</h3>${lockedCard("topology","Najpierw poznaj rekurencję: głęboki slot uczy decyzji, topologia uczy projektowania przepływu.")}`;
    if (!cfg.enabled) return `<h3>Topologia stołu</h3><div class="card"><p>Warstwa jest wyłączona. Moduły działają jak zwykłe gniazda, a układ tras czeka w archiwum.</p></div>${layerToggleHtml()}`;
    const preset=ownCat(C.TOPOLOGY_PRESETS,topologyPreview)||C.TOPOLOGY_PRESETS.funnel;
    const sig=JSON.stringify([cfg.edges,cfg.membrane,cfg.membraneDir,preset.id,Math.round(state.heat),state.stage,state.lastEmitterX,state.lastEmitterPower,state.placedModules,state.layers.fields]);
    if (sig!==_topoHistSig) {
      _topoHistSig=sig;
      const common={samples:160,seed:4242,aimX:state.lastEmitterX||210,power:state.lastEmitterPower==null?0.35:state.lastEmitterPower,material:state.lastMaterial||"standard"};
      _topoBefore=C.sampleDistribution(state,{...common,topology:{edges:cfg.edges,membrane:cfg.membrane,membraneDir:cfg.membraneDir}});
      _topoAfter=C.sampleDistribution(state,{...common,topology:preset});
    }
    const presetButtons=Object.values(C.TOPOLOGY_PRESETS).map(pr=>{
      const active=cfg.edges.join(",")===pr.edges.join(",")&&cfg.membrane===pr.membrane;
      return `<button type="button" class="policy-btn ${topologyPreview===pr.id?"active":""}" data-action="topology-preview" data-id="${pr.id}">${pr.glyph} ${esc(pr.name)}${active?" · aktywny":""}</button>`;
    }).join("");
    const edgeButtons=C.TOPOLOGY_EDGES.map(e=>{
      const active=cfg.edges.includes(e.id), load=cfg.loads[e.id]||0;
      const cost=!active&&cfg.edges.length>=3?2:0;
      return `<button type="button" class="policy-btn ${active?"active":""}" data-action="topology-edge" data-id="${e.id}" ${!active&&(cfg.edges.length>=5||cfg.binder<cost)?"disabled":""}>${active?"✓ ":""}${e.from}→${e.to}${cfg.membrane===e.id?" ⇥ membrana":""}${load>=2?" · obc. "+load.toFixed(0):""}${cost?"<br>"+cost+" Spoiwa":""}</button>`;
    }).join("");
    const routeButtons=Object.values(C.TOPOLOGY_ROUTES).map(r=>
      `<button type="button" class="policy-btn" data-action="topology-route" data-id="${r.id}" ${cfg.route||!cfg.edges.length?"disabled":""}>${r.glyph} ${esc(r.name.replace("Kontrakt trasy: ",""))}</button>`).join("");
    const blueprintButtons=[0,1,2].map(i=>{
      const bp=cfg.blueprints[i];
      return `<div class="card"><h4>Blueprint ${"ABC"[i]}${bp?": "+esc(bp.edges.join(", ")):" · pusty"}</h4>
        <button type="button" class="ghost-btn" data-action="topology-save-blueprint" data-id="${i}" ${cfg.edges.length?"":"disabled"}>Zapisz obecny układ</button>
        <button type="button" class="primary-btn" data-action="topology-apply-blueprint" data-id="${i}" ${bp&&cfg.binder>=1?"":"disabled"}>Zastosuj za 1 Spoiwo</button></div>`;
    }).join("");
    return `<h3>Topologia stołu — projektuj przepływ</h3>
      <div class="card"><p><strong>⌁ Spoiwo: ${cfg.binder}</strong> · krawędzie <strong>${cfg.edges.length}/5</strong>${cfg.membrane?` · membrana <strong>${esc(cfg.membrane)} ${cfg.membraneDir>0?"⇥ w dół":"⇤ pod prąd"}</strong>`:" · brak membrany"}<br>
      Moduły są węzłami. Kulka trafiająca węzeł dostaje impuls wzdłuż krawędzi; membrana przepuszcza tylko jeden kierunek. Powtarzanie tej samej trasy przeciąża ją: impuls słabnie i rośnie ciepło. Co 12 ręcznych kulek z trasą co najmniej 2 krawędzi daje +1 Spoiwo, a kontrakty tras płacą więcej. Automatyka i offline nie farmią Spoiwa.</p>
      <p>${esc(cfg.lastOutcome||"")}</p>
      <div class="meta"><span class="pill">Przejścia ${cfg.traversals}</span><span class="pill">Przeciążenia ${cfg.overloads}</span>
      <span class="pill">Kontrakty tras ${cfg.routesDone}</span><span class="pill">Oblane ${cfg.routesFailed}</span></div>
      <h4>Blueprinty tras</h4><div class="policy-row">${presetButtons}</div>
      <p><strong>${preset.glyph} ${esc(preset.name)}:</strong> ${esc(preset.desc)}</p>
      ${histogramHtml(_topoBefore,_topoAfter,"teraz","podgląd")}
      <p>Trasa co najmniej 2 krawędzi: ${Math.round(_topoBefore.routeRate*100)}% → ${Math.round(_topoAfter.routeRate*100)}% widm. Histogram pokazuje przyczynę przed zmianą układu.</p>
      <button type="button" class="primary-btn" data-action="topology-preset" data-id="${preset.id}" ${cfg.edges.length&&cfg.binder<1?"disabled":""}>Zastosuj ${esc(preset.name)}${cfg.edges.length?" za 1 Spoiwo":" za darmo"}</button>
      <h4>Krawędzie ręcznie (pierwsze 3 darmowe, kolejne 2 Spoiwa)</h4>
      <div class="policy-row">${edgeButtons}</div>
      <h4>Membrana i obciążenie</h4>
      <button type="button" class="ghost-btn" data-action="topology-membrane" data-id="${cfg.edges[0]||""}" ${cfg.edges.length&&cfg.binder>=1?"":"disabled"}>Postaw membranę na pierwszej krawędzi za 1 Spoiwo</button>
      <button type="button" class="ghost-btn" data-action="binder-spend" data-id="flip" ${cfg.membrane&&cfg.binder>=1?"":"disabled"}>Odwróć membranę za 1 Spoiwo</button>
      <button type="button" class="ghost-btn" data-action="binder-spend" data-id="vent" ${cfg.binder>=1?"":"disabled"}>Odciąż wszystkie trasy za 1 Spoiwo</button>
      <h4>Kontrakt trasy</h4>
      ${cfg.route?`<p><strong>${cfg.route.def.glyph} ${esc(cfg.route.def.name)}:</strong> ${cfg.route.progress}/${cfg.route.def.target}, zostało ${cfg.route.ballsLeft} ręcznych kulek. ${esc(cfg.route.def.desc)}</p>
        <button type="button" class="danger-btn" data-action="topology-abandon-route">Porzuć kontrakt trasy bez kary</button>`
        :`<p>Wybierz trasę na 7 ręcznych kulek. Nagroda 3 Spoiwa i 2 części; prawo inne niż lepkie daje +1 Spoiwo, żeby inne prawa miały swoją ekonomię.</p><div class="policy-row">${routeButtons}</div>`}
      </div>${blueprintButtons}`;
  }
  function recursionBarHtml() {
    const cfg = C.recursionConfig(state);
    if (!cfg.unlocked || !cfg.enabled) return "";
    const p = cfg.pending;
    if (!p) {
      if (!cfg.slotChosen) {
        return `<div class="recursion-bar"><div class="chain-head"><strong>▼ Rekurencja odblokowana</strong><span>Głębia ${cfg.depth}</span></div>
          <p>Wybierz jeden głęboki slot. Potem ręczna kulka w nim wstrzyma wypłatę: wypłać albo nurkuj.</p>
          <button type="button" class="recursion-wide" data-action="goal-open" data-tab="table">Wybierz głęboki slot →</button></div>`;
      }
      return `<div class="recursion-bar"><div class="chain-head"><strong>▼ Głęboki slot ${cfg.deepSlot + 1}</strong>
        <span>Głębia ${cfg.depth}${cfg.seal ? " · pieczęć " + cfg.seal : ""}${cfg.echo ? " · echo +18%" : ""}</span></div>
        <p>${cfg.seal ? "Slot zapieczętowany po nurkowaniu: celuj gdzie indziej przez " + cfg.seal + " ręczne kulki." : "Ręczna kulka w tym slocie: wypłać bezpiecznie albo nurkuj do mini-stołu."}</p></div>`;
    }
    if (p.phase === "choice1") {
      const bp = C.tableBlueprint(state, 1);
      const forecast = C.sampleDistribution(state, { depth: 1, blueprint: bp, samples: 120, seed: 777, aimX: 315 });
      return `<div class="recursion-bar decision" aria-label="Decyzja rekurencji">
        <div class="chain-head"><strong>▼ Wypłać czy nurkuj?</strong><span>${p.heldCoins} monet wstrzymanych</span></div>
        <p>Wypłata: +${p.heldCoins} monet, +1 Głębia, slot otwarty i wracasz do gry. Nurkowanie: wchodzisz do mini-stołu wewnątrz slotu (1 kulka), potem wypłacasz albo idziesz poziom 2 — wstrzymane monety nie giną. Mini-stół ${bp.innerSlots.map((s) => s.glyph + "×" + s.mult).join(" ")};
        prognoza samplera dla prawego celu EV ×${forecast.meanMult.toFixed(2)} (${forecast.samples} widm), potem pieczęć slotu na 2 kulki.</p>
        <div class="recursion-actions">
          <button type="button" data-action="recursion-cash">↩ Wypłać ${p.heldCoins}<br><small>+1 Głębia</small></button>
          <button type="button" data-action="recursion-dive">▼ Nurkuj do mini-stołu<br><small>1 kulka w środku, potem wyjście</small></button>
        </div></div>`;
    }
    if (p.phase === "innerReady" || p.phase === "innerFlying") {
      return `<div class="recursion-bar decision" aria-label="Mini-stół rekurencji">
        <div class="chain-head"><strong>▼ Mini-stół (wnętrze slotu)</strong><span>${p.heldCoins} monet w grze</span></div>
        <p>${innerBall ? "Kulka spada w mini-stole… po lądowaniu wybierzesz: wyjść i wypłacić albo poziom 2." : "Jesteś w mini-stole. Wybierz stronę i upuść 1 kulkę; po niej wyjdziesz do wypłaty albo poziomu 2. Sloty opisane nazwą i mnożnikiem, nie tylko kolorem."}</p>
        <div class="recursion-actions three">
          <button type="button" data-action="recursion-aim" data-id="left" ${innerBall ? "disabled" : ""}>← Lewa</button>
          <button type="button" data-action="recursion-aim" data-id="center" ${innerBall ? "disabled" : ""}>Środek</button>
          <button type="button" data-action="recursion-aim" data-id="right" ${innerBall ? "disabled" : ""}>Prawa →</button>
        </div>
        <button type="button" class="recursion-wide" data-action="recursion-drop-inner" ${innerBall ? "disabled" : ""}>▼ Upuść w głąb</button></div>`;
    }
    if (p.phase === "choice2") {
      const dist = C.recursionLevel2Distribution(state, C.tableBlueprint(state, 2));
      return `<div class="recursion-bar decision" aria-label="Decyzja poziomu 2">
        <div class="chain-head"><strong>▼ Wypłać czy poziom 2?</strong><span>${p.heldCoins} monet po mini-stole</span></div>
        <p>Poziom 2 jest statystyczny: ${dist.outcomes.map((o) => `${o.glyph} ${esc(o.name)} ×${o.mult} ${Math.round(o.probability * 100)}%`).join(" · ")}.
        EV ×${dist.ev.toFixed(2)}, mediana ×${dist.medianMult}. Po nurkowaniu slot zapieczętowany na 2 kulki.</p>
        <div class="recursion-actions">
          <button type="button" data-action="recursion-cash">↩ Wyjdź i wypłać ${p.heldCoins}</button>
          <button type="button" data-action="recursion-level2">▼ Poziom 2<br><small>ryzyko zapaści</small></button>
        </div></div>`;
    }
    return "";
  }
  function fieldsHtml() {
    if (!unlocked("fields")) return lockedCard("fields") + lockedCard("chain");
    const layers = C.ensureLayers(state);
    const active = C.fieldConfig(state);
    const chain = layers.chain;
    const condition = ownCat(C.CHAIN_CONDITIONS,chain.condition);
    if (!layers.fields.enabled) {
      return `<h3>Pola lokalne i Łańcuch Rezonansu</h3>
        <div class="card"><p>Warstwa pól jest wyłączona. Stół działa jak baza, a przypisanie prawa czeka w archiwum.</p></div>
        ${layerToggleHtml()}`;
    }
    let html = `<h3>Pola lokalne i Łańcuch Rezonansu</h3>
      <div class="card"><p>${active
        ? `Aktywne pole: <strong>${esc(active.law.glyph + " " + active.law.name)}</strong>, strefa <strong>${esc(active.zone.name)}</strong>, kierunek <strong>${active.direction > 0 ? "→ zgodny" : "← odwrotny"}</strong>.`
        : "Nie masz jeszcze pola. Pierwszy wybór prawa i strefy jest darmowy i od razu zmienia fizykę na planszy."}
      <br>◈ Odłamki Prawa: <strong>${layers.fields.shards}</strong> — maks. 1 za ręczną kulkę, która przekroczy granicę pola i się rozliczy. Zmiana prawa kosztuje 8, przesunięcie poza interwencją 5 (łańcuchem: 4).
      <br>⛓ Łańcuch: <strong>${chain.value}/12</strong>. Warunek serii: <strong>${esc(condition.name)}</strong> — ${esc(condition.desc)}
      Spełnienie daje +1, neutralna kulka nic nie zmienia, złamanie obniża łańcuch o połowę. Automatyka utrzyma maks. 2, offline daje 0. Łańcuch wydajesz na obrót/przesunięcie pola, tarczę albo zmianę warunku — to nie jest obowiązkowy mnożnik za klikanie.</p></div>` + fieldHistogramHtml(active);
    html += Object.values(C.FIELD_LAWS).map((law) => {
      const isActive = active && active.law.id === law.id;
      return `<div class="card"><h4>${esc(law.glyph + " " + law.name)}${isActive ? " · aktywne" : ""}</h4><p>${esc(law.desc)}</p>
        <div class="field-zone-row">${Object.values(C.FIELD_ZONES).map((zone) => {
          const selected = isActive && active.zone.id === zone.id;
          const previewed = fieldPreview && fieldPreview.law === law.id && fieldPreview.zone === zone.id;
          const cost = !active ? 0 : (isActive ? 0 : 8) + (active.zone.id === zone.id ? 0 : 5);
          return `<button type="button" class="field-zone-btn ${selected || previewed ? "active" : ""}" data-action="field-preview" data-id="${law.id}" data-zone="${zone.id}">
            ${selected ? "✓ aktywne · " : previewed ? "◐ podgląd · " : ""}${esc(zone.name)}${cost ? "<br>" + cost + " ◈" : "<br>darmowe"}</button>`;
        }).join("")}</div></div>`;
    }).join("");
    return html + layerToggleHtml();
  }
  function renderContractBanner() {
    const c = state.activeContract;
    const goal = C.currentGoal(state);
    // Sygnatura tylko z tego, co banner pokazuje. Bez ciepla i bez calych
    // layers: stygnace cieplo przebudowywalo banner przez innerHTML,
    // resetujac scroll decyzji rekurencji i gubiac focus przyciskow.
    const _L = C.ensureLayers(state), _ch = _L.chain, _rc = C.recursionConfig(state), _rp = _rc.pending;
    const sig = (c ? c.id + "|" + c.progress + "|" + c.ballsLeft + "|" + c.edges : "none") +
      "|" + goal.title + "|" + goal.next + "|" + goal.progress.current + "/" + goal.progress.target +
      "|" + state.signals + "|" + (state.mutationOffers || []).length +
      "|" + _ch.value + "|" + _ch.shield + "|" + _ch.condition + "|" + (_ch.lastReason || "") +
      "|" + _L.fields.shards + "|" + (_L.fields.enabled + "|" + (_L.fields.law||"-") + "|" + (_L.fields.zone||"-") + "|" + _L.fields.direction + "|" + _ch.enabled) +
      "|" + (_L.topology.membrane || "") +
      "|" + _rc.unlocked + _rc.enabled + "|" + _rc.depth + "|" + _rc.deepSlot + "|" + _rc.seal + "|" + _rc.echo +
      "|" + (_rp ? _rp.phase + "|" + _rp.heldCoins : "-") + "|" + (innerBall ? 1 : 0);
    if (sig === _bannerSig) return;
    _bannerSig = sig;
    const el = $("contractBanner");
    const _oldInner = el.querySelector ? el.querySelector(".banner-inner") : null;
    const _scroll = _oldInner ? _oldInner.scrollTop : 0;
    const _focusAction = (typeof document !== "undefined" && document.activeElement && el.contains && el.contains(document.activeElement))
      ? document.activeElement.dataset && document.activeElement.dataset.action : null;
    const progressHtml = `<p class="goal-progress"><strong>Postęp celu: ${goal.progress.current}/${goal.progress.target} ${esc(goal.progress.unit)} (${goal.progress.percent}%)</strong></p>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${goal.progress.target}" aria-valuenow="${goal.progress.current}" aria-label="Postęp celu"><i style="width:${goal.progress.percent}%"></i></div>
      <button type="button" class="goal-btn" data-action="goal-open" data-tab="${goal.action.tab}">${esc(goal.action.label)} →</button>`;
    if (c) {
      el.innerHTML = `<div class="banner-inner"><div class="kicker">${esc(goal.kicker)} · ${c.boss ? "boss-kontrakt" : "aktywny kontrakt"} · stawka ${c.stake} monet</div>
        <h2>${esc(goal.kicker.startsWith("Start")?goal.title:c.title)}</h2><p>${esc(goal.desc)}</p>
        <p><strong>${esc(contractProgressText(c))}</strong> · nagroda ${c.rewardCoins} monet + ${c.rewardParts} części</p>
        ${progressHtml}${chainHtml()}${recursionBarHtml()}
        <p class="next-unlock">${esc(goal.next)}</p></div>`;
    } else {
      el.innerHTML = `<div class="banner-inner"><div class="kicker">${esc(goal.kicker)}</div>
        <h2>${esc(goal.title)}</h2><p>${esc(goal.desc)}</p>
        ${progressHtml}${chainHtml()}${recursionBarHtml()}
        <p class="next-unlock">${esc(goal.next)}</p></div>`;
    }
    const _newInner = el.querySelector ? el.querySelector(".banner-inner") : null;
    if (_newInner && _scroll) _newInner.scrollTop = _scroll;
    if (_focusAction && el.querySelector) {
      const _btn = el.querySelector('[data-action="' + _focusAction + '"]');
      if (_btn && _btn.focus) _btn.focus({ preventScroll: true });
    }
  }
  function clausesHtml() {
    const cfg=C.contractClausesConfig(state);
    if(!cfg.unlocked)return `<h3>Klauzule kontraktów</h3>${lockedCard("contractClauses","Najpierw ewolucja: kontrakt stanie się umową o regułach, którą negocjujesz albo odmawiasz.")}`;
    if(!cfg.enabled)return `<h3>Klauzule kontraktów</h3><div class="card"><p>Warstwa jest wyłączona. Kontrakty działają na bazowych zasadach, umowy i Precedensy czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const activeRows=cfg.active.length?cfg.active.map(a=>`<p><strong>${a.def.glyph} ${esc(a.def.name)} · ${esc(a.status)}</strong> ${Math.min(a.progress,a.target)}/${a.target}<br>
      ${esc(a.def.condition)} Nagroda +${a.def.rewardPct}%, kara -${a.def.penaltyPct}% i +3% ciepła.
      <button type="button" class="ghost-btn" data-action="clause-apply" data-id="remove:${a.id}">Usuń klauzulę${a.ballsSeen>0?" za 2 Łańcucha":" przed serią"}</button></p>`).join("")
      :"<p>Brak aktywnych klauzul. Bazowy kontrakt też jest strategią.</p>";
    const offerRows=cfg.offered.map(o=>`<p><strong>${o.def.glyph} ${esc(o.def.name)}</strong> · prognoza ${o.forecast}% · wartość oczekiwana ${o.expectedPct>0?"+":""}${o.expectedPct}% nagrody<br>
      Warunek: ${esc(o.condition)}<br>Nagroda: ${esc(o.reward)}<br>Kara: ${esc(o.penalty)}<br>Czas: ${esc(o.duration)} Zmienia decyzję: ${esc(o.decision)}.${o.riskyCombo?" <strong>Kombinacja ryzykowna z aktywną klauzulą.</strong>":""}
      <span class="policy-grid"><button type="button" class="policy-btn" data-action="clause-apply" data-id="${esc(o.id)}">Przyjmij: ${esc(o.def.name)}</button>
      <button type="button" class="policy-btn" data-action="clause-apply" data-id="refuse:${o.id}">Odrzuć bez kary</button></span></p>`).join("");
    return `<h3>Klauzule kontraktów</h3><div class="card">
      <p><strong>Aktywne ${cfg.active.length}/3</strong> · Precedens ${cfg.precedent} · spełnione ${cfg.fulfilled} · złamane ${cfg.brokenTotal} · odmowy ${cfg.refused} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>${activeRows}
      ${cfg.offered.length?`<p><strong>Oferta negocjacji</strong> (różne typy, maks. 3 aktywne; przyjmowanie wszystkiego nie jest optimum):</p>${offerRows}
      <button type="button" class="ghost-btn" data-action="clause-apply" data-id="refuse-all">Odmów negocjacji: kontrakt bazowy bez kary</button>`:"<p>Brak oferty dla tego kontraktu po odmowie albo przy 3 aktywnych klauzulach.</p>"}
    </div>`;
  }

  function factionsHtml() {
    const cfg=C.factionsConfig(state);
    if(!cfg.unlocked)return `<h3>Frakcje i reaktory</h3>${lockedCard("factions","Najpierw klauzule: kontrakt stanie się terytorium, a imperium dostanie reaktory statystyczne.")}`;
    if(!cfg.enabled)return `<h3>Frakcje i reaktory</h3><div class="card"><p>Warstwa jest wyłączona. Terytorium neutralne, zobowiązanie i reaktor czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const rows=cfg.catalog.map(f=>{
      const preview=f.active?null:C.previewFaction(state,f.id);
      return `<p><strong>${f.glyph} ${esc(f.name)}${f.active?" · twoja frakcja":""}</strong>${f.id!=="neutral"?` · Wpływ ${f.standing}`:""}<br>
      ${esc(f.desc)}<br>Popyt: ${esc(f.demand)}<br>Tabu: ${esc(f.taboo)}<br>Akcja: ${esc(f.action)}
      ${preview&&preview.ok?`<br>Koszt zmiany: ${preview.cost.precedent} Precedensów i ${preview.cost.biomass} biomasy${cfg.commitmentBalls>0&&cfg.faction!=="neutral"?" (zobowiązanie trwa: Precedensy podwójnie)":""}.
      <span class="policy-grid"><button type="button" class="policy-btn" data-action="faction-apply" data-id="${f.id}" ${preview.canAfford?"":"disabled"}>${f.id==="neutral"?"Wróć do Wolnego Stołu":"Zobowiąż się: "+esc(f.name)}</button></span>`:""}</p>`;
    }).join("");
    const actionPreview=cfg.faction!=="neutral"?C.previewFaction(state,"action"):null;
    const reactorRows=[10,100,1000].map(size=>{
      const pv=C.previewStatisticalReactor(state,{size,risk:"balanced"});
      if(!pv.ok)return "";
      return `<p><strong>Reaktor ${size} cykli</strong> · średnia ${pv.forecast.mean} Iskier, mediana ${pv.forecast.median}, rozrzut p10 ${pv.forecast.p10} – p90 ${pv.forecast.p90}<br>
      Rozwiązuje ${pv.forecast.manualBalls} ręcznych kulek aktywnej serii; automatyka i offline nie farmią. Koszt ujścia: ${pv.cost.precedent} Precedensów i ${pv.cost.biomass} biomasy. Szansa słabego fragmentu ok. ${pv.forecast.failureChance}%.
      <span class="policy-grid"><button type="button" class="policy-btn" data-action="reactor-apply" data-id="${size}:balanced" ${pv.canAfford&&!cfg.reactor?"":"disabled"}>Uruchom reaktor ${size} (zrównoważony)</button>
      <button type="button" class="policy-btn" data-action="reactor-apply" data-id="${size}:wild" ${pv.canAfford&&!cfg.reactor?"":"disabled"}>Uruchom reaktor ${size} (dziki)</button></span></p>`;
    }).join("");
    return `<h3>Frakcje i reaktory</h3><div class="card">
      <p><strong>${cfg.def.glyph} ${esc(cfg.def.name)}</strong>${cfg.commitmentBalls>0?` · zobowiązanie jeszcze ${cfg.commitmentBalls} ręcznych kulek`:""} · Precedensy ${layers.contractClauses.precedent} · biomasa ${layers.evolution.biomass} · cykle reaktora ${cfg.cyclesDone} · Iskry z reaktora ${cfg.sparksFromReactor} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>
      ${actionPreview&&actionPreview.ok?`<button type="button" class="ghost-btn" data-action="faction-apply" data-id="action" ${actionPreview.canAfford?"":"disabled"}>Akcja frakcji: ${esc(cfg.def.action)}</button>`:""}
      ${cfg.reactor?`<p><strong>Reaktor działa:</strong> zostało ${cfg.reactor.remaining}/${cfg.reactor.total} cykli, fragment ${cfg.reactor.progress}/${cfg.reactor.need} ręcznych kulek, zebrano ${cfg.reactor.sparks} Iskier.</p>`:`<details class="layer-details"><summary>Reaktory statystyczne: rozmiary i ryzyko</summary>${reactorRows}</details>`}
      <details class="layer-details"><summary>Katalog frakcji: popyt, tabu, akcja</summary>${rows}</details>
    </div>`;
  }

  function factoryHtml() {
    const cfg=C.factoryConfig(state);
    if(!cfg.unlocked)return `<h3>Fabryka stołów lite</h3>${lockedCard("factory","Najpierw frakcje i reaktory: twój blueprint stołu wyląduje na taśmie produkcyjnej.")}`;
    if(!cfg.enabled)return `<h3>Fabryka stołów lite</h3><div class="card"><p>Warstwa jest wyłączona. Taśma stoi, linia, blueprint i partia czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const line=cfg.lines[0];
    const batch=cfg.batch;
    const profileRows=cfg.catalog.map(pr=>{
      const pv=C.previewFactory(state,{size:50,profile:pr.id});
      return `<p><strong>${pr.glyph} ${esc(pr.name)}${pr.active?" · linia aktywna":""}</strong> · tempo ${esc(pr.tempo)}, materiał ${esc(pr.material)}, kontrola ${esc(pr.qc)}<br>
      ${esc(pr.desc)}<br>${pv.ok?`Prognoza partii 50: jakość średnia ${Math.round(pv.forecast.qualityMean)}, rozrzut p10 ${Math.round(pv.forecast.qualityP10)} – p90 ${Math.round(pv.forecast.qualityP90)}, szansa wady ${Math.round(pv.forecast.defectChance*100)}% (${esc(pv.forecast.cause)}). Test: ${pv.forecast.need} ręcznych kulek. Koszt: ${pv.cost.parts} części, ${pv.cost.precedent} Precedensów, ${pv.cost.biomass} biomasy, ${pv.cost.coins} monet, ${pv.cost.sparks} Iskier. Wysyłka: ok. ${pv.forecast.shipCoins} monet, +${pv.forecast.shipParts} części, Marka +${pv.forecast.brandGain}.`:""}
      <span class="policy-grid">
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="line:${pr.id}" ${batch||pr.active?"disabled":""}>Ustaw linię: ${esc(pr.name)}</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="batch:50:${pr.id}" ${batch||!(pv.ok&&pv.canAfford)?"disabled":""}>Partia 50: ${esc(pr.name)}</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="batch:10:${pr.id}" ${batch?"disabled":""}>Partia 10</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="batch:200:${pr.id}" ${batch?"disabled":""}>Partia 200</button>
      </span></p>`;
    }).join("");
    const batchHtml=batch?`<p><strong>Partia ${batch.size} stołów (${esc(ownCat(C.FACTORY_PROFILES,batch.profile).name)})</strong> · faza ${batch.phase==="testing"?`test widmowy ${batch.progress}/${batch.need} ręcznych kulek`:`decyzja po teście, jakość ${Math.round(batch.quality||0)}${batch.defect?", wada: "+esc(batch.defectCause||""):", partia czysta"}`}${cfg.blueprintDrift?" · <strong>dryf blueprintu</strong>":""}</p>
      ${batch.phase==="decision"?`<span class="policy-grid">
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="ship">Wyślij partię${batch.defect?" (reklamacja)":" po Markę"}</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="scrap">Złomuj z odzyskiem części</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="rework" ${batch.reworked?"disabled":""}>Przeróbka + test 3 kulek</button>
      <button type="button" class="policy-btn" data-action="factory-apply" data-id="brand:rework" ${batch.reworked||cfg.brand<(cfg.brandReworkCost||5)?"disabled":""}>Przeróbka za Markę: ${cfg.brandReworkCost||5} Marki (masz ${cfg.brand}) + test 3 kulek</button>
      </span>`:"<p>Automatyczny zrzut i offline nie testują partii: graj ręczną serią pod profil linii.</p>"}`
      :`<button type="button" class="ghost-btn" data-action="factory-apply" data-id="refuse">Odmów fabryki: ręczna gra bez kary</button>`;
    return `<h3>Fabryka stołów lite</h3><div class="card">
      <p><strong>Linia ${esc(line.def.name)}</strong> · Marka ${cfg.brand} · części ${state.parts} · Precedensy ${layers.contractClauses.precedent} · biomasa ${layers.evolution.biomass} · partie ${cfg.batchesDone} (wysyłki ${cfg.shipped}, złom ${cfg.scrapped}, przeróbki ${cfg.reworked}) · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>Blueprint taśmy: <small>${esc(cfg.currentBlueprintId)}</small></p>
      <p>${esc(cfg.lastOutcome)}</p>
      ${cfg.hypothesis?`<p>${esc(cfg.hypothesis)}</p>`:""}
      ${batchHtml}
      <details class="layer-details"><summary>Profile linii i prognozy partii</summary>${profileRows}</details>
    </div>`;
  }

  function dreamsHtml() {
    const cfg=C.dreamsConfig(state);
    if(!cfg.unlocked)return `<h3>Sny i hipotezy</h3>${lockedCard("dreams","Najpierw fabryka: offline przyniesie hipotezy o blueprintcie, aktywna seria je potwierdzi.")}`;
    if(!cfg.enabled)return `<h3>Sny i hipotezy</h3><div class="card"><p>Warstwa jest wyłączona. Raport, propozycje i test czekają w archiwum, wglądy zostają trwałe.</p></div>${layerToggleHtml()}`;
    const test=cfg.test;
    const testHtml=test?`<p><strong>Test: ${test.def.glyph} ${esc(test.def.name)}</strong> · ${test.phase==="testing"?`${test.progress}/${test.need} ręcznych kulek`:"decyzja po teście"} · trafienia ${test.hits}/${test.target} · prognoza ${test.forecast}%</p>
      <p>${esc(test.def.desc)} Warunek: ${esc(test.def.condition)}.</p>
      ${test.phase==="decision"?`<span class="policy-grid">
      <button type="button" class="policy-btn" data-action="dream-apply" data-id="confirm" ${test.hits<test.target?"disabled":""}>Potwierdź wgląd</button>
      <button type="button" class="policy-btn" data-action="dream-apply" data-id="reinterpret" ${test.reinterpreted?"disabled":""}>Reinterpretuj: cel -1, +3 kulki</button>
      <button type="button" class="policy-btn" data-action="dream-apply" data-id="abandon">Porzuć hipotezę</button></span>`
      :`<p>Automatyczny zrzut i offline nie testują snu: graj ręczną serią pod warunek hipotezy.</p>
      <button type="button" class="ghost-btn" data-action="dream-apply" data-id="abandon">Porzuć test bez kary</button>`}`
      :cfg.proposals.length?cfg.proposals.map(pr=>{const pv=C.previewDream(state,pr.kind);return `<p><strong>${pr.def.glyph} ${esc(pr.def.name)}${cfg.insights[pr.kind]?" · wgląd znany":""}</strong> · prognoza ${pr.forecast}%<br>${esc(pv.detail)}
        <button type="button" class="policy-btn" data-action="dream-apply" data-id="test:${pr.kind}">Testuj aktywną serią: ${esc(pr.def.name)}</button></p>`;}).join("")+
        `<button type="button" class="ghost-btn" data-action="dream-apply" data-id="refuse">Odmów snu: ręczna gra bez kary</button>`
      :`<p>Brak raportu snu. Wróć po co najmniej 30 minutach offline; sen da hipotezy, nie nagrody.</p>`;
    return `<h3>Sny i hipotezy</h3><div class="card">
      <p><strong>Świadomość snu ${cfg.lucidity}/12</strong> · wglądy ${cfg.insightCount}/6 · raporty ${cfg.reports} · potwierdzone ${cfg.confirmed} · odmowy ${cfg.refused} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>${testHtml}
      <details class="layer-details"><summary>Katalog snów i prognozy</summary>${cfg.catalog.map(d=>`<p><strong>${d.glyph} ${esc(d.name)}${d.confirmed?" · wgląd trwały":""}</strong> · prognoza ${d.forecast}% · cel ${d.target}/${d.need}<br>${esc(d.desc)} Warunek: ${esc(d.condition)}.</p>`).join("")}</details>
    </div>`;
  }
  function compilerHtml() {
    const cfg=C.policyCompilerConfig(state);
    if(!cfg.unlocked)return `<h3>Kompilator polityk</h3>${lockedCard("policyCompiler","Najpierw potwierdzony sen albo wysyłki fabryki: reguły piszesz ty, z warunkiem, akcją, kosztem i prognozą.")}`;
    if(!cfg.enabled)return `<h3>Kompilator polityk</h3><div class="card"><p>Warstwa jest wyłączona. Reguły i ładunki czekają w archiwum, ręczna gra działa od razu.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const active=cfg.rules.length?cfg.rules.map(r=>`<p><strong>${r.def.glyph} ${esc(r.def.name)}</strong> · ładunki ${r.charges}/${r.chargesTotal} · zostało ${r.ballsLeft} ręcznych kulek · wyzwalacze ${r.triggers}<br>Warunek: ${esc(r.def.condition)}. Akcja: ${esc(r.def.action)}.
      <button type="button" class="policy-btn" data-action="policy-apply" data-id="remove:${r.id}">Usuń regułę od ręki</button></p>`).join("")
      :`<button type="button" class="ghost-btn" data-action="policy-apply" data-id="refuse">Brak reguły: ręczna gra bez kary</button>`;
    const rows=cfg.catalog.map(d=>{const pv=C.previewPolicyRule(state,{id:d.id,charges:2});return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · aktywna":""}</strong><br>${esc(pv.detail)}
      <span class="policy-grid">
      <button type="button" class="policy-btn" data-action="policy-apply" data-id="add:${d.id}:1" ${d.active?"disabled":""}>Reguła 1 ładunek</button>
      <button type="button" class="policy-btn" data-action="policy-apply" data-id="add:${d.id}:2" ${d.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Reguła 2 ładunki</button>
      <button type="button" class="policy-btn" data-action="policy-apply" data-id="add:${d.id}:3" ${d.active?"disabled":""}>Reguła 3 ładunki</button>
      </span></p>`;}).join("");
    return `<h3>Kompilator polityk</h3><div class="card">
      <p><strong>Reguły ${cfg.rules.length}/${cfg.maxRules}</strong> · części ${state.parts} · Precedensy ${layers.contractClauses.precedent} · biomasa ${layers.evolution.biomass} · wyzwalacze ${cfg.triggers} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>${active}
      <details class="layer-details"><summary>Katalog reguł: warunek, akcja, koszt, prognoza</summary>${rows}</details>
    </div>`;
  }

  function constitutionHtml() {
    const cfg=C.constitutionConfig(state),tcfg=C.timeConfig(state);
    if(!cfg.unlocked)return `<h3>Konstytucja i czas lite</h3>${lockedCard("constitution","Najpierw sen albo Kompilator: artykuł to zobowiązanie na serię, czas zmienia jej ryzyko.")}`;
    if(!cfg.enabled)return `<h3>Konstytucja i czas lite</h3><div class="card"><p>Warstwa jest wyłączona. Artykuły i Legitymacja czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const active=cfg.rules.length?cfg.rules.map(r=>`<p><strong>${r.def.glyph} ${esc(r.def.name)}</strong> · ${r.progress}/35 ręcznych kulek · trafienia ${r.hits}/${r.def.target} · naruszenia ${r.breaches}/${r.def.maxBreaches} · prognoza ${Math.round(r.forecast)}%<br>Warunek: ${esc(r.def.condition)}. Naruszenie: ${esc(r.def.breach)}.
      <button type="button" class="policy-btn" data-action="constitution-apply" data-id="amend:${r.id}">Nowelizuj: uchyl artykuł</button></p>`).join("")
      :`<button type="button" class="ghost-btn" data-action="constitution-apply" data-id="refuse">Brak artykułu: gra bez konstytucji</button>`;
    const rows=cfg.catalog.map(d=>{const pv=C.previewConstitutionRule(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · obowiązuje":""}</strong> · prognoza ${d.forecast}%<br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="constitution-apply" data-id="add:${d.id}" ${d.active||cfg.rules.length>=2||!(pv.ok&&pv.canAfford)?"disabled":""}>Uchwal: ${esc(d.name)}</button></p>`;}).join("");
    const timeRows=tcfg.catalog.map(d=>{const pv=C.previewTimeChange(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · aktywny":""}</strong><br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="time-apply" data-id="${d.id}" ${d.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Czas: ${esc(d.name)}</button></p>`;}).join("");
    return `<h3>Konstytucja i czas lite</h3><div class="card">
      <p><strong>Artykuły ${cfg.rules.length}/2 · Legitymacja ${cfg.legitimacy}</strong> · części ${state.parts} · Precedensy ${layers.contractClauses.precedent} · spełnione ${cfg.fulfilled} · złamane ${cfg.broken} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>${active}
      <p><strong>Czas: ${tcfg.def.glyph} ${esc(tcfg.def.name)}</strong>${tcfg.ballsLeft?` · zostało ${tcfg.ballsLeft} ręcznych kulek`:""}${tcfg.rewindLeft?" · cofnięcie gotowe":""} · Świadomość snu ${layers.dreams.lucidity}</p>
      <p>${esc(tcfg.lastOutcome)}</p>
      <details class="layer-details"><summary>Artykuły: warunek, naruszenie, koszt, prognoza</summary>${rows}</details>
      <details class="layer-details"><summary>Tryby czasu: efekt i koszt</summary>${timeRows}</details>
    </div>`;
  }

  function collapseHtml() {
    const cfg=C.collapseConfig(state),acfg=C.atlasConfig(state);
    if(!cfg.unlocked)return `<h3>Kolaps i atlas</h3>${lockedCard("collapse","Najpierw artykuł albo Legitymacja: kolaps zmienia prawa świata, atlas zachowuje odkrycia jako wybory.")}`;
    if(!cfg.enabled&&!acfg.enabled)return `<h3>Kolaps i atlas</h3><div class="card"><p>Warstwy są wyłączone. Prawo i wpisy czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const active=cfg.active?`<p><strong>${cfg.active.def.glyph} ${esc(cfg.active.def.name)}</strong> · ${cfg.active.progress}/35 ręcznych kulek · trafienia ${cfg.active.hits}/${cfg.active.def.target} · prognoza ${Math.round(cfg.active.forecast)}%<br>Warunek: ${esc(cfg.active.def.condition)}.</p>`
      :`<button type="button" class="ghost-btn" data-action="collapse-apply" data-id="refuse">Brak kolapsu: obecny świat zostaje</button>`;
    const rows=cfg.catalog.map(d=>{const pv=C.previewCollapse(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · trwa":""}</strong> · prognoza ${d.forecast}%<br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="collapse-apply" data-id="${d.id}" ${cfg.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Kolaps: ${esc(d.name)}…</button></p>`;}).join("");
    const atlasActive=acfg.active?`<p><strong>${acfg.active.def.glyph} ${esc(acfg.active.def.name)}</strong> · ${acfg.active.progress}/35 ręcznych kulek · trafienia ${acfg.active.hits}<br>Efekt: ${esc(acfg.active.def.effect)}.</p>`
      :`<button type="button" class="ghost-btn" data-action="atlas-apply" data-id="refuse">Brak wpisu atlasu: seria bez odkrycia</button>`;
    const atlasRows=acfg.catalog.map(d=>{const pv=C.previewAtlasEntry(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.discovered?" · odkryty":" · nieodkryty"}${d.active?" · aktywny":""}</strong><br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="atlas-apply" data-id="${d.id}" ${acfg.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Wpis atlasu: ${esc(d.name)}</button></p>`;}).join("");
    return `<h3>Kolaps i atlas</h3><div class="card">
      <p><strong>Kolapsy ${cfg.collapses} · wpisy atlasu ${acfg.entries.length}/4</strong> · części ${state.parts} · Precedensy ${layers.contractClauses.precedent} · Legitymacja ${layers.constitution.legitimacy} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>${active}
      <p>${esc(acfg.lastOutcome)}</p>${atlasActive}
      <details class="layer-details"><summary>Prawa kolapsu: co zostaje, co znika, koszt, prognoza</summary>${rows}</details>
      <details class="layer-details"><summary>Wpisy atlasu: odkrycia jako wybory</summary>${atlasRows}</details>
    </div>`;
  }

  function marketHtml() {
    const cfg=C.marketConfig(state),wcfg=C.weatherConfig(state);
    if(!cfg.unlocked)return `<h3>Rynek i pogoda</h3>${lockedCard("market","Najpierw kolaps albo wpis atlasu: ceny i pogoda epoki będą zapowiedziane przed serią.")}`;
    if(!cfg.enabled&&!wcfg.enabled)return `<h3>Rynek i pogoda</h3><div class="card"><p>Warstwy są wyłączone. Epoki czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const pv=C.previewMarket(state),wv=C.previewWeather(state),pr=cfg.prices;
    const marketRows=`
      <p><strong>Sprzedaż 5 części</strong> po ${pr.partsSell} monet/szt. = +${pr.partsSell*5} monet; prognoza następnej epoki ~${pr.nextSell} ±6 (${esc(pr.trend)}).
      <button type="button" class="policy-btn" data-action="market-apply" data-id="sell" ${!(pv.ok&&pv.canSell)?"disabled":""}>Sprzedaj 5 części</button></p>
      <p><strong>Kupno 5 części</strong> po ${pr.partsBuy} monet/szt. = -${pr.partsBuy*5} monet; prognoza następnej epoki ~${pr.nextBuy} ±6.
      <button type="button" class="policy-btn" data-action="market-apply" data-id="buy" ${!(pv.ok&&pv.canBuy)?"disabled":""}>Kup 5 części</button></p>
      <p><strong>Zabezpieczenie</strong> ceny sprzedaży ${pr.partsSell} za 1 część; dopłata przy spadku ceny w następnej epoce.
      <button type="button" class="policy-btn" data-action="market-apply" data-id="hedge" ${cfg.hedge||state.parts<1?"disabled":""}>Zabezpiecz cenę</button></p>
      <p><strong>Trzymanie części</strong> bez transakcji i bez kary.
      <button type="button" class="policy-btn" data-action="market-apply" data-id="refuse">Trzymaj części</button></p>`;
    const weatherRows=wcfg.catalog.map(d=>`<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · aktywna":""}</strong> · koszt ${d.cost.parts} części<br>${esc(d.effect)}
      <button type="button" class="policy-btn" data-action="weather-apply" data-id="${d.id}" ${d.active||state.parts<d.cost.parts?"disabled":""}>Postawa: ${esc(d.name)}</button></p>`).join("");
    return `<h3>Rynek i pogoda</h3><div class="card">
      <p><strong>Epoka ${pr.epoch} · zostało ${pr.ballsLeft} ręcznych kulek · transakcje ${pr.tradesLeft}/3</strong> · części ${state.parts} · monety ${state.coins}</p>
      <p>${esc(pv.detail)}</p><p>${esc(cfg.lastOutcome)}</p>
      <p><strong>Pogoda: ${wcfg.current.glyph} ${esc(wcfg.current.name)}</strong>, następna ${wcfg.next.glyph} ${esc(wcfg.next.name)} · postawa ${esc(wcfg.stanceDef.name)}</p>
      <p>${esc(wv.detail)}</p><p>${esc(wcfg.lastOutcome)}</p>
      <details class="layer-details"><summary>Rynek: ceny, spread, zabezpieczenie, trzymanie</summary>${marketRows}</details>
      <details class="layer-details"><summary>Pogoda: postawy i ryzyko serii</summary>${weatherRows}</details>
    </div>`;
  }

  // Audyt SS-P10: sekcje paneli zwijane, domyslnie zamkniete — panel
  // Kontrakty/Stol nie jest sciana kart; tytul h3 staje sie summary.
  function wrapSection(html) {
    if (!html) return "";
    const m = html.match(/^\s*<h3>([\s\S]*?)<\/h3>([\s\S]*)$/);
    if (!m) return html;
    return `<details class="panel-section"><summary>${m[1]}</summary>${m[2]}</details>`;
  }
  function orbitsHtml() {
    const cfg=C.orbitsConfig(state),ecfg=C.echoesConfig(state),ucfg=C.universesConfig(state);
    if(!cfg.unlocked)return `<h3>Orbity, echa i wszechświaty</h3>${lockedCard("orbits","Najpierw rynek albo pogoda: prawa serii zmienią fizykę i ryzyko.")}`;
    if(!cfg.enabled&&!ecfg.enabled&&!ucfg.enabled)return `<h3>Orbity, echa i wszechświaty</h3><div class="card"><p>Warstwy są wyłączone. Serie i prawa czekają w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const orbitActive=cfg.active?`<p><strong>${cfg.active.def.glyph} ${esc(cfg.active.def.name)}</strong> · ${cfg.active.progress}/35 ręcznych kulek · trafienia ${cfg.active.hits}/${cfg.active.def.target} · prognoza ${Math.round(cfg.active.forecast)}%</p>`
      :`<button type="button" class="ghost-btn" data-action="orbit-apply" data-id="refuse">Brak orbity: seria bez orbity</button>`;
    const orbitRows=cfg.catalog.map(d=>{const pv=C.previewOrbit(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · trwa":""}</strong> · prognoza ${d.forecast}%<br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="orbit-apply" data-id="${d.id}" ${cfg.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Orbita: ${esc(d.name)}</button></p>`;}).join("");
    const echoActive=ecfg.active?`<p><strong>${ecfg.active.def.glyph} ${esc(ecfg.active.def.name)}</strong> · ${ecfg.active.progress}/35 ręcznych kulek · trafienia ${ecfg.active.hits}/${ecfg.active.def.target} · prognoza ${Math.round(ecfg.active.forecast)}%</p>`
      :`<button type="button" class="ghost-btn" data-action="echo-apply" data-id="refuse">Brak echa: seria bez echa</button>`;
    const echoRows=ecfg.catalog.map(d=>{const pv=C.previewEcho(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · trwa":""}</strong> · prognoza ${d.forecast}%<br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="echo-apply" data-id="${d.id}" ${ecfg.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Echo: ${esc(d.name)}</button></p>`;}).join("");
    const universeRows=ucfg.catalog.map(d=>{const pv=C.previewUniverse(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · obowiązuje":""}</strong><br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="universe-apply" data-id="${d.id}" ${d.active||pv.cooldownLeft>0||!(pv.ok&&pv.canAfford)?"disabled":""}>Wszechświat: ${esc(d.name)}</button></p>`;}).join("");
    return `<h3>Orbity, echa i wszechświaty</h3><div class="card">
      <p><strong>Wszechświat: ${ucfg.activeDef.glyph} ${esc(ucfg.activeDef.name)}</strong>${ucfg.cooldownLeft?` · zmiana za ${ucfg.cooldownLeft} ręcznych kulek`:""} · części ${state.parts} · Precedensy ${layers.contractClauses.precedent}</p>
      <p>${esc(cfg.lastOutcome)}</p>${orbitActive}
      <p>${esc(ecfg.lastOutcome)}</p>${echoActive}
      <p>${esc(ucfg.lastOutcome)}</p>
      <button type="button" class="ghost-btn" data-action="universe-apply" data-id="refuse">Obecny wszechświat zostaje</button>
      <details class="layer-details"><summary>Orbity: efekt, warunek, koszt, prognoza</summary>${orbitRows}</details>
      <details class="layer-details"><summary>Echa: warunek, koszt, prognoza</summary>${echoRows}</details>
      <details class="layer-details"><summary>Wszechświaty: prawa, efekt, koszt, cooldown</summary>${universeRows}</details>
    </div>`;
  }

  function bossHtml() {
    const cfg=C.bossRegulatorConfig(state);
    if(!cfg.unlocked)return `<h3>Boss Regulatora</h3>${lockedCard("bossRegulator","Najpierw wszechświat albo orbita: Regulator zapowie regułę, cel, koszt i nagrodę.")}`;
    if(!cfg.enabled)return `<h3>Boss Regulatora</h3><div class="card"><p>Warstwa jest wyłączona. Seria czeka w archiwum.</p></div>${layerToggleHtml()}`;
    const layers=C.ensureLayers(state);
    const active=cfg.active?`<p><strong>${cfg.active.def.glyph} ${esc(cfg.active.def.name)}</strong> · ${cfg.active.progress}/35 ręcznych kulek · trafienia ${cfg.active.hits}/${cfg.active.target} · prognoza ${Math.round(cfg.active.forecast)}%<br>Reguła: ${esc(cfg.active.def.condition)}.</p>
      <span class="policy-grid">
      <button type="button" class="policy-btn" data-action="boss-apply" data-id="intervene:vent" ${cfg.active.vents>=3||state.parts<3?"disabled":""}>Wentylacja: -12% ciepła za 3 części (${cfg.active.vents}/3)</button>
      <button type="button" class="policy-btn" data-action="boss-apply" data-id="intervene:anchor" ${cfg.active.anchored||layers.contractClauses.precedent<2?"disabled":""}>Kotwica: +2 trafienia za 2 Precedensy</button>
      <button type="button" class="policy-btn" data-action="boss-apply" data-id="intervene:focus" ${cfg.active.focus||state.parts<3?"disabled":""}>Skupienie: następne trafienie ×2 za 3 części</button>
      </span>`
      :`<button type="button" class="ghost-btn" data-action="boss-apply" data-id="refuse">Odmów Regulatorowi: powrót później bez kary</button>`;
    const rows=cfg.catalog.map(d=>{const pv=C.previewBossRegulator(state,d.id);return `<p><strong>${d.glyph} ${esc(d.name)}${d.active?" · trwa":""}</strong> · cel ${d.target} · prognoza ${d.forecast}%<br>${esc(pv.detail)}
      <button type="button" class="policy-btn" data-action="boss-apply" data-id="${d.id}" ${cfg.active||!(pv.ok&&pv.canAfford)?"disabled":""}>Przyjmij Regulatora: ${esc(d.name)}…</button></p>`;}).join("");
    return `<h3>Boss Regulatora</h3><div class="card">
      <p><strong>Wygrane ${cfg.wins} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</strong>${cfg.targetRelief?` · ulga celu -${cfg.targetRelief}`:""} · części ${state.parts} · Precedensy ${layers.contractClauses.precedent}</p>
      <p>${esc(cfg.lastOutcome)}</p>${active}
      <details class="layer-details"><summary>Reguły Regulatora: cel, koszt, nagroda, prognoza</summary>${rows}</details>
    </div>`;
  }
  function panelContracts() {
    if (state.activeContract) {
      const c = state.activeContract;
      return `<h2>Aktywny kontrakt</h2><p class="sub">Stawka już zapłacona. Sukces: nagroda + sygnał. Porażka: stawka przepada, +1 dane badawcze, blisko celu zwrot do połowy +1 część.${c.boss ? " Boss blokuje stół/build tylko do końca próby; po porażce retry bez softlocka." : ""}</p>
        <div class="card ${c.boss ? "boss" : ""}"><h4>${esc(c.title)}</h4><p>${esc(c.desc)}</p>
        <div class="meta"><span class="pill">${esc(contractProgressText(c))}</span>
        <span class="pill">Nagroda ${c.rewardCoins} 🪙 + ${c.rewardParts} ⚙️</span></div>
        <button class="danger-btn" data-action="abandon">Porzuć kontrakt: tracisz stawkę ${c.stake} monet</button></div>
        ${wrapSection(clausesHtml())}${wrapSection(factionsHtml())}${wrapSection(factoryHtml())}${wrapSection(dreamsHtml())}${wrapSection(compilerHtml())}${wrapSection(constitutionHtml())}${wrapSection(collapseHtml())}${wrapSection(marketHtml())}${wrapSection(orbitsHtml())}${wrapSection(bossHtml())}${wrapSection(fieldsHtml())}${wrapSection(mutationsHtml())}${wrapSection(masteryHtml())}`;
    }
    return `<h2>Kontrakty</h2><p class="sub">Wybierz 1 z 3. Anomalie są trudniejsze, ale płacą lepiej. Trzy sygnały odblokowują bossa.</p>
      ${state.offers.map((c) => `<div class="card ${c.boss ? "boss" : ""}">
        <h4>${c.boss ? "👑 " : ""}${esc(c.title)}${c.anomaly ? " · anomalia" : ""}</h4><p>${esc(c.desc)}</p>
        <div class="meta"><span class="pill">Koszt teraz: stawka ${c.stake} monet</span><span class="pill">${c.totalBalls || c.ballsLeft} kulek</span>
        <span class="pill">Wygrana: ${c.rewardCoins} monet + ${c.rewardParts} części</span>
        <span class="pill">Porażka: tracisz stawkę ${c.stake} monet, +1 dane badawcze${c.boss ? ", sygnały zostają 3/3" : ""}</span><span class="pill">Blisko celu (≥70%): zwrot do połowy stawki +1 część</span>${c.boss ? '<span class="pill">Boss blokuje stół i build tylko na czas próby; porażka = retry po zmianie buildu, bez softlocka</span>' : ""}</div>
        <button class="primary-btn" data-action="start-contract" data-id="${esc(c.id)}" ${state.coins < c.stake ? "disabled" : ""}>
          ${state.coins < c.stake ? `Brakuje ${c.stake - state.coins} monet na stawkę` : c.boss ? `Przyjmij boss-kontrakt: stawka ${c.stake} monet…` : `Przyjmij od razu: -${c.stake} monet, ${c.totalBalls || c.ballsLeft} kulek`}</button></div>`).join("")}
      ${wrapSection(clausesHtml())}${wrapSection(factionsHtml())}${wrapSection(factoryHtml())}${wrapSection(dreamsHtml())}${wrapSection(compilerHtml())}${wrapSection(constitutionHtml())}${wrapSection(collapseHtml())}${wrapSection(marketHtml())}${wrapSection(orbitsHtml())}${wrapSection(bossHtml())}${wrapSection(fieldsHtml())}${wrapSection(mutationsHtml())}
      <button class="ghost-btn" data-action="reroll" ${state.coins < 6 + state.stage * 4 ? "disabled" : ""}>Losuj inne kontrakty od razu: -${6 + state.stage * 4} monet, obecne oferty znikną</button>
      ${wrapSection(masteryHtml())}`;
  }

  function mutationsHtml() {
    if (!unlocked("mutations")) return lockedCard("mutations");
    const active = state.activeMutation ? ownCat(C.MUTATIONS,state.activeMutation) : null;
    const permanent = (state.permanentMutations || []).map((id) => ownCat(C.MUTATIONS,id).name).join(", ");
    let html = `<h3>Mutacje</h3><div class="card"><p>${active
      ? `Aktywna: <strong>${active.icon} ${esc(active.name)}</strong> — ${esc(active.desc)}`
      : "Brak aktywnej mutacji."}${permanent ? `<br>Trwałe: ${esc(permanent)}.` : ""}</p></div>`;
    if ((state.mutationOffers || []).length) {
      html += `<p class="sub">Wybierz 1 z 3 jednym kliknięciem, bez potwierdzenia. Wybór zastąpi aktywną mutację i zamknie pozostałe karty. Na stałe odblokujesz ją dopiero po wygraniu kontraktu z aktywną mutacją.</p>` +
        state.mutationOffers.map((id) => { const m = ownCat(C.MUTATIONS,id); return `<div class="card"><h4>${m.icon} ${esc(m.name)}</h4><p>${esc(m.desc)}</p>
          <button class="primary-btn" data-action="choose-mutation" data-id="${id}">Wybierz od razu: ${esc(m.name)}</button></div>`; }).join("") +
        `<button class="ghost-btn" data-action="reroll-mutations" ${(state.researchData || 0) < 2 ? "disabled" : ""}>Losuj inne mutacje od razu: -2 dane badawcze, obecne karty znikną (masz ${state.researchData || 0})</button>`;
    } else if (!active) {
      html += `<div class="card"><p>Pierwsze karty pojawią się po drugim kontrakcie, przed bossem. Potem po bossie albo co 3 ukończone kontrakty.</p></div>`;
    }
    return html;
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
    if (!unlocked("idle")) {
      return `<h2>Generatory</h2><p class="sub">Ta warstwa nie jest jeszcze aktywna, więc nie musisz o niej myśleć.</p>${lockedCard("idle")}${lockedCard("duty")}`;
    }
    const rates = C.idleRates(state);
    const highest = Math.max(state.stage, state.highestStage);
    const gens = Object.values(C.GENERATORS);
    const visibleGens = gens.filter((g) => highest >= g.unlockStage);
    const nextGen = gens.find((g) => highest < g.unlockStage);
    return `<h2>Generatory</h2>
      <p class="sub">Generatory zarabiają w tle i offline, ale słabo i nie robią kontraktów ani sygnałów. Aktywne serie, ciepło i bossowie dają główną przewagę.</p>
      <div class="rate-line"><span>Produkcja teraz</span><strong>${rates.coinsPerSec.toFixed(2)} monet/s · ${rates.partsPerMin.toFixed(2)} części/min</strong></div>
      <p class="sub" style="margin-top:8px">Offline: bazowo ${Math.round(C.offlineEfficiency(state) * 100)}% wydajności, limit ${Math.round(C.offlineCapSeconds(state) / 3600)} h na nieobecność. Spadek wydajności zależy od łącznego czasu offline od ostatniej aktywnej serii; samo odebranie raportu go nie resetuje. Ręczne zrzuty i ukończone kontrakty odbudowują wydajność. Histogram slotów to estymacja z symulacji stołu wokół twojego ostatniego emitera, nie gwarancja rozkładu aktywnej gry.</p>
      <h3>Dyżur offline</h3>
      <p class="sub">Wybierz przed zamknięciem gry. Zmiana jest odwracalna i działa od następnej nieobecności.</p>
      ${Object.values(C.DUTY_MODES).map((m) => `<div class="card ${state.dutyMode === m.id ? "node owned" : ""}">
        <h4>${m.icon} ${esc(m.name)} ${state.dutyMode === m.id ? "· aktywny" : ""}</h4><p>${esc(m.desc)}</p>
        <button class="ghost-btn" data-action="duty-mode" data-id="${m.id}" ${state.dutyMode === m.id ? "disabled" : ""}>
          ${state.dutyMode === m.id ? "Wybrany dyżur" : "Ustaw dyżur: " + esc(m.name)}</button></div>`).join("")}
      <h3>Generatory</h3>
      ${visibleGens.map((g) => {
        const owned = state.generators[g.id] || 0;
        const cost = C.generatorCost(state, g.id); const inc=C.generatorIncome?C.generatorIncome(state,g.id):{coinsPerSec:0,partsPerMin:0,perUnitCoins:g.coinsPerSec,perUnitParts:g.partsPerMin,mult:1};
        return `<div class="card"><h4>${g.icon} ${esc(g.name)} ${owned ? "×" + owned : ""}</h4><p>${esc(g.desc)}</p>
          <div class="meta"><span class="pill">teraz ${inc.coinsPerSec.toFixed(2)} monet/s${inc.partsPerMin?" · "+inc.partsPerMin.toFixed(2)+" części/min":""} · sztuka ${inc.perUnitCoins.toFixed(2)}/s · offline ok. ${Math.round(inc.coinsPerSec*3600*C.offlineEfficiency(state))}/h</span>
          <span class="pill">Kamienie milowe ×2 przy 10/25/50/100</span></div>
          <button class="primary-btn" data-action="buy-generator" data-cost="${cost}" data-id="${g.id}" ${state.coins < cost ? "disabled" : ""}>
            ${state.coins < cost ? `Brakuje ${fmt(cost - state.coins)} monet` : `Kup ${esc(g.name)} za ${fmt(cost)} monet`}</button></div>`;
      }).join("")}
      ${nextGen ? `<div class="locked-card"><h4>🔒 ${esc(nextGen.name)}</h4><p>Odblokuje się, gdy wejdziesz na etap ${nextGen.unlockStage}. Kolejne generatory pokażą się stopniowo.</p></div>` : ""}
      <h3>Automatyzacja zrzutu</h3>
      ${state.automation.unlocked ? `<div class="card"><p>Auto-zrzut działa wolno, tylko standardowe kulki, wypłata -28%. Nie działa podczas kontraktu.</p>
        <div class="meta"><span class="pill">Stan: ${state.automation.on ? "WŁĄCZONY" : "wyłączony"}</span>
        <span class="pill">Limit ciepła ${state.automation.heatCap}%</span>
        <span class="pill">Rezerwa ${state.automation.reserve} kulek</span></div>
        <button class="primary-btn" data-action="toggle-auto">${state.automation.on ? "Wyłącz auto-zrzut" : "Włącz auto-zrzut (wypłata -28%)"}</button>
        <button class="ghost-btn" data-action="auto-heat">Zmień limit ciepła (teraz ${state.automation.heatCap}%)</button>
        <button class="ghost-btn" data-action="auto-reserve">Zmień rezerwę (teraz ${state.automation.reserve})</button></div>`
        : highest >= 3 ? lockedCard("automation", "Ścieżka: Drzewa → Badania → Żyroskop emitera → Stopy modułów → Auto-zrzut.")
        : `<div class="locked-card"><h4>🔒 Automatyzacja</h4><p>Odblokuje się później przez badania albo Rdzenie. Na razie graj aktywnie.</p></div>`}`;
  }

  function livingHtml() {
    const cfg=C.liveTableConfig(state);
    if(!cfg.unlocked)return `<h3>Żywy stół lite</h3>${lockedCard("liveTable","Najpierw poznaj topologię i skalę: stół stanie się organizmem, a moduły jego organami.")}`;
    if(!cfg.enabled)return `<h3>Żywy stół lite</h3><div class="card"><p>Warstwa jest wyłączona. Stół jest nieruchomy i przewidywalny, pamięć czeka w archiwum.</p></div>${layerToggleHtml()}`;
    const stanceButtons=cfg.stances.map(st=>`<button type="button" class="policy-btn ${cfg.stance.id===st.id?"active":""}" data-action="living-stance" data-id="${st.id}" ${cfg.stance.id===st.id&&cfg.request?"disabled":""}>${cfg.stance.id===st.id?"✓ ":""}${st.glyph} ${esc(st.name)}</button>`).join("");
    const anchorButtons=[0,1,2,3,4,5,6].map(i=>`<button type="button" class="policy-btn ${cfg.anchorSlot===i?"active":""}" data-action="living-anchor" data-id="${i}" ${cfg.bond<3?"disabled":""}>Slot ${i+1}</button>`).join("");
    const plan=cfg.dreamPlan;
    return `<h3>Żywy stół lite</h3><div class="card">
      <p><strong>${cfg.mood.glyph} Nastrój: ${esc(cfg.mood.name)}</strong> · Więź ${cfg.bond}/12 · sytość ${cfg.satiety}% · oparzenie ${cfg.burn}%${cfg.imprintSlot!=null?` · odcisk slotu ${cfg.imprintSlot+1} ×${cfg.imprintCount}`:""}</p>
      <p>Przyczyny: ${esc(cfg.causes.join("; "))}. ${esc(cfg.prediction)}</p>
      <p>${cfg.request?`<strong>Prośba: ${esc(cfg.request.def.request)}</strong> ${cfg.request.progress}/${cfg.request.target}, zostało ${cfg.request.ballsLeft} ręcznych kulek. Ignorowanie nie karze.`:`Stół odpoczywa po prośbie (${cfg.restBalls} ręcznych kulek), potem pokaże kolejną.`}</p>
      <p>${esc(cfg.lastOutcome)}</p>
      <div class="policy-grid">${stanceButtons}</div>
      <p>${esc(cfg.stance.desc)} Postawa zmienia prośbę i nagrodę, nie jest mnożnikiem.</p>
      <div class="meta"><span class="pill">Prośby ${cfg.requestsDone}</span><span class="pill">Powroty ${cfg.recoveries}</span><span class="pill">Sny z przestawieniem ${cfg.dreamShifts}</span></div>
      <button type="button" class="primary-btn" data-action="living-soothe" ${cfg.bond<2?"disabled":""}>Ukojenie za 2 Więzi: oparzenie -35%, ciepło -12%</button>
      <button type="button" class="ghost-btn" data-action="living-wake" ${cfg.bond<1?"disabled":""}>Obudź stół za 1 Więź</button>
      <p>Kotwica odcisku za 3 Więzi przez 12 ręcznych kulek: sąsiedni slot daje premię monet, co 3 trafienia +1 Więź.${cfg.anchorBalls?` Aktywna: slot ${cfg.anchorSlot+1}, zostało ${cfg.anchorBalls}.`:""}</p>
      <div class="policy-grid">${anchorButtons}</div>
      <p>Sen offline: ${plan?esc(plan.reason)+(plan.allowed?" <strong>Zgoda włączona.</strong>":" <strong>Bez zgody nic się nie ruszy.</strong>"):"plan pojawi się po wyborze zgody, jeśli stoi choć jeden moduł."} Offline nie farmi Więzi ani próśb.</p>
      <button type="button" class="ghost-btn" data-action="living-dream" data-id="${plan&&plan.allowed?"0":"1"}">${plan&&plan.allowed?"Cofnij zgodę na senne przestawienie":"Pokaż plan snu i pozwól na przestawienie"}</button>
    </div>`;
  }
  function evolutionHtml() {
    const cfg=C.evolutionConfig(state);
    if(!cfg.unlocked)return `<h3>Ewolucja lite</h3>${lockedCard("evolution","Najpierw obudź żywy stół: populacja kulek zacznie dziedziczyć cechy z zachowania stołu.")}`;
    if(!cfg.enabled)return `<h3>Ewolucja lite</h3><div class="card"><p>Warstwa jest wyłączona. Populacja i rodowód czekają w archiwum, kulki są zwykłe.</p></div>${layerToggleHtml()}`;
    const p=cfg.pendingChoice;
    const traitRows=cfg.traits.map(t=>`<p><strong>${t.def.glyph} ${esc(t.def.name)} poz. ${t.level}/3</strong> · dowody ${t.evidence}/3${t.suppressedUntil>0?` · odrzucona (przerwa)`:""}<br>
      Przyczyna: ${esc(t.cause)}.${t.parent?` Rodzic: ${esc(t.parent)}.`:""} ${esc(t.def.desc)}
      ${t.level>0?`<button type="button" class="ghost-btn" data-action="evolution-choice" data-id="cull:${t.def.id}" ${cfg.biomass<1?"disabled":""}>Przytnij za 1 biomasę</button>`:""}</p>`).join("");
    const choiceButtons=p?`<div class="policy-grid">
      <button type="button" class="policy-btn" data-action="evolution-choice" data-id="breed:${p.trait}">Hoduj ${esc(p.def.name)} · ${p.chance}%</button>
      <button type="button" class="policy-btn" data-action="evolution-choice" data-id="stabilize:${p.trait}" ${cfg.biomass<cfg.stabilizeCost?"disabled":""}>Stabilizuj za ${cfg.stabilizeCost} biomasy · 100%</button>
      <button type="button" class="policy-btn" data-action="evolution-choice" data-id="risk:${p.trait}">Ryzykuj skok · ${Math.max(30,Math.min(85,p.chance-15))}%</button>
      <button type="button" class="policy-btn" data-action="evolution-choice" data-id="reject:${p.trait}">Odrzuć · +2 biomasy</button></div>
      <p>Rodzic: ${esc(p.parent)}. Przyczyna: ${esc(p.cause)}. Porażka hodowli nic nie zabiera; porażka ryzyka cofa cechę o 1 poziom, zapowiedziane przed wyborem.</p>`:
      `<p>Brak zapowiedzianego wyboru. Zbuduj 5 dowodów jednej cechy ręcznymi kulkami; automatyka i offline nie hodują.</p>`;
    const lineage=cfg.parents.length?`<p>Rodowód: ${cfg.parents.slice(-4).map(x=>`gen. ${x.generation} ${esc(x.trait||"")} ${esc(x.result)}`).join("; ")}.</p>`:"";
    return `<h3>Ewolucja lite</h3><div class="card">
      <p><strong>Generacja ${cfg.generation}</strong> · różnorodność ${cfg.diversity}/6 · biomasa ${cfg.biomass} · porażki ${cfg.failures} · powroty ${cfg.recoveries}</p>
      <p>${esc(cfg.lastOutcome)}</p>
      ${cfg.hypothesis?`<p>${esc(cfg.hypothesis)}</p>`:""}
      ${choiceButtons}${traitRows}${lineage}
    </div>`;
  }
  function panelTable() {
    if (!unlocked("table")) {
      return `<h2>Budowa stołu</h2><p class="sub">Moduły już stoją na planszy i działają. Przestawianie odblokujesz po pierwszym kontrakcie, żeby najpierw poznać podstawową pętlę.</p>${lockedCard("table")}${wrapSection(recursionHtml())}${wrapSection(topologyHtml())}${wrapSection(livingHtml())}${wrapSection(evolutionHtml())}`;
    }
    if (!ownCat(C.MODULES, selectedModuleType)) selectedModuleType = "bumper";
    const placed = state.placedModules[selectedSocket];
    return `<h2>Budowa stołu</h2>
      ${wrapSection(recursionHtml())}${wrapSection(topologyHtml())}${wrapSection(livingHtml())}${wrapSection(evolutionHtml())}
      <p class="sub">Wybierz moduł, potem gniazdo na planszy albo poniżej. Przestawianie jest darmowe między kontraktami; podczas bossa stół jest zablokowany. Moduły zużywają się i trzeba je naprawiać.</p>
      <div class="socket-grid">${C.SOCKETS.map((s) => {
        const p = state.placedModules[s.id];
        return `<button type="button" class="socket-btn ${p ? "filled" : ""} ${selectedSocket === s.id ? "selected" : ""} ${p && p.hp <= 0 ? "broken" : ""}"
          data-action="socket" data-id="${s.id}">${p ? ownCat(C.MODULES,p.type).icon + "<br>" + esc(ownCat(C.MODULES,p.type).name) + "<br>HP " + Math.ceil(p.hp) : "+<br>puste"}</button>`;
      }).join("")}</div>
      <div class="card"><h4>Wybrane gniazdo</h4><p>${placed
        ? `${ownCat(C.MODULES,placed.type).icon} ${esc(ownCat(C.MODULES,placed.type).name)} — ${esc(ownCat(C.MODULES,placed.type).desc)}`
        : "Puste. Wybierz moduł z listy i postaw go tutaj."}</p>
        ${placed ? `<button class="ghost-btn" data-action="remove-module">Zdejmij moduł</button>
          <button class="ghost-btn" data-action="repair-module" data-cost="${C.repairCost(state, selectedSocket)}" ${C.repairCost(state, selectedSocket) <= 0 ? "disabled" : ""}>${C.repairCost(state, selectedSocket) > 0 ? "Napraw do pełnego HP za " + C.repairCost(state, selectedSocket) + " monet" : "Moduł sprawny"}</button>
          <button class="danger-btn" data-action="scrap-module">Rozbierz na części</button>`
        : `<button class="primary-btn" data-action="place-module" ${C.availableModuleCount(state, selectedModuleType) <= 0 ? "disabled" : ""}>Postaw: ${esc(ownCat(C.MODULES,selectedModuleType).name)}</button>`}
      </div>
      <h3>Moduły</h3>
      ${Object.values(C.MODULES).filter((m) => Math.max(state.stage, state.highestStage) + 1 >= m.unlockStage).map((m) => {
        const owned = state.ownedModules[m.id] || 0;
        const free = C.availableModuleCount(state, m.id); const placedCount = Object.values(state.placedModules).filter((p) => p && p.type === m.id).length;
        const cost = C.moduleCostParts(state, m.id);
        const locked = state.highestStage < m.unlockStage;
        return `<div class="card"><h4>${m.icon} ${esc(m.name)} · posiadane ${owned} · wolne ${free} · postawione ${placedCount}</h4><p>${esc(m.desc)}</p>
          <div class="meta"><span class="pill">Koszt ${cost} części</span><span class="pill">HP ${C.moduleMaxHp(state, m.id)}</span>
          <span class="pill">Mistrzostwo ${C.masteryLevel(state, "modules", m.id)}</span></div>
          <button class="ghost-btn" data-action="select-module" data-id="${m.id}" ${selectedModuleType === m.id ? "disabled" : ""}>
            ${selectedModuleType === m.id ? "Wybrany do postawienia" : "Wybierz do postawienia"}</button>
          <button class="primary-btn" data-action="buy-module" data-id="${m.id}" ${locked || state.parts < cost ? "disabled" : ""}>
            ${locked ? "🔒 Odblokuje się na etapie " + m.unlockStage : `Kup ${esc(m.name)} za ${cost} części`}</button></div>`;
      }).join("")}
      ${Math.max(state.stage, state.highestStage) < 5 ? `<div class="locked-card"><h4>🔒 Kolejne moduły</h4><p>Nowe typy modułów odblokowują się na etapach 2–5. Pokazuję tylko obecne i najbliższy, żeby nie zasypywać cię przyszłością.</p></div>` : ""}
      <h3>Kulki specjalne</h3>
      ${["heavy", "light", "copper"].map((id) => {
        const mat = ownCat(C.MATERIALS,id);
        const cost = C.materialCraftCost(state, id);
        return `<div class="card"><h4>${mat.icon} ${esc(mat.name)} · zapas ${state.materials[id] || 0}</h4><p>${esc(mat.desc)}</p>
          <button class="primary-btn" data-action="craft" data-id="${id}" ${state.parts < cost || (id === "copper" && state.highestStage < 2) ? "disabled" : ""}>
            ${id === "copper" && state.highestStage < 2 ? "🔒 Miedziana od etapu 2" : `Wytwórz 2× ${esc(mat.name)} za ${cost} części`}</button></div>`;
      }).join("")}`;
  }

  function panelTrees() {
    const treeDefs = [
      ["build", "Build", "build"], ["research", "Badania", "research"], ["sparks", "Iskry", "sparksTree"],
      ["cores", "Rdzenie", "coresTree"], ["challenges", "Wyzwania", "challenges"]
    ];
    const tabsHtml = `<div class="tree-tabs">${treeDefs.map(([id, label, layerId]) => {
      const isUnlocked = unlocked(layerId);
      const cnt=id==="build"?Object.keys(state.upgrades||{}).length+"/"+C.UPGRADE_PAIRS.length:((state.trees&&state.trees[id])||[]).length+"/"+(ownCat(C.TREES,id)?ownCat(C.TREES,id).nodes.length:0);
      return `<button type="button" data-action="tree-tab" data-id="${id}" class="${activeTree === id ? "active" : ""} ${isUnlocked ? "" : "locked"}">${label} ${cnt}${isUnlocked ? "" : " 🔒"}</button>`;
    }).join("")}</div>`;
    const activeDef = treeDefs.find(([id]) => id === activeTree) || treeDefs[1];
    if (!unlocked(activeDef[2])) {
      return `<h2>Drzewa rozwoju</h2>${tabsHtml}${lockedCard(activeDef[2])}
        <p class="sub">Zablokowane drzewo nie działa w tle i nic nie kosztuje. Wróć, gdy spełnisz warunek.</p>`;
    }
    let body = "";
    if (activeTree === "build") {
      body = `<p class="sub">Wybory wykluczające się w biegu. Pierwszy wybór kosztuje monety; zmiana kosztuje monety i 2 części oraz wymaga potwierdzenia.</p>` +
        C.UPGRADE_PAIRS.map((pair) => `<h3>${esc(pair.title)}</h3><div class="choice-grid">${
          pair.options.map((o) => {
            const selected = state.upgrades[pair.id] === o.id;
            const switching = state.upgrades[pair.id] && !selected;
            const cost = switching ? Math.ceil(o.cost * 0.45) : o.cost;
            return `<div class="choice-card ${selected ? "selected" : ""}"><h4>${o.icon} ${esc(o.name)}</h4><p>${esc(o.desc)}</p>
              <button class="primary-btn" data-action="upgrade" data-cost="${cost}" data-pair="${pair.id}" data-id="${o.id}"
                ${selected || state.coins < cost || (switching && state.parts < 2) ? "disabled" : ""}>${selected ? "Wybrane" : switching ? `Zmień na ${esc(o.name)}: ${cost} monet + 2 części` : `Wybierz ${esc(o.name)} za ${cost} monet`}</button></div>`;
          }).join("")}</div>`).join("");
    } else {
      const tree = ownCat(C.TREES,activeTree);
      const balance = state[tree.currency] || 0;
      const visibleNodes = tree.nodes.filter((node) => {
        if (C.hasNode(state, activeTree, node.id)) return true;
        if (node.req.every((r) => C.hasNode(state, activeTree, r))) return true;
        return node.req.some((r) => C.hasNode(state, activeTree, r));
      });
      const hiddenCount = tree.nodes.length - visibleNodes.length;
      const bought=tree.nodes.filter(n=>C.hasNode(state,activeTree,n.id)).length; const avail=tree.nodes.filter(n=>!C.hasNode(state,activeTree,n.id)&&n.req.every(r=>C.hasNode(state,activeTree,r))).length;
      body = `<p class="sub">${esc(tree.name)} · kupione ${bought}/${tree.nodes.length} · dostępne teraz ${avail} · ${esc(tree.reset)} · masz ${fmt(balance)} ${esc(tree.currencyLabel)}.</p>` +
        visibleNodes.map((node) => {
          const owned = C.hasNode(state, activeTree, node.id);
          const reqMet = node.req.every((r) => C.hasNode(state, activeTree, r));
          const missing = node.req.filter((r) => !C.hasNode(state, activeTree, r))
            .map((r) => tree.nodes.find((n) => n.id === r).name).join(", ");
          return `<div class="card node ${owned ? "owned" : reqMet ? "" : "locked"}">
            <div class="branch">${esc(node.branch)}</div>
            <h4>${node.icon} ${esc(node.name)} ${owned ? "✓" : ""}</h4><p>${esc(node.desc)}</p>
            ${node.req.length ? `<div class="meta"><span class="pill">Wymaga: ${node.req.map((r) => esc(tree.nodes.find((n) => n.id === r).name)).join(", ")}</span></div>` : ""}
            <button class="primary-btn" data-action="tree-node" data-tree="${activeTree}" data-id="${node.id}"
              ${owned || !reqMet || balance < node.cost ? "disabled" : ""}>
              ${owned ? "Kupione" : !reqMet ? `🔒 Najpierw kup: ${esc(missing)}` : balance < node.cost ? `Brakuje ${node.cost - balance} ${esc(tree.currencyLabel)}` : `Kup ${esc(node.name)} za ${node.cost} ${esc(tree.currencyLabel)}`}</button></div>`;
        }).join("") +
        (hiddenCount > 0 ? `<div class="locked-card"><h4>🔒 Dalsze węzły: ${hiddenCount}</h4><p>Odblokują się stopniowo, gdy kupisz wymagane węzły powyżej.</p></div>` : "");
    }
    return `<h2>Drzewa rozwoju</h2>${tabsHtml}${body}`;
  }

  function scaleHtml() {
    const cfg=C.scaleConfig(state);
    if(!cfg.unlocked)return `<h3>Skala prestiżu i polityki proste</h3>${lockedCard("scale","Najpierw poznaj prestiż i topologię: polityka ma zarządzać imperium, nie zastępować aktywnej gry.")}`;
    if(!cfg.enabled)return `<h3>Skala prestiżu i polityki proste</h3><div class="card"><p>Warstwa jest wyłączona. Paczka i polityka czekają w archiwum, ręczny prestiż działa jak wcześniej.</p></div>${layerToggleHtml()}`;
    const policyButtons=cfg.policies.map(pol=>`<button type="button" class="policy-btn ${cfg.policy.id===pol.id?"active":""}" data-action="scale-policy" data-id="${pol.id}" ${cfg.policy.id===pol.id?"disabled":""}>${cfg.policy.id===pol.id?"✓ ":""}${pol.glyph} ${esc(pol.name)}</button>`).join("");
    const thresholdButtons=C.SCALE_THRESHOLDS.map(t=>`<button type="button" class="policy-btn ${cfg.threshold===t?"active":""}" data-action="scale-threshold" data-id="${t}" ${cfg.threshold===t?"disabled":""}>${cfg.threshold===t?"✓ ":""}Próg ${t} Iskier</button>`).join("");
    const packButtons=C.SCALE_PACKS.map(size=>{const cost=size>=1000?20:size>=100?5:0;
      return `<button type="button" class="policy-btn" data-action="scale-pack" data-id="${size}" ${cfg.queueRemaining>0||cfg.cycles<cost?"disabled":""}>Paczka ${size} cykli${cost?" · "+cost+" Cykli":""}</button>`;}).join("");
    const f=cfg.forecast;
    return `<h3>Skala prestiżu i polityki proste</h3>
      <div class="card"><p><strong>▦ Cykle: ${cfg.cycles}</strong> · polityka <strong>${cfg.policy.glyph} ${esc(cfg.policy.name)}</strong> · próg <strong>${cfg.threshold} Iskier</strong><br>
      Paczka to statystyczne cykle imperium rozwiązywane <strong>aktywną serią ręcznych kulek</strong>, nie klikanie resetów i nie offline. Polityka zmienia bramki, rekurencję i automatykę; próg decyduje, czy model cyklu jest dość mocny.</p>
      <p>${esc(cfg.policy.desc)}</p>
      <p><strong>Model cyklu:</strong> średnia ${cfg.model.mean.toFixed(1)} Iskry, mediana ${cfg.model.median.toFixed(1)}, p10 ${cfg.model.p10.toFixed(1)}, p90 ${cfg.model.p90.toFixed(1)}. ${esc(cfg.model.reason)}</p>
      <p><strong>Prognoza paczki ${cfg.packSize}:</strong> ok. ${fmt(f.sparks)} Iskier, mediana ${f.medianSparks.toFixed(1)}/cykl, ok. ${f.manualBalls} ręcznych kulek, +${f.cyclesCurrency} Cykli z ukończenia.</p>
      ${cfg.queueRemaining>0?`<p><strong>Paczka działa:</strong> zostało ${cfg.queueRemaining}/${cfg.queueTotal} cykli, postęp serii ${Math.floor(cfg.progress)}/${cfg.progressNeed}. ${cfg.gate?esc(cfg.gate.reason):"Następna ręczna kulka posuwa paczkę."}</p>`:`<p>${esc(cfg.lastOutcome||"")}</p>`}
      ${cfg.lastReport?`<p><strong>Raport imperium:</strong> ostatnia paczka ${cfg.lastReport.packSize} cykli, +${fmt(cfg.lastReport.sparks)} Iskier, mediana ${cfg.lastReport.medianSparks.toFixed(1)}/cykl, polityka ${esc(ownCat(C.SCALE_POLICIES,cfg.lastReport.policy).name)}, bramki ${cfg.lastReport.gateStops}.</p>`:""}
      <div class="meta"><span class="pill">Cykle rozwiązane ${fmt(cfg.cyclesDone)}</span><span class="pill">Prestiże z paczek ${fmt(cfg.prestigesFromPacks)}</span><span class="pill">Iskry z paczek ${fmt(cfg.sparksFromPacks)}</span><span class="pill">Bramki ${cfg.gateStops}</span></div>
      <h4>Polityka imperium</h4><div class="policy-row">${policyButtons}</div>
      <h4>Próg modelu cyklu</h4><div class="policy-row">${thresholdButtons}</div>
      <h4>Uruchom paczkę</h4><div class="policy-row">${packButtons}</div>
      <p>Offline i automatyka nie rozwiązują cykli. Boss, mutacja i galaktyka mogą zatrzymać paczkę zależnie od polityki; przyczyna jest pokazana przed dalszą grą.</p>
      </div>`;
  }
  function panelPrestige() {
    const gain = C.prestigeGain(state);
    const resetStats = `<h3>Zapis i statystyki</h3>
      <div class="card"><p>Reset kasuje tylko zapis przebudowy. Stary zapis sprzed przebudowy zostaje.</p>
      <button class="ghost-btn" data-action="export-save">Eksportuj zapis (kopiuj tekst)</button>
      <button class="ghost-btn" data-action="import-save">Importuj zapis z tekstu…</button>
      <button class="ghost-btn" data-action="restore-pre-import">Przywróć zapis sprzed importu</button>
      <textarea id="saveText" rows="3" style="width:100%;min-height:48px" aria-label="Tekst zapisu do eksportu/importu" placeholder="Tu pojawi się eksport; tu wklej zapis do importu"></textarea>
      <button class="danger-btn" data-action="reset-save">Resetuj zapis przebudowy…</button></div>
      <div class="card"><p>Zrzuty: ${state.drops} · środek: ${state.centerHits} · kontrakty: ${state.contractsDone} wygranych / ${state.contractsFailed} oblane<br>
      Bossowie: ${state.bossesDone} · przegrzania: ${state.overheats} · najwyższy etap: ${state.highestStage}<br>
      Rdzeń fizyki: ${nativeCore.ready ? "C++20 / WebAssembly" : "JS (fallback)"}</p></div>`;
    if (!unlocked("prestige")) {
      return `<h2>Prestiż</h2><p class="sub">To późna warstwa. Teraz skup się na kontraktach i bossach.</p>
        ${lockedCard("prestige")}${lockedCard("galaxies")}${resetStats}`;
    }
    return `<h2>Prestiż, doktryny i galaktyki</h2>
      <p class="sub">Prestiż resetuje etap, monety, generatory, badania i build. Zostają moduły, mistrzostwo, drzewo Iskier/Rdzeni/wyzwań, mutacje trwałe i motyw. Doktrynę wybierasz na następny bieg.</p>
      <div class="card"><h4>Prestiż teraz: ${gain > 0 ? "+" + gain + " Iskier" : "jeszcze niedostępny"}</h4>
        <p>${gain > 0 ? "Wybierz doktrynę poniżej. Przed resetem zobaczysz potwierdzenie z listą strat i zysków." : "Wymaga etapu 5 albo 20000 monet zdobytych w biegu. Teraz: etap " + state.stage + ", monety biegu " + fmt(state.runCoins) + "."}</p>
        <div class="meta"><span class="pill">Prestiże: ${state.prestiges}</span><span class="pill">Doktryna: ${state.doctrine ? esc(ownCat(C.DOCTRINES,state.doctrine).name) : "brak"}</span></div>
      </div>
      ${unlocked("doctrines") ? `<div class="grid2">${Object.values(C.DOCTRINES).map((d) => `
        <div class="choice-card ${state.doctrine === d.id ? "selected" : ""}"><h4>${d.icon} ${esc(d.name)}</h4>
          <p>${esc(d.desc)}</p><p>Biegów: ${(state.doctrineRuns || {})[d.id] || 0}</p>
          <button class="primary-btn" data-action="prestige" data-id="${d.id}" ${gain <= 0 ? "disabled" : ""}>Prestiż jako ${esc(d.name)} (+${gain} Iskier)…</button></div>`).join("")}
      </div>` : lockedCard("doctrines")}
      ${scaleHtml()}
      <h3>Galaktyka biegu</h3>
      ${unlocked("galaxies") ? `<p class="sub">Galaktykę wybierasz tylko na początku biegu, przed pierwszym zrzutem i kontraktami. Boss etapu 5 w galaktyce daje Rdzeń.</p>
      ${Object.values(C.GALAXIES).map((g) => `<div class="card ${state.galaxy === g.id ? "node owned" : ""}">
        <h4>${g.icon} ${esc(g.name)} ${state.galaxiesDone.includes(g.id) ? "✓ ukończona" : ""}</h4><p>${esc(g.desc)}</p>
        <button class="ghost-btn" data-action="galaxy" data-id="${g.id}" ${state.galaxy === g.id ? "disabled" : ""}>
          ${state.galaxy === g.id ? "Aktywna galaktyka" : `Wybierz galaktykę ${esc(g.name)} na ten bieg…`}</button></div>`).join("")}`
      : lockedCard("galaxies")}
      ${resetStats}`;
  }

  let panelOpen = false;
  function setPanel(open, fromPop) {
    if (open && !panelOpen) _histPush("panel");
    if (!open && panelOpen && !fromPop) _histConsume("panel");
    panelOpen = open;
    $("panel").classList.toggle("open", open);
    const backdrop = $("panelBackdrop");
    if (backdrop) backdrop.hidden = !open;
    document.querySelectorAll(".tabs button").forEach((b) =>
      b.classList.toggle("active", open && b.dataset.tab === activeTab));
  }
  function renderPanel() {
    const panel = $("panel");
    const scrollTop = panel.scrollTop || 0;
    const openSections = new Set();
    if (panel.querySelectorAll) panel.querySelectorAll("details[open] > summary").forEach((el) => openSections.add((el.textContent || "").replace(/[0-9]+(\s*\/\s*[0-9]+)?/g,"#").trim()));
    // Jeden parse innerHTML (wcześniej panel.innerHTML czytany i parsowany drugi raz).
    const _panelHtml = activeTab === "contracts" ? panelContracts()
      : activeTab === "idle" ? panelIdle()
      : activeTab === "table" ? panelTable()
      : activeTab === "trees" ? panelTrees() : panelPrestige();
    panel.innerHTML = '<button type="button" class="panel-close" data-action="close-panel" aria-label="Zamknij panel">✕</button>' + _panelHtml;
    if (panel.querySelectorAll) panel.querySelectorAll("details > summary").forEach((el) => {
      if (openSections.has((el.textContent || "").replace(/[0-9]+(\s*\/\s*[0-9]+)?/g,"#").trim()) && el.parentElement) el.parentElement.open = true;
    });
    document.querySelectorAll(".tabs button").forEach((b) =>
      b.classList.toggle("active", panelOpen && b.dataset.tab === activeTab));
    if (panelOpen && scrollTop > 0) panel.scrollTop = scrollTop;
  }

  function refreshUI() {
    _unlockCache = null;
    checkUnlocks();
    refreshHUD();
    if (panelOpen) renderPanel();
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
    else if (action === "goal-open") {
      activeTab = btn.dataset.tab || "contracts";
      if (activeTab === "trees" && !(unlocked("build") || unlocked("research"))) activeTree = "research";
      renderPanel(); setPanel(true);
    }
    else if (action === "material") { selectedMaterial = id; refreshHUD(); }
    else if (action === "start-contract") {
      const c = (state.offers || []).find((x) => x.id === id);
      if (!c) { toast("Ten kontrakt już zniknął."); return; }
      const accept = () => {
        if (handleResult(C.startContract(state, id), c.boss ? "Boss-kontrakt przyjęty. Stół i build zablokowane do końca." : "Kontrakt przyjęty. Celuj przeciąganiem, moc ustaw przytrzymaniem zrzutu.")) setPanel(false);
      };
      if (!c.boss) accept();
      else askConfirm("Przyjąć boss-kontrakt?",
        `<p><strong>${esc(c.title)}</strong></p><p>${esc(c.desc)}</p><ul>
        <li>Zapłacisz teraz <strong>${c.stake} monet</strong> stawki.</li>
        <li>Masz <strong>${c.totalBalls || c.ballsLeft} kulek</strong> kontraktu.</li>
        <li>Wygrana: <strong>${c.rewardCoins} monet + ${c.rewardParts} części</strong> i następny etap.</li>
        <li>Porażka: <strong>tracisz stawkę</strong>, ale sygnały zostają 3/3, stół i build się odblokują i możesz zmienić build/mutacje oraz spróbować ponownie za nową stawkę. <strong>Bez softlocka.</strong></li></ul>`,
        `Zapłać ${c.stake} i graj z bossem`, accept);
    }
    else if (action === "abandon") {
      const c = state.activeContract;
      askConfirm("Porzucić kontrakt?", `<p>Porzucisz <strong>${esc(c ? c.title : "kontrakt")}</strong> i <strong>stracisz stawkę ${c ? c.stake : 0} monet</strong>. Tego nie da się cofnąć.</p>`,
        "Porzuć i strać stawkę", () => handleResult(C.abandonContract(state), "Kontrakt porzucony."));
    }
    else if (action === "reroll") {
      const cost = 6 + state.stage * 4;
      if (state.coins < cost) toast("Brakuje monet.");
      else { state.coins -= cost; C.refreshOffers(state); save(true); refreshUI(); toast("Nowe kontrakty wylosowane za " + cost + " monet."); }
    }
    else if (action === "buy-generator") handleResult(C.buyGenerator(state, id), "Generator kupiony. Pracuje w tle.");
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
    else if (action === "select-module") { if (ownCat(C.MODULES, id)) selectedModuleType = id; renderPanel(); }
    else if (action === "buy-module") handleResult(C.buyModule(state, id), "Moduł kupiony. Postaw go w gnieździe.");
    else if (action === "place-module") { let sock=selectedSocket; if(!sock || state.placedModules[sock]){const empty=C.SOCKETS.find(x=>!state.placedModules[x.id]); if(!empty){toast("Stół pełny 12/12. Zdejmij moduł, żeby postawić inny."); return;} sock=empty.id; selectedSocket=sock;} handleResult(C.placeModule(state, sock, selectedModuleType), "Moduł postawiony. Tor kulki się zmienił."); }
    else if (action === "remove-module") handleResult(C.removeModule(state, selectedSocket, false), "Moduł zdjęty.");
    else if (action === "scrap-module") {
      if (!ownCat(C.MODULES, selectedModuleType)) selectedModuleType = "bumper";
      const placed = state.placedModules[selectedSocket];
      if (!placed) { toast("Gniazdo jest puste."); return; }
      const ratio = state.upgrades && state.upgrades.workshop === "recycling" ? 0.75 : 0.45;
      const refund = Math.max(1, Math.floor(C.moduleCostParts(state, placed.type) * ratio));
      askConfirm("Rozebrać moduł?", `<p>Rozbierzesz <strong>${esc(ownCat(C.MODULES,placed.type).name)}</strong> na <strong>+${refund} części</strong>. Moduł zniknie z ekwipunku; tego nie da się cofnąć.</p>`,
        `Rozbierz za +${refund} części`, () => {
          const r = C.removeModule(state, selectedSocket, true);
          handleResult(r, r.ok ? "Rozebrano na +" + r.refund + " części." : null);
        });
    }
    else if (action === "repair-module") handleResult(C.repairModule(state, selectedSocket), "Moduł naprawiony.");
    else if (action === "craft") handleResult(C.craftMaterial(state, id), "Wytworzono kulki specjalne.");
    else if (action === "tree-tab") { activeTree = id; renderPanel(); }
    else if (action === "tree-node") {
      const tree = ownCat(C.TREES,btn.dataset.tree);
      const node = tree && tree.nodes.find((n) => n.id === id);
      if (!node) return;
      const permanent = tree.currency !== "coins";
      if (permanent || node.cost >= 1000) {
        askConfirm("Kupić węzeł drzewa?", `<p><strong>${esc(node.name)}</strong>: ${esc(node.desc)}</p>
          <p>Zapłacisz <strong>${node.cost} ${esc(tree.currencyLabel)}</strong>. ${permanent ? "Waluta trwała nie wraca; zakupu nie da się cofnąć." : "Badanie resetuje się przy prestiżu."}</p>`,
          `Kup za ${node.cost} ${tree.currencyLabel}`,
          () => handleResult(C.buyTreeNode(state, btn.dataset.tree, id), "Węzeł drzewa kupiony: " + node.name + "."));
      } else handleResult(C.buyTreeNode(state, btn.dataset.tree, id), "Węzeł drzewa kupiony: " + node.name + ".");
    }
    else if (action === "upgrade") {
      const pair = C.UPGRADE_PAIRS.find((x) => x.id === btn.dataset.pair);
      const option = pair && pair.options.find((o) => o.id === id);
      if (!option) return;
      const current = state.upgrades[btn.dataset.pair];
      const switching = current && current !== id;
      const cost = switching ? Math.ceil(option.cost * 0.45) : option.cost;
      askConfirm(switching ? "Zmienić build?" : "Wybrać build?",
        `<p><strong>${esc(option.name)}</strong>: ${esc(option.desc)}</p><ul>
        <li>Koszt: <strong>${cost} monet${switching ? " + 2 części" : ""}</strong>.</li>
        <li>${switching ? "Poprzedni wybór z tej pary przestanie działać." : "Druga opcja z tej pary będzie wymagała płatnej zmiany."}</li>
        <li>Build resetuje się przy prestiżu.</li></ul>`,
        switching ? "Zmień build" : "Wybierz build",
        () => handleResult(C.chooseUpgrade(state, btn.dataset.pair, id), "Build zaktualizowany: " + option.name + "."));
    }
    else if (action === "prestige") {
      const gain = C.prestigeGain(state);
      const d = ownCat(C.DOCTRINES,id);
      if (!d || gain <= 0) { toast("Prestiż nie jest jeszcze dostępny."); return; }
      askConfirm("Wykonać prestiż?",
        `<p>Zyskasz <strong>+${gain} Iskier</strong> i doktrynę <strong>${esc(d.name)}</strong>: ${esc(d.desc)}</p>
        <p><strong>Zresetujesz:</strong> etap, sygnały, monety biegu, generatory, badania i build.</p>
        <p><strong>Zostaje:</strong> moduły, mistrzostwo, drzewa Iskier/Rdzeni/wyzwań, mutacje trwałe, galaktyki ukończone i motyw.</p>
        <p>Tego nie da się cofnąć.</p>`,
        `Prestiż: +${gain} Iskier`, () => {
          const r = C.doPrestige(state, id);
          if (handleResult(r, r.ok ? `Prestiż! +${r.gain} Iskier. Doktryna: ${r.doctrine.name}.` : null)) {
            balls = []; innerBall = null; innerBoard = null; activeTab = "prestige"; refreshUI();
          }
        });
    }
    else if (action === "galaxy") {
      const g = ownCat(C.GALAXIES,id);
      if (!g) return;
      askConfirm("Wybrać galaktykę na ten bieg?",
        `<p><strong>${esc(g.name)}</strong>: ${esc(g.desc)}</p>
        <p>Wybór działa na cały bieg i po pierwszym zrzucie albo kontrakcie nie zmienisz go do następnego prestiżu. Boss etapu 5 w galaktyce daje Rdzeń.</p>`,
        "Wybierz galaktykę", () => handleResult(C.selectGalaxy(state, id), "Galaktyka wybrana: " + g.name + "."));
    }
    else if (action === "field-law") {
      const r = C.chooseFieldLaw(state, id, btn.dataset.zone);
      if (r.ok) { fieldPreview = { law: id, zone: btn.dataset.zone }; _histSig = ""; }
      handleResult(r, r.ok ? `Pole aktywne: ${r.law.name}, strefa ${r.zone.name}. Zobacz kontur na planszy i celuj przez granicę.` : null);
    }
    else if (action === "chain-rotate" || action === "chain-move" || action === "chain-shield" || action === "chain-condition" || action === "chain-reroute") {
      const intervention = action.slice(6);
      const r = C.spendChain(state, intervention, id);
      handleResult(r, r.ok ? r.detail + ` Zostało łańcucha: ${r.chain}.` : null);
    }
    else if (action === "field-preview") {
      fieldPreview = { law: id, zone: btn.dataset.zone };
      renderPanel();
    }
    else if (action === "layer-toggle") {
      const layers = C.ensureLayers(state);
      const names = { fields: "Pola lokalne", chain: "Łańcuch Rezonansu", recursion: "Rekurencja lite", topology: "Topologia stołu", scale: "Skala prestiżu i polityki", liveTable: "Żywy stół lite", evolution: "Ewolucja lite", contractClauses: "Klauzule kontraktów", factions: "Frakcje i reaktory", factory: "Fabryka stołów lite", dreams: "Sny i hipotezy", policyCompiler: "Kompilator polityk", constitution: "Konstytucja", time: "Czas lite", collapse: "Kolaps", atlas: "Atlas", market: "Rynek", weather: "Pogoda", orbits: "Orbity", echoes: "Echa", universes: "Wszechświaty", bossRegulator: "Boss Regulatora" };
      const enabled = layers[id] && layers[id].enabled;
      const details = {
        fields: "<p>Odłamki Prawa: <strong>" + layers.fields.shards + "</strong> → <strong>" +
          Math.floor(layers.fields.shards / 4) + " części</strong> (konwersja 4:1). Przypisanie prawa/strefy trafi do archiwum i wróci po włączeniu bez duplikacji odłamków.</p>",
        chain: "<p>Wartość łańcucha <strong>" + layers.chain.value + "</strong> trafi do archiwum i wróci po włączeniu. Baza i pola działają dalej.</p>",
        recursion: "<p>Wstrzymana wypłata rozliczy się od razu. Głębia: <strong>" + layers.recursion.depth +
          "</strong> → <strong>" + Math.floor(layers.recursion.depth / 10) + " Iskier</strong> (10:1), reszta " +
          (layers.recursion.depth % 10) + " Głębi oraz głęboki slot/polityka trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        topology: "<p>Spoiwo: <strong>" + layers.topology.binder + "</strong> → <strong>" +
          Math.floor(layers.topology.binder / 5) + " części</strong> (5:1), reszta " + (layers.topology.binder % 5) +
          " Spoiwa oraz krawędzie, membrana, blueprinty i kontrakt trasy trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        scale: "<p>Cykle: <strong>" + layers.scale.cycles + "</strong> → <strong>" +
          Math.floor(layers.scale.cycles / 5) + " Iskier</strong> (5:1), reszta " + (layers.scale.cycles % 5) +
          " Cykli oraz polityka, próg i aktywna paczka trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        liveTable: "<p>Więź: <strong>" + layers.liveTable.bond + "</strong> → <strong>" +
          Math.floor(layers.liveTable.bond / 5) + " części</strong> (5:1), reszta " + (layers.liveTable.bond % 5) +
          " Więzi oraz nastrój, odcisk, prośba i plan snu trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        evolution: "<p>Biomasa: <strong>" + layers.evolution.biomass + "</strong> → <strong>" +
          Math.floor(layers.evolution.biomass / 5) + " części</strong> (5:1), reszta " + (layers.evolution.biomass % 5) +
          " biomasy oraz cechy, rodowód i zapowiedziany wybór trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        contractClauses: "<p>Precedensy: <strong>" + layers.contractClauses.precedent + "</strong> → <strong>" +
          Math.floor(layers.contractClauses.precedent / 5) + " części</strong> (5:1), reszta " + (layers.contractClauses.precedent % 5) +
          " oraz aktywne/oferowane klauzule trafią do archiwum. Aktywny kontrakt dokończy się na bazowych zasadach.</p>",
        factions: "<p>Wpływ frakcji trafi do archiwum po konwersji 5:1 na części. Zobowiązanie i aktywny reaktor wrócą po włączeniu bez duplikacji, a terytorium będzie neutralne.</p>",
        factory: "<p>Marka: <strong>" + layers.factory.brand + "</strong> → <strong>" +
          Math.floor(layers.factory.brand / 5) + " części</strong> (5:1), reszta " + (layers.factory.brand % 5) +
          " oraz linia, blueprint i partia trafią do archiwum i wrócą po włączeniu bez duplikacji.</p>",
        dreams: "<p>Świadomość snu: <strong>" + layers.dreams.lucidity + "</strong> → <strong>" +
          Math.floor(layers.dreams.lucidity / 5) + " części</strong> (5:1), reszta " + (layers.dreams.lucidity % 5) +
          " oraz raport, propozycje i test trafią do archiwum. Wglądy zostają trwałe.</p>",
        policyCompiler: "<p>Reguły z ładunkami trafią do archiwum bez konwersji walut i wrócą po włączeniu bez duplikacji. Ręczna gra działa od razu.</p>",
        constitution: "<p>Legitymacja: <strong>" + layers.constitution.legitimacy + "</strong> → <strong>" +
          Math.floor(layers.constitution.legitimacy / 5) + " części</strong> (5:1), reszta i artykuły trafią do archiwum.</p>",
        time: "<p>Tryb czasu i pozostałe kulki trafią do archiwum bez konwersji walut i wrócą po włączeniu bez duplikacji.</p>",
        collapse: "<p>Aktywne prawo kolapsu trafi do archiwum bez konwersji walut. Atlas, build i konto zostają.</p>",
        atlas: "<p>Wpisy i aktywny wpis atlasu trafią do archiwum bez konwersji walut i wrócą po włączeniu bez duplikacji.</p>",
        market: "<p>Epoka, transakcje i zabezpieczenie rynku trafią do archiwum bez konwersji walut.</p>",
        weather: "<p>Epoka i postawa pogodowa trafią do archiwum bez konwersji walut.</p>",
        orbits: "<p>Aktywna orbita trafi do archiwum bez konwersji walut.</p>",
        echoes: "<p>Aktywne echo trafi do archiwum bez konwersji walut.</p>",
        universes: "<p>Aktywny wszechświat trafi do archiwum, prawa wrócą do domowych.</p>",
        bossRegulator: "<p>Aktywna seria Regulatora i ulga celu trafią do archiwum bez konwersji walut.</p>"
      };
      if (!enabled) {
        const r = C.setLayerEnabled(state, id, true);
        if (r.ok) { toast("Warstwa włączona: " + names[id] + ". Archiwum wróciło bez duplikacji."); rebuildBoard(); save(true); refreshUI(); }
        else toast(r.reason || "Nie da się włączyć warstwy.");
      } else {
        askConfirm("Wyłączyć warstwę: " + names[id] + "?",
          details[id] + "<p>Gra bazowa i wcześniejsze warstwy zostają grywalne. Zapis nie jest kasowany.</p>",
          "Wyłącz i skonwertuj", () => {
            const r = C.setLayerEnabled(state, id, false);
            if (r.ok) {
              innerBall = null; innerBoard = null;
              toast("Warstwa wyłączona: " + names[id] + ". Konwersja/archiwum zapisane.");
              rebuildBoard(); save(true); refreshUI();
            } else toast(r.reason || "Nie da się wyłączyć warstwy.");
          });
      }
    }
    else if (action === "deep-slot") {
      const r = C.chooseDeepSlot(state, Number(id));
      handleResult(r, r.ok ? "Głęboki slot wybrany: slot " + (r.deepSlot + 1) + ". Ręczna kulka w nim wstrzyma wypłatę." : null);
    }
    else if (action === "recursion-policy") {
      const r = C.setRecursionPolicy(state, id);
      handleResult(r, r.ok ? "Polityka rekurencji: " + r.policy.name + "." : null);
    }
    else if (action === "depth-spend") {
      const r = C.spendDepth(state, id);
      handleResult(r, r.ok ? r.detail : null);
    }
    else if (action === "recursion-cash") {
      handleRecursionFinal(C.cashOutRecursion(state));
    }
    else if (action === "recursion-dive") {
      const r = C.beginRecursionDive(state);
      if (r.ok) {
        innerBoard = C.createBoard(state, r.blueprint);
        recursionZoomAt = performance.now();
        toast("Wnętrze slotu: wybierz stronę mini-stołu i upuść kulkę.", 4200);
        save(true); refreshUI();
      } else toast(r.reason || "Nie da się nurkować.");
    }
    else if (action === "recursion-aim") {
      innerAimX = id === "left" ? 105 : id === "right" ? 315 : 210;
      refreshHUD();
    }
    else if (action === "recursion-drop-inner") {
      if (innerBall) return;
      innerBall = C.createInnerBall(state, { aimX: innerAimX, power: 0.32, rng: Math.random });
      if (innerBall) {
        innerBoard = C.createBoard(state, C.tableBlueprint(state, 1));
        beep(560, 0.08, 0.035);
        save(true); refreshUI();
      } else toast("Mini-stół nie czeka na kulkę.");
    }
    else if (action === "recursion-level2") {
      handleRecursionFinal(C.resolveRecursionLevel2(state));
    }
    else if (action === "topology-preview") { topologyPreview=id; _topoHistSig=""; renderPanel(); }
    else if (action === "topology-preset") { const r=C.setTopologyPreset(state,id); if(r.ok){_topoHistSig="";rebuildBoard();} handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-edge") { const r=C.toggleTopologyEdge(state,id); if(r.ok){_topoHistSig="";rebuildBoard();} handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-membrane") { const r=C.setTopologyMembrane(state,id,false); if(r.ok){_topoHistSig="";rebuildBoard();} handleResult(r,r.ok?r.detail:null); }
    else if (action === "binder-spend") { const r=C.spendBinder(state,id); if(r.ok){_topoHistSig="";rebuildBoard();} handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-save-blueprint") { const r=C.saveTopologyBlueprint(state,Number(id)); handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-apply-blueprint") { const r=C.applyTopologyBlueprint(state,Number(id)); if(r.ok){_topoHistSig="";rebuildBoard();} handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-route") { const r=C.startTopologyRoute(state,id); handleResult(r,r.ok?r.detail:null); }
    else if (action === "topology-abandon-route") { const r=C.abandonTopologyRoute(state); handleResult(r,r.ok?r.detail:null); }
    else if (action === "scale-policy") {
      const r=C.applyScalePolicy(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "scale-threshold") {
      const r=C.setScaleThreshold(state,Number(id)); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "scale-pack") {
      const r=C.startPrestigePack(state,Number(id)); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "living-stance") {
      const r=C.chooseLivingStance(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "living-soothe") {
      const r=C.spendBond(state,"soothe"); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "living-wake") {
      const r=C.spendBond(state,"wake"); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "living-anchor") {
      const r=C.spendBond(state,"anchor",Number(id)); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "living-dream") {
      const r=C.setLivingDreamAllowed(state,id==="1"); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "clause-apply") {
      const r=C.applyContractClause(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "faction-apply") {
      const r=C.applyFaction(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "reactor-apply") {
      const r=C.applyStatisticalReactor(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "factory-apply") {
      const r=C.applyFactoryChoice(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "dream-apply") {
      const r=C.applyDreamChoice(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "policy-apply") {
      const r=C.applyPolicyRule(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "constitution-apply") {
      const r=C.applyConstitutionRule(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "time-apply") {
      const r=C.applyTimeChange(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "collapse-apply") {
      if (id === "refuse") { const r=C.applyCollapse(state,id); handleResult(r,r.ok?r.detail:null); }
      else { const pv=C.previewCollapse(state,id);
        if (!pv.ok) toast(pv.reason);
        else askConfirm("Kolaps: " + pv.def.name + "?", "<p>" + esc(pv.detail) + "</p><p>To nieodwracalna część: koszt znika, tryb czasu wraca do zwykłego, ciepło startuje z 35%.</p>",
          "Wykonaj kolaps", () => { const r=C.applyCollapse(state,id); handleResult(r,r.ok?r.detail:null); }); }
    }
    else if (action === "atlas-apply") {
      const r=C.applyAtlasEntry(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "market-apply") {
      const r=C.applyMarketChoice(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "weather-apply") {
      const r=C.applyWeatherChoice(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "orbit-apply") {
      const r=C.applyOrbit(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "echo-apply") {
      const r=C.applyEcho(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "universe-apply") {
      const r=C.applyUniverse(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "boss-apply") {
      if (id === "refuse" || id.startsWith("intervene:")) {
        const r=C.applyBossRegulator(state,id); handleResult(r,r.ok?r.detail:null);
      } else { const pv=C.previewBossRegulator(state,id);
        if (!pv.ok) toast(pv.reason);
        else askConfirm("Boss Regulatora: " + pv.def.name + "?", "<p>" + esc(pv.detail) + "</p>",
          "Przyjmij Regulatora", () => { const r=C.applyBossRegulator(state,id); handleResult(r,r.ok?r.detail:null); }); }
    }
    else if (action === "evolution-choice") {
      const r=C.applyEvolutionChoice(state,id); handleResult(r,r.ok?r.detail:null);
    }
    else if (action === "choose-mutation") {
      const m = ownCat(C.MUTATIONS,id);
      if (!m) return;
      handleResult(C.chooseMutation(state, id), "Mutacja aktywna: " + m.name + ". Wygraj kontrakt, żeby odblokować ją na stałe.");
      rebuildBoard(); // collidery modułów odbudowane po zmianie mutacji
    }
    else if (action === "reroll-mutations") {
      handleResult(C.rerollMutations(state), "Wylosowano nowe mutacje za 2 dane badawcze.");
    }
    else if (action === "duty-mode") {
      const m = ownCat(C.DUTY_MODES,id);
      if (!m) return;
      handleResult(C.setDutyMode(state, id), "Dyżur ustawiony: " + m.name + ". Działa od następnej nieobecności i możesz go zmienić przed zamknięciem gry.");
    }
    else if (action === "export-save") {
      const text = C.exportSave(state, Date.now());
      const box = $("saveText"); if (box) { box.value = text; box.select && box.select(); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
      toast("Zapis wyeksportowany z checksumą (" + text.length + " znaków).");
    }
    else if (action === "import-save") {
      const box = $("saveText");
      const r = C.importSave(box ? box.value : "", Date.now(), state);
      if (!r.ok) { toast("Import odrzucony: " + r.reason); return; }
      if (r.already) { toast("Ten zapis jest już wczytany, nic nie zmieniono."); return; }
      askConfirm("Importować zapis?", "<p>Obecny postęp zostanie zastąpiony importowanym zapisem. Poprzedni zapis trafi do slotu backup.</p>",
        "Importuj zapis", () => {
          try { const cur = localStorage.getItem(C.SAVE_KEY); if (cur) localStorage.setItem(C.SAVE_KEY + "_pre_import", cur); } catch (_) {}
          state = r.state; balls = []; innerBall = null; innerBoard = null; const _exh = C.settleExhaustedContract(state); if (_exh) setTimeout(() => toast(_exh.message, 6200), 50);
          applyTheme(); rebuildBoard(); save(true); refreshUI();
          toast("Zapis zaimportowany.");
        });
    }
    else if (action === "restore-pre-import") {
      let raw = null; try { raw = localStorage.getItem(C.SAVE_KEY + "_pre_import"); } catch (_) {}
      if (!raw) { toast("Brak zapisu sprzed importu."); return; }
      const r = C.importSave(raw, Date.now());
      if (!r.ok) { toast("Zapis sprzed importu uszkodzony: " + r.reason); return; }
      askConfirm("Przywrócić zapis sprzed importu?", "<p>Obecny postęp zostanie zastąpiony zapisem sprzed ostatniego importu.</p>",
        "Przywróć", () => { state = r.state; balls = []; innerBall = null; innerBoard = null; const _exh = C.settleExhaustedContract(state); if (_exh) setTimeout(() => toast(_exh.message, 6200), 50);
          applyTheme(); rebuildBoard(); save(true); refreshUI(); toast("Przywrócono zapis sprzed importu."); });
    }
    else if (action === "reset-save") $("resetBtn").click();
  });

  document.querySelectorAll(".tabs button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (panelOpen && activeTab === btn.dataset.tab) { setPanel(false); return; }
      activeTab = btn.dataset.tab;
      if (activeTab === "trees" && !(unlocked("build") || unlocked("research"))) activeTree = "research";
      renderPanel(); setPanel(true);
    });
  });
  $("panelBackdrop").addEventListener("click", () => setPanel(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && charging) { charging = false; power = 0; refreshHUD(); } else if (event.key === "Escape" && _confirmCallback) closeConfirm(false); else if (event.key === "Escape" && panelOpen) setPanel(false);
  });
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("popstate", _onPopState);
  }
  // Klik w banner tylko rozwija tekst (ui-final overlay); panel otwiera
  // wylacznie przycisk celu. Glitch Oli: klik wlaczal tez panel.


  // ---------- Wejście ----------
  function canvasPos(event) {
    // Rect cache'owany na czas draga; fitBoard/scroll go unieważniają.
    const rect = _canvasRect || (_canvasRect = canvas.getBoundingClientRect());
    return {
      x: (event.clientX - rect.left) / rect.width * 420,
      y: (event.clientY - rect.top) / rect.height * 640
    };
  }
  canvas.addEventListener("pointerdown", (event) => {
    try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
    const pos = canvasPos(event);
    if (panelOpen && activeTab === "table") {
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
    if (event.buttons && !(panelOpen && activeTab === "table")) {
      aimX = C.clamp(canvasPos(event).x, 36, 384);
      $("aimSlider").value = aimX;
      updateAimLabel();
    }
  });
  canvas.addEventListener("pointerup", (event) => { _canvasRect = null; try { canvas.releasePointerCapture(event.pointerId); } catch (_) {} });
  canvas.addEventListener("pointercancel", (event) => { _canvasRect = null; try { canvas.releasePointerCapture(event.pointerId); } catch (_) {} });
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("scroll", () => { _canvasRect = null; }, { passive: true });
  function updateAimLabel() {
    _setText($("aimLabel"), aimX < 150 ? "lewa" : aimX > 270 ? "prawa" : "środek");
  }
  $("aimSlider").addEventListener("input", (e) => { aimX = Number(e.target.value); updateAimLabel(); });

  const dropBtn = $("dropBtn");
  dropBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    charging = true; chargeStarted = performance.now(); power = 0;
    try { dropBtn.setPointerCapture(event.pointerId); } catch (_) {}
  });
  function releaseDrop() {
    if (!charging) return;
    charging = false;
    dropBall(false);
    refreshHUD();
  }
  dropBtn.addEventListener("pointerup", releaseDrop);
  dropBtn.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && !event.repeat && !charging) {
      event.preventDefault(); charging = true; chargeStarted = performance.now(); power = 0;
    }
  });
  dropBtn.addEventListener("keyup", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); releaseDrop(); }
  });
  dropBtn.addEventListener("pointercancel", () => { charging = false; power = 0; refreshHUD(); });
  dropBtn.addEventListener("pointerleave", () => { if (charging) { charging = false; power = 0; refreshHUD(); } });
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
  if ($("confirmOk")) $("confirmOk").addEventListener("click", () => closeConfirm(true));
  if ($("confirmCancel")) $("confirmCancel").addEventListener("click", () => closeConfirm(false));
  if ($("confirmOverlay")) $("confirmOverlay").addEventListener("click", (event) => {
    if (event.target === $("confirmOverlay")) closeConfirm(false);
  });
  $("resetBtn").addEventListener("click", () => {
    askConfirm("Zresetować zapis przebudowy?",
      "<p>Stracisz cały postęp przebudowy: etapy, waluty, drzewa, moduły i odblokowania. Motyw zostanie. Stary zapis sprzed przebudowy nie zostanie skasowany. Tego nie da się cofnąć.</p>",
      "Resetuj zapis", () => {
    for (const k of [C.SAVE_KEY, C.SAVE_KEY + "_backup", C.SAVE_KEY + "_corrupt_backup", C.SAVE_KEY + "_oversize_backup", C.SAVE_KEY + "_pre_import"])
      try { localStorage.removeItem(k); } catch (_) {}
    const keepTheme = state.theme;
    state = C.defaultState(Date.now());
    state.theme = keepTheme;
    balls = []; innerBall = null; innerBoard = null; fieldPreview = null; _histSig = "";
    rebuildBoard(); save(true); refreshUI();
    toast("Nowa gra. Pierwszy kontrakt czeka.");
      });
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
    if (charging) { const t = Math.min(1, (now - chargeStarted) / 2200); power = t < 0.4 ? t * 1.25 : t < 0.7 ? 0.5 + (t - 0.4) * (0.35 / 0.3) : 0.85 + (t - 0.7) * 0.5; power = Math.min(1, power); }
    if (dropCooldown > 0) dropCooldown -= dt;
    C.tick(state, dt);
    for (const key in runtime.bubbles) {
      if (runtime.bubbles[key] > 0) runtime.bubbles[key] = Math.max(0, runtime.bubbles[key] - dt);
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
    // Cap 16, nie 10: dt jest przycięte do 0,1 s, więc pełna klatka to
    // 12 kroków. Cap 10 zamieniał klatki >83 ms w slow-mo 0,83x.
    while (accumulator >= step && steps < 16) {
      stepPhysics(step * C.PHYSICS.timeScale);
      accumulator -= step;
      steps++;
    }
    if (steps >= 16) accumulator = 0;
    // Kompakcja w miejscu: zero alokacji tablic co klatkę.
    let _pw = 0;
    for (let i = 0; i < particles.length; i++) { const p = particles[i];
      if ((p.life -= dt) > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; particles[_pw++] = p; } }
    particles.length = _pw;
    let _fw = 0;
    for (let i = 0; i < floats.length; i++) { const f = floats[i];
      if ((f.life -= dt) > 0) { f.y -= 34 * dt; floats[_fw++] = f; } }
    floats.length = _fw;
    if (charging) _setText($("powerLabel"), "moc " + Math.round(power * 100) + "% — puść!");
    _drawNow = now;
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
  if (exhaustedContract) toast(exhaustedContract.message, 6200);
  if (offlineReport.seconds > 120 && (offlineReport.coins > 0 || offlineReport.parts > 0 || offlineReport.balls > 0 || offlineReport.researchData > 0)) {
    const mins = Math.round(offlineReport.seconds / 60);
    const hist = offlineReport.histogram && offlineReport.histogram.some((n) => n > 0)
      ? ` Estymacja symulacji stołu (${offlineReport.histogramSamples || 0} próbek, wejścia wokół ostatniego emitera), sloty: ` + offlineReport.histogram.join("/") + ". To nie gwarancja rozkładu aktywnej gry." : "";
    const seq = offlineReport.bestSequence ? ` Najlepsza sekwencja: slot ${offlineReport.bestSequence.slot + 1} ×${offlineReport.bestSequence.length}.` : "";
    const anomaly = offlineReport.anomaly ? " Anomalia: " + offlineReport.anomaly + "." : "";
    const living = offlineReport.liveTableSleep ? " " + offlineReport.liveTableSleep.detail : "";
    const evolution = offlineReport.evolutionHypothesis ? " " + offlineReport.evolutionHypothesis.detail : "";
    toast(`Dyżur ${mins} min (${Math.round(offlineReport.efficiency * 100)}%): +${fmt(offlineReport.coins)} monet, +${offlineReport.parts} części, +${offlineReport.researchData || 0} danych, +${offlineReport.balls} kulek${offlineReport.capped ? " (limit czasu)" : ""}.${hist}${seq}${anomaly}${living}${evolution} Mutacje czekają w Kontraktach.`, 12000);
    if (offlineReport.calibrationTarget > 0 && !state.activeContract) {
      state.offers = state.offers.filter((o) => !String(o.id || "").startsWith("calibration_"));
      state.offers.unshift({
        id: "calibration_" + Date.now(), type: "earn", boss: false, rule: null,
        title: "Seria kalibracyjna", desc: `Zarób ${offlineReport.calibrationTarget} monet w 5 kulkach. Cel liczony z symulacji twojego stołu i mediany wypłat, nie z dochodu dyżuru.`,
        stake: 0, rewardCoins: offlineReport.calibrationReward || Math.round(offlineReport.calibrationTarget * 0.55), rewardParts: 2,
        ballsLeft: 5, totalBalls: 5, progress: 0, target: offlineReport.calibrationTarget,
        material: null, sequence: null, zone: null, edges: 0, edgeLimit: 99, stage: state.stage
      });
      state.offers = state.offers.slice(0, 3);
      refreshUI();
    }
  } else if (state.migratedFrom && state.drops === 0) {
    toast("Przeniesiono część postępu ze starego zapisu. Stary zapis został zachowany.", 5200);
  } else if (state.drops === 0) {
    toast("Wybierz kontrakt, celuj przeciąganiem i przytrzymaj zrzut, żeby naładować moc.", 5200);
  }
  save(true);
  requestAnimationFrame(frame);

  globalThis.__plinkoCoins = () => state.coins;
  // Hak testowy tylko gdy harness ustawi flagę przed startem; produkcja bez cheat API.
  if (globalThis.__PLINKO_TEST_HOOK__) globalThis.__plinkoTest = {
    get state() { return state; },
    coins: () => state.coins,
    get balls() { return balls; },
    get nativeReady() { return nativeCore.ready; },
    drop: () => { power = 0.35; return dropBall(false); },
    toggleTheme: () => { $("themeBtn").click && $("themeBtn").click(); return state.theme; },
    setAim: (x) => { aimX = x; },
    unlocks: () => C.layerUnlocks(state),
    goal: () => C.currentGoal(state),
    openPanel: (tab) => { activeTab = tab; renderPanel(); setPanel(true); return $("panel").innerHTML; },
    panelHtml: () => $("panel").innerHTML,
    bannerHtml: () => $("contractBanner").innerHTML,
    field: () => C.fieldConfig(state),
    chain: () => C.ensureLayers(state).chain,
    recursion: () => C.recursionConfig(state),
    topology: () => C.topologyConfig(state),
    scale: () => C.scaleConfig(state),
    living: () => C.liveTableConfig(state),
    liveTable: () => C.liveTableConfig(state),
    evolution: () => C.evolutionConfig(state),
    contractClauses: () => C.contractClausesConfig(state),
    factions: () => C.factionsConfig(state),
    factory: () => C.factoryConfig(state),
    dreams: () => C.dreamsConfig(state),
    policyCompiler: () => C.policyCompilerConfig(state),
    constitution: () => C.constitutionConfig(state),
    time: () => C.timeConfig(state),
    collapse: () => C.collapseConfig(state),
    atlas: () => C.atlasConfig(state),
    market: () => C.marketConfig(state),
    weather: () => C.weatherConfig(state),
    orbits: () => C.orbitsConfig(state),
    echoes: () => C.echoesConfig(state),
    universes: () => C.universesConfig(state),
    bossRegulator: () => C.bossRegulatorConfig(state),
    innerBall: () => innerBall,
    fieldPreview: () => fieldPreview,
    confirmOpen: () => !$("confirmOverlay").hidden,
    panelOpen: () => panelOpen,
    histDepth: () => _histStack.length,
    confirmHtml: () => $("confirmBody").innerHTML,
    confirm: (ok) => closeConfirm(!!ok),
    refresh: () => refreshUI()
  };
})();
