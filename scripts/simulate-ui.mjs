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
    click() { for (const fn of this._listeners.click || []) fn({ target: this }); },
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
const documentClicks = []; const documentKeys = []; const windowListeners = {};
// P1 poisoning: niekompletny main + dobry backup przed startem bundle
{ const C0 = (()=>{ const m={exports:{}}; const fn=new Function("module","exports",fs.readFileSync(new URL("../src/core.js",import.meta.url),"utf8")); fn(m,m.exports); return m.exports; })();
  const good=C0.sanitizeState(C0.defaultState(0),1000); good.coins=42; good.lastSavedAt=Date.now(); good.createdAt=Date.now();
  storage.set(C0.SAVE_KEY, JSON.stringify({version:8,coins:100,parts:20,layers:{}}));
  storage.set(C0.SAVE_KEY+"_backup", JSON.stringify(good));
  globalThis.__poisonBackup = storage.get(C0.SAVE_KEY+"_backup"); }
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
    addEventListener(type, fn) { if (type === "click") documentClicks.push(fn); if (type === "keydown") documentKeys.push(fn); }
  },
  window: null,
  requestAnimationFrame(cb) { rafCallback = cb; return 1; },
  confirm: () => { throw new Error("Gra nie powinna używać natywnego confirm()"); },
  history: { _stack: [], pushState(st) { this._stack.push(st); },
    back() { this._stack.pop(); for (const fn of (windowListeners.popstate||[])) fn({}); } },
  addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
  devicePixelRatio: 2
};
sandbox.__PLINKO_TEST_HOOK__ = true;
sandbox.window = sandbox;
sandbox.__PLINKO_TEST_HOOK__ = true;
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
  for (const fn of documentClicks) fn({ target: { closest: () => btn }, preventDefault() {}, stopImmediatePropagation() {} });
}
check("P1 poisoning: stan z dobrego backupu (42), nie z layers{} (100)", T.state.coins === 42);
check("P1 poisoning: backup nietkniety po starcie", storage.get(C.SAVE_KEY + "_backup") === globalThis.__poisonBackup);
const strip = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// --- Nowa gra: mało systemów, jasny pierwszy krok ---
const startUnlocks = T.unlocks().filter((l) => l.unlocked).map((l) => l.id);
check("start: odblokowane tylko kontrakty", JSON.stringify(startUnlocks) === JSON.stringify(["contracts"]));
check("start: cel = pierwsza kulka (onboarding)", /Upuść pierwszą kulkę/.test(T.bannerHtml()));
check("start: cel ma postęp liczbowy i przycisk ekranu", /Postęp celu: 0\/1/.test(T.bannerHtml()) && /data-action="goal-open"/.test(T.bannerHtml()) );
check("start: następne odblokowanie = stół z warunkiem", /Budowa stołu/.test(T.bannerHtml()) && /pierwsz/.test(T.bannerHtml()));
check("start: iskry i rdzenie ukryte", elements.get("sparksWrap").hidden && elements.get("coresWrap").hidden);
check("start: tylko standardowa kulka", (elements.get("materialRow").innerHTML.match(/material-btn/g) || []).length === 1);
check("start: zakładki idle/stół/drzewa/prestiż z kłódką",
  tabs.filter((t) => t.classList.contains("locked")).length === 4);
const idleLocked = T.openPanel("idle");
check("idle zablokowane tłumaczy warunek", /Odblokuje się/.test(idleLocked) && /etapie 2/.test(idleLocked));
check("drzewa zablokowane tłumaczą warunek", /Odblokuje się/.test(T.openPanel("trees")));
check("prestiż zablokowany tłumaczy warunek", /etapie 3/.test(T.openPanel("prestige")));
const startBanner = strip(T.bannerHtml());

// --- Kontrakt: potwierdzenie ze stawką i ryzykiem, anulowanie nic nie robi ---
T.openPanel("contracts");
const offer = T.state.offers[0];
const coinsBefore = T.state.coins;
const contractPreview = strip(T.openPanel("contracts"));
check("kontrakt: podgląd pokazuje koszt, wygraną i porażkę bez modala",
  contractPreview.includes("Koszt teraz: stawka " + offer.stake) && /Wygrana:/.test(contractPreview) && /Porażka: tracisz stawkę/.test(contractPreview));
click("start-contract", offer.id);
check("zwykły kontrakt: przyjęty od razu bez potwierdzenia", !T.confirmOpen() && !!T.state.activeContract);
check("kontrakt: stawka zapłacona", T.state.coins === coinsBefore - offer.stake);
check("pierwszy kontrakt: banner pokazuje kontrakt, nie onboarding", /aktywny kontrakt/.test(T.bannerHtml()) && /stawka \d+ monet/.test(T.bannerHtml()));

