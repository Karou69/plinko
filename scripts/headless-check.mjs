import fs from "node:fs";
import vm from "node:vm";

// Minimalny harness DOM: uruchamia prawdziwy bundle gry bez przeglądarki,
// sprawdza start, zrzut kulki, rozliczenie, zapis i natywny rdzeń WASM.
const html = fs.readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (scripts.length !== 2) throw new Error("Oczekiwano 2 skryptów w bundle, jest " + scripts.length);

function makeElement(id) {
  const el = {
    id, children: [], style: {}, dataset: {}, value: "210", disabled: false,
    textContent: "", innerHTML: "", width: 420, height: 640,
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, force) { if (force) this._set.add(c); else this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    addEventListener() {},
    setPointerCapture() {},
    getBoundingClientRect() { return { width: 390, height: 594, left: 0, top: 0 }; },
    getContext() {
      return new Proxy({}, {
        get(target, prop) {
          if (prop === "createLinearGradient") return () => ({ addColorStop() {} });
          if (prop in target) return target[prop];
          return () => {};
        },
        set(target, prop, value) { target[prop] = value; return true; }
      });
    }
  };
  return el;
}

const elements = new Map();
const storage = new Map();
// Stary zapis sprzed przebudowy: migracja ma go zachować i przenieść postęp.
storage.set("plinko_imperium_ad_v7", JSON.stringify({ coins: 250000, sparks: 9, cores: 1, highestStage: 12, achievements: ["a", "b", "c"] }));

let rafCallback = null;
let nowMs = 1000;
const sandbox = {
  console, Math, JSON, Date, Promise, Uint8Array, DataView, ArrayBuffer,
  setTimeout, clearTimeout, atob, WebAssembly,
  performance: { now: () => nowMs },
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  },
  document: {
    visibilityState: "visible",
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    addEventListener() {}
  },
  window: null,
  requestAnimationFrame(cb) { rafCallback = cb; return 1; },
  confirm: () => true,
  addEventListener() {},
  devicePixelRatio: 2
};
sandbox.__PLINKO_TEST_HOOK__ = true;
sandbox.window = sandbox;
sandbox.__PLINKO_TEST_HOOK__ = true;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const script of scripts) vm.runInContext(script, sandbox, { filename: "bundle.js" });

const test = sandbox.__plinkoTest;
if (!test) throw new Error("Brak haka testowego gry");
console.log("Start: etap", test.state.stage, "monety", test.state.coins, "iskry", test.state.sparks,
  "migracja:", test.state.migratedFrom);
if (test.state.sparks !== 9) throw new Error("Migracja nie przeniosła Iskier");
if (!storage.has("plinko_imperium_ad_v7_backup")) throw new Error("Brak kopii zapasowej starego zapisu");

// Poczekaj na rzeczywistą gotowość WASM z timeoutem. Fallback JS nie może
// maskować zepsutego rdzenia natywnego w weryfikacji.
const nativeDeadline = Date.now() + 5000;
while (!test.nativeReady && Date.now() < nativeDeadline) {
  await new Promise((r) => setTimeout(r, 10));
}
console.log("Natywny rdzeń WASM gotowy:", test.nativeReady);
if (!test.nativeReady) {
  throw new Error("WASM nie został poprawnie zainicjalizowany w ciągu 5 s");
}

const coinsBefore = test.state.coins;
const ballsBefore = test.state.balls;
if (!test.drop()) throw new Error("Zrzut kulki się nie udał");
console.log("Zrzut OK, aktywnych kulek:", test.balls.length);

// Symuluj klatki 60 fps przez 8 sekund czasu gry.
for (let frame = 0; frame < 480; frame++) {
  nowMs += 1000 / 60;
  const cb = rafCallback;
  rafCallback = null;
  if (cb) cb(nowMs);
}
console.log("Po 8 s: monety", test.state.coins, "(było", coinsBefore + ")",
  "kulki w magazynie", test.state.balls, "aktywne", test.balls.length,
  "zrzuty", test.state.drops);
if (test.state.drops !== 1) throw new Error("Licznik zrzutów się nie zgadza");
if (!storage.has("plinko_imperium_rebuild_v8")) throw new Error("Gra nie zapisała stanu");
const saved = JSON.parse(storage.get("plinko_imperium_rebuild_v8"));
if (saved.version !== 8) throw new Error("Zła wersja zapisu: " + saved.version);
console.log("Zapis v8 OK, rozmiar:", storage.get("plinko_imperium_rebuild_v8").length, "znaków");
console.log("HEADLESS CHECK OK");
