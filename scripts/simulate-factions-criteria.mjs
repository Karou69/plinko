// Kryteria P8 frakcje i reaktory statystyczne (baza dbd54d5, przed API P8).
// Nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje,
// ryzyko albo nastepna kulke. Raport decyzje/35 i /100, bramki osobno.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "factionsUnlocked",
  "factionsConfig",
  "previewFaction",
  "applyFaction",
  "previewStatisticalReactor",
  "applyStatisticalReactor"
];
const REQUIRED_FIELDS = [
  "enabled", "unlockedEver", "faction", "standing", "reactor",
  "decisions", "interventions", "failures", "recoveries",
  "lastOutcome", "archived"
];

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const layer = state.layers && state.layers.factions;
const missingFields = layer
  ? REQUIRED_FIELDS.filter((field) => !(field in layer))
  : REQUIRED_FIELDS;

console.log("Kryteria P8 frakcje i reaktory statystyczne:");
console.log("- frakcja zmienia decyzje, ryzyko albo akcje, nie tylko mnoznik");
console.log("- zobowiazanie i koszt zmiany, neutralnosc wygrywa czesc seedow");
console.log("- reaktor pokazuje srednia, mediane i rozrzut przed decyzja");
console.log("- automatyka i offline nie farmia postepu frakcji");
console.log("- powrot po porazce bez kasowania buildu");
console.log("- ablacja P8 zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 3,98 h, bramki nie ponad 442, bez offline");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P8 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola layers.factions: ${missingFields.join(", ")}`);
} else {
  const config = C.factionsConfig(state);
  console.log("\nAPI P8 obecne. Konfiguracja startowa:");
  console.log(JSON.stringify({
    unlocked: C.factionsUnlocked(state),
    enabled: config.enabled,
    faction: config.faction,
    standing: config.standing
  }, null, 2));
}
