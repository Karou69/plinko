// Kryteria P11 konstytucja i czas lite (baza 4fb9a72, przed API P11).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "constitutionUnlocked", "constitutionConfig",
  "previewConstitutionRule", "applyConstitutionRule",
  "timeUnlocked", "timeConfig", "previewTimeChange", "applyTimeChange"
];
const REQUIRED_LAYERS = {
  constitution: ["enabled", "unlockedEver", "rules", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"],
  time: ["enabled", "unlockedEver", "mode", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"]
};

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const missingFields = [];
for (const [layerName, fields] of Object.entries(REQUIRED_LAYERS)) {
  const layer = state.layers && state.layers[layerName];
  for (const field of fields) {
    if (!layer || !(field in layer)) missingFields.push(`${layerName}.${field}`);
  }
}

console.log("Kryteria P11 konstytucja i czas lite:");
console.log("- zasada jawna: warunek, skutek, koszt zmiany, prognoza");
console.log("- zobowiazanie odwracalne, odmowa wygrywa czesc seedow");
console.log("- czas zmienia decyzje, nie tylko tempo animacji");
console.log("- brak kary za nieobecnosc, offline nie farmi");
console.log("- powrot po porazce bez kasowania buildu");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 4,19 h, bramki epizodow nie ponad 273");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P11 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola: ${missingFields.join(", ")}`);
} else {
  console.log("\nAPI P11 obecne.");
  console.log(JSON.stringify({
    constitutionUnlocked: C.constitutionUnlocked(state),
    timeUnlocked: C.timeUnlocked(state)
  }, null, 2));
}
