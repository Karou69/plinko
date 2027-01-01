// Kryteria P5 zywy stol lite (baza aad71b7, przed API P5).
// Skrypt nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
// Po wdrozeniu P5 podepnij persony pod te same progi i definicje decyzji.
//
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje,
// ryzyko albo nastepna kulke. Rzut, losowy aim, automatyka i fizyka
// sie nie licza. Raport: decyzje/35 i decyzje/100, rekurencja osobno.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "liveTableUnlocked",
  "liveTableConfig",
  "previewLiveTableChange",
  "applyLiveTableChange"
];
const REQUIRED_FIELDS = [
  "enabled", "unlockedEver", "mode", "pendingChange", "announcedAt",
  "decisions", "interventions", "failures", "recoveries",
  "lastOutcome", "archived"
];
const THRESHOLDS = {
  maxStrategyShare: 0.60,
  withinOptimum: 1.30,
  minActiveHoursGain: 0.5,
  decisionsPer35Min: 6.9,
  decisionsPer100Min: 19.7
};

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const layer = state.layers && state.layers.liveTable;
const missingFields = layer
  ? REQUIRED_FIELDS.filter((field) => !(field in layer))
  : REQUIRED_FIELDS;

console.log("Kryteria P5 zywy stol lite:");
console.log(`- alarm dominacji strategii: >${THRESHOLDS.maxStrategyShare * 100}% wygranych seedow`);
console.log(`- strategie w ${THRESHOLDS.withinOptimum * 100}% optimum, raport Pareto`);
console.log(`- aktywna droga: co najmniej +${THRESHOLDS.minActiveHoursGain} h ponad P4 3,19 h, bez pompowania offline`);
console.log(`- decyzje: co najmniej ${THRESHOLDS.decisionsPer35Min}/35 i ${THRESHOLDS.decisionsPer100Min}/100, rekurencja osobno`);
console.log("- zapowiedz zmiany co najmniej serie wczesniej, z przyczyna w UI");
console.log("- brak losowego niszczenia buildu: strata ograniczona, odwracalna albo zapowiedziana");
console.log("- powrot po porazce w tej samej albo nastepnej serii");
console.log("- ablacja P5 zmienia decyzje albo wynik mierzalnie");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P5 jeszcze niekompletne, testy person czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola layers.liveTable: ${missingFields.join(", ")}`);
  console.log("Po wdrozeniu P5 podepnij persony pod progi powyzej bez zmiany definicji decyzji.");
} else {
  const config = C.liveTableConfig(state);
  console.log("\nAPI P5 obecne. Konfiguracja startowa:");
  console.log(JSON.stringify({
    unlocked: C.liveTableUnlocked(state),
    enabled: config.enabled,
    mode: config.mode,
    pendingChange: config.pendingChange
  }, null, 2));
  console.log("Uruchom persony P5 i porownaj z progami powyzej.");
}
