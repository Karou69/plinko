// Kryteria P6 ewolucja lite (baza aad71b7, przed API P6).
// Nie zgaduje nazw: sprawdza wymagane API i raportuje braki.
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje,
// ryzyko albo nastepna kulke. Raport decyzje/35 i /100, rekurencja osobno.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "evolutionUnlocked",
  "evolutionConfig",
  "previewEvolution",
  "applyEvolutionChoice"
];
const REQUIRED_FIELDS = [
  "enabled", "unlockedEver", "generation", "traits", "parents",
  "pendingChoice", "decisions", "interventions", "failures",
  "recoveries", "lastOutcome", "archived"
];

const missingApi = REQUIRED_API.filter((name) => typeof C[name] !== "function");
const state = C.defaultState(0);
const layer = state.layers && state.layers.evolution;
const missingFields = layer
  ? REQUIRED_FIELDS.filter((field) => !(field in layer))
  : REQUIRED_FIELDS;

console.log("Kryteria P6 ewolucja lite:");
console.log("- jawne dziedziczenie: rodzic, przyczyna i szansa przed seria");
console.log("- cechy z mierzalnego zachowania stolu, hodowla i unikanie celowe");
console.log("- brak kasyna ewolucji: strata ograniczona, odwracalna albo zapowiedziana");
console.log("- decyzje/35 i /100 jedna definicja, rekurencja i interwencje osobno");
console.log("- powrot po porazce w tej samej albo nastepnej serii");
console.log("- ablacja P6 zmienia decyzje albo wynik mierzalnie");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga rosnie bez pompowania offline");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P6 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola layers.evolution: ${missingFields.join(", ")}`);
} else {
  const config = C.evolutionConfig(state);
  console.log("\nAPI P6 obecne. Konfiguracja startowa:");
  console.log(JSON.stringify({
    unlocked: C.evolutionUnlocked(state),
    enabled: config.enabled,
    generation: config.generation,
    traits: config.traits
  }, null, 2));
}
