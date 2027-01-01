// Kryteria P13 rynek i pogoda (baza 4fb9a72, przed API P13).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const REQUIRED_API = [
  "marketUnlocked", "marketConfig", "previewMarket", "applyMarketChoice",
  "weatherUnlocked", "weatherConfig", "previewWeather", "applyWeatherChoice"
];
const REQUIRED_LAYERS = {
  market: ["enabled", "unlockedEver", "prices", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"],
  weather: ["enabled", "unlockedEver", "forecast", "decisions",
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

console.log("Kryteria P13 rynek i pogoda:");
console.log("- ceny i pogoda zapowiedziane przed seria z prognoza");
console.log("- decyzja sprzedazy i adaptacji, nie losowa kara");
console.log("- brak rynku/pogody wygrywa czesc seedow");
console.log("- powrot po porazce bez kasowania buildu");
console.log("- automatyka i offline nie farmia");
console.log("- ablacja zmienia decyzje albo wynik, ale nie kaleczy gry");
console.log("- strategie w 130% optimum, alarm dominacji ponad 60%");
console.log("- aktywna droga ponad 4,19 h, bramki epizodow nie ponad 260");

if (missingApi.length || missingFields.length) {
  console.log("\nAPI P13 jeszcze niekompletne, persony czekaja na:");
  if (missingApi.length) console.log(`- funkcje: ${missingApi.join(", ")}`);
  if (missingFields.length) console.log(`- pola: ${missingFields.join(", ")}`);
} else {
  console.log("\nAPI P13 obecne.");
  console.log(JSON.stringify({
    marketUnlocked: C.marketUnlocked(state),
    weatherUnlocked: C.weatherUnlocked(state)
  }, null, 2));
}
