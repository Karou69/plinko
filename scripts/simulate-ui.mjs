import fs from "node:fs";
import vm from "node:vm";

// Symulacja telefonu bez emulatora: prawdziwy bundle gry w harnessie DOM,
// viewport 412x915, kliknięcia w przyciski, potwierdzenia i odblokowania.
const html = fs.readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (scripts.length !== 2) throw new Error("Oczekiwano 2 skryptów w bundle");

function makeElement(id) {
  return {
    id, children: [], style: {}, dataset: {}, value: "210", disabled: false, hidden: false,
    textContent: "", innerHTML: "", width: 420, height: 640, clientWidth: 380, clientHeight: 520,
    _listeners: {},
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, force) { if (force) this._set.add(c); else this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    setAttribute() {},
    setPointerCapture() {},
    getBoundingClientRect() { return { width: 380, height: 579, left: 16, top: 180 }; },
    getContext() {
      return new Proxy({}, {
        get(t, prop) { return prop in t ? t[prop] : () => {}; },
        set(t, prop, v) { t[prop] = v; return true; }
      });
    }
  };
}

const elements = new Map();
const storage = new Map();
const tabs = ["contracts", "idle", "table", "trees", "prestige"].map((tab) => {
  const el = makeElement("tab-" + tab); el.dataset.tab = tab; return el;
});
const resourcesEl = makeElement("resources");
let documentClick = null;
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
    documentElement: makeElement("html"),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
    querySelector(sel) { return sel === ".resources" ? resourcesEl : makeElement("meta"); },
    querySelectorAll(sel) { return sel === ".tabs button" ? tabs : []; },
    addEventListener(type, fn) { if (type === "click") documentClick = fn; }
  },
  window: null,
  requestAnimationFrame(cb) { rafCallback = cb; return 1; },
  confirm: () => { throw new Error("Gra nie powinna używać natywnego confirm()"); },
  addEventListener() {},
  devicePixelRatio: 2
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const script of scripts) vm.runInContext(script, sandbox, { filename: "bundle.js" });

const T = sandbox.__plinkoTest;
const C = sandbox.PlinkoCore;
const checks = [];
function check(name, cond) {
  checks.push({ name, ok: !!cond });
  if (!cond) throw new Error("CHECK FAIL: " + name);
}
function click(action, id, extra = {}) {
  const btn = { dataset: { action, id, ...extra }, disabled: false };
  documentClick({ target: { closest: () => btn } });
}
const strip = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// --- Nowa gra: mało systemów, jasny pierwszy krok ---
const startUnlocks = T.unlocks().filter((l) => l.unlocked).map((l) => l.id);
check("start: odblokowane tylko kontrakty", JSON.stringify(startUnlocks) === JSON.stringify(["contracts"]));
check("start: cel = wybierz kontrakt", /Wybierz kontrakt/.test(T.bannerHtml()));
check("start: następne odblokowanie = stół z warunkiem", /Budowa stołu/.test(T.bannerHtml()) && /pierwsz/.test(T.bannerHtml()));
check("start: iskry i rdzenie ukryte", elements.get("sparksWrap").hidden && elements.get("coresWrap").hidden);
check("start: tylko standardowa kulka", (elements.get("materialRow").innerHTML.match(/material-btn/g) || []).length === 1);
check("start: zakładki idle/stół/drzewa/prestiż z kłódką",
  tabs.filter((t) => t.classList.contains("locked")).length === 4);
const idleLocked = T.openPanel("idle");
check("idle zablokowane tłumaczy warunek", /Odblokuje się/.test(idleLocked) && /etap 2/.test(idleLocked));
check("drzewa zablokowane tłumaczą warunek", /Odblokuje się/.test(T.openPanel("trees")));
check("prestiż zablokowany tłumaczy warunek", /etapie 3/.test(T.openPanel("prestige")));
const startBanner = strip(T.bannerHtml());

// --- Kontrakt: potwierdzenie ze stawką i ryzykiem, anulowanie nic nie robi ---
T.openPanel("contracts");
const offer = T.state.offers[0];
const coinsBefore = T.state.coins;
click("start-contract", offer.id);
check("kontrakt: potwierdzenie otwarte", T.confirmOpen());
check("kontrakt: potwierdzenie pokazuje stawkę i porażkę",
  T.confirmHtml().includes(String(offer.stake)) && /tracisz stawkę/.test(T.confirmHtml()));
const contractConfirm = strip(T.confirmHtml());
T.confirm(false);
check("kontrakt: anulowanie nie zabiera monet", T.state.coins === coinsBefore && !T.state.activeContract);
click("start-contract", offer.id);
T.confirm(true);
check("kontrakt: po potwierdzeniu aktywny i stawka zapłacona",
  !!T.state.activeContract && T.state.coins === coinsBefore - offer.stake);