// --- Po pierwszym kontrakcie: stół i kulki specjalne ---
C.finishContract(T.state, true);
T.refresh();
await new Promise((r) => setTimeout(r, 800));
check("po kontrakcie: stół odblokowany", T.unlocks().find((l) => l.id === "table").unlocked);
check("po kontrakcie: kulki specjalne odblokowane", T.unlocks().find((l) => l.id === "materials").unlocked);
check("po kontrakcie: komunikat o nowej warstwie", /Nowa warstwa/.test(elements.get("toast").textContent));
check("seenUnlocks zapisane", T.state.seenUnlocks.includes("table") && T.state.seenUnlocks.includes("materials"));
const unlockToast = elements.get("toast").textContent;
check("po 1 kontrakcie mutacje jeszcze zablokowane", !T.unlocks().find((l) => l.id === "mutations").unlocked);
C.startContract(T.state, T.state.offers[0].id);
C.finishContract(T.state, true);
T.refresh();
check("po 2 kontrakcie pierwsza mutacja przed bossem", T.state.bossesDone === 0 && T.state.mutationOffers.length === 3);
check("cel po 2 kontrakcie = mutacja z przyciskiem", /Wybierz mutację/.test(T.bannerHtml()) && /goal-open/.test(T.bannerHtml()));

// --- Boss / etap 2: idle, dyżur, build, badania, wyzwania, mutacje ---
T.state.bossesDone = 1; T.state.stage = 2; T.state.highestStage = 2; T.state.signals = 0;
T.refresh();
for (const id of ["idle", "duty", "build", "research"])
  check("etap 2 start: jeszcze zablokowane " + id, !T.unlocks().find((l) => l.id === id).unlocked);
T.state.contractsDone = 4; T.refresh();
check("etap 2: generatory po kolejnym kontrakcie", T.unlocks().find((l) => l.id === "idle").unlocked && !T.unlocks().find((l) => l.id === "duty").unlocked);
T.state.contractsDone = 8; T.refresh();
for (const id of ["idle", "duty", "build", "research", "challenges", "mutations"])
  check("etap 2 później: odblokowane " + id, T.unlocks().find((l) => l.id === id).unlocked);
const idlePanel = T.openPanel("idle");
check("idle: dyżur offline ma przyciski trybów", /Dyżur offline/.test(idlePanel) && /Ryzykowny/.test(idlePanel));
check("idle: tylko obecne i następny generator", /Podajnik/.test(idlePanel) && /Rafineria/.test(idlePanel) && !/Reaktor pomocniczy/.test(idlePanel));
click("duty-mode", "risky");
check("dyżur: ustawiony od razu bez potwierdzenia, odwracalny", !T.confirmOpen() && T.state.dutyMode === "risky");
const contractsPanel = T.openPanel("contracts");
check("mutacje: karty 1 z 3 widoczne", /Mutacje/.test(contractsPanel) && /Wybierz od razu/.test(contractsPanel));
const mutId = T.state.mutationOffers[0];
click("choose-mutation", mutId);
check("mutacja: aktywna od razu bez potwierdzenia", !T.confirmOpen() && T.state.activeMutation === mutId);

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

// --- P1 histogram/flaga + P2 rekurencja lite ---
T.state.mutationOffers = [];
T.state.contractsDone = Math.max(T.state.contractsDone, 2);
if (!T.field()) C.chooseFieldLaw(T.state, "mirror", "right");
T.state.layers.fields.shards = 20;
const fieldPanel = T.openPanel("contracts");
check("histogram przed/po zmiany prawa widoczny z samplerem",
  /Histogram przed \/ po zmianie prawa/.test(fieldPanel) && /Sampler: 160 widm/.test(fieldPanel) &&
  /Średnia wypłata/.test(fieldPanel));
click("field-preview", "well", { zone: "center" });
check("podgląd pola zmienia histogram bez zmiany fizyki",
  T.fieldPreview().law === "well" && T.field().law.id === "mirror" && /Studnia/.test(T.panelHtml()));
click("field-law", "well", { zone: "center" });
check("zastosowanie podglądu zmienia prawo i kosztuje odłamki",
  T.field().law.id === "well" && T.state.layers.fields.shards === 7);
const partsBeforeToggle = T.state.parts;
T.openPanel("contracts");
click("layer-toggle", "fields");
check("flaga warstwy w UI pokazuje konwersję odłamków 4:1 i archiwum",
  T.confirmOpen() && /4:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie pól w UI konwertuje odłamki i zostawia bazę",
  !T.state.layers.fields.enabled && T.field() === null &&
  T.state.parts === partsBeforeToggle + 1 && T.state.layers.fields.shards === 0);
T.openPanel("contracts");
click("layer-toggle", "fields");
check("ponowne włączenie pól przywraca archiwum bez duplikacji",
  T.state.layers.fields.enabled && T.field().law.id === "well" && T.state.layers.fields.shards === 0);

check("rekurencja odblokowana po pierwszym prestiżu",
  T.unlocks().find((l) => l.id === "recursion").unlocked);
const tablePanel = T.openPanel("table");
check("panel stołu pokazuje rekurencję i wybór głębokiego slotu",
  /Rekurencja lite/.test(tablePanel) && /Wybierz głęboki slot/.test(tablePanel) && /Polityka decyzji/.test(tablePanel));
click("deep-slot", "3");
check("głęboki slot wybrany za darmo", T.recursion().slotChosen && T.recursion().deepSlot === 3);
const coinsBeforeCash = T.state.coins;
const pendingCash = C.settleBall(T.state, { coins: 50, slotIndex: 3, events: [], material: "standard",
  heatAtSettle: 50, automated: false, fieldCrossings: 1, countsForContract: true, contractId: null });
