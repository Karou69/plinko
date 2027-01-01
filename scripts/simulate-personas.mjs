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

// ---------- Persony P2: rekurencja lite ----------
console.log("\nPersony P2 rekurencja lite (24 seedy × 160 ręcznych kulek, głęboki slot + mini-stół fizyczny + poziom 2):");
const P2_PERSONAS = {
  fast:      { label: "szybka", deepSlot: 3, dive: (p, s, rand) => p.heldCoins >= 25 || rand() < 0.35,
               level2: (p, s, rand) => rand() < 0.72 },
  safe:      { label: "bezpieczna", deepSlot: 2, dive: (p, s) => p.heldCoins <= 12 && s.heat < 62,
               level2: () => false },
  economic:  { label: "ekonomiczna", deepSlot: 3, dive: (p, s) => p.heldCoins <= 34 && s.heat < 78,
               level2: (p, s) => p.heldCoins <= 26 && s.heat < 82 },
  experiment:{ label: "eksperymentalna", deepSlot: 2, dive: (p, s, rand) => rand() < 0.72,
               level2: (p, s, rand) => rand() < 0.55 },
  optimal:   { label: "optymalna", deepSlot: 3,
               dive: (p, s) => {
                 const f = C.sampleDistribution(s, { depth: 1, blueprint: C.tableBlueprint(s, 1),
                   samples: 48, seed: 9000 + p.heldCoins, aimX: p.slotIndex >= 3 ? 315 : 105 });
                 const diveValue = p.heldCoins * f.meanMult + 3 - 6 - (s.heat > 72 ? 10 : 0);
                 const cashValue = p.heldCoins + 11 + (s.heat > 68 ? 7 : 0);
                 return diveValue > cashValue;
               },
               level2: (p, s) => {
                 const d = C.recursionLevel2Distribution(s, C.tableBlueprint(s, 2));
                 return p.heldCoins * d.ev + 2 > p.heldCoins + 8 || p.heldCoins < 16;
               } }
};

