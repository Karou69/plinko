// Kryteria P10 sny i Kompilator polityk (baza 75d7f78, przed API P10).
// Nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "dreamsUnlocked", "dreamsConfig", "previewDream", "applyDreamChoice",
  "policyCompilerUnlocked", "policyCompilerConfig",
  "previewPolicyRule", "applyPolicyRule"
];
const REQUIRED_LAYERS = {
  dreams: ["enabled", "unlockedEver", "report", "proposals", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"],
  policyCompiler: ["enabled", "unlockedEver", "rules", "decisions",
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

console.log("Kryteria P10 sny i Kompilator polityk:");
console.log("- sen to hipoteza, permanentne odblokowanie po aktywnej serii");
console.log("- kompilator jawny: warunek, akcja, koszt, prognoza");
console.log("- odmowa, brak reguly i reczna gra wygrywaja czesc seedow");
console.log("- automatyka ograniczona, nie farmi warstw");
console.log("- powrot po porazce bez kasowania buildu");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 4,19 h, bramki epizodow nie ponad 273");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P10 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola: ${missingFields.join(", ")}`);
} else {
  console.log("\nAPI P10 obecne.");
  console.log(JSON.stringify({
    dreamsUnlocked: C.dreamsUnlocked(state),
    policyCompilerUnlocked: C.policyCompilerUnlocked(state)
  }, null, 2));
}