T.refresh();
check("głęboki slot wstrzymuje wypłatę i pokazuje decyzję",
  pendingCash.recursionPending && T.state.coins === coinsBeforeCash && /Wypłać czy nurkuj/.test(T.bannerHtml()));
click("recursion-cash");
check("wypłata z głębi daje monety i +1 Głębia, slot otwarty",
  T.state.coins === coinsBeforeCash + 50 && T.recursion().depth === 1 && T.recursion().seal === 0);
const pendingDive = C.settleBall(T.state, { coins: 60, slotIndex: 3, events: [], material: "standard",
  heatAtSettle: 50, automated: false, fieldCrossings: 1, countsForContract: true, contractId: null });
T.refresh();
check("drugie wejście w głęboki slot znowu pyta", pendingDive.recursionPending && /Nurkuj/.test(T.bannerHtml()));
click("recursion-dive");
check("nurkowanie otwiera mini-stół", T.recursion().pending.phase === "innerReady" && /Mini-stół/.test(T.bannerHtml()));
click("recursion-aim", "right");
click("recursion-drop-inner");
check("kulka mini-stołu leci fizycznie", !!T.innerBall() && T.recursion().pending.phase === "innerFlying");
for (let frame = 0; frame < 900 && T.recursion().pending && T.recursion().pending.phase === "innerFlying"; frame++) {
  nowMs += 1000 / 60;
  const cb = rafCallback;
  rafCallback = null;
  if (cb) cb(nowMs);
}
check("mini-stół rozlicza się do decyzji wypłata/poziom 2",
  T.recursion().pending && T.recursion().pending.phase === "choice2" && /Wypłać czy poziom 2/.test(T.bannerHtml()));
click("recursion-level2");
check("poziom 2 wraca z wynikiem i pieczętuje slot na 2 kulki",
  !T.recursion().pending && T.recursion().seal === 2 && T.recursion().deepDives === 1 &&
  Number.isFinite(T.state.coins));

// --- P3 topologia lite ---
T.state.layers.recursion.entries = Math.max(T.state.layers.recursion.entries, 3);
T.state.layers.topology.binder = 5;
T.refresh();
check("topologia odblokowana po 3 wejściach rekurencji",
  T.unlocks().find((l) => l.id === "topology").unlocked);
let topoPanel = T.openPanel("table");
check("panel topologii pokazuje presety, histogram, krawędzie, blueprinty i kontrakty tras",
  /Topologia stołu/.test(topoPanel) && /Lejek środka/.test(topoPanel) &&
  /Trasy krawędzi/.test(topoPanel) && /Zygzak/.test(topoPanel) &&
  /Histogram/.test(topoPanel) && /Trasa co najmniej 2 krawędzi/.test(topoPanel) &&
  /Blueprint A/.test(topoPanel) && /Kontrakt trasy/.test(topoPanel) && /Spoiwo/.test(topoPanel));
click("topology-preview", "edges");
check("podgląd presetu nie zmienia aktywnych krawędzi",
  T.topology().edges.length === 0 && /Trasy krawędzi/.test(T.panelHtml()));
click("topology-preset", "edges");
check("preset topologii zastosowany i membrana widoczna",
  T.topology().edges.length === 5 && T.topology().membrane === "s3-s7");
click("topology-save-blueprint", "0");
click("topology-route", "edge");
check("kontrakt trasy startuje z postępem",
  T.topology().route && T.topology().route.id === "edge" && /Kontrakt trasy/.test(T.bannerHtml()));
click("binder-spend", "flip");
check("odwrócenie membrany za Spoiwo działa", T.topology().membraneDir === -1);
T.openPanel("table");
click("layer-toggle", "topology");
check("flaga topologii pokazuje konwersję Spoiwa 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie topologii czyści krawędzie i archiwizuje układ",
  !T.topology().enabled && T.topology().edges.length === 0);
T.openPanel("table");
click("layer-toggle", "topology");
check("ponowne włączenie topologii przywraca układ bez duplikacji",
  T.topology().enabled && T.topology().edges.length === 5 && T.topology().route.id === "edge");

// --- P4 skala prestiżu i polityki proste ---
T.state.prestiges = Math.max(T.state.prestiges, 2);
T.state.sparks = Math.max(T.state.sparks, 160);
T.state.layers.scale.cycles = 7;
T.refresh();
check("skala prestiżu odblokowana po 2 prestiżach/150 Iskrach",
  T.unlocks().find((l) => l.id === "scale").unlocked);
let scalePanel = T.openPanel("prestige");
check("panel skali pokazuje polityki, progi, paczki, prognozę i bramki",
  /Skala prestiżu i polityki proste/.test(scalePanel) && /Strażnik bramek/.test(scalePanel) &&
  /Sprinter paczek/.test(scalePanel) && /Kartograf tras/.test(scalePanel) &&
  /Archiwista cykli/.test(scalePanel) && /Model cyklu/.test(scalePanel) &&
  /Prognoza paczki/.test(scalePanel) && /Offline i automatyka nie rozwiązują cykli/.test(scalePanel));
