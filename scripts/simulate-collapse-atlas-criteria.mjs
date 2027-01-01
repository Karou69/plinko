// Kryteria P12 kolaps i atlas (baza 4fb9a72, przed API P12).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "collapseUnlocked", "collapseConfig", "previewCollapse", "applyCollapse",
  "atlasUnlocked", "atlasConfig", "previewAtlasEntry", "applyAtlasEntry"
];
const REQUIRED_LAYERS = {
  collapse: ["enabled", "unlockedEver", "collapses", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"],
  atlas: ["enabled", "unlockedEver", "entries", "decisions",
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

console.log("Kryteria P12 kolaps i atlas:");
console.log("- kolaps jawny: co zostaje, co znika, prawa i koszt");
console.log("- odmowa i brak kolapsu wygrywaja czesc seedow");
console.log("- atlas zachowuje odkrycia i roznorodnosc jako wybory");
console.log("- powrot po porazce bez kasowania konta i atlasu");
console.log("- automatyka i offline nie farmia");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 4,19 h, bramki epizodow nie ponad 260");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P12 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola: ${missingFields.join(", ")}`);
} else {
  console.log("\nAPI P12 obecne.");
  console.log(JSON.stringify({
    collapseUnlocked: C.collapseUnlocked(state),
    atlasUnlocked: C.atlasUnlocked(state)
  }, null, 2));
}
