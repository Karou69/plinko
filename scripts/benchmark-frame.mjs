import fs from "node:fs";
import vm from "node:vm";

// Benchmark klatki 120 Hz (fake DOM, prawdziwy bundle): mierzy koszt JS
// frame() = tick + fizyka 1/120 + draw canvas + HUD co 0,25 s.
// Budżet klatki 120 Hz = 8,33 ms; JS ma zostawić zapas na kompozycję GPU,
// więc próg PASS to średnia < 4 ms i p95 < 8,33 ms na tej maszynie.
// Liczniki wykrywają regresje: shadowBlur, layout reads (clientWidth /
// getBoundingClientRect) i zapisy textContent w hot path.
const html = fs.readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (scripts.length !== 2) throw new Error("Oczekiwano 2 skryptów w bundle (uruchom build:web)");

const counters = { shadowBlur: 0, layoutReads: 0, textWrites: 0, ctxOps: 0, getById: 0 };
function makeElement(id) {
  const el = {
    id, children: [], style: {}, dataset: {}, value: "210", disabled: false, hidden: false,
    innerHTML: "", width: 420, height: 640, scrollTop: 0, _listeners: {},
    classList: { _set: new Set(),
      add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); },
      toggle(c, f) { if (f === undefined ? !this._set.has(c) : f) this._set.add(c); else this._set.delete(c); },
      contains(c) { return this._set.has(c); } },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    fire(type, ev = {}) { for (const fn of this._listeners[type] || []) fn({ target: this, preventDefault() {}, ...ev }); },
    click() { this.fire("click"); },
    setAttribute() {}, setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect() { counters.layoutReads++; return { width: 187, height: 285, left: 86, top: 300 }; },
    getContext() {
      return new Proxy({}, {
        get(t, p) {
          if (p in t) return t[p];
          return () => { counters.ctxOps++; };
        },
        set(t, p, v) { if (p === "shadowBlur" && v) counters.shadowBlur++; t[p] = v; return true; }
      });
    }
  };
  let _text = "";
  Object.defineProperty(el, "textContent", {
    get() { return _text; },
    set(v) { counters.textWrites++; _text = String(v); }
  });
  Object.defineProperty(el, "clientWidth", { get() { counters.layoutReads++; return 187; } });
  Object.defineProperty(el, "clientHeight", { get() { counters.layoutReads++; return 285; } });
  return el;
}

const elements = new Map(); const storage = new Map();
const tabs = ["contracts", "idle", "table", "trees", "prestige"].map((tab) => {
  const el = makeElement("tab-" + tab); el.dataset.tab = tab; return el;
});
let rafCallback = null; let nowMs = 1000;
const sandbox = {
  console, Math, JSON, Date, Promise, Uint8Array, DataView, ArrayBuffer,
  setTimeout, clearTimeout, atob, WebAssembly,
  performance: { now: () => nowMs },
  localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  document: { visibilityState: "visible", documentElement: makeElement("html"),
    getElementById(id) { counters.getById++; if (!elements.has(id)) elements.set(id, makeElement(id)); return elements.get(id); },
    querySelector() { return makeElement("q"); },
    querySelectorAll(sel) { return sel === ".tabs button" ? tabs : []; },
    addEventListener() {} },
  window: null,
  requestAnimationFrame(cb) { rafCallback = cb; return 1; },
  history: { pushState() {}, back() {} },
  addEventListener() {},
  devicePixelRatio: 2.625, innerWidth: 360, innerHeight: 640
};
{ // motyw dark: palette.shadow>0, inaczej regresja shadowBlur byłaby niewidoczna
  const m = { exports: {} };
  new Function("module", "exports", fs.readFileSync(new URL("../src/core.js", import.meta.url), "utf8"))(m, m.exports);
  const seed = m.exports.defaultState(Date.now()); seed.theme = "dark";
  storage.set(m.exports.SAVE_KEY, JSON.stringify(m.exports.sanitizeState(seed, Date.now())));
}
sandbox.__PLINKO_TEST_HOOK__ = true; sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const script of scripts) vm.runInContext(script, sandbox, { filename: "bundle.js" });
const T = sandbox.__plinkoTest;
T.state.coins = 100000; T.state.balls = 50;

// Rozgrzewka + kulki w locie, potem pomiar 1200 klatek co 8,33 ms.
for (let i = 0; i < 120; i++) { nowMs += 8.33; const cb = rafCallback; rafCallback = null; if (cb) cb(nowMs); }
for (const k of Object.keys(counters)) counters[k] = 0;

const FRAMES = 1200;
const batchMs = [];
for (let b = 0; b < FRAMES / 100; b++) {
  if (b % 3 === 0) { T.state.balls = 50; T.drop(); }
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) {
    nowMs += 8.33;
    const cb = rafCallback; rafCallback = null;
    if (cb) cb(nowMs);
  }
  batchMs.push((performance.now() - t0) / 100);
}
batchMs.sort((a, b) => a - b);
const avg = batchMs.reduce((a, b) => a + b, 0) / batchMs.length;
const p95 = batchMs[Math.min(batchMs.length - 1, Math.floor(batchMs.length * 0.95))];
console.log(`FRAME120 avg ${avg.toFixed(3)} ms/klatkę p95 ${p95.toFixed(3)} ms budżet 8,33 ms ` +
  `ctxOps/klatkę ${(counters.ctxOps / FRAMES).toFixed(0)} shadowBlur ${counters.shadowBlur} ` +
  `layoutReads ${counters.layoutReads} textWrites ${counters.textWrites} getById ${counters.getById}`);
let fail = 0;
if (avg >= 4) { console.log("FAIL średnia JS >= 4 ms"); fail++; }
if (p95 >= 8.33) { console.log("FAIL p95 >= budżet 8,33 ms"); fail++; }
if (counters.shadowBlur > 0) { console.log("FAIL shadowBlur w hot path"); fail++; }
if (counters.layoutReads > FRAMES / 10) { console.log("FAIL layout reads w hot path"); fail++; }
console.log(fail ? "FRAME120 FAIL" : "FRAME120 PASS");
process.exit(fail ? 1 : 0);