function runRecursionPersona(personaId, seed, balls = 160) {
  const persona = P2_PERSONAS[personaId];
  const base = PERSONAS[personaId];
  const rand = rng(seed);
  const s = C.defaultState(0);
  s.contractsDone = 2;
  s.mutationOffers = [];
  s.prestiges = 1;
  s.coins = 5000;
  s.balls = 9999;
  s.materials = { heavy: 999, light: 999, copper: 999 };
  s.heat = personaId === "safe" ? 42 : 55;
  const lawByPersona = { fast: ["mirror", "right"], safe: ["sticky", "center"],
    economic: ["well", "center"], experiment: ["mirror", "left"], optimal: ["sticky", "center"] };
  assert.equal(C.chooseFieldLaw(s, lawByPersona[personaId][0], lawByPersona[personaId][1]).ok, true);
  assert.equal(C.chooseDeepSlot(s, persona.deepSlot).ok, true);
  const board = C.createBoard(s);
  let coins = 0, decisions = 0, entries = 0, cashes = 0, dives = 0, deepDives = 0;
  let failures = 0, recoveries = 0, nextChanged = 0, returns = 0;
  let entryAimBucket = null, awaitingNextAim = false, failedLast = false;
  const payouts = [];
  const aimBucket = (x) => x < 150 ? "left" : x > 270 ? "right" : "center";

  for (let i = 0; i < balls; i++) {
    const rec = s.layers.recursion;
    if (rec.depth >= 3 && s.heat > 78 && C.spendDepth(s, "stabilize").ok) decisions++;
    else if (rec.depth >= 7 && !rec.echo && C.spendDepth(s, "echo").ok) decisions++;

    let aim = base.aim[0] + rand() * (base.aim[1] - base.aim[0]);
    if (rec.seal > 0) {
      aim = persona.deepSlot >= 3 ? 90 + rand() * 90 : 240 + rand() * 90;
      decisions++;
    } else if (rec.echo > 0) {
      aim = (persona.deepSlot + 0.5) * 60 + (rand() * 2 - 1) * 18;
      decisions++;
    } else if (rec.awaitingRecovery) {
      aim = 185 + rand() * 50;
      decisions++;
    } else if (s.layers.chain.condition === "boundary") {
      const z = C.FIELD_ZONES[s.layers.fields.zone];
      aim = (z.x0 + z.x1) / 2 + (rand() * 2 - 1) * 45;
      decisions++;
    }
    if (awaitingNextAim) {
      if (aimBucket(aim) !== entryAimBucket || rec.seal > 0 || rec.echo > 0 || rec.awaitingRecovery) nextChanged++;
      awaitingNextAim = false;
    }
    const power = base.power[0] + rand() * (base.power[1] - base.power[0]);
    const ball = C.createBall(s, { x: aim, material: base.material, power, rng: rand });
    const runtime = { bubbles: {} };
    for (let step = 0; step < 900 && !ball.settled; step++) C.stepBall(s, board, ball, 1 / 60, runtime);
    assert.ok(ball.settled, `P2 kulka musi się rozliczyć ${personaId} seed=${seed}`);
    const payout = C.payoutForBall(s, ball);
    let result = C.settleBall(s, { coins: payout, slotIndex: ball.slotIndex, events: ball.events,
      material: ball.material, heatAtSettle: s.heat, automated: false,
      fieldCrossings: ball.fieldCrossings || 0, countsForContract: true, contractId: null });

    if (result.recursionPending) {
      entries++;
      entryAimBucket = aimBucket(aim);
      const pending = s.layers.recursion.pending;
      decisions++;
      if (!persona.dive(pending, s, rand)) {
        result = C.cashOutRecursion(s);
        cashes++;
      } else {
        dives++;
        assert.equal(C.beginRecursionDive(s).ok, true);
        const innerAim = pending.slotIndex >= 3 ? 315 : 105;
        decisions++;
        const inner = C.createInnerBall(s, { aimX: innerAim, power: 0.32, rng: rand });
        const innerBoard = C.createBoard(s, C.tableBlueprint(s, 1));
        for (let step = 0; step < 900 && !inner.settled; step++) C.stepBall(s, innerBoard, inner, 1 / 60, runtime);
        assert.ok(inner.settled, `P2 mini-kulka musi się rozliczyć ${personaId} seed=${seed}`);
        const innerResult = C.settleInnerBall(s, inner);
        assert.equal(innerResult.ok, true);
        decisions++;
        if (persona.level2(s.layers.recursion.pending, s, rand)) {
          deepDives++;
          result = C.resolveRecursionLevel2(s, rand);
        } else {
          result = C.cashOutRecursion(s);
        }
      }
      returns++;
      awaitingNextAim = true;
      const mult = result.recursion && result.recursion.mult;
      if (mult != null && mult < 0.7) { failures++; failedLast = true; }
      else if (failedLast && mult != null && mult >= 1) { recoveries++; failedLast = false; }
    }
    coins += result.coins || 0;
    payouts.push(result.coins || 0);
    s.heat = Math.max(0, Math.min(90, s.heat + (55 - s.heat) * 0.08 + (rand() * 2 - 1) * 5));
    assert.ok(Number.isFinite(s.coins) && Number.isFinite(result.coins || 0));
    assert.equal(s.layers.recursion.pending, null);
  }
  const mean = coins / balls;
  const variance = payouts.reduce((acc, v) => acc + (v - mean) ** 2, 0) / balls;
  return { persona: personaId, coinsPerBall: mean, decisions, entries, cashes, dives, deepDives,
    failures, recoveries, nextChanged, returns, depthEnd: s.layers.recursion.depth,
    bestMult: s.layers.recursion.bestMult, stdDev: Math.sqrt(variance) };
}

const p2Totals = { entries: 0, cashes: 0, dives: 0, deepDives: 0, nextChanged: 0, returns: 0,
  failures: 0, recoveries: 0, decisions: 0 };
