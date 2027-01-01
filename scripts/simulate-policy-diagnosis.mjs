// Diagnoza polityk P4: archiwista 0/120, sprinter 66/120 (baza aad71b7).
// Pytanie: czy archiwista jest martwa polityka, czy jego tozsamosc jest
// odroczona poza horyzont person (105 kulek), a score premiuje szybkosc?
//
// Jedna definicja decyzji: swiadomy wybor zmieniajacy konfiguracje, ryzyko
// albo nastepna kulke. Rzut, losowy aim, automatyka i fizyka sie nie licza.
// Raport: decyzje/100 kulek, rekurencja osobno.
//
// Metoda: ten sam stan startowy co persony P4, kazda polityka w swoim
// progu, horyzonty 35/120/500/2000 kulek przeliczone na cykle przez
// progressNeed polityki. Raport Pareto zamiast jednej liczby: Iskry,
// mediana, rozrzut p90-p10, bramki, cykle i stary score person.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const POLICIES = ["guardian", "sprinter", "cartographer", "archivist"];
const HORIZONS = [35, 120, 500, 2000];
const MODULE_TYPES = ["bumper", "bubble", "cooler", "gate", "rotor", "pocket",
  "portal", "magnet", "splitter", "bumper", "gate", "rotor"];

function baseState() {
  const s = C.defaultState(0);
  s.contractsDone = 30;
  s.prestiges = 2;
  s.sparks = 160;
  s.stage = 5;
  s.coins = 5000;
  s.balls = 9999;
  s.materials = { heavy: 999, light: 999, copper: 999 };
  s.heat = 55;
  s.layers.recursion.entries = 3;
  s.layers.topology.routesDone = 3;
  s.layers.scale.cycles = 25;
  C.SOCKETS.forEach((sock, i) => {
    s.placedModules[sock.id] = { type: MODULE_TYPES[i], hp: 99 };
  });
  return s;
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function diagnose(policyId, horizonBalls) {
  const policy = C.SCALE_POLICIES[policyId];
  assert.ok(policy, `nieznana polityka ${policyId}`);
  const s = baseState();
  const applied = C.applyScalePolicy(s, policyId, false);
  assert.equal(applied.ok, true, `applyScalePolicy ${policyId}: ${applied.reason || ""}`);
  assert.equal(C.setScaleThreshold(s, policy.threshold).ok, true);

  const cycles = Math.max(1, Math.round(horizonBalls / policy.progressNeed));
  const packSize = cycles >= 100 ? 100 : 10;
  const model = C.scaleModel(s, { policy: policyId, threshold: policy.threshold });
  const forecast = C.simulatePrestigePack(s, {
    count: cycles, packSize, policy: policyId, threshold: policy.threshold
  });
  const sparks = num(forecast.sparks ?? forecast.totalSparks ?? model.mean * cycles);
  const medianSparks = num(forecast.medianSparks ?? model.median * cycles);
  const gateStops = num(forecast.gateStops);
  const spread = num(model.p90) - num(model.p10);
  // Stary score person P4, bez monet (te same warunki kontrolowane):
  // sparksFromPacks + cyclesDone*2 + coinsPerBall*10 - gateStops*8.
  const oldScore = sparks + cycles * 2 - gateStops * 8;
  return {
    policy: policyId,
    horizonBalls,
    cycles,
    packSize,
    threshold: policy.threshold,
    progressNeed: policy.progressNeed,
    sparkFactor: policy.sparkFactor,
    variance: policy.variance,
    sparks,
    medianSparks,
    sparksPer100Balls: (sparks / horizonBalls) * 100,
    gateStops,
    gatesPer100Balls: (gateStops / horizonBalls) * 100,
    spread,
    oldScore,
    forecastKeys: Object.keys(forecast || {})
  };
}

for (const horizon of HORIZONS) {
  console.log(`\nPolityki P4, horyzont ${horizon} kulek (warunki kontrolowane):`);
  const rows = POLICIES.map((id) => diagnose(id, horizon));
  const bestOld = Math.max(...rows.map((r) => r.oldScore));
  const bestSparks = Math.max(...rows.map((r) => r.sparksPer100Balls));
  for (const r of rows) {
    console.log(
      `${r.policy.padEnd(13)} prog ${String(r.threshold).padStart(2)} ` +
      `cykle ${String(r.cycles).padStart(4)} Iskry ${r.sparks.toFixed(1)} ` +
      `mediana ${r.medianSparks.toFixed(1)} Iskry/100 ${r.sparksPer100Balls.toFixed(2)} ` +
      `bramki/100 ${r.gatesPer100Balls.toFixed(2)} rozrzut ${r.spread.toFixed(2)} ` +
      `staryScore ${r.oldScore.toFixed(1)}${r.oldScore === bestOld ? " *" : ""}` +
      `${r.sparksPer100Balls === bestSparks ? " [najwiecej Iskier/100]" : ""}`
    );
  }
}

console.log(
  "\nInterpretacja Pareto: polityka ma tozsamosc, jesli wygrywa chociaz " +
  "jedna os (Iskry/100, mediana, bramki/100, rozrzut) w ktoryms horyzoncie. " +
  "Archiwista martwy tylko wtedy, gdy nie wygrywa zadnej osi nawet przy " +
  "2000 kulek. Sprinter dominuje tylko, gdy wygrywa Iskry/100 i stary " +
  "score w kazdym horyzoncie, a nie tylko w krotkim."
);