// --- Po pierwszym kontrakcie: stół i kulki specjalne ---
C.finishContract(T.state, true);
T.refresh();
await new Promise((r) => setTimeout(r, 800));
check("po kontrakcie: stół odblokowany", T.unlocks().find((l) => l.id === "table").unlocked);
check("po kontrakcie: kulki specjalne odblokowane", T.unlocks().find((l) => l.id === "materials").unlocked);
check("po kontrakcie: komunikat o nowej warstwie", /Nowa warstwa/.test(elements.get("toast").textContent));
check("seenUnlocks zapisane", T.state.seenUnlocks.includes("table") && T.state.seenUnlocks.includes("materials"));
const unlockToast = elements.get("toast").textContent;

// --- Boss / etap 2: idle, dyżur, build, badania, wyzwania, mutacje ---
T.state.bossesDone = 1; T.state.stage = 2; T.state.highestStage = 2; T.state.signals = 0;
T.state.mutationOffers = C.generateMutationOffers(T.state);
T.refresh();
for (const id of ["idle", "duty", "build", "research", "challenges", "mutations"])
  check("etap 2: odblokowane " + id, T.unlocks().find((l) => l.id === id).unlocked);
const idlePanel = T.openPanel("idle");
check("idle: dyżur offline ma przyciski trybów", /Dyżur offline/.test(idlePanel) && /Ryzykowny/.test(idlePanel));
check("idle: tylko obecne i następny generator", /Podajnik/.test(idlePanel) && /Rafineria/.test(idlePanel) && !/Reaktor pomocniczy/.test(idlePanel));
click("duty-mode", "risky");
check("dyżur ryzykowny wymaga potwierdzenia", T.confirmOpen() && T.state.dutyMode === "safe");
T.confirm(true);
check("dyżur ryzykowny ustawiony po potwierdzeniu", T.state.dutyMode === "risky");
const contractsPanel = T.openPanel("contracts");
check("mutacje: karty 1 z 3 widoczne", /Mutacje/.test(contractsPanel) && /Wybierz mutację/.test(contractsPanel));
const mutId = T.state.mutationOffers[0];
click("choose-mutation", mutId);
check("mutacja: potwierdzenie przed wyborem", T.confirmOpen() && !T.state.activeMutation);
T.confirm(false);
check("mutacja: anulowanie nic nie zmienia", !T.state.activeMutation && T.state.mutationOffers.length === 3);
click("choose-mutation", mutId);
T.confirm(true);
check("mutacja: aktywna po potwierdzeniu", T.state.activeMutation === mutId);

// --- Prestiż i galaktyka: potwierdzenia, motyw i zapis ---
T.state.theme = "amoled";
T.state.stage = 5; T.state.highestStage = 5; T.state.runCoins = 15000;
T.refresh();
check("etap 5: doktryny odblokowane", T.unlocks().find((l) => l.id === "doctrines").unlocked);
T.openPanel("prestige");
click("prestige", "controller");
check("prestiż: potwierdzenie z zyskiem i resetem",
  T.confirmOpen() && /Iskier/.test(T.confirmHtml()) && /Zresetujesz/.test(T.confirmHtml()) && /Zostaje/.test(T.confirmHtml()));
const prestigeConfirm = strip(T.confirmHtml());
T.confirm(false);
check("prestiż: anulowanie nic nie resetuje", T.state.prestiges === 0 && T.state.stage === 5);
click("prestige", "controller");
T.confirm(true);
check("prestiż: wykonany, galaktyki i drzewo Iskier odblokowane",
  T.state.prestiges === 1 && T.unlocks().find((l) => l.id === "galaxies").unlocked &&
  T.unlocks().find((l) => l.id === "sparksTree").unlocked);
check("prestiż: motyw AMOLED zachowany", T.state.theme === "amoled");
check("po prestiżu cel = galaktyka", /Wybierz galaktykę/.test(T.bannerHtml()));
T.openPanel("prestige");
click("galaxy", "glass");
check("galaktyka: potwierdzenie przed wyborem", T.confirmOpen() && T.state.galaxy === "none");
T.confirm(true);
check("galaktyka: wybrana po potwierdzeniu", T.state.galaxy === "glass");

// --- Zapis: odblokowania, motyw, galaktyka po przeładowaniu ---
const saved = JSON.parse(storage.get(C.SAVE_KEY));
check("zapis: seenUnlocks, motyw i galaktyka zapisane",
  saved.seenUnlocks.includes("galaxies") && saved.theme === "amoled" && saved.galaxy === "glass");
const reloaded = C.parseSave(JSON.stringify(saved), null, Date.now());
check("przeładowanie: odblokowania i motyw zachowane",
  reloaded.seenUnlocks.includes("galaxies") && reloaded.theme === "amoled" && reloaded.galaxy === "glass");

console.log(JSON.stringify({
  viewport: "412x915", checks: checks.length, passed: checks.filter((c) => c.ok).length,
  startUnlocks, startBanner, contractConfirm, unlockToast, prestigeConfirm,
  finalUnlocks: T.unlocks().filter((l) => l.unlocked).map((l) => l.id),
  goal: T.goal()
}, null, 2));
console.log("UI SIMULATION OK " + checks.length + "/" + checks.length);