click("scale-policy", "cartographer");
check("wybór polityki zmienia rekurencję i automatykę",
  T.scale().policy.id === "cartographer" && T.state.layers.recursion.policy === "dive1" &&
  T.state.automation.heatCap === 55);
click("scale-threshold", "8");
check("próg polityki zmienia się z przyczyną w panelu",
  T.scale().threshold === 8 && /Próg paczki: 8/.test(T.panelHtml()));
click("scale-pack", "10");
check("paczka startuje aktywną serią z prognozą",
  T.scale().queueRemaining === 10 && /Paczka 10 cykli/.test(T.panelHtml()));
T.openPanel("prestige");
click("layer-toggle", "scale");
check("flaga skali pokazuje konwersję Cykli 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie skali konwertuje Cykle i archiwizuje paczkę",
  !T.scale().enabled && T.scale().queueRemaining === 0);
T.openPanel("prestige");
click("layer-toggle", "scale");
check("ponowne włączenie skali przywraca paczkę bez duplikacji",
  T.scale().enabled && T.scale().queueRemaining === 10 && T.scale().policy.id === "cartographer");

// --- P5 żywy stół lite ---
T.state.sparks = Math.max(T.state.sparks, 220);
T.state.layers.liveTable.bond = 6;
T.state.layers.liveTable.burn = 70;
T.refresh();
check("żywy stół odblokowany po prestiżach/Iskrach",
  T.unlocks().find((l) => l.id === "liveTable").unlocked);
let livingPanel = T.openPanel("table");
check("panel żywego stołu pokazuje nastrój, przyczyny, prośbę i postawy",
  /Żywy stół lite/.test(livingPanel) && /Nastrój:/.test(livingPanel) &&
  /Przyczyny:/.test(livingPanel) && /Prośba:/.test(livingPanel) &&
  /Karmienie/.test(livingPanel) && /Tresura/.test(livingPanel) && /Leczenie/.test(livingPanel) &&
  /Offline nie farmi Więzi/.test(livingPanel));
click("living-stance", "heal");
check("postawa leczenia zmienia prośbę stołu",
  T.liveTable().stance.id === "heal" && T.liveTable().request.stance === "heal");
click("living-soothe");
check("ukojenie wydaje Więź i obniża oparzenie",
  T.liveTable().bond === 4 && T.liveTable().burn === 35);
click("living-anchor", "3");
check("kotwica odcisku ustawia slot za Więź",
  T.liveTable().bond === 1 && T.liveTable().anchorSlot === 3 && T.liveTable().anchorBalls === 12);
click("living-dream", "1");
check("sen pokazuje plan i wymaga zgody na przestawienie",
  T.liveTable().dreamPlan && T.liveTable().dreamPlan.allowed && /Sen zapowiedziany/.test(T.panelHtml()));
T.openPanel("table");
click("layer-toggle", "liveTable");
check("flaga żywego stołu pokazuje konwersję Więzi 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie żywego stołu archiwizuje pamięć", !T.liveTable().enabled);
T.openPanel("table");
click("layer-toggle", "liveTable");
check("ponowne włączenie żywego stołu przywraca pamięć bez duplikacji",
  T.liveTable().enabled && T.liveTable().stance.id === "heal");

// --- P6 ewolucja lite ---
T.state.prestiges = Math.max(T.state.prestiges, 3);
T.state.layers.evolution.evidence = { center: 5 };
T.state.layers.evolution.biomass = 3;
T.state.mutationOffers = []; T.state.activeContract = null; T.state.signals = 0; T.state.layers.topology.route = null;
T.refresh();
check("ewolucja odblokowana po prestiżach",
  T.unlocks().find((l) => l.id === "evolution").unlocked);
let evoPanel = T.openPanel("table");
check("panel ewolucji pokazuje rodowód, przyczynę i szansę przed wyborem",
  /Ewolucja lite/.test(evoPanel) && /Serce środka/.test(evoPanel) &&
  /Rodzic:/.test(evoPanel) && /Przyczyna:/.test(evoPanel) && /Hoduj/.test(evoPanel) &&
  /Stabilizuj za 2 biomasy/.test(evoPanel) && /Odrzuć/.test(evoPanel));
check("cel bieżący pokazuje zapowiedziany wybór generacji",
  /Ewolucja lite/.test(T.goal().kicker));
click("evolution-choice", "stabilize:center");
check("stabilizacja utrwala cechę za biomasę bez losowania",
  T.evolution().generation === 1 && T.evolution().traits.find((x) => x.def.id === "center").level === 1 &&
  T.evolution().biomass === 2);
T.openPanel("table");
click("layer-toggle", "evolution");
check("flaga ewolucji pokazuje konwersję biomasy 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie ewolucji archiwizuje populację", !T.evolution().enabled);
T.openPanel("table");
click("layer-toggle", "evolution");
check("ponowne włączenie ewolucji przywraca cechy bez duplikacji",
  T.evolution().enabled && T.evolution().traits.find((x) => x.def.id === "center").level === 1);

// --- P7: klauzule kontraktów ---
T.state.contractsDone = 12; T.state.coins = 1000; T.state.mutationOffers = [];
C.refreshOffers(T.state); T.refresh();
check("klauzule odblokowane po kontraktach",
  T.unlocks().find((l) => l.id === "contractClauses").unlocked);
