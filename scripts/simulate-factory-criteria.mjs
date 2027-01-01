// Kryteria P9 fabryka stolow lite (baza dbd54d5, przed API P9).
// Nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje,
// ryzyko albo nastepna kulke. Raport decyzje/35 i /100, bramki osobno.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "factoryUnlocked",
  "factoryConfig",
  "previewFactory",
  "applyFactoryChoice"
];
const REQUIRED_FIELDS = [
  "enabled", "unlockedEver", "blueprintId", "lines", "decisions",
  "interventions", "failures", "recoveries", "lastOutcome", "archived"
];

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const layer = state.layers && state.layers.factory;
const missingFields = layer
  ? REQUIRED_FIELDS.filter((field) => !(field in layer))
  : REQUIRED_FIELDS;

console.log("Kryteria P9 fabryka stolow lite:");
console.log("- ten sam blueprint co stol glowny i rekurencja");
console.log("- decyzje produkcji zmieniaja ryzyko i rozklad, nie tylko mnoznik");
console.log("- automatyka wykonuje plan, nie wygrywa za gracza");
console.log("- offline daje hipotezy i raport, nie farmi celow");
console.log("- odmowa i brak fabryki wygrywaja czesc seedow");
console.log("- powrot po awarii bez kasowania buildu");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga bez bramek ponad cap, offline i checklisty");
console.log("- audyt: decyzje, kulki/serie, bramki i checklista osobno");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P9 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola layers.factory: ${missingFields.join(", ")}`);
} else {
  const config = C.factoryConfig(state);
  console.log("\nAPI P9 obecne. Konfiguracja startowa:");
  console.log(JSON.stringify({
    unlocked: C.factoryUnlocked(state),
    enabled: config.enabled,
    blueprintId: config.blueprintId,
    lines: config.lines
  }, null, 2));
}