const p2Best = {};
for (const personaId of Object.keys(P2_PERSONAS)) {
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed++) runs.push(runRecursionPersona(personaId, seed * 15485863 + personaId.length * 977));
  const avg = (key) => runs.reduce((a, r) => a + r[key], 0) / runs.length;
  const sum = (key) => runs.reduce((a, r) => a + r[key], 0);
  const r = { coinsPerBall: avg("coinsPerBall"), decisions: avg("decisions"), entries: avg("entries"),
    cashes: avg("cashes"), dives: avg("dives"), deepDives: avg("deepDives"),
    failures: avg("failures"), recoveries: avg("recoveries"), nextChanged: avg("nextChanged"),
    returns: avg("returns"), depthEnd: avg("depthEnd"), bestMult: avg("bestMult"), stdDev: avg("stdDev") };
  p2Best[personaId] = r;
  for (const key of Object.keys(p2Totals)) p2Totals[key] += sum(key);
  console.log(
    `${P2_PERSONAS[personaId].label.padEnd(17)} monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje ${r.decisions.toFixed(1)}, ` +
    `wejścia ${r.entries.toFixed(1)}, wypłaty ${r.cashes.toFixed(1)}, nurkowania ${r.dives.toFixed(1)}, poziom2 ${r.deepDives.toFixed(1)}, ` +
    `zmiana następnego celu ${(r.returns ? r.nextChanged / r.returns * 100 : 0).toFixed(0)}%, porażki ${r.failures.toFixed(1)}, ` +
    `powroty ${r.recoveries.toFixed(1)}, Głębia na końcu ${r.depthEnd.toFixed(1)}, najlepszy ×${r.bestMult.toFixed(2)}, σ ${r.stdDev.toFixed(1)}`
  );
}
const p2CashShare = p2Totals.entries ? p2Totals.cashes / p2Totals.entries : 0;
const p2DiveShare = p2Totals.entries ? p2Totals.dives / p2Totals.entries : 0;
const p2NextShare = p2Totals.returns ? p2Totals.nextChanged / p2Totals.returns : 0;
console.log(`P2 łącznie: wejścia ${p2Totals.entries}, wypłaty ${(p2CashShare * 100).toFixed(1)}%, ` +
  `nurkowania ${(p2DiveShare * 100).toFixed(1)}%, poziom2 ${p2Totals.deepDives}, ` +
  `powrót zmienia następną decyzję ${(p2NextShare * 100).toFixed(1)}%, decyzje ${p2Totals.decisions}`);
assert.ok(p2Totals.entries >= 500, "P2 musi mieć dość wejść do oceny");
assert.ok(p2CashShare >= 0.2, "wypłata co najmniej 20% wejść P2");
assert.ok(p2DiveShare >= 0.2, "nurkowanie co najmniej 20% wejść P2");
assert.ok(p2NextShare >= 0.35, "powrót z głębi zmienia następną decyzję");
assert.ok(Object.values(p2Best).every((r) => r.entries > 3), "każda persona wchodzi do rekurencji");
console.log("PERSONY P2 OK — werdykt wstępny: KEEP rekurencji lite (feel nadal do testu na telefonie)");