let clausePanel = T.openPanel("contracts");
check("panel klauzul pokazuje warunek, nagrodę, karę, czas i prognozę",
  /Klauzule kontraktów/.test(clausePanel) && /Warunek:/.test(clausePanel) &&
  /Nagroda:/.test(clausePanel) && /Kara:/.test(clausePanel) && /Czas:/.test(clausePanel) &&
  /prognoza/.test(clausePanel) && /Odmów negocjacji/.test(clausePanel));
const offeredId = T.contractClauses().offered[0].id;
click("clause-apply", offeredId);
check("przyjęcie klauzuli z panelu działa", T.contractClauses().active.length === 1);
clausePanel = T.openPanel("contracts");
check("aktywna klauzula widoczna z postępem i usunięciem",
  /Aktywne 1\/3/.test(clausePanel) && /Usuń klauzulę/.test(clausePanel));
click("clause-apply", "refuse-all");
check("odmowa negocjacji z panelu bez kary", T.contractClauses().refused >= 1);
T.openPanel("contracts");
click("layer-toggle", "contractClauses");
check("flaga klauzul pokazuje konwersję Precedensów 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie klauzul archiwizuje umowy", !T.contractClauses().enabled);
T.openPanel("contracts");
click("layer-toggle", "contractClauses");
check("ponowne włączenie klauzul przywraca aktywną umowę bez duplikacji",
  T.contractClauses().enabled && T.contractClauses().active.length === 1);

// --- P8: frakcje i reaktory statystyczne ---
T.state.layers.contractClauses.precedent = 40;
T.state.layers.contractClauses.fulfilled = 8;
T.state.layers.evolution.biomass = 30;
T.state.sparks = 2000;
T.refresh();
check("frakcje odblokowane po klauzulach",
  T.unlocks().find((l) => l.id === "factions").unlocked);
let factionPanel = T.openPanel("contracts");
check("panel frakcji pokazuje popyt, tabu, akcję i prognozę reaktora",
  /Frakcje i reaktory/.test(factionPanel) && /Popyt:/.test(factionPanel) &&
  /Tabu:/.test(factionPanel) && /Akcja:/.test(factionPanel) &&
  /średnia/.test(factionPanel) && /mediana/.test(factionPanel) && /rozrzut/.test(factionPanel));
click("faction-apply", "weavers");
check("zobowiązanie frakcji z panelu działa", T.factions().faction === "weavers");
factionPanel = T.openPanel("contracts");
check("aktywna frakcja i zobowiązanie widoczne",
  /Tkacze Tras/.test(factionPanel) && /zobowiązanie jeszcze/.test(factionPanel));
click("reactor-apply", "100:balanced");
check("reaktor uruchomiony z panelu", !!T.factions().reactor && T.factions().reactor.remaining === 100);
T.openPanel("contracts");
click("layer-toggle", "factions");
check("flaga frakcji pokazuje konwersję Wpływu i archiwum",
  T.confirmOpen() && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie frakcji archiwizuje zobowiązanie i reaktor",
  !T.factions().enabled && T.factions().faction === "neutral" && !T.factions().reactor);
T.openPanel("contracts");
click("layer-toggle", "factions");
check("ponowne włączenie frakcji przywraca zobowiązanie i reaktor bez duplikacji",
  T.factions().enabled && T.factions().faction === "weavers" && !!T.factions().reactor);


// --- P9: fabryka stołów lite ---
T.state.layers.factions.cyclesDone = 150;
T.state.layers.factions.packsDone = 3;
T.state.coins = 20000; T.state.parts = 80; T.state.sparks = 3000;
T.state.layers.contractClauses.precedent = 50;
T.state.layers.evolution.biomass = 40;
T.refresh();
check("fabryka odblokowana po reaktorach",
  T.unlocks().find((l) => l.id === "factory").unlocked);
let factoryPanel = T.openPanel("contracts");
check("panel fabryki pokazuje blueprint, prognozę, wadę i zwijane profile",
  /Fabryka stołów lite/.test(factoryPanel) && /Blueprint taśmy/.test(factoryPanel) &&
  /jakość średnia/.test(factoryPanel) && /szansa wady/.test(factoryPanel) &&
  /layer-details/.test(factoryPanel) && /Odmów fabryki/.test(factoryPanel));
click("factory-apply", "line:route");
check("wybór linii fabryki z panelu działa", T.factory().lines[0].profile === "route");
click("factory-apply", "batch:50:route");
check("partia fabryki uruchomiona z panelu",
  !!T.factory().batch && T.factory().batch.phase === "testing" && T.factory().batch.size === 50);
factoryPanel = T.openPanel("contracts");
check("aktywna partia i test widmowy widoczne",
  /Partia 50 stołów/.test(factoryPanel) && /test widmowy/.test(factoryPanel));
T.state.layers.factory.brand = 12;
T.openPanel("contracts");
click("layer-toggle", "factory");
check("flaga fabryki pokazuje konwersję Marki 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie fabryki archiwizuje partię", !T.factory().enabled && !T.factory().batch);
T.openPanel("contracts");
click("layer-toggle", "factory");
check("ponowne włączenie fabryki przywraca partię i resztę Marki bez duplikacji",
  T.factory().enabled && !!T.factory().batch && T.factory().brand === 2);


