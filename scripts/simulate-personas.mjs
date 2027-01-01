// Persony botów P1: ocena pól lokalnych i Łańcucha Rezonansu.
// Nie tylko dochód: decyzje, interwencje, różnorodność praw, ablacja,
// powroty po złamaniu łańcucha, wariancja i dominacja jednej opcji.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERSONAS = {
  fast:      { label: "szybka",          aim: [190, 230], power: [0.75, 1],   material: "standard", spendAt: 3, objective: "center" },
  safe:      { label: "bezpieczna",      aim: [180, 240], power: [0.15, 0.4], material: "heavy",    spendAt: 4, objective: "safe" },
  economic:  { label: "ekonomiczna",     aim: [170, 250], power: [0.3, 0.6],  material: "standard", spendAt: 4, objective: "coins" },
  experiment:{ label: "eksperymentalna", aim: [70, 350],  power: [0.1, 1],    material: "light",    spendAt: 3, objective: "crossings" },
  optimal:   { label: "optymalna",       aim: [195, 225], power: [0.3, 0.5],  material: "standard", spendAt: 3, objective: "coinsChain" }
};

function runSeries(personaId, law, zone, seed, balls = 35, fieldsEnabled = true) {
  const persona = PERSONAS[personaId];
  const rand = rng(seed);
  const s = C.defaultState(0);
  s.contractsDone = 2;
  s.mutationOffers = [];
  s.coins = 500;
  s.balls = 999;
  s.materials = { heavy: 999, light: 999, copper: 999 };
  s.heat = personaId === "safe" ? 40 : 55;
  if (law && fieldsEnabled) assert.equal(C.chooseFieldLaw(s, law, zone).ok, true);
  if (!fieldsEnabled) C.setLayerEnabled(s, "fields", false);
  const board = C.createBoard(s);
  let coins = 0, centers = 0, edges = 0, crossings = 0, decisions = 0;
  let breaks = 0, recoveries = 0, wasBroken = false;
  const payouts = [];
  for (let i = 0; i < balls; i++) {
    // Decyzje persony: celowanie wg warunku serii + interwencja za łańcuch.
    const chain = s.layers.chain;
    if (chain.value >= persona.spendAt) {
      const move = personaId === "experiment" ? "move" : personaId === "safe" ? "shield" : "rotate";
      const r = C.spendChain(s, move, rand() < 0.5 ? "left" : "right");
      if (r.ok) decisions++;
      else if (C.spendChain(s, "rotate").ok) decisions++;
    }
    let aim = persona.aim[0] + rand() * (persona.aim[1] - persona.aim[0]);
    if (chain.condition === "boundary" && law && fieldsEnabled) {
      const z = C.FIELD_ZONES[s.layers.fields.zone];
      aim = (z.x0 + z.x1) / 2 + (rand() * 2 - 1) * 45;
      decisions++;
    } else if (chain.condition === "opposite" && chain.lastSlot != null) {
      aim = chain.lastSlot <= 2 ? 300 + rand() * 60 : chain.lastSlot >= 4 ? 60 + rand() * 60 : aim;
      decisions++;
    }
    const power = persona.power[0] + rand() * (persona.power[1] - persona.power[0]);
    const ball = C.createBall(s, { x: aim, material: persona.material, power, rng: rand });
    const runtime = { bubbles: {} };
    for (let step = 0; step < 900 && !ball.settled; step++) {
      C.stepBall(s, board, ball, 1 / 60, runtime);
    }
    assert.ok(ball.settled, `kulka musi się rozliczyć: ${personaId} ${law}/${zone} seed=${seed} x=${ball.x} y=${ball.y} vx=${ball.vx} vy=${ball.vy} captured=${ball.captured} age=${ball.age} events=${ball.events.slice(-6)}`);
    const payout = C.payoutForBall(s, ball);
    const result = C.settleBall(s, {
      coins: payout, slotIndex: ball.slotIndex, events: ball.events,
      material: ball.material, heatAtSettle: s.heat, automated: false,
      fieldCrossings: ball.fieldCrossings || 0
    });
    coins += result.coins;
    payouts.push(result.coins);
    if (ball.slotIndex === 3) centers++;
    if (ball.slotIndex === 0 || ball.slotIndex === 6) edges++;
    crossings += ball.fieldCrossings || 0;
    if (result.chainResult && result.chainResult.result === "break" &&
        result.chainResult.after < result.chainResult.before) { breaks++; wasBroken = true; }
    else if (wasBroken && result.chainResult && result.chainResult.result === "success") {
      recoveries++; wasBroken = false;
    }
    s.heat = Math.max(0, Math.min(90, s.heat + (rand() * 2 - 1) * 6));
    assert.ok(Number.isFinite(s.coins) && Number.isFinite(result.coins));
  }
  const mean = coins / balls;
  const variance = payouts.reduce((acc, v) => acc + (v - mean) ** 2, 0) / balls;
  return {
    persona: personaId, law, zone, coins, coinsPerBall: mean,
    centerRate: centers / balls, edgeRate: edges / balls,
    crossingsPerBall: crossings / balls, decisions,
    interventions: s.layers.chain.interventions,
    chainPeak: s.layers.chain.peak, chainEnd: s.layers.chain.value,
    shards: s.layers.fields.shards, breaks, recoveries,
    stdDev: Math.sqrt(variance)
  };
}

function score(personaId, r) {
  switch (PERSONAS[personaId].objective) {
    case "center": return r.centerRate * 100 + r.coinsPerBall;
    case "safe": return r.coinsPerBall - r.edgeRate * 30 - r.breaks;
    case "crossings": return r.crossingsPerBall * 20 + r.interventions * 3 + r.coinsPerBall * 0.3;
    case "coinsChain": return r.coinsPerBall + r.interventions * 1.5 + r.chainPeak;
    default: return r.coinsPerBall;
  }
}