// Forced-strategy P2: czy jedna decyzja zawsze wygrywa dochodowo?
function runForcedRecursion(strategy, law, zone, seed, balls = 160) {
  const rand = rng(seed);
  const s = C.defaultState(0);
  s.contractsDone = 2; s.mutationOffers = []; s.prestiges = 1;
  s.coins = 5000; s.balls = 9999; s.heat = 55;
  assert.equal(C.chooseFieldLaw(s, law, zone).ok, true);
  assert.equal(C.chooseDeepSlot(s, 3).ok, true);
  const board = C.createBoard(s);
  let coins = 0, entries = 0;
  for (let i = 0; i < balls; i++) {
    const rec = s.layers.recursion;
    if (rec.depth >= 3 && s.heat > 78) C.spendDepth(s, "stabilize");
    else if (rec.depth >= 7 && !rec.echo) C.spendDepth(s, "echo");
    let aim = 170 + rand() * 80;
    if (rec.seal > 0) aim = 90 + rand() * 90;
    else if (rec.echo > 0) aim = 210 + (rand() * 2 - 1) * 18;
    else if (rec.awaitingRecovery) aim = 185 + rand() * 50;
    else if (s.layers.chain.condition === "boundary") {
      const z = C.FIELD_ZONES[s.layers.fields.zone];
      aim = (z.x0 + z.x1) / 2 + (rand() * 2 - 1) * 45;
    }
    const ball = C.createBall(s, { x: aim, material: "standard", power: 0.3 + rand() * 0.3, rng: rand });
    const runtime = { bubbles: {} };
    for (let step = 0; step < 900 && !ball.settled; step++) C.stepBall(s, board, ball, 1 / 60, runtime);
    let result = C.settleBall(s, { coins: C.payoutForBall(s, ball), slotIndex: ball.slotIndex,
      events: ball.events, material: "standard", heatAtSettle: s.heat, automated: false,
      fieldCrossings: ball.fieldCrossings || 0, countsForContract: true, contractId: null });
    if (result.recursionPending) {
      entries++;
      if (strategy === "cash") result = C.cashOutRecursion(s);
      else {
        assert.equal(C.beginRecursionDive(s).ok, true);
        const inner = C.createInnerBall(s, { aimX: 315, power: 0.32, rng: rand });
        const innerBoard = C.createBoard(s, C.tableBlueprint(s, 1));
        for (let step = 0; step < 900 && !inner.settled; step++) C.stepBall(s, innerBoard, inner, 1 / 60, runtime);
        assert.equal(C.settleInnerBall(s, inner).ok, true);
        result = strategy === "dive2" ? C.resolveRecursionLevel2(s, rand) : C.cashOutRecursion(s);
      }
    }
    coins += result.coins || 0;
    s.heat = Math.max(0, Math.min(90, s.heat + (55 - s.heat) * 0.08 + (rand() * 2 - 1) * 5));
  }
  return { coinsPerBall: coins / balls, entries, depthEnd: s.layers.recursion.depth };
}
console.log("Forced-strategy P2 (24 seedy × 160 kulek, ciepło wraca do 55%):");
for (const [law, zone] of [["sticky", "center"], ["mirror", "right"], ["well", "center"]]) {
  const forced = {};
  for (const strategy of ["cash", "dive1", "dive2"]) {
    let coins = 0, entries = 0, depth = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = runForcedRecursion(strategy, law, zone, seed * 15485863 + 32 * 977);
      coins += r.coinsPerBall; entries += r.entries; depth += r.depthEnd;
    }
    forced[strategy] = { coinsPerBall: coins / SEEDS, entries: entries / SEEDS, depthEnd: depth / SEEDS };
  }
  const premium = (forced.dive2.coinsPerBall - forced.cash.coinsPerBall) / forced.cash.coinsPerBall;
  console.log(`${law}/${zone}: cash ${forced.cash.coinsPerBall.toFixed(2)}, dive1 ${forced.dive1.coinsPerBall.toFixed(2)}, ` +
    `dive2 ${forced.dive2.coinsPerBall.toFixed(2)} monet/kulkę; premia dive2 ${(premium * 100).toFixed(1)}%, ` +
    `Głębia cash/dive2 ${forced.cash.depthEnd.toFixed(1)}/${forced.dive2.depthEnd.toFixed(1)}`);
  assert.ok(premium <= 0.25, "zawsze nurkować nie może dawać ponad 25% premii dochodowej");
  assert.ok(forced.cash.depthEnd > forced.dive2.depthEnd, "wypłata ma dawać więcej Głębi niż nurkowanie");
}
console.log("FORCED-STRATEGY P2 OK");

// ---------- Diagnoza sticky P3 ----------
console.log("\nDiagnoza sticky P3 (sampler 160 widm, ciepło 35/55/80):");
for (const heat of [35,55,80]) {
  const row=[];
  for (const [law,zone] of [["sticky","center"],["mirror","left"],["well","center"]]) {
    const s=C.defaultState(0); s.contractsDone=2; s.mutationOffers=[]; s.heat=heat;
    assert.equal(C.chooseFieldLaw(s,law,zone).ok,true);
    const d=C.sampleDistribution(s,{samples:160,seed:4242,aimX:210,power:0.4,heat});
    row.push(`${law} ${d.meanPayout.toFixed(2)} monet, środek ${(d.centerRate*100).toFixed(0)}%, krawędzie ${(d.edgeRate*100).toFixed(0)}%, ładunek ${(d.fieldChargePerBall*100).toFixed(1)}%, czas w polu ${d.fieldTimePerBall.toFixed(2)}s`);
  }
  console.log(`ciepło ${heat}%: `+row.join(" | "));
}
console.log("Wniosek diagnozy: sticky wygrywał głównie tłumieniem toru i brakiem kosztu aktywacji; średni ładunek był daleko od kapa +18%. P3: ładunek maleje z czasem w strefie, powyżej 75% ciepła cap i tłumienie słabną, a kontrakty tras premiują prawa inne niż lepkie.");

