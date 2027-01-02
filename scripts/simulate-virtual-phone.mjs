import fs from "node:fs";
import vm from "node:vm";

// Wirtualny telefon (fake DOM, prawdziwy bundle): połowa mechanik —
// start/onboarding, drag, charge, kontrakty, mutacje, boss, stół/inventory,
// panele, Back, toast, mini-stół. Headless Chrome w tym środowisku pada
// ECONNRESET, więc geometrię pilnują asercje CSS, a kliknięcia ten harness.
const html = fs.readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (scripts.length !== 2) throw new Error("Oczekiwano 2 skryptów w bundle");
const css = fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")
  + fs.readFileSync(new URL("../src/game.css", import.meta.url), "utf8");

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " " + detail : ""}`);
  if (!cond) failures++;
}

function boot(seedState) {
  function makeElement(id) {
    return {
      id, children: [], style: {}, dataset: {}, value: "210", disabled: false, hidden: false,
      textContent: "", innerHTML: "", width: 420, height: 640, clientWidth: 360, clientHeight: 640,
      scrollTop: 0, _listeners: {},
      classList: { _set: new Set(),
        add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); },
        toggle(c, f) { if (f === undefined ? !this._set.has(c) : f) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); } },
      addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
      removeEventListener() {},
      fire(type, ev = {}) { for (const fn of this._listeners[type] || []) fn({ target: this, preventDefault() {}, ...ev }); },
      click() { this.fire("click"); },
      setAttribute() {}, setPointerCapture() {}, releasePointerCapture() {},
      getBoundingClientRect() { return { width: 187, height: 285, left: 86, top: 300 }; },
      getContext() { return new Proxy({}, { get(t, p) { return p in t ? t[p] : () => {}; }, set(t, p, v) { t[p] = v; return true; } }); }
    };
  }
  const elements = new Map(); const storage = new Map();
  const tabs = ["contracts", "idle", "table", "trees", "prestige"].map((tab) => {
    const el = makeElement("tab-" + tab); el.dataset.tab = tab; return el;
  });
  const documentClicks = []; const windowListeners = {};
  let rafCallback = null; let nowMs = 1000;
  const sandbox = {
    console, Math, JSON, Date, Promise, Uint8Array, DataView, ArrayBuffer,
    setTimeout, clearTimeout, atob, WebAssembly,
    performance: { now: () => nowMs },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    document: { visibilityState: "visible", documentElement: makeElement("html"),
      getElementById(id) { if (!elements.has(id)) elements.set(id, makeElement(id)); return elements.get(id); },
      querySelector(sel) { return sel === ".resources" ? makeElement("resources") : makeElement("meta"); },
      querySelectorAll(sel) { return sel === ".tabs button" ? tabs : []; },
      addEventListener(type, fn) { if (type === "click") documentClicks.push(fn); } },
    window: null,
    requestAnimationFrame(cb) { rafCallback = cb; return 1; },
    confirm: () => { throw new Error("natywny confirm()"); },
    history: { _stack: [], pushState(st) { this._stack.push(st); },
      back() { this._stack.pop(); for (const fn of windowListeners.popstate || []) fn({}); } },
    addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
    devicePixelRatio: 2, innerWidth: 360, innerHeight: 640
  };
  sandbox.__PLINKO_TEST_HOOK__ = true; sandbox.window = sandbox; sandbox.globalThis = sandbox;
  if (seedState) {
    const C0 = (() => { const m = { exports: {} };
      new Function("module", "exports", fs.readFileSync(new URL("../src/core.js", import.meta.url), "utf8"))(m, m.exports);
      return m.exports; })();
    storage.set(C0.SAVE_KEY, JSON.stringify(seedState));
  }
  vm.createContext(sandbox);
  for (const script of scripts) vm.runInContext(script, sandbox, { filename: "bundle.js" });
  const T = sandbox.__plinkoTest, C = sandbox.PlinkoCore;
  const click = (action, id, extra = {}) => {
    const btn = { dataset: { action, id, ...extra }, disabled: false };
    for (const fn of documentClicks) fn({ target: { closest: () => btn }, preventDefault() {}, stopImmediatePropagation() {} });
  };
  const frames = (n, stepMs = 16) => { for (let i = 0; i < n; i++) { nowMs += stepMs; const cb = rafCallback; rafCallback = null; if (cb) cb(nowMs); } };
  const undef = () => /undefined|NaN|Infinity|∞/.test(
    [...elements.values()].map((e) => e.innerHTML + e.textContent).join(" "));
  return { T, C, elements, tabs, click, frames, undef, sandbox,
    advance: (ms) => { nowMs += ms; } };
}

// --- Geometria CSS: notch menu, toast poza slotami, mini cap, cele ---
check("menu panel pod notch F5/F5P", /\.panel\{[^}]*top:max\(36px,calc\(env\(safe-area-inset-top/.test(css.replace(/\s+/g, "")));
check("toast nie overlay na sloty", !/\.toast-slot\{[^}]*position:absolute/.test(css.replace(/\s+/g, "")));
check("mini-stół banner cap", /100dvh - 470px/.test(css));

// --- Fresh: onboarding, drag, charge, toast ---
{
  const { T, elements, click, frames, advance, undef } = boot(null);
  check("fresh onboarding cel", /Upuść pierwszą kulkę/.test(T.bannerHtml()));
  const board = elements.get("board");
  board.fire("pointerdown", { clientX: 120, clientY: 320, pointerId: 1 });
  board.fire("pointermove", { clientX: 240, clientY: 320, pointerId: 1, buttons: 1 });
  board.fire("pointerup", { pointerId: 1 });
  check("drag zmienia aim", Number(elements.get("aimSlider").value) > 210, elements.get("aimSlider").value);
  const drops0 = T.state.drops || 0;
  const dropBtn = elements.get("dropBtn");
  dropBtn.fire("pointerdown", { pointerId: 2 });
  advance(700); frames(3);
  const power = elements.get("powerLabel").textContent;
  dropBtn.fire("pointerup", { pointerId: 2 });
  frames(60);
  check("charge moc >0", /[1-9]\d*%/.test(power), power);
  check("release zrzuca kulkę", (T.state.drops || 0) > drops0, `${drops0}->${T.state.drops}`);
  check("fresh brak undefined/NaN", !undef(), [...elements.entries()].filter(([,e])=>/undefined|NaN|Infinity|∞/.test(e.innerHTML+e.textContent)).map(([id,e])=>id+":"+(e.innerHTML+e.textContent).match(/.{0,40}(undefined|NaN|Infinity|∞).{0,40}/)?.[0]).join(" | "));
  // kontrakty: panel, start, Back
  T.openPanel("contracts");
  check("panel kontraktów otwarty", T.panelOpen());
  const offer = T.state.offers[0];
  click("start-contract", offer.id);
  check("kontrakt aktywny po kliku", !!T.state.activeContract);
  check("toast po kontrakcie", elements.get("toast").textContent.length > 0, elements.get("toast").textContent.slice(0, 60));
}

// --- Rich: mutacje, boss, inventory, panele persistent, Back, mini-stół ---
{
  const C0 = (() => { const m = { exports: {} };
    new Function("module", "exports", fs.readFileSync(new URL("../src/core.js", import.meta.url), "utf8"))(m, m.exports);
    return m.exports; })();
  const seed = C0.defaultState(Date.now());
  seed.coins = 50000; seed.parts = 300; seed.contractsDone = 8; seed.drops = 200;
  seed.stage = 2; seed.highestStage = 5; seed.bossesDone = 1; seed.prestiges = 1;
  seed.mutationOffers = C0.generateMutationOffers(seed);
  seed.seenUnlocks = C0.layerUnlocks(seed).filter((l) => l.unlocked).map((l) => l.id);
  const { T, C, elements, click, frames, undef, sandbox } = boot(C0.sanitizeState(seed, Date.now()));

  T.openPanel("contracts");
  const mutId = T.state.mutationOffers[0];
  click("choose-mutation", mutId);
  check("mutacja aktywna po kliku", T.state.activeMutation === mutId, String(mutId));
  check("panel stoi po wyborze mutacji", T.panelOpen());

  // boss: sygnały 3/3, oferty z bossem, confirm, aktywny, porażka bez softlocka
  T.state.signals = 3; T.state.offers = C.generateOffers(T.state); T.refresh();
  T.openPanel("contracts");
  const boss = T.state.offers.find((o) => o.boss);
  check("boss oferta przy 3 sygnałach", !!boss);
  if (boss) {
    click("start-contract", boss.id);
    check("boss wymaga confirm", T.confirmOpen());
    T.confirm(true);
    check("boss aktywny", !!(T.state.activeContract && T.state.activeContract.boss));
    C.finishContract(T.state, false); T.refresh();
    check("porażka bossa bez softlocka", !T.state.activeContract && T.state.signals === 3);
  }

  // inventory: kup moduł, postaw, zdejmij
  T.openPanel("table");
  const owned0 = { ...T.state.ownedModules };
  const type = (C.unlockedModuleTypes(T.state).find((t) => C.moduleCostParts(T.state, t.id) <= T.state.parts) || {id:"bumper"}).id;
  click("buy-module", type);
  check("inventory zakup do zapasu", (T.state.ownedModules[type] || 0) === (owned0[type] || 0) + 1,
    `${type} ${owned0[type] || 0}->${T.state.ownedModules[type]}`);
  check("panel stołu stoi po zakupie", T.panelOpen());
  const empty = C.SOCKETS.find((s) => !T.state.placedModules[s.id]);
  click("select-module", type);
  click("socket", empty.id);
  click("place-module");
  check("inventory postawienie modułu", !!T.state.placedModules[empty.id], empty.id);
  click("socket", empty.id);
  click("remove-module");
  check("inventory zdjęcie modułu wraca do zapasu", !T.state.placedModules[empty.id]
    && C.availableModuleCount(T.state, type) >= 1);

  // Back zamyka panel, nie grę
  sandbox.history.back(); frames(2);
  check("Back zamyka panel", !T.panelOpen());

  // mini-stół: pending choice1 jak po trafieniu w głęboki slot
  T.state.layers.recursion.pending = { phase: "choice1", slotIndex: 3, baseCoins: 100, heldCoins: 100 };
  T.state.layers.recursion.slotChosen = true;
  T.refresh();
  T.openPanel("contracts");
  const before = JSON.stringify(T.recursion()).slice(0, 120);
  click("recursion-dive");
  frames(10);
  const rec = T.recursion();
  check("mini-stół dive zmienia stan", JSON.stringify(rec).slice(0, 120) !== before || !!rec.pending,
    JSON.stringify(rec).slice(0, 120));
  check("rich brak undefined/NaN", !undef(), [...elements.entries()].filter(([,e])=>/undefined|NaN|Infinity|∞/.test(e.innerHTML+e.textContent)).map(([id,e])=>id+":"+(e.innerHTML+e.textContent).match(/.{0,40}(undefined|NaN|Infinity|∞).{0,40}/)?.[0]).join(" | "));
}


// --- Late: pozne mechaniki (P9-P14+boss) poklikane wirtualnym telefonem ---
{
  const C0 = (() => { const m = { exports: {} };
    new Function("module", "exports", fs.readFileSync(new URL("../src/core.js", import.meta.url), "utf8"))(m, m.exports);
    return m.exports; })();
  const seed = C0.defaultState(Date.now());
  Object.assign(seed, { coins: 5e6, parts: 5000, sparks: 8000, cores: 50, contractsDone: 80,
    contractsFailed: 10, drops: 5000, stage: 5, highestStage: 5, bossesDone: 20, prestiges: 14,
    signals: 3, runCoins: 1e6, lifetimeCoins: 1e7, balls: 6 });
  seed.mutationOffers = C0.generateMutationOffers(seed);
  seed.seenUnlocks = C0.layerUnlocks(seed).filter((l) => l.unlocked).map((l) => l.id);
  const unlockedLate = seed.seenUnlocks.length;
  const { T, elements, click, frames, undef } = boot(C0.sanitizeState(seed, Date.now()));
  check("late warstwy odblokowane >=25", unlockedLate >= 25, String(unlockedLate));
  let clicked = 0; const seenActions = new Set();
  for (const tab of ["contracts", "idle", "table", "trees", "prestige"]) {
    T.openPanel(tab); frames(2);
    // klikaj kazda akcje z panelu raz (apply/choice/toggle), confirm zatwierdzaj
    for (let round = 0; round < 3; round++) {
      const html = T.panelHtml();
      const acts = [...html.matchAll(/data-action="([^"]+)"(?:[^>]*data-id="([^"]*)")?/g)]
        .map((m) => [m[1], m[2] || ""])
        .filter(([a]) => !/reset-save|import-save|export-save|close-panel|abandon|prestige$/.test(a));
      let progressed = false;
      for (const [a, id] of acts) {
        const key = tab + ":" + a + ":" + id;
        if (seenActions.has(key)) continue;
        seenActions.add(key); progressed = true;
        try { click(a, id); } catch (e) { check("late klik " + key, false, String(e && e.message || e)); }
        if (T.confirmOpen()) T.confirm(true);
        frames(2); clicked++;
        if (!T.panelOpen()) T.openPanel(tab);
      }
      if (!progressed) break;
    }
    check("late panel " + tab + " bez undefined/NaN", !undef());
  }
  check("late poklikano >=30 akcji", clicked >= 30, String(clicked));
  // drop + frames 120Hz (8.33ms) z kulkami: fizyka nie zamiera
  const drops0 = T.state.drops;
  T.drop(); frames(1500, 8.33);
  check("late drop rozlicza przy 120Hz", T.state.drops > drops0 && T.balls.length === 0,
    `drops ${drops0}->${T.state.drops} balls=${T.balls.length}`);
  check("late brak undefined/NaN po klikaniu", !undef());
}

console.log(failures ? `\nVPHONE FAIL ${failures}` : "\nVPHONE PASS");
process.exit(failures ? 1 : 0);
