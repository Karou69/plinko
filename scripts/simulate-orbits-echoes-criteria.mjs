// Kryteria P14 orbity/echa/wszechswiaty (baza 4fb9a72, przed API).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "orbitsUnlocked", "orbitsConfig", "previewOrbit", "applyOrbit",
  "echoesUnlocked", "echoesConfig", "previewEcho", "applyEcho",
  "universesUnlocked", "universesConfig", "previewUniverse", "applyUniverse"
];
const FIELDS = ["enabled", "unlockedEver", "active", "decisions",
  "interventions", "failures", "recoveries", "lastOutcome", "archived"];
const REQUIRED_LAYERS = { orbits: FIELDS, echoes: FIELDS, universes: FIELDS };

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const missingFields = [];
for (const [layerName, fields] of Object.entries(REQUIRED_LAYERS)) {
  const layer = state.layers && state.layers[layerName];
  for (const field of fields) {
    if (!layer || !(field in layer)) missingFields.push(`${layerName}.${field}`);
  }
}

console.log("Kryteria P14 orbity/echa/wszechswiaty:");
console.log("- prognoza jawna przed seria z kosztem i czasem");
console.log("- prawa i decyzje, nie mnoznik");
console.log("- odmowa i obecny wszechswiat wygrywaja czesc seedow");
console.log("- powrot po porazce bez kasowania buildu i atlasu");
console.log("- automatyka i offline nie farmia");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 4,19 h, bramki epizodow nie ponad 260");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P14 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola: ${missingFields.join(", ")}`);
} else {
  console.log("\nAPI P14 obecne.");
}