// ---------- Persony P3: topologia lite ----------
console.log("\nPersony P3 topologia lite (24 seedy × 120 ręcznych kulek, blueprinty + kontrakt trasy):");
const P3_PERSONAS={
  fast:{label:"szybka",preset:"zigzag",route:"zigzag",law:["mirror","right"]},
  safe:{label:"bezpieczna",preset:"funnel",route:"center",law:["sticky","center"]},
  economic:{label:"ekonomiczna",preset:"edges",route:"edge",law:["well","center"]},
  experiment:{label:"eksperymentalna",preset:"zigzag",route:"edge",law:["mirror","left"]},
  optimal:{label:"optymalna",preset:"funnel",route:"center",law:["well","center"]}
};
function topologyBase(personaId,presetId){
  const s=C.defaultState(0); s.contractsDone=2; s.mutationOffers=[]; s.prestiges=1;
  s.coins=5000; s.balls=9999; s.materials={heavy:999,light:999,copper:999}; s.heat=55;
  s.layers.recursion.entries=3;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  const law=P3_PERSONAS[personaId].law;
  assert.equal(C.chooseFieldLaw(s,law[0],law[1]).ok,true);
  if(presetId) assert.equal(C.setTopologyPreset(s,presetId).ok,true);
  return s;
}
function runTopologyPersona(personaId,presetId,seed,balls=120){
  const persona=P3_PERSONAS[personaId], base=PERSONAS[personaId], rand=rng(seed);
  const s=topologyBase(personaId,presetId);
  let board=C.createBoard(s), coins=0, centers=0, edges=0, routeBalls=0, decisions=presetId?1:0;
  let overloads=0, nextChanged=0, overloadEvents=0, awaiting=false, lastAimBucket=null;
  const payouts=[];
  const bucket=x=>x<150?"left":x>270?"right":"center";
  if(presetId && C.startTopologyRoute(s,persona.route).ok) decisions++;
  for(let i=0;i<balls;i++){
    const topo=s.layers.topology;
    if(presetId && !topo.route && i>0 && i%28===0 && C.startTopologyRoute(s,persona.route).ok) decisions++;
    const maxLoad=Math.max(0,...Object.values(topo.loads||{}));
    if(presetId && maxLoad>=4 && topo.binder>=1 && C.spendBinder(s,"vent").ok){decisions++;nextChanged++;}
    else if(presetId && s.layers.chain.value>=4 && topo.membrane && rand()<0.35 && C.spendChain(s,"reroute").ok) decisions++;
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    if(persona.route==="edge") aim=rand()<0.5?70+rand()*70:280+rand()*70;
    else if(persona.route==="zigzag") aim=i%2?285+rand()*65:70+rand()*65;
    else aim=180+rand()*60;
    if(awaiting){ if(bucket(aim)!==lastAimBucket) nextChanged++; awaiting=false; }
    lastAimBucket=bucket(aim);
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material:base.material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P3 kulka musi się rozliczyć ${personaId}/${presetId} seed=${seed}`);
    const result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,contractId:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],
      topologyNodes:ball.topologyNodes||[],topologyHits:ball.topologyHits||0,
      topologyOverloads:ball.topologyOverloads||0});
    coins+=result.coins||0; payouts.push(result.coins||0);
    if(ball.slotIndex===3)centers++; if(ball.slotIndex===0||ball.slotIndex===6)edges++;
    if((ball.topologyEdges||[]).length>=2)routeBalls++;
    if((ball.topologyOverloads||0)>0){overloads+=ball.topologyOverloads;overloadEvents++;awaiting=true;}
    s.heat=Math.max(0,Math.min(90,s.heat+(55-s.heat)*0.08+(rand()*2-1)*5));
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(result.coins||0));
  }
  const mean=coins/balls, variance=payouts.reduce((a,v)=>a+(v-mean)**2,0)/balls;
  return {persona:personaId,preset:presetId,coinsPerBall:mean,centerRate:centers/balls,edgeRate:edges/balls,
    routeRate:routeBalls/balls,decisions,binder:s.layers.topology.binder,overloads,
    routesDone:s.layers.topology.routesDone,routesFailed:s.layers.topology.routesFailed,
    nextChanged,overloadEvents,stdDev:Math.sqrt(variance)};
}
const p3Best={};
for(const personaId of Object.keys(P3_PERSONAS)){
  const runs=[];
  for(let seed=1;seed<=SEEDS;seed++)runs.push(runTopologyPersona(personaId,P3_PERSONAS[personaId].preset,seed*32452843+personaId.length*733));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={preset:P3_PERSONAS[personaId].preset,coinsPerBall:avg("coinsPerBall"),centerRate:avg("centerRate"),
    edgeRate:avg("edgeRate"),routeRate:avg("routeRate"),decisions:avg("decisions"),binder:avg("binder"),
    overloads:avg("overloads"),routesDone:avg("routesDone"),routesFailed:avg("routesFailed"),stdDev:avg("stdDev")};
  p3Best[personaId]=r;
  console.log(`${P3_PERSONAS[personaId].label.padEnd(17)} ${r.preset.padEnd(7)} monet/kulkę ${r.coinsPerBall.toFixed(2)}, środek ${(r.centerRate*100).toFixed(0)}%, krawędzie ${(r.edgeRate*100).toFixed(0)}%, trasy≥2 ${(r.routeRate*100).toFixed(0)}%, decyzje ${r.decisions.toFixed(1)}, Spoiwo ${r.binder.toFixed(1)}, kontrakty tras ${r.routesDone.toFixed(1)}/${(r.routesDone+r.routesFailed).toFixed(1)}, przeciążenia ${r.overloads.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
// Różnorodność blueprintów: per seed najlepszy preset dla persony optymalnej.
const presetWins={funnel:0,edges:0,zigzag:0,none:0};
const presetScores={funnel:[],edges:[],zigzag:[],none:[]};
for(let seed=1;seed<=SEEDS;seed++) for(const personaId of Object.keys(P3_PERSONAS)){
  let best=null;
  for(const preset of ["funnel","edges","zigzag",null]){
    const r=runTopologyPersona(personaId,preset,seed*49979687+personaId.length*7919,70);
    const score=r.coinsPerBall+r.routeRate*2+r.routesDone;
    presetScores[preset||"none"].push(score);
    if(!best||score>best.score)best={preset:preset||"none",score};
  }
  presetWins[best.preset]++;
}
const presetAvg=Object.fromEntries(Object.entries(presetScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const presetOptimum=Math.max(...Object.values(presetAvg));
const presetsWithin130=Object.entries(presetAvg).filter(([,v])=>v>=presetOptimum/1.3).map(([k])=>k);
console.log("Blueprinty P3 per seed×persona:",JSON.stringify(presetWins),"/",SEEDS*Object.keys(P3_PERSONAS).length,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(presetAvg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Blueprinty w 130% optimum: ${presetsWithin130.join(", ")} (${presetsWithin130.length}/4)`);
let topoOn=0,topoOff=0,decOn=0,decOff=0,centerOn=0,centerOff=0;
for(let seed=1;seed<=SEEDS;seed++){
  const on=runTopologyPersona("economic","edges",seed*67867967,90);
  const off=runTopologyPersona("economic",null,seed*67867967,90);
  topoOn+=on.coinsPerBall;topoOff+=off.coinsPerBall;decOn+=on.decisions;decOff+=off.decisions;
  centerOn+=on.centerRate;centerOff+=off.centerRate;
}
topoOn/=SEEDS;topoOff/=SEEDS;decOn/=SEEDS;decOff/=SEEDS;centerOn/=SEEDS;centerOff/=SEEDS;
console.log(`Ablacja topologii: z trasami ${topoOn.toFixed(2)} monet/kulkę, bez ${topoOff.toFixed(2)} (${((topoOn-topoOff)/topoOff*100).toFixed(1)}%), decyzje ${decOn.toFixed(1)} vs ${decOff.toFixed(1)}, środek ${(centerOn*100).toFixed(0)}% vs ${(centerOff*100).toFixed(0)}%`);
const maxPresetShare=Math.max(...Object.values(presetWins))/(SEEDS*Object.keys(P3_PERSONAS).length);
assert.ok(presetsWithin130.length>=3,"co najmniej 3 blueprinty w 130% optimum P3");
assert.ok(maxPresetShare<=0.6,"jeden blueprint nie dominuje ponad 60% seedów P3");
assert.ok(Object.values(p3Best).every(r=>r.routeRate>0.15&&r.decisions>2),"każda persona używa tras i podejmuje decyzje P3");
assert.ok(Math.abs((topoOn-topoOff)/topoOff)>=0.03||decOn>decOff+2,"ablacja topologii zmienia dochód albo decyzje");
console.log("PERSONY P3 OK — werdykt wstępny: KEEP warunkowy topologii lite (feel nadal do testu na telefonie)");
