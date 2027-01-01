// Kryteria P7 klauzule kontraktow (baza 540c6df, przed API P7).
// Nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje,
// ryzyko albo nastepna kulke. Raport decyzje/35 i /100, bramki osobno.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "contractClausesUnlocked",
  "contractClausesConfig",
  "previewContractClause",
  "applyContractClause"
];
const REQUIRED_FIELDS = [
  "enabled", "unlockedEver", "active", "offered", "decisions",
  "interventions", "failures", "recoveries", "lastOutcome", "archived"
];

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const layer = state.layers && state.layers.contractClauses;
const missingFields = layer
  ? REQUIRED_FIELDS.filter((field) => !(field in layer))
  : REQUIRED_FIELDS;

console.log("Kryteria P7 klauzule kontraktow:");
console.log("- jawny warunek, nagroda, kara i czas przed przyjeciem");
console.log("- odmowa klauzuli jest realna strategia, brak klauzuli wygrywa czesc seedow");
console.log("- klauzula zmienia decyzje w serii, sama premia procentowa nie przechodzi");
console.log("- zlamanie nie kasuje buildu, powrot w tej samej albo nastepnej serii");
console.log("- ablacja P7 zmienia decyzje albo wynik mierzalnie");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga rosnie bez wzrostu bramek i bez offline");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P7 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola layers.contractClauses: ${missingFields.join(", ")}`);
} else {
  const config = C.contractClausesConfig(state);
  console.log("\nAPI P7 obecne. Konfiguracja startowa:");
  console.log(JSON.stringify({
    unlocked: C.contractClausesUnlocked(state),
    enabled: config.enabled,
    active: config.active,
    offered: config.offered
  }, null, 2));
}