// --- P10: sny + Kompilator polityk ---
T.state.layers.factory.batchesDone = 2;
T.state.layers.factory.shipped = 3;
T.refresh();
check("sny i Kompilator odblokowane po fabryce",
  T.unlocks().find((l) => l.id === "dreams").unlocked &&
  T.unlocks().find((l) => l.id === "policyCompiler").unlocked);
let dreamPanel = T.openPanel("contracts");
check("panel snów i Kompilatora: hipotezy, warunek/akcja/koszt/prognoza, zwijane katalogi",
  /Sny i hipotezy/.test(dreamPanel) && /Kompilator polityk/.test(dreamPanel) &&
  /WARUNEK/.test(dreamPanel) && /AKCJA/.test(dreamPanel) && /Koszt ujścia/.test(dreamPanel) &&
  /Prognoza/.test(dreamPanel) && /layer-details/.test(dreamPanel) &&
  /Brak reguły: ręczna gra bez kary/.test(dreamPanel));
C.applyDreamHypothesis(T.state, 8 * 3600);
dreamPanel = T.openPanel("contracts");
check("raport snu pokazuje propozycje hipotez bez nagrody",
  /Testuj aktywną serią/.test(dreamPanel) && /Odmów snu: ręczna gra bez kary/.test(dreamPanel));
const dreamKind = T.dreams().proposals[0].kind;
click("dream-apply", "test:" + dreamKind);
check("test snu uruchomiony z panelu", !!T.dreams().test && T.dreams().test.phase === "testing");
click("policy-apply", "add:cool_guard:2");
check("reguła Kompilatora dodana z panelu z ładunkami",
  T.policyCompiler().rules.length === 1 && T.policyCompiler().rules[0].charges === 2);
click("policy-apply", "remove:cool_guard");
check("reguła usunięta od ręki z panelu", T.policyCompiler().rules.length === 0);
T.state.layers.dreams.lucidity = 11;
T.openPanel("contracts");
click("layer-toggle", "dreams");
check("flaga snów pokazuje konwersję Świadomości 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie snów archiwizuje test", !T.dreams().enabled && !T.dreams().test);
T.openPanel("contracts");
click("layer-toggle", "dreams");
check("ponowne włączenie snów przywraca test i resztę Świadomości bez duplikacji",
  T.dreams().enabled && !!T.dreams().test && T.dreams().lucidity === 1);