const SEEDS = 24;
const laws = ["sticky", "mirror", "well"];
const zones = ["left", "center", "right"];
const combos = [];
for (const law of laws) for (const zone of zones) combos.push([law, zone]);

console.log("Persony P1 (24 seedy × 35 ręcznych kulek na kombinację prawo×strefa):");
const personaBest = {};
const optimalLawWins = { sticky: 0, mirror: 0, well: 0 };
let optimalRuns = 0;

for (const personaId of Object.keys(PERSONAS)) {
  const results = combos.map(([law, zone]) => {
    const runs = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      runs.push(runSeries(personaId, law, zone, seed * 7919 + personaId.length * 131));
    }
    const avg = (key) => runs.reduce((a, r) => a + r[key], 0) / runs.length;
    return { law, zone, coinsPerBall: avg("coinsPerBall"), centerRate: avg("centerRate"),
      edgeRate: avg("edgeRate"), crossingsPerBall: avg("crossingsPerBall"),
      decisions: avg("decisions"), interventions: avg("interventions"),
      chainPeak: avg("chainPeak"), shards: avg("shards"), breaks: avg("breaks"),
      recoveries: avg("recoveries"), stdDev: avg("stdDev") };
  });
  results.sort((a, b) => score(personaId, b) - score(personaId, a));
  const best = results[0];
  personaBest[personaId] = { ...best, all: results };
  console.log(
    `${PERSONAS[personaId].label.padEnd(17)} najlepszy: ${best.law}/${best.zone} ` +
    `monet/kulkę ${best.coinsPerBall.toFixed(2)}, środek ${(best.centerRate * 100).toFixed(0)}%, ` +
    `krawędzie ${(best.edgeRate * 100).toFixed(0)}%, granice/kulkę ${best.crossingsPerBall.toFixed(2)}, ` +
    `decyzje ${best.decisions.toFixed(1)}, interwencje ${best.interventions.toFixed(1)}, ` +
    `szczyt łańcucha ${best.chainPeak.toFixed(1)}, odłamki ${best.shards.toFixed(1)}, ` +
    `złamania ${best.breaks.toFixed(1)}, powroty ${best.recoveries.toFixed(1)}, σ ${best.stdDev.toFixed(1)}`
  );
}

// Dominacja prawa w optymalnych buildach: per seed najlepsza kombinacja ekonomiczna.
for (let seed = 1; seed <= SEEDS; seed++) {
  let best = null;
  for (const [law, zone] of combos) {
    const r = runSeries("optimal", law, zone, seed * 104729);
    if (!best || r.coinsPerBall > best.coinsPerBall) best = r;
  }
  optimalLawWins[best.law]++;
  optimalRuns++;
}
console.log("Optymalne prawo per seed:", JSON.stringify(optimalLawWins), "/", optimalRuns);

// Ablacja: ta sama persona ekonomiczna bez pól vs z najlepszym polem.
let ablationOn = 0, ablationOff = 0, decisionsOn = 0, decisionsOff = 0;
for (let seed = 1; seed <= SEEDS; seed++) {
  const best = personaBest.economic;
  const on = runSeries("economic", best.law, best.zone, seed * 31337);
  const off = runSeries("economic", null, "center", seed * 31337, 35, false);
  ablationOn += on.coinsPerBall; ablationOff += off.coinsPerBall;
  decisionsOn += on.decisions; decisionsOff += off.decisions;
}
ablationOn /= SEEDS; ablationOff /= SEEDS; decisionsOn /= SEEDS; decisionsOff /= SEEDS;
const ablationDelta = ablationOff > 0 ? (ablationOn - ablationOff) / ablationOff : 0;
console.log(`Ablacja ekonomiczna: z polem ${ablationOn.toFixed(2)} monet/kulkę, bez pól ${ablationOff.toFixed(2)} ` +
  `(${(ablationDelta * 100).toFixed(1)}%), decyzje ${decisionsOn.toFixed(1)} vs ${decisionsOff.toFixed(1)}`);

// Strategie w 130% optimum dochodowego.
const optimum = personaBest.optimal.coinsPerBall;
const within130 = Object.entries(personaBest)
  .filter(([, r]) => r.coinsPerBall >= optimum / 1.3).map(([id]) => id);
console.log(`Strategie w 130% optimum dochodowego (${optimum.toFixed(2)}): ${within130.join(", ")} (${within130.length}/5)`);

const maxLawShare = Math.max(...Object.values(optimalLawWins)) / optimalRuns;
const chosenLaws = new Set(Object.values(personaBest).map((r) => r.law));
console.log(`Wybrane prawa przez persony: ${[...chosenLaws].join(", ")}; maks. udział prawa w optymalnych buildach: ${(maxLawShare * 100).toFixed(0)}%`);

assert.ok(within130.length >= 3, "co najmniej 3 strategie w 130% optimum");
assert.ok(maxLawShare <= 0.6, "żadne prawo nie dominuje ponad 60% optymalnych buildów");
assert.ok(Math.abs(ablationDelta) >= 0.05 || decisionsOn > decisionsOff + 2,
  "ablacja zmienia dochód o >=5% albo wyraźnie zmienia decyzje");
assert.ok(Object.values(personaBest).every((r) => r.interventions > 0.2),
  "każda persona sensownie wydaje łańcuch na interwencje");
console.log("PERSONY P1 OK — werdykt wstępny: KEEP (do potwierdzenia feelu na telefonie Kamila)");