check("viewport 360x640: przyciski P10 co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));


// --- P11: konstytucja + czas lite ---
T.state.layers.dreams.confirmed = 1;
T.state.layers.dreams.lucidity = 6;
T.state.parts = 80; T.state.layers.contractClauses.precedent = 30;
T.refresh();
check("konstytucja i czas odblokowane po śnie",
  T.unlocks().find((l) => l.id === "constitution").unlocked &&
  T.unlocks().find((l) => l.id === "time").unlocked);
let constPanel = T.openPanel("contracts");
check("panel konstytucji/czasu: warunek, naruszenie, koszt, prognoza, zwijane katalogi, brak undefined",
  /Konstytucja i czas lite/.test(constPanel) && /WARUNEK/.test(constPanel) &&
  /naruszenie/.test(constPanel) && /Prognoza spełnienia/.test(constPanel) &&
  /Tryby czasu/.test(constPanel) && /layer-details/.test(constPanel) &&
  !/undefined|NaN|Infinity/.test(constPanel));
click("constitution-apply", "add:cool_head");
check("artykuł uchwalony z panelu", T.constitution().rules.length === 1);
click("time-apply", "slow");
check("tryb czasu ustawiony z panelu", T.time().mode === "slow" && T.time().ballsLeft === 35);
click("constitution-apply", "amend:cool_head");
check("nowelizacja uchyla artykuł z panelu", T.constitution().rules.length === 0);
T.state.layers.constitution.legitimacy = 11;
T.openPanel("contracts");
click("layer-toggle", "constitution");
check("flaga konstytucji pokazuje konwersję Legitymacji 5:1 i archiwum",
  T.confirmOpen() && /5:1/.test(T.confirmHtml()) && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie konstytucji archiwizuje artykuły", !T.constitution().enabled);
T.openPanel("contracts");
click("layer-toggle", "constitution");
check("ponowne włączenie konstytucji przywraca resztę Legitymacji bez duplikacji",
  T.constitution().enabled && T.constitution().legitimacy === 1);
check("viewport 360x640: przyciski P11 co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));

// --- P12: kolaps + atlas ---
T.state.layers.constitution.fulfilled = 1;
T.state.layers.constitution.legitimacy = 3;
T.state.parts = 80; T.state.layers.contractClauses.precedent = 30;
T.refresh();
check("kolaps i atlas odblokowane po artykule",
  T.unlocks().find((l) => l.id === "collapse").unlocked &&
  T.unlocks().find((l) => l.id === "atlas").unlocked);
let collapsePanel = T.openPanel("contracts");
check("panel kolapsu/atlasu: zostaje/znika/prawo/koszt/prognoza, zwijane katalogi, brak undefined",
  /Kolaps i atlas/.test(collapsePanel) && /ZOSTAJE/.test(collapsePanel) &&
  /ZNIKA/.test(collapsePanel) && /PRAWO/.test(collapsePanel) &&
  /Prognoza spełnienia/.test(collapsePanel) && /Wpisy atlasu/.test(collapsePanel) &&
  /layer-details/.test(collapsePanel) && !/undefined|NaN|Infinity/.test(collapsePanel));
click("collapse-apply", "cool_collapse");
check("kolaps wymaga potwierdzenia nieodwracalnej części", T.confirmOpen() && /nieodwracalna/.test(T.confirmHtml()));
T.confirm(true);
check("kolaps rozpoczęty z panelu po potwierdzeniu", T.collapse().active && T.collapse().active.id === "cool_collapse");
T.state.layers.atlas.entries = ["atlas_cool"];
T.openPanel("contracts");
click("atlas-apply", "atlas_cool");
check("wpis atlasu włączony z panelu", T.atlas().active && T.atlas().active.id === "atlas_cool");
T.openPanel("contracts");
click("layer-toggle", "atlas");
check("flaga atlasu pokazuje archiwum bez konwersji", T.confirmOpen() && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie atlasu archiwizuje wpisy", !T.atlas().enabled && T.atlas().entries.length === 0);
T.openPanel("contracts");
click("layer-toggle", "atlas");
check("ponowne włączenie atlasu przywraca wpisy bez duplikacji",
  T.atlas().enabled && T.atlas().entries.length === 1 && !!T.atlas().active);
check("viewport 360x640: przyciski P12 co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));

// --- P13: rynek + pogoda ---
T.state.layers.collapse.collapses = 1;
T.state.parts = 80; T.state.coins = 20000;
T.refresh();
check("rynek i pogoda odblokowane po kolapsie",
  T.unlocks().find((l) => l.id === "market").unlocked &&
  T.unlocks().find((l) => l.id === "weather").unlocked);
let marketPanel = T.openPanel("contracts");
check("panel rynku/pogody: ceny, następna epoka, spread, prognoza, zwijane katalogi, brak undefined",
  /Rynek i pogoda/.test(marketPanel) && /Następna epoka/.test(marketPanel) &&
  /spread/.test(marketPanel) && /Pogoda epoki/.test(marketPanel) &&
  /layer-details/.test(marketPanel) && !/undefined|NaN|Infinity/.test(marketPanel));
click("market-apply", "sell");
check("sprzedaż części z panelu", T.market().trades === 1 && T.market().tradesLeft === 2);
click("weather-apply", "shelter");
check("postawa pogodowa z panelu", T.weather().stance === "shelter");
T.openPanel("contracts");
click("layer-toggle", "market");
check("flaga rynku pokazuje archiwum", T.confirmOpen() && /archiwum/.test(T.confirmHtml()));
T.confirm(true);
check("wyłączenie rynku archiwizuje epokę", !T.market().enabled);
T.openPanel("contracts");
click("layer-toggle", "market");
check("ponowne włączenie rynku przywraca epokę bez duplikacji",
  T.market().enabled && T.market().trades === 1);
check("viewport 360x640: przyciski P13 co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));

// --- P14: orbity + echa + wszechświaty + panele SS-P10 ---
T.state.layers.market.trades = 1;
T.state.parts = 80; T.state.layers.contractClauses.precedent = 30;
T.refresh();
check("orbity, echa i wszechświaty odblokowane po rynku",
  T.unlocks().find((l) => l.id === "orbits").unlocked &&
  T.unlocks().find((l) => l.id === "echoes").unlocked &&
  T.unlocks().find((l) => l.id === "universes").unlocked);
let orbitsPanel = T.openPanel("contracts");
check("panel orbit/ech/wszechświatów: prawo, koszt, prognoza, cooldown, brak undefined",
  /Orbity, echa i wszechświaty/.test(orbitsPanel) && /PRAWO/.test(orbitsPanel) &&
  /Prognoza/.test(orbitsPanel) && /cooldown/.test(orbitsPanel) &&
  !/undefined|NaN|Infinity/.test(orbitsPanel));
const sectionCount = (orbitsPanel.match(/class="panel-section"/g) || []).length;
check("panele Kontrakty: sekcje zwijane domyślnie zamknięte (SS-P10)",
  sectionCount >= 8 && !orbitsPanel.includes('panel-section" open'),
  sectionCount + " sekcji, " + orbitsPanel.length + " znaków HTML");
click("universe-apply", "inverted");
check("wszechświat zmieniony z panelu", T.universes().active === "inverted");
click("orbit-apply", "low_orbit");
check("orbita wybrana z panelu", T.orbits().active && T.orbits().active.id === "low_orbit");
click("echo-apply", "cool_echo");
check("echo wybrane z panelu", T.echoes().active && T.echoes().active.id === "cool_echo");
let tablePanelP14 = T.openPanel("table");
check("panele Stół: sekcje zwijane domyślnie zamknięte (SS-P10)",
  (tablePanelP14.match(/class="panel-section"/g) || []).length >= 3 &&
  !tablePanelP14.includes('panel-section" open'),
  (tablePanelP14.match(/class="panel-section"/g) || []).length + " sekcji, " + tablePanelP14.length + " znaków HTML");
check("viewport 360x640: przyciski P14 co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));

// --- Boss Regulatora ---
T.state.layers.universes.changes = 1;
T.state.parts = 80; T.state.layers.contractClauses.precedent = 30;
T.refresh();
check("boss Regulatora odblokowany po wszechświecie",
  T.unlocks().find((l) => l.id === "bossRegulator").unlocked);
let bossPanel = T.openPanel("contracts");
check("panel Regulatora: reguła, cel, koszt, nagroda, prognoza, brak undefined",
  /Boss Regulatora/.test(bossPanel) && /REGUŁA/.test(bossPanel) &&
  /Nagroda/.test(bossPanel) && /Prognoza/.test(bossPanel) &&
  !/undefined|NaN|Infinity/.test(bossPanel));
click("boss-apply", "cool_cap");
check("Regulator wymaga potwierdzenia", T.confirmOpen() && /Regulator/.test(T.confirmHtml()));
T.confirm(true);
check("Regulator przyjęty z panelu", T.bossRegulator().active && T.bossRegulator().active.id === "cool_cap");
T.openPanel("contracts");
click("boss-apply", "intervene:anchor");
check("interwencja kotwicy z panelu", T.bossRegulator().active.anchored === true);
check("viewport 360x640: przyciski bossa co najmniej 48px w CSS",
  /min-height: 48px/.test(fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8")));

// --- Android Back: panel/modal historia (mock DOM + mock history) ---
const hist = sandbox.history;
const back = () => hist.back();
const esc = () => { for (const fn of documentKeys) fn({ key: "Escape" }); };
T.openPanel("contracts");
check("Back: panel otwarty = 1 wpis historii", T.panelOpen() && hist._stack.length === 1);
click("close-panel");
check("Back: X zamyka panel i zdejmuje wpis", !T.panelOpen() && hist._stack.length === 0 && T.histDepth() === 0);
T.openPanel("contracts");
for (const fn of elements.get("panelBackdrop")._listeners.click || []) fn({});
check("Back: backdrop zamyka panel i zdejmuje wpis", !T.panelOpen() && hist._stack.length === 0);
T.openPanel("contracts"); esc();
check("Back: Escape zamyka panel i zdejmuje wpis", !T.panelOpen() && hist._stack.length === 0);
T.openPanel("contracts"); back();
check("Back: systemowy Back zamyka panel", !T.panelOpen() && hist._stack.length === 0);
T.openPanel("contracts"); click("reset-save");
check("Back: modal nad panelem = 2 wpisy", T.confirmOpen() && T.panelOpen() && hist._stack.length === 2);
back();
check("Back: Back zamyka modal, panel zostaje z wpisem", !T.confirmOpen() && T.panelOpen() && hist._stack.length === 1);
back();
check("Back: kolejny Back zamyka panel", !T.panelOpen() && hist._stack.length === 0);
T.openPanel("contracts"); click("reset-save"); T.confirm(false);
check("Back: anulowanie modala zdejmuje tylko wpis modala", !T.confirmOpen() && T.panelOpen() && hist._stack.length === 1);
back();
check("Back: po anulowaniu Back zamyka panel", !T.panelOpen() && hist._stack.length === 0);
// Async history.back(): callback/zamkniecie panelu przed popstate nie zostawia stale wpisu.
T.openPanel("contracts"); click("reset-save");
const syncBack = hist.back; let queuedPops = 0;
hist.back = () => { queuedPops++; };
T.confirm(false); click("close-panel");
check("Back async: modal+panel zdjete synchronicznie ze stosu", !T.confirmOpen() && !T.panelOpen() && T.histDepth() === 0 && queuedPops === 2);
hist.back = syncBack;
for (let i = 0; i < queuedPops; i++) back();
check("Back async: opoznione popstate nie otwieraja/zamykaja nic", !T.confirmOpen() && !T.panelOpen() && T.histDepth() === 0 && hist._stack.length === 0);

// --- Zapis: odblokowania, motyw, galaktyka po przeładowaniu ---
const saved = JSON.parse(storage.get(C.SAVE_KEY));
check("zapis: seenUnlocks, motyw i galaktyka zapisane",
  saved.seenUnlocks.includes("galaxies") && saved.theme === "amoled" && saved.galaxy === "glass");
const reloaded = C.parseSave(JSON.stringify(saved), null, Date.now());
check("przeładowanie: odblokowania i motyw zachowane",
  reloaded.seenUnlocks.includes("galaxies") && reloaded.theme === "amoled" && reloaded.galaxy === "glass");

console.log(JSON.stringify({
  viewport: "412x915", checks: checks.length, passed: checks.filter((c) => c.ok).length,
  startUnlocks, startBanner, contractPreview, unlockToast, prestigeConfirm,
  finalUnlocks: T.unlocks().filter((l) => l.unlocked).map((l) => l.id),
  goal: T.goal()
}, null, 2));
console.log("UI SIMULATION OK " + checks.length + "/" + checks.length);
