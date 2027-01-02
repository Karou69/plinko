// Persony botów P1: ocena pól lokalnych i Łańcucha Rezonansu.
// Nie tylko dochód: decyzje, interwencje, różnorodność praw, ablacja,
// powroty po złamaniu łańcucha, wariancja i dominacja jednej opcji.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

// Sekcje standalone: node scripts/simulate-personas.mjs [p1|p9|p9-p14|p9,p12,boss|all]
// Bez argumentu caly monolit P1-P14+boss (jak dawniej). Standalone omija
// wczesniejsze sekcje, wiec P9+ nie czeka na P1-P8 (timeout Debug8).
const SECTION_IDS=["p1","p2","p3","p4","p5","p6","p7","p8","p9","p10","p11","p12","p13","p14","boss"];
const _sel=(process.argv[2]||"all").toLowerCase();
const _wanted=new Set();
for(const part of _sel.split(",")){
  const m=part.match(/^p(\d+)-p(\d+)$/);
  if(part==="all")SECTION_IDS.forEach(id=>_wanted.add(id));
  else if(m){for(let i=+m[1];i<=+m[2];i++)_wanted.add("p"+i);}
  else _wanted.add(part);
}
const _unknown=[..._wanted].filter(id=>!SECTION_IDS.includes(id));
if(_unknown.length||!_wanted.size){
  console.error("Nieznana sekcja: "+_unknown.join(",")+" | uzycie: node scripts/simulate-personas.mjs ["+SECTION_IDS.join("|")+"|p9-p14|all]");
  process.exit(2);
}
const want=(id)=>_wanted.has(id);
let bailoutCount=0,bailoutCoins=0;function bailout(s,floor){if(s.coins<floor){bailoutCoins+=floor-s.coins;bailoutCount++;s.coins=floor;}}
const _t0=Date.now();
console.log("Sekcje person: "+SECTION_IDS.filter(want).join(","));
process.on("exit",(code)=>{if(code===0)console.log(`PERSONY WYBRANE OK (${SECTION_IDS.filter(want).join(",")}) w ${((Date.now()-_t0)/1000).toFixed(1)}s`);});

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

// Wspoldzielone przez P4-P10 (hoist: standalone P9+ bez sekcji P4).
const P4_PERSONAS={
  fast:{label:"szybka",policy:"sprinter",threshold:8,pack:10,preset:"zigzag",law:["mirror","right"]},
  safe:{label:"bezpieczna",policy:"guardian",threshold:16,pack:10,preset:"funnel",law:["sticky","center"]},
  economic:{label:"ekonomiczna",policy:"cartographer",threshold:16,pack:10,preset:"edges",law:["well","center"]},
  experiment:{label:"eksperymentalna",policy:"archivist",threshold:28,pack:10,preset:"zigzag",law:["mirror","left"]},
  optimal:{label:"optymalna",policy:"cartographer",threshold:16,pack:100,preset:"funnel",law:["well","center"]}
};

const SEEDS = 24;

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
    } else if (chain.condition === "opposite" && chain.lastSlot != null) {
      aim = chain.lastSlot <= 2 ? 300 + rand() * 60 : chain.lastSlot >= 4 ? 60 + rand() * 60 : aim;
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

if (want("p1")) {
const laws = ["sticky", "mirror", "well"];
const zones = ["left", "center", "right"];
const combos = [];
for (const law of laws) for (const zone of zones) combos.push([law, zone]);

console.log("Definicja decyzji: "+C.DECISION_DEFINITION);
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
    `decyzje/35 ${C.decisionRate(best.decisions,35).toFixed(1)}, interwencje/35 ${C.decisionRate(best.interventions,35).toFixed(1)}, ` +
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
  `(${(ablationDelta * 100).toFixed(1)}%), decyzje/35 ${C.decisionRate(decisionsOn,35).toFixed(1)} vs ${C.decisionRate(decisionsOff,35).toFixed(1)}`);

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
} // koniec sekcji p1

if (want("p2")) {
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
  let coins = 0, decisions = 0, interventions = 0, entries = 0, cashes = 0, dives = 0, deepDives = 0;
  let failures = 0, recoveries = 0, nextChanged = 0, returns = 0;
  let entryAimBucket = null, awaitingNextAim = false, failedLast = false;
  const payouts = [];
  const aimBucket = (x) => x < 150 ? "left" : x > 270 ? "right" : "center";

  for (let i = 0; i < balls; i++) {
    const rec = s.layers.recursion;
    if (rec.depth >= 3 && s.heat > 78 && C.spendDepth(s, "stabilize").ok) { decisions++; interventions++; }
    else if (rec.depth >= 7 && !rec.echo && C.spendDepth(s, "echo").ok) { decisions++; interventions++; }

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
  return { persona: personaId, coinsPerBall: mean, decisions, interventions, entries, cashes, dives, deepDives,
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
  const r = { coinsPerBall: avg("coinsPerBall"), decisions: avg("decisions"), interventions: avg("interventions"), entries: avg("entries"),
    cashes: avg("cashes"), dives: avg("dives"), deepDives: avg("deepDives"),
    failures: avg("failures"), recoveries: avg("recoveries"), nextChanged: avg("nextChanged"),
    returns: avg("returns"), depthEnd: avg("depthEnd"), bestMult: avg("bestMult"), stdDev: avg("stdDev") };
  p2Best[personaId] = r;
  for (const key of Object.keys(p2Totals)) p2Totals[key] += sum(key);
  console.log(
    `${P2_PERSONAS[personaId].label.padEnd(17)} monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje/35 ${C.decisionRate(r.decisions,160).toFixed(1)}, interwencje/35 ${C.decisionRate(r.interventions,160).toFixed(1)}, ` +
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
  `powrót zmienia następną decyzję ${(p2NextShare * 100).toFixed(1)}%, decyzje/35 ${C.decisionRate(p2Totals.decisions,SEEDS*5*160).toFixed(1)}`);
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
} // koniec sekcji p2

if (want("p3")) {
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
  let board=C.createBoard(s), coins=0, centers=0, edges=0, routeBalls=0, decisions=presetId?1:0, interventions=0;
  let overloads=0, nextChanged=0, overloadEvents=0, awaiting=false, lastAimBucket=null;
  const payouts=[];
  const bucket=x=>x<150?"left":x>270?"right":"center";
  if(presetId && C.startTopologyRoute(s,persona.route).ok) decisions++;
  for(let i=0;i<balls;i++){
    const topo=s.layers.topology;
    if(presetId && !topo.route && i>0 && i%28===0 && C.startTopologyRoute(s,persona.route).ok) decisions++;
    const maxLoad=Math.max(0,...Object.values(topo.loads||{}));
    if(presetId && maxLoad>=4 && topo.binder>=1 && C.spendBinder(s,"vent").ok){decisions++;interventions++;nextChanged++;}
    else if(presetId && s.layers.chain.value>=4 && topo.membrane && rand()<0.35 && C.spendChain(s,"reroute").ok){decisions++;interventions++;}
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
    routeRate:routeBalls/balls,decisions,interventions,binder:s.layers.topology.binder,overloads,
    routesDone:s.layers.topology.routesDone,routesFailed:s.layers.topology.routesFailed,
    nextChanged,overloadEvents,stdDev:Math.sqrt(variance)};
}
const p3Best={};
for(const personaId of Object.keys(P3_PERSONAS)){
  const runs=[];
  for(let seed=1;seed<=SEEDS;seed++)runs.push(runTopologyPersona(personaId,P3_PERSONAS[personaId].preset,seed*32452843+personaId.length*733));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={preset:P3_PERSONAS[personaId].preset,coinsPerBall:avg("coinsPerBall"),centerRate:avg("centerRate"),
    edgeRate:avg("edgeRate"),routeRate:avg("routeRate"),decisions:avg("decisions"),interventions:avg("interventions"),binder:avg("binder"),
    overloads:avg("overloads"),routesDone:avg("routesDone"),routesFailed:avg("routesFailed"),stdDev:avg("stdDev")};
  p3Best[personaId]=r;
  console.log(`${P3_PERSONAS[personaId].label.padEnd(17)} ${r.preset.padEnd(7)} monet/kulkę ${r.coinsPerBall.toFixed(2)}, środek ${(r.centerRate*100).toFixed(0)}%, krawędzie ${(r.edgeRate*100).toFixed(0)}%, trasy≥2 ${(r.routeRate*100).toFixed(0)}%, decyzje/35 ${C.decisionRate(r.decisions,120).toFixed(1)}, interwencje/35 ${C.decisionRate(r.interventions,120).toFixed(1)}, Spoiwo ${r.binder.toFixed(1)}, kontrakty tras ${r.routesDone.toFixed(1)}/${(r.routesDone+r.routesFailed).toFixed(1)}, przeciążenia ${r.overloads.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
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
console.log(`Ablacja topologii: z trasami ${topoOn.toFixed(2)} monet/kulkę, bez ${topoOff.toFixed(2)} (${((topoOn-topoOff)/topoOff*100).toFixed(1)}%), decyzje/35 ${C.decisionRate(decOn,90).toFixed(1)} vs ${C.decisionRate(decOff,90).toFixed(1)}, środek ${(centerOn*100).toFixed(0)}% vs ${(centerOff*100).toFixed(0)}%`);
const maxPresetShare=Math.max(...Object.values(presetWins))/(SEEDS*Object.keys(P3_PERSONAS).length);
assert.ok(presetsWithin130.length>=3,"co najmniej 3 blueprinty w 130% optimum P3");
assert.ok(maxPresetShare<=0.6,"jeden blueprint nie dominuje ponad 60% seedów P3");
assert.ok(Object.values(p3Best).every(r=>r.routeRate>0.15&&r.decisions>2),"każda persona używa tras i podejmuje decyzje P3");
assert.ok(Math.abs((topoOn-topoOff)/topoOff)>=0.03||decOn>decOff+2,"ablacja topologii zmienia dochód albo decyzje");
console.log("PERSONY P3 OK — werdykt wstępny: KEEP warunkowy topologii lite (feel nadal do testu na telefonie)");


// ---------- Diagnoza edges P4 ----------
console.log("\nDiagnoza edges P4: przed funnel 50/120, zigzag 49/120, edges 20/120 (17%), wynik edges 14,30.");
console.log("Przyczyna: impuls był generyczny, lewa szyna urywała się na s7, prawa dochodziła do s11, a trasy krawędzi lądowały w niskich slotach bez własnej nagrody. P4: zewnętrzna krawędź ładuje kulkę, odbija ją do środka i daje +1 Spoiwo premii kontraktu krawędzi; przeciążenie kasuje odbicie. Funnel/zigzag bez nerfa.");
} // koniec sekcji p3

if (want("p4")) {
// ---------- Persony P4: skala prestiżu i polityki proste ----------
console.log("\nPersony P4 skala prestiżu (24 seedy × 210 ręcznych kulek, paczki aktywne, bramki):");
function runScalePersona(personaId,seed,balls=210,scaleEnabled=true){
  const persona=P4_PERSONAS[personaId],base=PERSONAS[personaId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=30;s.mutationOffers=[];s.prestiges=2;s.sparks=160;
  s.stage=5;s.highestStage=5;s.coins=5000;s.balls=9999;s.materials={heavy:999,light:999,copper:999};s.heat=55;
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cycles=25;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,persona.law[0],persona.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,persona.preset).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  let decisions=2,interventions=0,coins=0,gateResponses=0,policyChanges=0;
  if(scaleEnabled){
    assert.equal(C.applyScalePolicy(s,persona.policy).ok,true);decisions++;
    assert.equal(C.setScaleThreshold(s,persona.threshold).ok,true);decisions++;
  } else C.setLayerEnabled(s,"scale",false);
  const board=C.createBoard(s),payouts=[];
  for(let i=0;i<balls;i++){
    const sc=s.layers.scale;
    if(scaleEnabled&&sc.queueRemaining<=0){
      const size=persona.pack===100&&(sc.cycles<8||s.sparks<1200)?10:persona.pack;
      if(C.startPrestigePack(s,size).ok)decisions++;
    }
    if(scaleEnabled&&i>0&&i%70===0){
      // Sesja gracza: czasem zmienia próg/politykę po raporcie bramki.
      const next=personaId==="experiment"?(sc.threshold===28?16:28):persona.threshold;
      if(C.setScaleThreshold(s,next).ok){decisions++;policyChanges++;}
    }
    if(scaleEnabled&&(s.mutationOffers||[]).length){s.mutationOffers=[];decisions++;gateResponses++;} // gracz wybiera/odrzuca mutację, paczka nie wybiera za niego
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    if(s.layers.topology.route){aim=s.layers.topology.route.id==="edge"?(rand()<0.5?70+rand()*70:280+rand()*70):180+rand()*60;}
    else if(s.layers.chain.condition==="boundary"){const z=C.FIELD_ZONES[s.layers.fields.zone];aim=(z.x0+z.x1)/2+(rand()*2-1)*45;}
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const ball=C.createBall(s,{x:aim,material:base.material,power:base.power[0]+rand()*(base.power[1]-base.power[0]),rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P4 kulka musi się rozliczyć ${personaId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,contractId:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending){
      const pend=s.layers.recursion.pending;
      if(pend&&pend.phase==="innerReady"){
        const inner=C.createInnerBall(s,{aimX:210,power:0.32,rng:rand});
        if(inner){const rt={bubbles:{},rng:rand};for(let st=0;st<1200&&!inner.settled;st++)C.stepBall(s,board,inner,1/60,rt);C.settleInnerBall(s,inner);}
      }
      decisions++;result=C.cashOutRecursion(s);
    }
    coins+=result.coins||0;payouts.push(result.coins||0);
    s.heat=Math.max(0,Math.min(90,s.heat+(55-s.heat)*0.08+(rand()*2-1)*5));
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.sparks)&&Number.isFinite(s.prestiges));
  }
  const mean=coins/balls,variance=payouts.reduce((a,v)=>a+(v-mean)**2,0)/balls;
  return {persona:personaId,policy:persona.policy,coinsPerBall:mean,decisions,interventions,
    cyclesDone:s.layers.scale.cyclesDone,packsDone:s.layers.scale.packsDone,
    sparksFromPacks:s.layers.scale.sparksFromPacks,gateStops:s.layers.scale.gateStops,
    gateResponses,policyChanges,cycles:s.layers.scale.cycles,prestiges:s.prestiges,
    routesDone:s.layers.topology.routesDone,stdDev:Math.sqrt(variance),lastGate:s.layers.scale.lastGate,signals:s.signals,mutation:(s.mutationOffers||[]).length,route:!!s.layers.topology.route,pending:!!s.layers.recursion.pending,queue:s.layers.scale.queueRemaining};
}
const p4Best={};
for(const personaId of Object.keys(P4_PERSONAS)){
  const runs=[];for(let seed=1;seed<=SEEDS;seed++)runs.push(runScalePersona(personaId,seed*999999937+personaId.length*104729));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={policy:P4_PERSONAS[personaId].policy,coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),
    interventions:avg("interventions"),cyclesDone:avg("cyclesDone"),packsDone:avg("packsDone"),
    sparksFromPacks:avg("sparksFromPacks"),gateStops:avg("gateStops"),policyChanges:avg("policyChanges"),
    cycles:avg("cycles"),prestiges:avg("prestiges"),routesDone:avg("routesDone"),stdDev:avg("stdDev")};
  p4Best[personaId]=r;
  console.log(`${P4_PERSONAS[personaId].label.padEnd(17)} ${r.policy.padEnd(12)} monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje/35 ${C.decisionRate(r.decisions,210).toFixed(1)}, interwencje/35 ${C.decisionRate(r.interventions,210).toFixed(1)}, cykle ${r.cyclesDone.toFixed(1)}, paczki ${r.packsDone.toFixed(1)}, Iskry z paczek ${r.sparksFromPacks.toFixed(0)}, bramki ${r.gateStops.toFixed(1)}, zmiany polityki ${r.policyChanges.toFixed(1)}, prestiże ${r.prestiges.toFixed(0)}, σ ${r.stdDev.toFixed(1)}`);
}
// Dominacja polityki: per seed×persona najlepszy wynik ekonomiczny paczki.
const policyWins={guardian:0,sprinter:0,cartographer:0,archivist:0};const policyScores={guardian:[],sprinter:[],cartographer:[],archivist:[]};
for(let seed=1;seed<=SEEDS;seed++)for(const personaId of Object.keys(P4_PERSONAS)){
  let best=null;
  for(const policy of Object.keys(policyWins)){
    const original=P4_PERSONAS[personaId].policy,originalThreshold=P4_PERSONAS[personaId].threshold;
    P4_PERSONAS[personaId].policy=policy;P4_PERSONAS[personaId].threshold=C.SCALE_POLICIES[policy].threshold;
    const r=runScalePersona(personaId,seed*424243+personaId.length*7919,105);
    P4_PERSONAS[personaId].policy=original;P4_PERSONAS[personaId].threshold=originalThreshold;
    const score=r.sparksFromPacks+r.cyclesDone*2+r.coinsPerBall*10-r.gateStops*8;
    policyScores[policy].push(score);if(!best||score>best.score)best={policy,score};
  }
  policyWins[best.policy]++;
}
const policyAvg=Object.fromEntries(Object.entries(policyScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const policyOptimum=Math.max(...Object.values(policyAvg));
const policiesWithin130=Object.entries(policyAvg).filter(([,v])=>v>=policyOptimum/1.3).map(([k])=>k);
console.log("Polityki P4 per seed×persona:",JSON.stringify(policyWins),"/",SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(policyAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Polityki w 130% optimum: ${policiesWithin130.join(", ")} (${policiesWithin130.length}/4)`);
let scaleOn=0,scaleOff=0,scaleDecOn=0,scaleDecOff=0;
for(let seed=1;seed<=SEEDS;seed++){
  const on=runScalePersona("economic",seed*1234567,105,true);
  const off=runScalePersona("economic",seed*1234567,105,false);
  scaleOn+=on.sparksFromPacks+on.coinsPerBall*10;scaleOff+=off.sparksFromPacks+off.coinsPerBall*10;
  scaleDecOn+=on.decisions;scaleDecOff+=off.decisions;
}
scaleOn/=SEEDS;scaleOff/=SEEDS;scaleDecOn/=SEEDS;scaleDecOff/=SEEDS;
console.log(`Ablacja skali: z politykami wynik ${scaleOn.toFixed(1)}, bez ${scaleOff.toFixed(1)}, decyzje/35 ${C.decisionRate(scaleDecOn,105).toFixed(1)} vs ${C.decisionRate(scaleDecOff,105).toFixed(1)}`);
const maxPolicyShare=Math.max(...Object.values(policyWins))/(SEEDS*5);
assert.ok(policiesWithin130.length>=3,"co najmniej 3 polityki w 130% optimum P4");
assert.ok(maxPolicyShare<=0.6,"jedna polityka nie dominuje ponad 60% buildów P4");
assert.ok(Object.values(p4Best).every(r=>r.cyclesDone>5&&r.packsDone>0.5),"każda persona rozwiązuje paczki aktywną grą");
assert.ok(scaleDecOn>scaleDecOff+2,"ablacja skali zmienia decyzje");
console.log("PERSONY P4 OK — werdykt wstępny: KEEP warunkowy skali prestiżu (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p4

if (want("p5")) {
// ---------- Persony P5: żywy stół lite ----------
console.log("\nPersony P5 żywy stół (16 seedów × 105 ręcznych kulek, postawy i adaptacja):");
const P5_MODES=["feed","train","heal","adaptive"];
function runLivingPersona(personaId,mode,seed,balls=105,livingEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=30;s.mutationOffers=[];s.prestiges=2;s.sparks=220;
  s.stage=5;s.highestStage=5;s.coins=5000;s.parts=20;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const scenario=Math.abs(seed)%3;
  s.heat=scenario===1?78:scenario===2?55:42;
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cycles=25;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,p4.preset).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  assert.equal(C.applyScalePolicy(s,p4.policy).ok,true);
  let decisions=3,interventions=0,coins=0,causeHits=0,moodChanges=0,lastMood=null;
  if(livingEnabled){
    s.layers.liveTable.satiety=scenario===0?24:scenario===1?55:48;
    s.layers.liveTable.burn=scenario===1?68:scenario===2?28:12;
    const stance=mode==="adaptive"?(scenario===0?"feed":scenario===1?"heal":"train"):mode;
    if(C.chooseLivingStance(s,stance).ok)decisions++;
  }else C.setLayerEnabled(s,"liveTable",false);
  const board=C.createBoard(s),payouts=[],parts0=s.parts,binder0=s.layers.topology.binder;
  for(let i=0;i<balls;i++){
    const lv=s.layers.liveTable;
    if(livingEnabled&&mode==="adaptive"&&i>0&&i%21===0){
      const want=lv.burn>=55?"heal":lv.satiety<=35?"feed":"train";
      if(lv.stance!==want&&C.chooseLivingStance(s,want).ok)decisions++;
    }
    if(livingEnabled&&lv.bond>=2&&lv.burn>=65&&C.spendBond(s,"soothe").ok){decisions++;interventions++;}
    else if(livingEnabled&&lv.bond>=5&&lv.anchorBalls<=0&&lv.imprintSlot!=null&&C.spendBond(s,"anchor",lv.imprintSlot).ok){decisions++;interventions++;}
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    if(livingEnabled&&lv.request){
      if(lv.request.stance==="feed")aim=i%2?70+rand()*80:270+rand()*80;
      else if(lv.request.stance==="train")aim=p4.preset==="edges"?(i%2?65+rand()*70:285+rand()*70):175+rand()*70;
      else aim=p4.preset==="edges"?(i%2?65+rand()*70:285+rand()*70):175+rand()*70;
    }
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const material=lv.request&&lv.request.stance==="feed"&&i%3===0?"light":base.material;
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P5 kulka musi się rozliczyć ${personaId}/${mode} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,contractId:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending){decisions++;result=C.cashOutRecursion(s);}
    coins+=result.coins||0;payouts.push(result.coins||0);
    if(result.liveTableResult){
      if(result.liveTableResult.causes.length>=1)causeHits++;
      if(lastMood&&result.liveTableResult.mood.id!==lastMood)moodChanges++;
      lastMood=result.liveTableResult.mood.id;
    }
    const heatTarget=lv.request&&lv.request.stance==="heal"?50:55;
    s.heat=Math.max(0,Math.min(90,s.heat+(heatTarget-s.heat)*0.08+(rand()*2-1)*5));
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(lv.satiety)&&Number.isFinite(lv.burn));
  }
  const mean=coins/balls,variance=payouts.reduce((a,v)=>a+(v-mean)**2,0)/balls;
  const lv=s.layers.liveTable;
  const score=mean+lv.requestsDone*2.2+lv.bond*1.4+(s.parts-parts0)*0.25+
    Math.max(0,s.layers.topology.binder-binder0)*0.45-lv.burn*0.045+(100-lv.burn)*0.06-lv.requestsFailed*1.8+lv.recoveries*1.5;
  return {persona:personaId,mode,coinsPerBall:mean,decisions,interventions,score,
    requestsDone:lv.requestsDone,requestsFailed:lv.requestsFailed,recoveries:lv.recoveries,
    bond:lv.bond,satiety:lv.satiety,burn:lv.burn,causeRate:causeHits/balls,moodChanges,
    partsGained:s.parts-parts0,binderGained:s.layers.topology.binder-binder0,stdDev:Math.sqrt(variance),
    gateStops:s.layers.scale.gateStops,policy:s.layers.scale.policy};
}
const P5_SEEDS=16,p5Best={},modeWins={feed:0,train:0,heal:0,adaptive:0},modeScores={feed:[],train:[],heal:[],adaptive:[]};
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P5_SEEDS;seed++)runs.push(runLivingPersona(personaId,"adaptive",seed*8675309+personaId.length*104729));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    requestsDone:avg("requestsDone"),requestsFailed:avg("requestsFailed"),recoveries:avg("recoveries"),
    bond:avg("bond"),satiety:avg("satiety"),burn:avg("burn"),causeRate:avg("causeRate"),
    moodChanges:avg("moodChanges"),stdDev:avg("stdDev"),score:avg("score")};
  p5Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} adaptacyjnie monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje/35 ${C.decisionRate(r.decisions,105).toFixed(1)} (/100 ${(r.decisions/105*100).toFixed(1)}), interwencje/35 ${C.decisionRate(r.interventions,105).toFixed(1)}, prośby ${r.requestsDone.toFixed(1)}/${(r.requestsDone+r.requestsFailed).toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, Więź ${r.bond.toFixed(1)}, sytość ${r.satiety.toFixed(0)}%, oparzenie ${r.burn.toFixed(0)}%, przyczyny ${(r.causeRate*100).toFixed(0)}%, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P5_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const mode of P5_MODES){
    const r=runLivingPersona(personaId,mode,seed*424243+personaId.length*7919);
    modeScores[mode].push(r.score);if(!best||r.score>best.score)best={mode,score:r.score};
  }
  modeWins[best.mode]++;
}
const modeAvg=Object.fromEntries(Object.entries(modeScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const modeOptimum=Math.max(...Object.values(modeAvg));
const modesWithin130=Object.entries(modeAvg).filter(([,v])=>v>=modeOptimum/1.3).map(([k])=>k);
console.log("Postawy P5 per seed×persona:",JSON.stringify(modeWins),"/",P5_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(modeAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Postawy w 130% optimum: ${modesWithin130.join(", ")} (${modesWithin130.length}/4)`);
let livingOn=0,livingOff=0,livingDecOn=0,livingDecOff=0;
for(let seed=1;seed<=P5_SEEDS;seed++){
  const on=runLivingPersona("economic","adaptive",seed*1234567,105,true);
  const off=runLivingPersona("economic","adaptive",seed*1234567,105,false);
  livingOn+=on.score;livingOff+=off.coinsPerBall;livingDecOn+=on.decisions;livingDecOff+=off.decisions;
}
livingOn/=P5_SEEDS;livingOff/=P5_SEEDS;livingDecOn/=P5_SEEDS;livingDecOff/=P5_SEEDS;
console.log(`Ablacja żywego stołu: wynik ${livingOn.toFixed(1)} vs bez ${livingOff.toFixed(1)}, decyzje/35 ${C.decisionRate(livingDecOn,105).toFixed(1)} vs ${C.decisionRate(livingDecOff,105).toFixed(1)}`);
const maxModeShare=Math.max(...Object.values(modeWins))/(P5_SEEDS*5);
assert.ok(modesWithin130.length>=3,"co najmniej 3 postawy/strategie P5 w 130% optimum");
assert.ok(maxModeShare<=0.6,"jedna postawa P5 nie dominuje ponad 60% buildów");
assert.ok(Object.values(p5Best).every(r=>r.requestsDone>1&&r.causeRate>0.9&&r.decisions>5),"każda persona spełnia prośby i widzi przyczyny P5");
assert.ok(livingDecOn>livingDecOff+2,"ablacja żywego stołu zmienia decyzje");
console.log("PERSONY P5 OK — werdykt wstępny: KEEP warunkowy żywego stołu lite (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p5

if (want("p6")) {
// ---------- Persony P6: ewolucja lite ----------
console.log("\nPersony P6 ewolucja (16 seedów × 105 ręcznych kulek, strategie hodowli):");
const P6_STRATEGIES={
  center:{label:"hodowla środka",prefer:["center","field"],aim:[175,245],heat:50},
  edge:{label:"hodowla krawędzi",prefer:["edge","route"],aim:[55,365],heat:50,side:true},
  heat:{label:"drapieżnik ciepła",prefer:["heat","center"],aim:[150,270],heat:70},
  cool:{label:"chłodna krew",prefer:["cool","field"],aim:[150,270],heat:25},
  route:{label:"tkacz tras/pola",prefer:["route","field"],aim:[65,355],heat:50,side:true},
  adaptive:{label:"różnorodność",prefer:null,aim:[90,330],heat:50}
};
function runEvolutionPersona(personaId,strategyId,seed,balls=105,evolutionEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],strat=P6_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=30;s.mutationOffers=[];s.prestiges=3;s.sparks=320;
  s.stage=5;s.highestStage=5;s.coins=5000;s.parts=20;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};s.heat=strat.heat;
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=25;
  s.layers.liveTable.requestsDone=3;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,strategyId==="route"?"zigzag":p4.preset).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  let decisions=3,interventions=0,coins=0,choices=0;
  if(!evolutionEnabled)C.setLayerEnabled(s,"evolution",false);
  const board=C.createBoard(s),payouts=[];
  for(let i=0;i<balls;i++){
    const ev=s.layers.evolution;
    if(evolutionEnabled&&ev.pendingChoice){
      const trait=ev.pendingChoice.trait;
      const want=!strat.prefer||strat.prefer.includes(trait);
      let choice;
      if(!want)choice=`reject:${trait}`;
      else if(ev.biomass>=4&&(ev.traits[trait]?.level||0)>=1)choice=`stabilize:${trait}`;
      else if(strategyId==="heat"&&ev.biomass<2&&rand()<0.35)choice=`risk:${trait}`;
      else choice=`breed:${trait}`;
      const r=C.applyEvolutionChoice(s,choice);
      if(r.ok){decisions++;choices++;if(choice.startsWith("stabilize"))interventions++;}
    }
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    let aim=strat.side?(i%2?285+rand()*70:65+rand()*70):strat.aim[0]+rand()*(strat.aim[1]-strat.aim[0]);
    if(strategyId==="adaptive")aim=[80,210,340][i%3]+rand()*50-25;
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material:base.material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P6 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,contractId:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending){decisions++;result=C.cashOutRecursion(s);}
    coins+=result.coins||0;payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(90,s.heat+(strat.heat-s.heat)*0.12+(rand()*2-1)*4));
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.evolution.biomass));
  }
  const mean=coins/balls,variance=payouts.reduce((a,v)=>a+(v-mean)**2,0)/balls;
  const cfg=C.evolutionConfig(s);
  const score=mean+cfg.diversity*1.2+cfg.generation*0.35+cfg.biomass*0.2-cfg.failures*0.8+cfg.recoveries*0.8;
  return {persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,score,choices,
    generation:cfg.generation,diversity:cfg.diversity,biomass:cfg.biomass,failures:cfg.failures,
    recoveries:cfg.recoveries,stdDev:Math.sqrt(variance),
    traits:Object.fromEntries(cfg.traits.map(t=>[t.def.id,t.level]))};
}
const P6_SEEDS=16,p6Best={},strategyWins={},strategyScores={};
for(const id of Object.keys(P6_STRATEGIES)){strategyWins[id]=0;strategyScores[id]=[];}
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P6_SEEDS;seed++)runs.push(runEvolutionPersona(personaId,"adaptive",seed*104729+personaId.length*7919));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    generation:avg("generation"),diversity:avg("diversity"),failures:avg("failures"),
    recoveries:avg("recoveries"),stdDev:avg("stdDev"),score:avg("score")};
  p6Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} różnorodność monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje/35 ${C.decisionRate(r.decisions,105).toFixed(1)} (/100 ${(r.decisions/105*100).toFixed(1)}), interwencje/35 ${C.decisionRate(r.interventions,105).toFixed(1)}, generacje ${r.generation.toFixed(1)}, cechy ${r.diversity.toFixed(1)}/6, porażki ${r.failures.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P6_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P6_STRATEGIES)){
    const r=runEvolutionPersona(personaId,strategyId,seed*424243+personaId.length*7919);
    strategyScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  strategyWins[best.strategy]++;
}
const strategyAvg=Object.fromEntries(Object.entries(strategyScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const strategyOptimum=Math.max(...Object.values(strategyAvg));
const strategiesWithin130=Object.entries(strategyAvg).filter(([,v])=>v>=strategyOptimum/1.3).map(([k])=>k);
console.log("Strategie P6 per seed×persona:",JSON.stringify(strategyWins),"/",P6_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(strategyAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${strategiesWithin130.join(", ")} (${strategiesWithin130.length}/6)`);
let evoOn=0,evoOff=0,evoDecOn=0,evoDecOff=0;
for(let seed=1;seed<=P6_SEEDS;seed++){
  const on=runEvolutionPersona("economic","adaptive",seed*1234567,105,true);
  const off=runEvolutionPersona("economic","adaptive",seed*1234567,105,false);
  evoOn+=on.score;evoOff+=off.coinsPerBall;evoDecOn+=on.decisions;evoDecOff+=off.decisions;
}
evoOn/=P6_SEEDS;evoOff/=P6_SEEDS;evoDecOn/=P6_SEEDS;evoDecOff/=P6_SEEDS;
console.log(`Ablacja ewolucji: wynik ${evoOn.toFixed(1)} vs bez ${evoOff.toFixed(1)}, decyzje/35 ${C.decisionRate(evoDecOn,105).toFixed(1)} vs ${C.decisionRate(evoDecOff,105).toFixed(1)}`);
const maxStrategyShare=Math.max(...Object.values(strategyWins))/(P6_SEEDS*5);
assert.ok(strategiesWithin130.length>=4,"co najmniej 4 strategie P6 w 130% optimum");
assert.ok(maxStrategyShare<=0.6,"jedna strategia P6 nie dominuje ponad 60% buildów");
assert.ok(Object.values(p6Best).every(r=>r.generation>2&&r.diversity>1&&r.decisions>5),"każda persona hoduje cechy i decyduje P6");
assert.ok(evoDecOn>evoDecOff+2,"ablacja ewolucji zmienia decyzje");
console.log("PERSONY P6 OK — werdykt wstępny: KEEP warunkowy ewolucji lite (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p6

if (want("p7")) {
// ---------- Persony P7: klauzule kontraktów ----------
console.log("\nPersony P7 klauzule (16 seedów × 105 ręcznych kulek, strategie negocjacji):");
const P7_STRATEGIES={
  refuse:{label:"odmowa/bazowy"},
  safe:{label:"bezpieczna 1"},
  greedy:{label:"zachłanna 3"},
  adaptive:{label:"adaptacyjna ≤2"},
  specialist:{label:"specjalistka tras"}
};
function runClausePersona(personaId,strategyId,seed,balls=105,clausesEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=30;s.mutationOffers=[];s.prestiges=3;s.sparks=420;
  s.stage=5;s.highestStage=5;s.coins=5000;s.parts=20;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};s.heat=50;
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=25;
  s.layers.liveTable.requestsDone=3;s.layers.evolution.generation=3;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,"zigzag").ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  if(!clausesEnabled)C.setLayerEnabled(s,"contractClauses",false);
  const board=C.createBoard(s),payouts=[];
  let decisions=3,interventions=0,aimChanges=0,contracts=0;
  const coinsStart=s.coins,partsStart=s.parts;
  for(let i=0;i<balls;i++){
    if(!s.activeContract){
      if(s.mutationOffers.length)s.mutationOffers=[];
      if(!s.offers.length)C.refreshOffers(s);
      const offer=s.offers.find(o=>!o.boss)||s.offers[0];
      if(offer&&C.startContract(s,offer.id).ok){decisions++;contracts++;
        if(clausesEnabled){
          const cfg=C.contractClausesConfig(s);
          const offered=cfg.offered.slice().sort((a,b)=>b.forecast-a.forecast);
          let accepted=0;
          for(const o of offered){
            const want=strategyId==="greedy" ? accepted<3
              : strategyId==="safe" ? accepted<1&&o.forecast>=70
              : strategyId==="adaptive" ? accepted<2&&o.forecast>=55
              : strategyId==="specialist" ? accepted<2&&o.forecast>=45&&
                  ["route_flow","field_borders","heat_band","light_series"].includes(o.id)
              : false;
            if(want){if(C.applyContractClause(s,o.id).ok){decisions++;accepted++;}}
          }
          if(accepted===0){if(C.applyContractClause(s,"refuse-all").ok)decisions++;}
          // Odmowa pojedynczych ofert nie jest spamowana jako decyzje:
          // negocjacja kontraktu to jeden wybór strategii na kontrakt.
        }
      }
    }
    const active=clausesEnabled?s.layers.contractClauses.active.map(e=>e.id):[];
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    let material=base.material,heatTarget=50;
    if(active.includes("edge_duty")&&!s.layers.contractClauses.active.find(e=>e.id==="edge_duty").progress){aim=i%2?330+rand()*35:55+rand()*35;aimChanges++;}
    else if(active.includes("center_rival")){aim=i%2?285+rand()*70:65+rand()*70;aimChanges++;}
    else if(active.includes("slot_diversity")){aim=[60,140,210,280,350][i%5]+rand()*30-15;aimChanges++;}
    if(active.includes("light_series")){material="light";aimChanges++;}
    else if(active.includes("no_heavy")&&material==="heavy"){material="standard";aimChanges++;}
    else if(active.includes("no_copper")&&material==="copper"){material="standard";aimChanges++;}
    if(active.includes("heat_band"))heatTarget=55;
    if(active.includes("cool_head"))heatTarget=30;
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P7 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,
      contractId:s.activeContract?s.activeContract.id:(resultContractId(s)),
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending){decisions++;result=C.cashOutRecursion(s);}
    payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(90,s.heat+(heatTarget-s.heat)*0.15+(rand()*2-1)*4));
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.contractClauses.precedent));
  }
  function resultContractId(){return null;}
  const netCoins=(s.coins-coinsStart)+(s.parts-partsStart)*5;
  const mean=netCoins/balls;
  const payoutMean=payouts.reduce((a,v)=>a+v,0)/balls;
  const variance=payouts.reduce((a,v)=>a+(v-payoutMean)**2,0)/balls;
  const cfg=C.contractClausesConfig(s);
  const score=mean+cfg.precedent*0.12-cfg.brokenTotal*0.35+cfg.recoveries*0.3;
  return {persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,score,
    contracts,aimChanges,precedent:cfg.precedent,fulfilled:cfg.fulfilled,broken:cfg.brokenTotal,
    refused:cfg.refused,accepted:cfg.accepted,recoveries:cfg.recoveries,stdDev:Math.sqrt(variance)};
}
const P7_SEEDS=16,p7Best={},clauseWins={},clauseScores={};
for(const id of Object.keys(P7_STRATEGIES)){clauseWins[id]=0;clauseScores[id]=[];}
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P7_SEEDS;seed++)runs.push(runClausePersona(personaId,"adaptive",seed*104729+personaId.length*7919));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    fulfilled:avg("fulfilled"),broken:avg("broken"),refused:avg("refused"),recoveries:avg("recoveries"),
    aimChanges:avg("aimChanges"),stdDev:avg("stdDev"),score:avg("score")};
  p7Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} adaptacyjna monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje/35 ${C.decisionRate(r.decisions,105).toFixed(1)} (/100 ${(r.decisions/105*100).toFixed(1)}), interwencje/35 ${C.decisionRate(r.interventions,105).toFixed(1)}, spełnione ${r.fulfilled.toFixed(1)}, złamane ${r.broken.toFixed(1)}, odmowy ${r.refused.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, zmiany serii ${r.aimChanges.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P7_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P7_STRATEGIES)){
    const r=runClausePersona(personaId,strategyId,seed*424243+personaId.length*7919);
    clauseScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  clauseWins[best.strategy]++;
}
const clauseAvg=Object.fromEntries(Object.entries(clauseScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const clauseOptimum=Math.max(...Object.values(clauseAvg));
const clauseWithin130=Object.entries(clauseAvg).filter(([,v])=>v>=clauseOptimum/1.3).map(([k])=>k);
console.log("Strategie P7 per seed×persona:",JSON.stringify(clauseWins),"/",P7_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(clauseAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${clauseWithin130.join(", ")} (${clauseWithin130.length}/5); odmowa wygrywa ${clauseWins.refuse} seedów`);
let clauseOn=0,clauseOff=0,clauseDecOn=0,clauseDecOff=0;
for(let seed=1;seed<=P7_SEEDS;seed++){
  const on=runClausePersona("economic","adaptive",seed*1234567,105,true);
  const off=runClausePersona("economic","adaptive",seed*1234567,105,false);
  clauseOn+=on.score;clauseOff+=off.coinsPerBall;clauseDecOn+=on.decisions;clauseDecOff+=off.decisions;
}
clauseOn/=P7_SEEDS;clauseOff/=P7_SEEDS;clauseDecOn/=P7_SEEDS;clauseDecOff/=P7_SEEDS;
console.log(`Ablacja klauzul: wynik ${clauseOn.toFixed(1)} vs bez ${clauseOff.toFixed(1)}, decyzje/35 ${C.decisionRate(clauseDecOn,105).toFixed(1)} vs ${C.decisionRate(clauseDecOff,105).toFixed(1)}`);
const maxClauseShare=Math.max(...Object.values(clauseWins))/(P7_SEEDS*5);
assert.ok(clauseWithin130.length>=3,"co najmniej 3 strategie P7 w 130% optimum");
assert.ok(maxClauseShare<=0.6,"jedna strategia P7 nie dominuje ponad 60% buildów");
assert.ok(clauseWins.refuse>0,"odmowa/brak klauzuli wygrywa część seedów");
assert.ok(Object.values(p7Best).every(r=>r.decisions>5&&r.aimChanges>0),"każda persona negocjuje i zmienia serię pod klauzule");
assert.ok(clauseDecOn>clauseDecOff+2,"ablacja klauzul zmienia decyzje");
console.log("PERSONY P7 OK — werdykt wstępny: KEEP warunkowy klauzul kontraktów (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p7

if (want("p8")) {
// ---------- Persony P8: frakcje + reaktory statystyczne ----------
// Negocjacje klauzul liczymy osobno od decyzji w serii (review P7 Puszka):
// decyzje/35 poniżej to zobowiązanie + reaktor + akcje frakcji + aim pod popyt,
// negocjacje raportowane jako osobna liczba.
console.log("\nPersony P8 frakcje/reaktory (16 seedów × 105 ręcznych kulek, strategie zobowiązania):");
const P8_STRATEGIES={
  neutral:{label:"neutralność",faction:"neutral",risk:"balanced"},
  weavers:{label:"Tkacze Tras",faction:"weavers",risk:"balanced"},
  guardians:{label:"Strażnicy",faction:"guardians",risk:"safe"},
  negotiators:{label:"Negocjatorzy",faction:"negotiators",risk:"balanced"},
  archivists:{label:"Archiwiści",faction:"archivists",risk:"wild"},
  switcher:{label:"zmieniająca",faction:"weavers",risk:"balanced",switchAt:53,to:"archivists"}
};
function runFactionPersona(personaId,strategyId,seed,balls=105,factionsEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],strat=P8_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=40;s.mutationOffers=[];s.prestiges=5;s.sparks=700;
  s.stage=5;s.highestStage=5;s.coins=8000;s.parts=30;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};s.heat=50;
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=120;
  s.layers.liveTable.requestsDone=3;s.layers.evolution.generation=6;s.layers.evolution.biomass=30;
  s.layers.contractClauses.precedent=40;s.layers.contractClauses.fulfilled=8;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,"zigzag").ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  if(!factionsEnabled)C.setLayerEnabled(s,"factions",false);
  let decisions=3,interventions=0,negotiations=0,aimChanges=0,contracts=0;
  if(factionsEnabled){
    if(strat.faction!=="neutral"&&C.applyFaction(s,strat.faction).ok)decisions++;
    if(C.applyStatisticalReactor(s,{size:100,risk:strat.risk}).ok)decisions++;
  }
  const board=C.createBoard(s),payouts=[];
  const coinsStart=s.coins,partsStart=s.parts,sparksStart=s.sparks;
  for(let i=0;i<balls;i++){
    if(factionsEnabled&&strat.switchAt&&i===strat.switchAt){
      if(C.applyFaction(s,strat.to).ok)decisions++;
      if(!s.layers.factions.reactor&&C.applyStatisticalReactor(s,{size:100,risk:"wild"}).ok)decisions++;
    }
    if(factionsEnabled&&!s.layers.factions.reactor&&i>40&&s.layers.contractClauses.precedent>=6&&s.layers.evolution.biomass>=4){
      if(C.applyStatisticalReactor(s,{size:100,risk:strat.risk}).ok)decisions++;
    }
    if(factionsEnabled&&s.layers.factions.faction!=="neutral"&&
       (s.layers.factions.standing[s.layers.factions.faction]||0)>=6){
      const r=C.applyFaction(s,"action");if(r.ok){decisions++;interventions++;}
    }
    if(!s.activeContract){
      if(s.mutationOffers.length)s.mutationOffers=[];
      if(!s.offers.length)C.refreshOffers(s);
      const offer=s.offers.find(o=>!o.boss)||s.offers[0];
      if(offer&&C.startContract(s,offer.id).ok){contracts++;
        const cfg=C.contractClausesConfig(s);
        const offered=cfg.offered.slice().sort((a,b)=>b.forecast-a.forecast);
        let accepted=0;
        for(const o of offered)if(accepted<2&&o.forecast>=55&&C.applyContractClause(s,o.id).ok)accepted++;
        if(accepted===0)C.applyContractClause(s,"refuse-all");
        negotiations++;
      }
    }
    const faction=factionsEnabled?s.layers.factions.faction:"neutral";
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    let material=base.material,heatTarget=50;
    if(faction==="weavers"){aim=i%2?320+rand()*40:50+rand()*40;aimChanges++;}
    else if(faction==="guardians"){heatTarget=30;aim=150+rand()*120;aimChanges++;}
    else if(faction==="archivists"){aim=170+rand()*80;aimChanges++;}
    const active=s.layers.contractClauses.active.map(e=>e.id);
    if(active.includes("light_series"))material="light";
    else if(active.includes("no_heavy")&&material==="heavy")material="standard";
    if(active.includes("heat_band"))heatTarget=55;
    if(active.includes("cool_head"))heatTarget=30;
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P8 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,
      contractId:s.activeContract?s.activeContract.id:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending)result=C.cashOutRecursion(s);
    payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(90,s.heat+(heatTarget-s.heat)*0.15+(rand()*2-1)*4));
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.sparks));
  }
  const netCoins=(s.coins-coinsStart)+(s.parts-partsStart)*5;
  const mean=netCoins/balls;
  const payoutMean=payouts.reduce((a,v)=>a+v,0)/balls;
  const variance=payouts.reduce((a,v)=>a+(v-payoutMean)**2,0)/balls;
  const fa=s.layers.factions;
  const standingTotal=Object.values(fa.standing).reduce((a,v)=>a+Math.max(0,v),0);
  const score=mean+(s.sparks-sparksStart)*0.001+standingTotal*0.08-fa.failures*0.4+fa.recoveries*0.3
    -fa.precedentSpent*0.05-fa.biomassSpent*0.05;
  return{persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,negotiations,score,
    contracts,aimChanges,standing:standingTotal,failures:fa.failures,recoveries:fa.recoveries,
    cyclesDone:fa.cyclesDone,sparksFromReactor:fa.sparksFromReactor,precedentSpent:fa.precedentSpent,
    biomassSpent:fa.biomassSpent,switches:fa.switches,stdDev:Math.sqrt(variance)};
}
const P8_SEEDS=16,p8Best={},factionWins={},factionScores={};
for(const id of Object.keys(P8_STRATEGIES)){factionWins[id]=0;factionScores[id]=[];}
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P8_SEEDS;seed++)runs.push(runFactionPersona(personaId,"neutral",seed*104729+personaId.length*7919));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    negotiations:avg("negotiations"),standing:avg("standing"),failures:avg("failures"),recoveries:avg("recoveries"),
    cyclesDone:avg("cyclesDone"),sparksFromReactor:avg("sparksFromReactor"),stdDev:avg("stdDev"),score:avg("score")};
  p8Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} neutralnie monet/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje w serii/35 ${C.decisionRate(r.decisions,105).toFixed(1)} (/100 ${(r.decisions/105*100).toFixed(1)}), negocjacje osobno ${r.negotiations.toFixed(1)}, interwencje/35 ${C.decisionRate(r.interventions,105).toFixed(1)}, cykle reaktora ${r.cyclesDone.toFixed(0)}, Iskry z reaktora ${r.sparksFromReactor.toFixed(0)}, porażki ${r.failures.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P8_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P8_STRATEGIES)){
    const r=runFactionPersona(personaId,strategyId,seed*424243+personaId.length*7919);
    factionScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  factionWins[best.strategy]++;
}
const factionAvg=Object.fromEntries(Object.entries(factionScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const factionOptimum=Math.max(...Object.values(factionAvg));
const factionWithin130=Object.entries(factionAvg).filter(([,v])=>v>=factionOptimum/1.3).map(([k])=>k);
console.log("Strategie P8 per seed×persona:",JSON.stringify(factionWins),"/",P8_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(factionAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${factionWithin130.join(", ")} (${factionWithin130.length}/6); neutralność wygrywa ${factionWins.neutral} seedów`);
let factionOn=0,factionOff=0,factionDecOn=0,factionDecOff=0;
for(let seed=1;seed<=P8_SEEDS;seed++){
  const on=runFactionPersona("economic","weavers",seed*1234567,105,true);
  const off=runFactionPersona("economic","weavers",seed*1234567,105,false);
  factionOn+=on.score;factionOff+=off.coinsPerBall;factionDecOn+=on.decisions;factionDecOff+=off.decisions;
}
factionOn/=P8_SEEDS;factionOff/=P8_SEEDS;factionDecOn/=P8_SEEDS;factionDecOff/=P8_SEEDS;
console.log(`Ablacja frakcji/reaktorów: wynik ${factionOn.toFixed(1)} vs bez ${factionOff.toFixed(1)}, decyzje w serii/35 ${C.decisionRate(factionDecOn,105).toFixed(1)} vs ${C.decisionRate(factionDecOff,105).toFixed(1)}`);
const maxFactionShare=Math.max(...Object.values(factionWins))/(P8_SEEDS*5);
assert.ok(factionWithin130.length>=4,"co najmniej 4 strategie P8 w 130% optimum");
assert.ok(maxFactionShare<=0.6,"jedna strategia P8 nie dominuje ponad 60% buildów");
assert.ok(factionWins.neutral>0,"neutralność/brak frakcji wygrywa część seedów");
assert.ok(Object.values(p8Best).every(r=>r.cyclesDone>=100&&r.decisions>3),"każda persona rozwiązuje reaktor aktywną serią");
assert.ok(factionDecOn>factionDecOff+1,"ablacja frakcji zmienia decyzje");
console.log("PERSONY P8 OK — werdykt wstępny: KEEP warunkowy frakcji i reaktorów (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p8

if (want("p9")) {
// ---------- Persony P9: fabryka stołów lite ----------
// Kontekst seeda zmienia blueprint (preset topologii), ciepło i frakcję,
// więc profil linii wygrywa tylko, gdy pasuje do stołu gracza. Odmowa
// oszczędza części/Precedensy/biomasę i ma wygrywać część seedów.
console.log("\nPersony P9 fabryka (16 seedów × 105 ręcznych kulek, strategie linii):");
const P9_STRATEGIES={
  refuse:{label:"odmowa/ręczna",profile:null},
  careful:{label:"Ostrożna",profile:"careful"},
  balanced:{label:"Zrównoważona",profile:"balanced"},
  fast:{label:"Szybka",profile:"fast"},
  route:{label:"Tkacka",profile:"route"},
  cool:{label:"Chłodna",profile:"cool"},
  adaptive:{label:"adaptacyjna",profile:"adaptive"}
};
function runFactoryPersona(personaId,strategyId,seed,balls=105,factoryEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],strat=P9_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=40;s.mutationOffers=[];s.prestiges=6;s.sparks=1000;
  s.stage=5;s.highestStage=5;s.coins=8000;s.parts=60;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const presets=["funnel","edges","zigzag"],heats=[30,55,88],factions=["neutral","weavers","guardians"];
  const ctx=Math.abs(seed)%9;
  s.heat=heats[ctx%3];
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=120;
  s.layers.liveTable.requestsDone=3;s.layers.liveTable.satiety=ctx%3===0?75:45;
  s.layers.evolution.generation=6;s.layers.evolution.biomass=40;
  s.layers.contractClauses.precedent=50;s.layers.contractClauses.fulfilled=8;
  s.layers.factions.cyclesDone=150;s.layers.factions.packsDone=3;s.layers.factions.faction=factions[Math.floor(ctx/3)%3];
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,presets[ctx%3]).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  if(!factoryEnabled)C.setLayerEnabled(s,"factory",false);
  let decisions=3,interventions=0,negotiations=0,aimChanges=0,contracts=0;
  const board=C.createBoard(s),payouts=[];
  const start={coins:s.coins,parts:s.parts,sparks:s.sparks,precedent:s.layers.contractClauses.precedent,biomass:s.layers.evolution.biomass,bailout:bailoutCoins};
  const chooseProfile=()=>{
    if(strat.profile!=="adaptive")return strat.profile;
    let best=null;
    for(const id of C.FACTORY_PROFILE_IDS){
      const v=C.previewFactory(s,{size:50,profile:id});if(!v.ok||!v.canAfford)continue;
      const net=v.forecast.shipCoins+v.forecast.brandGain*18
        -v.cost.coins-v.cost.sparks-v.cost.parts*5-v.cost.precedent*8-v.cost.biomass*8;
      if(!best||net>best.net)best={id,net};
    }
    return best&&best.net>0?best.id:null;
  };
  for(let i=0;i<balls;i++){
    if(factoryEnabled){
      const fc=s.layers.factory;
      if(fc.batch&&fc.batch.phase==="decision"){
        const b=fc.batch;
        let action="ship";
        if(b.defect&&!b.reworked&&b.quality>=42&&s.parts>=4&&s.layers.evolution.biomass>=2)action="rework";
        else if(b.defect)action=strategyId==="fast"&&b.quality>=48?"ship":"scrap";
        else if(b.quality<58)action="scrap";
        const r=C.applyFactoryChoice(s,action);
        if(r.ok){decisions++;if(action==="rework")interventions++;}
      }
      if(!s.layers.factory.batch&&i<balls-12){
        const profile=chooseProfile();
        if(!profile){if(i%35===0&&C.applyFactoryChoice(s,"refuse").ok)decisions++;}
        else if(s.parts>=14&&s.layers.contractClauses.precedent>=8&&s.layers.evolution.biomass>=6){
          const r=C.applyFactoryChoice(s,"batch:50:"+profile);
          if(r.ok)decisions++;
        }
      }
    }
    if(!s.activeContract){
      if(s.mutationOffers.length)s.mutationOffers=[];
      if(!s.offers.length)C.refreshOffers(s);
      const offer=s.offers.find(o=>!o.boss)||s.offers[0];
      if(offer&&C.startContract(s,offer.id).ok){contracts++;
        const cfg=C.contractClausesConfig(s);
        const offered=cfg.offered.slice().sort((a,b)=>b.forecast-a.forecast);
        let accepted=0;
        for(const o of offered)if(accepted<2&&o.forecast>=55&&C.applyContractClause(s,o.id).ok)accepted++;
        if(accepted===0)C.applyContractClause(s,"refuse-all");
        negotiations++;
      }
    }
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    let material=base.material,heatTarget=heats[ctx%3];
    const batch=s.layers.factory.batch;
    if(factoryEnabled&&batch&&batch.phase==="testing"){
      aimChanges++;
      if(batch.profile==="route"){aim=i%2?320+rand()*40:50+rand()*40;material="copper";}
      else if(batch.profile==="cool"){heatTarget=28;aim=150+rand()*120;material="heavy";}
      else if(batch.profile==="careful"){aim=180+rand()*60;material="heavy";}
      else if(batch.profile==="fast"){aim=70+rand()*280;material="light";}
    }
    const active=s.layers.contractClauses.active.map(e=>e.id);
    if(active.includes("light_series"))material="light";
    else if(active.includes("no_heavy")&&material==="heavy")material="standard";
    if(active.includes("heat_band"))heatTarget=55;
    if(active.includes("cool_head"))heatTarget=30;
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P9 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,
      contractId:s.activeContract?s.activeContract.id:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending)result=C.cashOutRecursion(s);
    payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.15+(rand()*2-1)*4));
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.factory.brand));
  }
  // Dokończ partię w fazie decyzji, żeby wynik nie zależał od ucięcia horyzontu.
  if(factoryEnabled&&s.layers.factory.batch&&s.layers.factory.batch.phase==="decision"){
    const b=s.layers.factory.batch;
    C.applyFactoryChoice(s,b.defect?"scrap":"ship");decisions++;
  }
  const fc=s.layers.factory;
  const net=(s.coins-start.coins-(bailoutCoins-start.bailout))+(s.parts-start.parts)*5+(s.sparks-start.sparks)
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.evolution.biomass-start.biomass)*8;
  const mean=net/balls;
  const payoutMean=payouts.reduce((a,v)=>a+v,0)/balls;
  const variance=payouts.reduce((a,v)=>a+(v-payoutMean)**2,0)/balls;
  const standingTotal=Object.values(s.layers.factions.standing).reduce((a,v)=>a+Math.max(0,v),0);
  const score=mean+fc.brand*0.18+standingTotal*0.08-fc.failures*0.5+fc.recoveries*0.3;
  return{persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,negotiations,score,
    contracts,aimChanges,brand:fc.brand,failures:fc.failures,recoveries:fc.recoveries,
    batchesDone:fc.batchesDone,shipped:fc.shipped,scrapped:fc.scrapped,reworked:fc.reworked,
    refused:fc.refused,tablesShipped:fc.tablesShipped,coinsFromFactory:fc.coinsFromFactory,
    partsSpent:fc.partsSpent,precedentSpent:fc.precedentSpent,biomassSpent:fc.biomassSpent,
    standing:standingTotal,stdDev:Math.sqrt(variance)};
}
// P9: 672 niezależne runy (16×5 adaptacyjnych + 16×5×7 strategii + 32
// ablacji) idą równolegle w workerach (deterministyczne seedy, agregacja
// w oryginalnej kolejności); szeregowo fizyka 105 kulek×672 przekraczała
// timeout 280 s. PLINKO_P9_SERIAL=1 wymusza tryb szeregowy.
const P9_SEEDS=16,p9Best={},factoryWins={},factoryScores={};
for(const id of Object.keys(P9_STRATEGIES)){factoryWins[id]=0;factoryScores[id]=[];}
const _p9Tasks=[];
for(const personaId of Object.keys(PERSONAS))for(let seed=1;seed<=P9_SEEDS;seed++)
  _p9Tasks.push({kind:"adaptive",personaId,strategyId:"adaptive",seed:seed*104729+personaId.length*7919});
for(let seed=1;seed<=P9_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS))for(const strategyId of Object.keys(P9_STRATEGIES))
  _p9Tasks.push({kind:"strategy",personaId,strategyId,seed:seed*424243+personaId.length*7919});
for(let seed=1;seed<=P9_SEEDS;seed++){
  _p9Tasks.push({kind:"ablOn",personaId:"economic",strategyId:"adaptive",seed:seed*1234567,enabled:true});
  _p9Tasks.push({kind:"ablOff",personaId:"economic",strategyId:"adaptive",seed:seed*1234567,enabled:false});
}
const _runP9Task=(t)=>runFactoryPersona(t.personaId,t.strategyId,t.seed,105,t.enabled!==false);
let _p9Results;
if(process.env.PLINKO_P9_WORKER==="1"){
  const {readFileSync}=await import("node:fs");
  const tasks=JSON.parse(readFileSync(0,"utf8"));
  const results=tasks.map(t=>({i:t.i,r:_runP9Task(t)}));
  process.stdout.write("P9RESULT:"+JSON.stringify({results,bailoutCount,bailoutCoins})+"\n",()=>process.exit(0));
}
console.log(`P9 bailouty przed strategiami: ${bailoutCount} dopłat, ${bailoutCoins} monet`);const _p9t=Date.now();
if(process.env.PLINKO_P9_SERIAL==="1"){
  _p9Results=_p9Tasks.map((t,i)=>({i,r:_runP9Task(t)}));
}else{
  const {spawn}=await import("node:child_process");
  const {fileURLToPath}=await import("node:url");
  const {cpus}=await import("node:os");
  const workers=Math.max(1,Math.min(Number(process.env.PLINKO_P9_WORKERS)||4,4,_p9Tasks.length));
  const chunks=Array.from({length:workers},()=>[]);
  _p9Tasks.forEach((t,i)=>chunks[i%workers].push({i,...t}));
  const parts=await Promise.all(chunks.map(chunk=>new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),"p9"],
      {env:{...process.env,PLINKO_P9_WORKER:"1"},stdio:["pipe","pipe","inherit"]});
    let out="";
    child.stdout.on("data",d=>out+=d);
    child.on("error",reject);
    child.on("close",code=>{
      const line=out.split("\n").find(l=>l.startsWith("P9RESULT:"));
      if(code!==0||!line)return reject(new Error(`P9 worker exit ${code}`));
      resolve(JSON.parse(line.slice(9)));
    });
    child.stdin.end(JSON.stringify(chunk));
  })));
  _p9Results=[];
  for(const part of parts){bailoutCount+=part.bailoutCount;bailoutCoins+=part.bailoutCoins;_p9Results.push(...part.results);}
  _p9Results.sort((a,b)=>a.i-b.i);
}
let _p9Idx=0;const _nextP9=()=>_p9Results[_p9Idx++].r;
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P9_SEEDS;seed++)runs.push(_nextP9());
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    negotiations:avg("negotiations"),brand:avg("brand"),failures:avg("failures"),recoveries:avg("recoveries"),
    batchesDone:avg("batchesDone"),shipped:avg("shipped"),scrapped:avg("scrapped"),reworked:avg("reworked"),
    tablesShipped:avg("tablesShipped"),coinsFromFactory:avg("coinsFromFactory"),stdDev:avg("stdDev"),score:avg("score")};
  p9Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} adaptacyjnie netto/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje w serii/35 ${C.decisionRate(r.decisions,105).toFixed(1)} (/100 ${(r.decisions/105*100).toFixed(1)}), negocjacje osobno ${r.negotiations.toFixed(1)}, interwencje/35 ${C.decisionRate(r.interventions,105).toFixed(1)}, partie ${r.batchesDone.toFixed(1)} (wysyłki ${r.shipped.toFixed(1)}, złom ${r.scrapped.toFixed(1)}, przeróbki ${r.reworked.toFixed(1)}), Marka ${r.brand.toFixed(1)}, porażki ${r.failures.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P9_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P9_STRATEGIES)){
    const r=_nextP9();
    factoryScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  factoryWins[best.strategy]++;
}
const factoryAvg=Object.fromEntries(Object.entries(factoryScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const factoryOptimum=Math.max(...Object.values(factoryAvg));
const factoryWithin130=Object.entries(factoryAvg).filter(([,v])=>v>=(factoryOptimum>=0?factoryOptimum/1.3:factoryOptimum*1.3)).map(([k])=>k);
console.log("Strategie P9 per seed×persona:",JSON.stringify(factoryWins),"/",P9_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(factoryAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${factoryWithin130.join(", ")} (${factoryWithin130.length}/7); odmowa wygrywa ${factoryWins.refuse} seedów`);
let factoryOn=0,factoryOff=0,factoryDecOn=0,factoryDecOff=0;
for(let seed=1;seed<=P9_SEEDS;seed++){
  const on=_nextP9(),off=_nextP9();
  factoryOn+=on.score;factoryOff+=off.score;factoryDecOn+=on.decisions;factoryDecOff+=off.decisions;
}
factoryOn/=P9_SEEDS;factoryOff/=P9_SEEDS;factoryDecOn/=P9_SEEDS;factoryDecOff/=P9_SEEDS;
console.log(`Ablacja fabryki: wynik ${factoryOn.toFixed(1)} vs bez ${factoryOff.toFixed(1)}, decyzje w serii/35 ${C.decisionRate(factoryDecOn,105).toFixed(1)} vs ${C.decisionRate(factoryDecOff,105).toFixed(1)}`);
const maxFactoryShare=Math.max(...Object.values(factoryWins))/(P9_SEEDS*5);
assert.ok(factoryWithin130.length>=4,"co najmniej 4 strategie P9 w 130% optimum");
assert.ok(maxFactoryShare<=0.6,"jedna strategia P9 nie dominuje ponad 60% buildów");
assert.ok(factoryWins.refuse>0,"odmowa/brak fabryki wygrywa część seedów");
assert.ok(Object.values(p9Best).every(r=>r.batchesDone>=3&&r.decisions>5),"każda persona testuje partie aktywną serią");
assert.ok(factoryDecOn>factoryDecOff+1,"ablacja fabryki zmienia decyzje");
console.log(`P9 czas sekcji ${((Date.now()-_p9t)/1000).toFixed(1)}s, bailouty łącznie ${bailoutCount}/${bailoutCoins} monet (dopłaty nie są dochodem strategii)`);console.log("PERSONY P9 OK — werdykt wstępny: KEEP warunkowy fabryki stołów lite (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p9

if (want("p10")) {
// ---------- Persony P10: sny + Kompilator polityk ----------
// Offline daje tylko hipotezy; test i reguły działają wyłącznie na
// ręcznych kulkach. Odmowa oszczędza części/Precedensy i wygrywa seedy,
// w których prognoza reguły jest słaba.
console.log("\nPersony P10 sny+Kompilator (12 seedów × 70 ręcznych kulek, strategie hipotez/reguł):");
const P10_STRATEGIES={
  refuse:{label:"odmowa/ręczna",dream:null,rule:null},
  cool:{label:"Sen chłodu+Strażnik",dream:"cool",rule:"cool_guard"},
  edge:{label:"Sen krawędzi+Strażnik",dream:"edge",rule:"edge_guard"},
  route:{label:"Sen tras+Pamięć",dream:"route",rule:"route_memory"},
  chain:{label:"Sen pola+Ratownik",dream:"field",rule:"chain_saver"},
  factory:{label:"Sen różnorodności+QC",dream:"diversity",rule:"factory_qc"},
  adaptive:{label:"adaptacyjna",dream:"adaptive",rule:"adaptive"}
};
function runDreamPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],strat=P10_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractSeed=1000+(Math.abs(seed)%90000);s.contractsDone=48;s.mutationOffers=[];s.prestiges=7;s.sparks=1500;
  s.stage=5;s.highestStage=5;s.coins=8000;s.parts=60;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const presets=["funnel","edges","zigzag"],heats=[30,55,88],factions=["neutral","weavers","guardians"];
  const ctx=Math.abs(seed)%9;
  s.heat=heats[ctx%3];
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=150;
  s.layers.liveTable.requestsDone=3;s.layers.liveTable.satiety=ctx%3===0?75:45;
  s.layers.evolution.generation=6;s.layers.evolution.biomass=40;
  s.layers.contractClauses.precedent=50;s.layers.contractClauses.fulfilled=8;
  s.layers.factions.cyclesDone=150;s.layers.factions.packsDone=3;s.layers.factions.faction=factions[Math.floor(ctx/3)%3];
  s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;s.layers.factory.brand=4;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,presets[ctx%3]).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  if(!layersEnabled){C.setLayerEnabled(s,"dreams",false);C.setLayerEnabled(s,"policyCompiler",false);}
  let decisions=3,interventions=0,negotiations=0,contracts=0;
  const board=C.createBoard(s),payouts=[];
  const start={coins:s.coins,parts:s.parts,sparks:s.sparks,precedent:s.layers.contractClauses.precedent,biomass:s.layers.evolution.biomass};
  const dreamStep=()=>{
    if(!layersEnabled)return;
    const d=s.layers.dreams;
    if(d.test&&d.test.phase==="decision"){
      const action=d.test.hits>=d.test.target?"confirm":(d.test.reinterpreted?"abandon":"reinterpret");
      if(C.applyDreamChoice(s,action).ok){decisions++;if(action!=="confirm")interventions++;}
      return;
    }
    if(d.test)return;
    if(!d.proposals.length){
      if(C.applyDreamHypothesis(s,8*3600))decisions++;
      if(!d.proposals.length)return;
    }
    if(!strat.dream){if(C.applyDreamChoice(s,"refuse").ok)decisions++;return;}
    let kind=strat.dream;
    if(kind==="adaptive")kind=d.proposals.slice().sort((a,b)=>b.forecast-a.forecast)[0].kind;
    const proposal=d.proposals.find(p=>p.kind===kind)||d.proposals[0];
    if(C.applyDreamChoice(s,"test:"+proposal.kind).ok)decisions++;
  };
  const ruleStep=()=>{
    if(!layersEnabled||!strat.rule)return;
    const pc=s.layers.policyCompiler;
    if(pc.rules.length>=pc.maxRules||pc.rules.length>=2)return;
    let rule=strat.rule;
    if(rule==="adaptive"){
      let best=null;
      for(const id of C.POLICY_RULE_IDS){
        if(pc.rules.some(r=>r.id===id))continue;
        const pv=C.previewPolicyRule(s,{id,charges:2});
        if(pv.ok&&pv.canAfford&&(!best||pv.forecast.chance>best.chance))best={id,chance:pv.forecast.chance};
      }
      if(!best||best.chance<10)return;
      rule=best.id;
    }
    if(pc.rules.some(r=>r.id===rule))return;
    if(C.applyPolicyRule(s,"add:"+rule+":2").ok)decisions++;
  };
  for(let i=0;i<balls;i++){
    if(i%35===0){dreamStep();ruleStep();}
    else if(s.layers.dreams.test&&s.layers.dreams.test.phase==="decision")dreamStep();
    if(!s.activeContract){
      if(s.mutationOffers.length)s.mutationOffers=[];
      if(!s.offers.length)C.refreshOffers(s);
      const offer=s.offers.find(o=>!o.boss)||s.offers[0];
      if(offer&&C.startContract(s,offer.id).ok){contracts++;
        const cfg=C.contractClausesConfig(s);
        const offered=cfg.offered.slice().sort((a,b)=>b.forecast-a.forecast);
        let accepted=0;
        for(const o of offered)if(accepted<2&&o.forecast>=55&&C.applyContractClause(s,o.id).ok)accepted++;
        if(accepted===0)C.applyContractClause(s,"refuse-all");
        negotiations++;
      }
    }
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    let material=base.material,heatTarget=heats[ctx%3];
    const test=s.layers.dreams.test;
    if(layersEnabled&&test&&test.phase==="testing"){
      if(test.kind==="edge")aim=i%2?380+rand()*30:10+rand()*30;
      else if(test.kind==="center")aim=190+rand()*40;
      else if(test.kind==="cool"){heatTarget=28;aim=150+rand()*120;material="heavy";}
      else if(test.kind==="route"){aim=i%2?320+rand()*40:50+rand()*40;material="copper";}
      else if(test.kind==="diversity")aim=30+(i%7)*60+rand()*20;
      else if(test.kind==="field")aim=170+rand()*80;
    }
    const active=s.layers.contractClauses.active.map(e=>e.id);
    if(active.includes("light_series"))material="light";
    else if(active.includes("no_heavy")&&material==="heavy")material="standard";
    if(active.includes("heat_band"))heatTarget=55;
    if(active.includes("cool_head"))heatTarget=30;
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P10 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,
      contractId:s.activeContract?s.activeContract.id:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending)result=C.cashOutRecursion(s);
    payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.15+(rand()*2-1)*4));
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.dreams.lucidity));
  }
  if(layersEnabled&&s.layers.dreams.test&&s.layers.dreams.test.phase==="decision")dreamStep();
  const d=s.layers.dreams,pc=s.layers.policyCompiler;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*5+(s.sparks-start.sparks)
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.evolution.biomass-start.biomass)*8;
  const mean=net/balls;
  const payoutMean=payouts.reduce((a,v)=>a+v,0)/balls;
  const variance=payouts.reduce((a,v)=>a+(v-payoutMean)**2,0)/balls;
  const insights=Object.keys(d.insights).length;
  const score=mean+insights*0.8+d.lucidity*0.15+pc.triggers*0.1-(d.failures+pc.failures)*0.4+(d.recoveries+pc.recoveries)*0.2;
  return{persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,negotiations,score,
    contracts,insights,lucidity:d.lucidity,confirmed:d.confirmed,refused:d.refused,
    triggers:pc.triggers,failures:d.failures+pc.failures,recoveries:d.recoveries+pc.recoveries,
    rulesAdded:pc.rulesAdded,stdDev:Math.sqrt(variance)};
}
const P10_SEEDS=12,p10Best={},dreamWins={},dreamScores={};
for(const id of Object.keys(P10_STRATEGIES)){dreamWins[id]=0;dreamScores[id]=[];}
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P10_SEEDS;seed++)runs.push(runDreamPersona(personaId,"adaptive",seed*104729+personaId.length*7919));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    negotiations:avg("negotiations"),insights:avg("insights"),lucidity:avg("lucidity"),confirmed:avg("confirmed"),
    triggers:avg("triggers"),failures:avg("failures"),recoveries:avg("recoveries"),stdDev:avg("stdDev"),score:avg("score")};
  p10Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} adaptacyjnie netto/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje w serii/35 ${C.decisionRate(r.decisions,70).toFixed(1)}, negocjacje osobno ${r.negotiations.toFixed(1)}, wglądy ${r.insights.toFixed(1)}, Świadomość ${r.lucidity.toFixed(1)}, potwierdzone sny ${r.confirmed.toFixed(1)}, wyzwalacze reguł ${r.triggers.toFixed(1)}, porażki ${r.failures.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P10_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P10_STRATEGIES)){
    const r=runDreamPersona(personaId,strategyId,seed*424243+personaId.length*7919);
    dreamScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  dreamWins[best.strategy]++;
}
const dreamAvg=Object.fromEntries(Object.entries(dreamScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const dreamOptimum=Math.max(...Object.values(dreamAvg));
const dreamWithin130=Object.entries(dreamAvg).filter(([,v])=>v>=dreamOptimum/1.3).map(([k])=>k);
console.log("Strategie P10 per seed×persona:",JSON.stringify(dreamWins),"/",P10_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(dreamAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${dreamWithin130.join(", ")} (${dreamWithin130.length}/7); odmowa wygrywa ${dreamWins.refuse} seedów`);
let dreamOn=0,dreamOff=0,dreamDecOn=0,dreamDecOff=0;
for(let seed=1;seed<=P10_SEEDS;seed++){
  const on=runDreamPersona("economic","adaptive",seed*1234567,70,true);
  const off=runDreamPersona("economic","adaptive",seed*1234567,70,false);
  dreamOn+=on.score;dreamOff+=off.score;dreamDecOn+=on.decisions;dreamDecOff+=off.decisions;
}
dreamOn/=P10_SEEDS;dreamOff/=P10_SEEDS;dreamDecOn/=P10_SEEDS;dreamDecOff/=P10_SEEDS;
console.log(`Ablacja snów/Kompilatora: wynik ${dreamOn.toFixed(1)} vs bez ${dreamOff.toFixed(1)}, decyzje w serii/35 ${C.decisionRate(dreamDecOn,70).toFixed(1)} vs ${C.decisionRate(dreamDecOff,70).toFixed(1)}`);
const maxDreamShare=Math.max(...Object.values(dreamWins))/(P10_SEEDS*5);
assert.ok(dreamWithin130.length>=4,"co najmniej 4 strategie P10 w 130% optimum");
assert.ok(maxDreamShare<=0.6,"jedna strategia P10 nie dominuje ponad 60% buildów");
assert.ok(dreamWins.refuse>0,"odmowa/brak snów i reguł wygrywa część seedów");
assert.ok(Object.values(p10Best).every(r=>r.confirmed>=1&&r.decisions>5),"każda persona potwierdza sen aktywną serią");
assert.ok(dreamDecOn>dreamDecOff+1,"ablacja snów/Kompilatora zmienia decyzje");
assert.ok(dreamOn>dreamOff,"ablacja P10: warstwa placi wynikiem, nie tylko decyzjami");
console.log("PERSONY P10 OK — werdykt wstępny: KEEP warunkowy snów i Kompilatora polityk (nie final product, feel do testu z Puszkiem)");
} // koniec sekcji p10

if (want("p11")) {
// ---------- Persony P11: konstytucja + czas lite ----------
// 16 seedów × 5 person = 80 kombinacji (review Puszka: nie 60).
// Prawdziwe API rdzenia, outcome z rozkładu persony; ablacja osobno
// wynik i decyzje.
console.log("\nPersony P11 konstytucja+czas (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const P11_STRATEGIES={
  refuse:{label:"odmowa/zwykły",article:null,mode:"normal"},
  cool:{label:"chłód+spowolnienie",article:"cool_head",mode:"slow"},
  route:{label:"trasy+zwykły",article:"open_routes",mode:"normal"},
  diversity:{label:"różnorodność+cofnięcie",article:"no_monoculture",mode:"rewind"},
  edge:{label:"krawędzie+przyspieszenie",article:"edge_rights",mode:"fast"},
  chain:{label:"łańcuch+cofnięcie",article:"chain_oath",mode:"rewind"},
  adaptive:{label:"adaptacyjna",article:"adaptive",mode:"adaptive"}
};
function runConstitutionPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=P11_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractSeed=1000+(Math.abs(seed)%90000);s.contractsDone=55;s.mutationOffers=[];s.prestiges=9;s.sparks=2500;
  s.stage=5;s.highestStage=5;s.coins=10000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=60;
  s.layers.dreams.confirmed=2;s.layers.dreams.lucidity=12;
  // Konteksty niedoboru: odmowa ma wygrywac, gdy artykul/czas zjada zasoby.
  if(ctx===0){s.parts=8;s.layers.contractClauses.precedent=2;s.layers.dreams.lucidity=0;s.layers.constitution.legitimacy=99;}
  s.layers.policyCompiler.activated=2;s.layers.factory.shipped=4;
  s.layers.topology.edges=ctx%3===0?["a","b","c"]:ctx%3===1?["a"]:[];
  if(!layersEnabled){C.setLayerEnabled(s,"constitution",false);C.setLayerEnabled(s,"time",false);}
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,lucidity:s.layers.dreams.lucidity,legitimacy:s.layers.constitution.legitimacy};
  const step=()=>{
    if(!layersEnabled)return;
    const cn=s.layers.constitution,tm=s.layers.time;
    if(!strat.article){if(C.applyConstitutionRule(s,"refuse").ok)decisions++;
      if(C.applyTimeChange(s,"refuse").ok)decisions++;return;}
    if(cn.rules.length===0){
      let article=strat.article;
      if(article==="adaptive"){
        article=C.CONSTITUTION_RULE_IDS.slice().sort((a,b)=>
          C.previewConstitutionRule(s,b).forecast-C.previewConstitutionRule(s,a).forecast)[0];
      }
      if(C.applyConstitutionRule(s,"add:"+article).ok)decisions++;
    }
    if(tm.mode==="normal"){
      let mode=strat.mode;
      if(mode==="adaptive")mode=s.heat>70?"slow":s.heat<40?"fast":"rewind";
      if(mode!=="normal"&&C.applyTimeChange(s,mode).ok)decisions++;
    }
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const article=s.layers.constitution.rules[0];
    if(layersEnabled&&article){
      if(article.id==="edge_rights"&&rand()<0.45)aimSlot=rand()<0.5?0:6;
      else if(article.id==="no_monoculture")aimSlot=i%7;
      else if(article.id==="open_routes"&&rand()<0.4)aimSlot=rand()<0.5?1:5;
    }
    const heatTarget=article&&article.id==="cool_head"?28:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.2+(rand()*2-1)*5));
    const edges=s.layers.topology.edges.length>=2&&rand()<0.55?["a","b"]:[];
    const beforeInterventions=s.layers.constitution.interventions+s.layers.time.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat),slotIndex:aimSlot,events:[],
      material:"standard",heatAtSettle:s.heat,automated:false,countsForContract:true,
      topologyEdges:edges,fieldCrossings:rand()<0.3?1:0});
    interventions+=s.layers.constitution.interventions+s.layers.time.interventions-beforeInterventions;
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.constitution.legitimacy));
  }
  const cn=s.layers.constitution,tm=s.layers.time;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*5
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.dreams.lucidity-start.lucidity)*4+(cn.legitimacy-start.legitimacy)*8;
  const score=net/balls+tm.rewinds*0.3-cn.broken*0.5+cn.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    fulfilled:cn.fulfilled,broken:cn.broken,recoveries:cn.recoveries,legitimacy:cn.legitimacy,
    rewinds:tm.rewinds,partsFromFast:tm.partsFromFast};
}
const P11_SEEDS=16,p11Wins={},p11Scores={};
for(const id of Object.keys(P11_STRATEGIES)){p11Wins[id]=0;p11Scores[id]=[];}
for(let seed=1;seed<=P11_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P11_STRATEGIES)){
    const r=runConstitutionPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    p11Scores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  p11Wins[best.strategy]++;
}
const p11Avg=Object.fromEntries(Object.entries(p11Scores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p11Optimum=Math.max(...Object.values(p11Avg));
const p11Within130=Object.entries(p11Avg).filter(([,v])=>v>=p11Optimum/1.3).map(([k])=>k);
console.log("Strategie P11 per seed×persona:",JSON.stringify(p11Wins),"/",P11_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(p11Avg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${p11Within130.join(", ")} (${p11Within130.length}/7); odmowa wygrywa ${p11Wins.refuse}/80`);
let p11On=0,p11Off=0,p11DecOn=0,p11DecOff=0;
for(let seed=1;seed<=P11_SEEDS;seed++){
  const on=runConstitutionPersona("economic","adaptive",seed*1234567,70,true);
  const off=runConstitutionPersona("economic","adaptive",seed*1234567,70,false);
  p11On+=on.score;p11Off+=off.score;p11DecOn+=on.decisions;p11DecOff+=off.decisions;
}
p11On/=P11_SEEDS;p11Off/=P11_SEEDS;p11DecOn/=P11_SEEDS;p11DecOff/=P11_SEEDS;
console.log(`Ablacja konstytucji/czasu: wynik ${p11On.toFixed(2)} vs bez ${p11Off.toFixed(2)}, decyzje/35 ${C.decisionRate(p11DecOn,70).toFixed(1)} vs ${C.decisionRate(p11DecOff,70).toFixed(1)}`);
assert.ok(p11Within130.length>=4,"co najmniej 4 strategie P11 w 130% optimum");
assert.ok(Math.max(...Object.values(p11Wins))/80<=0.6,"jedna strategia P11 nie dominuje ponad 60%");
assert.ok(p11Wins.refuse>0,"odmowa/brak konstytucji wygrywa część z 80 seedów");
assert.ok(p11DecOn>p11DecOff+1,"ablacja P11 zmienia decyzje");
assert.ok(p11On>p11Off,"ablacja P11: warstwa placi wynikiem");
assert.ok(p11Wins.refuse<=24,"odmowa P11 nie dominuje (<=30% z 80)");
console.log("PERSONY P11 OK — KEEP warunkowy konstytucji i czasu lite (nie final product)");
} // koniec sekcji p11


if (want("p12")) {
// ---------- Persony P12: kolaps + atlas ----------
// 16 seedów × 5 person = 80, prawdziwe API, 70 ręcznych kulek (2 serie).
console.log("\nPersony P12 kolaps+atlas (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const P12_STRATEGIES={
  refuse:{label:"odmowa/obecny świat",law:null},
  cool:{label:"kolaps chłodu+wpis",law:"cool_collapse"},
  route:{label:"kolaps tras+wpis",law:"route_collapse"},
  edge:{label:"kolaps krawędzi+wpis",law:"edge_collapse"},
  diversity:{label:"kolaps różnorodności+wpis",law:"diversity_collapse"},
  adaptive:{label:"adaptacyjna",law:"adaptive"}
};
function runCollapsePersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=P12_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=60;s.mutationOffers=[];s.prestiges=10;s.sparks=3000;
  s.stage=5;s.highestStage=5;s.coins=10000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=60;
  s.layers.dreams.confirmed=2;s.layers.dreams.lucidity=12;
  s.layers.constitution.fulfilled=1;s.layers.constitution.legitimacy=3;
  if(ctx===0){s.parts=8;s.layers.contractClauses.precedent=2;s.layers.constitution.legitimacy=99;}
  s.layers.topology.edges=ctx%3===0?["a","b","c"]:ctx%3===1?["a"]:[];
  if(!layersEnabled){C.setLayerEnabled(s,"collapse",false);C.setLayerEnabled(s,"atlas",false);}
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,legitimacy:s.layers.constitution.legitimacy};
  const step=()=>{
    if(!layersEnabled)return;
    const cl=s.layers.collapse,at=s.layers.atlas;
    if(!strat.law){if(C.applyCollapse(s,"refuse").ok)decisions++;
      if(C.applyAtlasEntry(s,"refuse").ok)decisions++;return;}
    if(at.entries.length&&!at.active&&cl.collapses>0){
      if(C.applyAtlasEntry(s,at.entries[at.entries.length-1]).ok)decisions++;
      return;
    }
    if(!cl.active){
      let law=strat.law;
      if(law==="adaptive")law=C.COLLAPSE_LAW_IDS.slice().sort((a,b)=>
        C.previewCollapse(s,b).forecast-C.previewCollapse(s,a).forecast)[0];
      if(C.applyCollapse(s,law).ok)decisions++;
    }
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const active=s.layers.collapse.active;
    if(layersEnabled&&active){
      if(active.id==="edge_collapse"&&rand()<0.45)aimSlot=rand()<0.5?0:6;
      else if(active.id==="diversity_collapse"&&rand()<0.55)aimSlot=i%7;
      else if(active.id==="route_collapse"&&rand()<0.4)aimSlot=rand()<0.5?1:5;
    }
    const heatTarget=active&&active.id==="cool_collapse"?28:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.2+(rand()*2-1)*5));
    const edges=s.layers.topology.edges.length>=2&&rand()<0.55?["a","b"]:[];
    const before=s.layers.collapse.interventions+s.layers.atlas.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat),slotIndex:aimSlot,events:[],
      material:"standard",heatAtSettle:s.heat,automated:false,countsForContract:true,
      topologyEdges:edges,fieldCrossings:rand()<0.3?1:0});
    interventions+=s.layers.collapse.interventions+s.layers.atlas.interventions-before;
    bailout(s,500);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.parts));
  }
  const cl=s.layers.collapse,at=s.layers.atlas;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*5
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.constitution.legitimacy-start.legitimacy)*8;
  const score=net/balls+at.entries.length*0.4-cl.failures*0.5+cl.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    collapses:cl.collapses,failures:cl.failures,recoveries:cl.recoveries,entries:at.entries.length};
}
const P12_SEEDS=16,p12Wins={},p12Scores={};
for(const id of Object.keys(P12_STRATEGIES)){p12Wins[id]=0;p12Scores[id]=[];}
for(let seed=1;seed<=P12_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P12_STRATEGIES)){
    const r=runCollapsePersona(personaId,strategyId,seed*31337+personaId.length*7919);
    p12Scores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  p12Wins[best.strategy]++;
}
const p12Avg=Object.fromEntries(Object.entries(p12Scores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p12Optimum=Math.max(...Object.values(p12Avg));
const p12Within130=Object.entries(p12Avg).filter(([,v])=>v>=p12Optimum/1.3).map(([k])=>k);
console.log("Strategie P12 per seed×persona:",JSON.stringify(p12Wins),"/",P12_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(p12Avg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${p12Within130.join(", ")} (${p12Within130.length}/6); odmowa wygrywa ${p12Wins.refuse}/80`);
let p12On=0,p12Off=0,p12DecOn=0,p12DecOff=0;
for(let seed=1;seed<=P12_SEEDS;seed++){
  const on=runCollapsePersona("economic","adaptive",seed*1234567,70,true);
  const off=runCollapsePersona("economic","adaptive",seed*1234567,70,false);
  p12On+=on.score;p12Off+=off.score;p12DecOn+=on.decisions;p12DecOff+=off.decisions;
}
p12On/=P12_SEEDS;p12Off/=P12_SEEDS;p12DecOn/=P12_SEEDS;p12DecOff/=P12_SEEDS;
console.log(`Ablacja kolapsu/atlasu: wynik ${p12On.toFixed(2)} vs bez ${p12Off.toFixed(2)}, decyzje/35 ${C.decisionRate(p12DecOn,70).toFixed(1)} vs ${C.decisionRate(p12DecOff,70).toFixed(1)}`);
assert.ok(p12Within130.length>=4,"co najmniej 4 strategie P12 w 130% optimum");
assert.ok(Math.max(...Object.values(p12Wins))/80<=0.6,"jedna strategia P12 nie dominuje ponad 60%");
assert.ok(p12Wins.refuse>0,"odmowa/brak kolapsu wygrywa część z 80 seedów");
assert.ok(p12Wins.refuse<=20,"Debug11: odmowa P12 nie dominuje (<=20/80, bylo 32)");
assert.ok(p12Avg.adaptive>p12Avg.refuse,"Debug11: adaptacyjna P12 srednio lepsza od odmowy");
assert.ok(p12On>p12Off*1.03,"Debug11: ablacja P12 >= +3% (bylo +0,8%)");
assert.ok(Math.max(...Object.values(p12Wins))<=48,"Debug11: diversity P12 <=60% wygranych");
assert.ok(p12DecOn>p12DecOff+1,"ablacja P12 zmienia decyzje");
console.log("PERSONY P12 OK — KEEP warunkowy kolapsu i atlasu (nie final product)");
} // koniec sekcji p12


if (want("p13")) {
// ---------- Persony P13: rynek + pogoda ----------
// 16 seedów × 5 person = 80, prawdziwe API, 70 ręcznych kulek (2 epoki).
// Część wyceniana rynkowo 25 monet w wyniku persony.
console.log("\nPersony P13 rynek+pogoda (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const P13_STRATEGIES={
  refuse:{label:"trzymanie/brak postawy",market:"refuse",stance:"none"},
  sell:{label:"sprzedaż+shelter",market:"sell",stance:"shelter"},
  buy:{label:"kupno+anchor",market:"buy",stance:"anchor"},
  hedge:{label:"hedge+shelter",market:"hedge",stance:"shelter"},
  ride:{label:"trzymanie+jazda",market:"refuse",stance:"ride"},
  adaptive:{label:"adaptacyjna",market:"adaptive",stance:"adaptive"}
};
function runMarketPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=P13_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=65;s.mutationOffers=[];s.prestiges=11;s.sparks=3500;
  s.stage=5;s.highestStage=5;s.coins=20000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const ctx=Math.abs(seed)%9;
  s.layers.market.epoch=ctx;s.layers.weather.epoch=ctx;
  s.heat=[30,55,88][ctx%3];
  s.layers.collapse.collapses=1;s.layers.constitution.legitimacy=3;
  if(ctx===0){s.parts=10;s.coins=600;}
  if(!layersEnabled){C.setLayerEnabled(s,"market",false);C.setLayerEnabled(s,"weather",false);}
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,shards:s.layers.fields.shards,bailout:bailoutCoins};
  const step=()=>{
    if(!layersEnabled)return;
    const pv=C.previewMarket(s),wv=C.previewWeather(s);
    let market=strat.market,stance=strat.stance;
    if(market==="adaptive"){
      market=pv.prices.partsSell>=26?"sell":pv.prices.partsBuy<=25?"buy":
        pv.prices.nextSell<pv.prices.partsSell-3?"hedge":"refuse";
    }
    if(stance==="adaptive"){
      stance=(wv.forecast.current==="storm"||wv.forecast.current==="heatwave")&&s.heat>75?"shelter":
        (wv.forecast.current==="storm"||wv.forecast.current==="heatwave")?"ride":"none";
    }
    // Debug12: kupno ma tozsamosc okazji/niedoboru, nie kupuje po kazdej cenie.
    if(market==="buy"&&pv.prices.partsBuy>28&&s.parts>=20)market="refuse";
    if(C.applyMarketChoice(s,market).ok)decisions++;
    if(C.applyWeatherChoice(s,stance).ok)decisions++;
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    s.heat=Math.max(5,Math.min(95,s.heat+([30,55,88][ctx%3]-s.heat)*0.15+(rand()*2-1)*5));
    const before=s.layers.market.interventions+s.layers.weather.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat)*(s.heat>=88?0.35:1),slotIndex:aimSlot,events:[],
      material:"standard",heatAtSettle:s.heat,automated:false,countsForContract:true,
      topologyEdges:[],fieldCrossings:rand()<0.3?1:0});
    interventions+=s.layers.market.interventions+s.layers.weather.interventions-before;
    bailout(s,300);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.parts));
  }
  const partsValue=ctx===0?40:25; // niedobor: czesc warta wiecej niz cena rynku
  const net=(s.coins-start.coins-(bailoutCoins-start.bailout))+(s.parts-start.parts)*partsValue+(s.layers.fields.shards-start.shards)*8; // odlamki kotwicy wycenione
  const score=net/balls-s.layers.market.failures*0.4-s.layers.weather.failures*0.4
    +s.layers.market.recoveries*0.2+s.layers.weather.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    trades:s.layers.market.trades,failures:s.layers.market.failures+s.layers.weather.failures};
}
const P13_SEEDS=16,p13Wins={},p13Scores={};
for(const id of Object.keys(P13_STRATEGIES)){p13Wins[id]=0;p13Scores[id]=[];}
for(let seed=1;seed<=P13_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P13_STRATEGIES)){
    const r=runMarketPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    p13Scores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  p13Wins[best.strategy]++;
}
const p13Avg=Object.fromEntries(Object.entries(p13Scores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p13Optimum=Math.max(...Object.values(p13Avg));
const p13Within130=Object.entries(p13Avg).filter(([,v])=>v>=(p13Optimum>=0?p13Optimum/1.3:p13Optimum*1.3)).map(([k])=>k);
console.log("Strategie P13 per seed×persona:",JSON.stringify(p13Wins),"/",P13_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(p13Avg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${p13Within130.join(", ")} (${p13Within130.length}/6); odmowa wygrywa ${p13Wins.refuse}/80`);
let p13On=0,p13Off=0,p13DecOn=0,p13DecOff=0;
for(let seed=1;seed<=P13_SEEDS;seed++){
  const on=runMarketPersona("economic","adaptive",seed*1234567,70,true);
  const off=runMarketPersona("economic","adaptive",seed*1234567,70,false);
  p13On+=on.score;p13Off+=off.score;p13DecOn+=on.decisions;p13DecOff+=off.decisions;
}
p13On/=P13_SEEDS;p13Off/=P13_SEEDS;p13DecOn/=P13_SEEDS;p13DecOff/=P13_SEEDS;
console.log(`Ablacja rynku/pogody: wynik ${p13On.toFixed(2)} vs bez ${p13Off.toFixed(2)}, decyzje/35 ${C.decisionRate(p13DecOn,70).toFixed(1)} vs ${C.decisionRate(p13DecOff,70).toFixed(1)}`);
assert.ok(p13Within130.length>=4,"co najmniej 4 strategie P13 w 130% optimum");
assert.ok(Math.max(...Object.values(p13Wins))/80<=0.6,"jedna strategia P13 nie dominuje ponad 60%");
assert.ok(p13Wins.refuse>=5,"trzymanie/brak rynku wygrywa >=5/80 seedów");
assert.ok(p13Wins.buy>=3,"kupno okazji wygrywa >=3/80 seedów (Debug12)");
assert.ok(p13Within130.length===6,"wszystkie strategie P13 w 130% optimum");
assert.ok(p13DecOn>p13DecOff+1,"ablacja P13 zmienia decyzje");
console.log(`P13 bailouty łącznie ${bailoutCount}/${bailoutCoins} monet`);console.log("PERSONY P13 OK — KEEP warunkowy rynku i pogody (nie final product)");
} // koniec sekcji p13


if (want("p14")) {
// ---------- Persony P14: orbity + echa + wszechświaty ----------
// 16 seedów × 5 person = 80, prawdziwe API, 70 ręcznych kulek.
console.log("\nPersony P14 orbity+echa+wszechświaty (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const P14_STRATEGIES={
  refuse:{label:"odmowa/domowy",orbit:null,echo:null,universe:"home"},
  cool:{label:"niska+chłód+zimny",orbit:"low_orbit",echo:"cool_echo",universe:"cold"},
  edge:{label:"krawędź+różnorodność+odwrócony",orbit:"edge_orbit",echo:"diversity_echo",universe:"inverted"},
  route:{label:"trasy+łańcuch+tras",orbit:"route_orbit",echo:"chain_echo",universe:"route"},
  hot:{label:"gorąca+powtórzenie+kruchy",orbit:"hot_orbit",echo:"repeat_echo",universe:"fragile"},
  adaptive:{label:"adaptacyjna",orbit:"adaptive",echo:"adaptive",universe:"adaptive"}
};
function runOrbitsPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=P14_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=70;s.mutationOffers=[];s.prestiges=12;s.sparks=4500;
  s.stage=5;s.highestStage=5;s.coins=20000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.market.trades=1;s.layers.contractClauses.precedent=60;
  s.layers.constitution.legitimacy=3;
  if(ctx===0){s.parts=10;s.layers.contractClauses.precedent=2;s.layers.constitution.legitimacy=99;}
  s.layers.topology.edges=ctx%3===0?["a","b","c"]:ctx%3===1?["a"]:[];
  if(!layersEnabled){C.setLayerEnabled(s,"orbits",false);C.setLayerEnabled(s,"echoes",false);C.setLayerEnabled(s,"universes",false);}
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,legitimacy:s.layers.constitution.legitimacy};
  const step=(first)=>{
    if(!layersEnabled)return;
    if(!strat.orbit){
      if(C.applyOrbit(s,"refuse").ok)decisions++;
      if(C.applyEcho(s,"refuse").ok)decisions++;
      if(first&&C.applyUniverse(s,"refuse").ok)decisions++;
      return;
    }
    if(first){
      let universe=strat.universe;
      if(universe==="adaptive")universe=s.heat>70?"cold":s.layers.topology.edges.length>=3?"route":s.heat<40?"fragile":"inverted";
      if(C.applyUniverse(s,universe).ok)decisions++;
    }
    let orbit=strat.orbit,echo=strat.echo;
    if(orbit==="adaptive")orbit=C.ORBIT_IDS.slice().sort((a,b)=>C.previewOrbit(s,b).forecast-C.previewOrbit(s,a).forecast)[0];
    if(echo==="adaptive")echo=C.ECHO_IDS.slice().sort((a,b)=>C.previewEcho(s,b).forecast-C.previewEcho(s,a).forecast)[0];
    if(C.applyOrbit(s,orbit).ok)decisions++;
    if(C.applyEcho(s,echo).ok)decisions++;
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step(i===0);
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const ob=s.layers.orbits.active,ec=s.layers.echoes.active,un=s.layers.universes.active;
    if(layersEnabled&&rand()<0.5){
      if((ob&&ob.id==="edge_orbit")||un==="inverted")aimSlot=rand()<0.5?0:6;
      else if(ec&&ec.id==="diversity_echo")aimSlot=i%7;
      else if(ec&&ec.id==="repeat_echo"&&s.layers.echoes.lastSlot!=null)aimSlot=s.layers.echoes.lastSlot;
      else if(ob&&ob.id==="route_orbit")aimSlot=rand()<0.5?1:5;
    }
    const heatTarget=(ob&&ob.id==="hot_orbit")||un==="fragile"?72:
      (ob&&ob.id==="low_orbit")||(ec&&ec.id==="cool_echo")||un==="cold"?28:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.18+(rand()*2-1)*5));
    const edges=s.layers.topology.edges.length>=2&&rand()<0.55?["a","b"]:[];
    const before=s.layers.orbits.interventions+s.layers.echoes.interventions+s.layers.universes.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat)*(s.heat>=88?0.35:1),
      slotIndex:aimSlot,events:[],material:"standard",heatAtSettle:s.heat,automated:false,
      countsForContract:true,topologyEdges:edges,fieldCrossings:rand()<0.3?1:0});
    interventions+=s.layers.orbits.interventions+s.layers.echoes.interventions+s.layers.universes.interventions-before;
    bailout(s,300);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.parts));
  }
  const partsValue=ctx===0?14:6;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*partsValue
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.constitution.legitimacy-start.legitimacy)*8;
  const failures=s.layers.orbits.failures+s.layers.echoes.failures+s.layers.universes.failures;
  const score=net/balls-failures*0.4+(s.layers.orbits.recoveries+s.layers.echoes.recoveries)*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,failures,
    binder:s.layers.topology.binder,completed:s.layers.orbits.completed+s.layers.echoes.completed};
}
const P14_SEEDS=16,p14Wins={},p14Scores={},p14Binder={},p14Fail={};
for(const id of Object.keys(P14_STRATEGIES)){p14Wins[id]=0;p14Scores[id]=[];p14Binder[id]=[];p14Fail[id]=[];}
for(let seed=1;seed<=P14_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P14_STRATEGIES)){
    const r=runOrbitsPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    p14Scores[strategyId].push(r.score);p14Binder[strategyId].push(r.binder);p14Fail[strategyId].push(r.failures);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  p14Wins[best.strategy]++;
}
const p14Avg=Object.fromEntries(Object.entries(p14Scores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p14Optimum=Math.max(...Object.values(p14Avg));
const p14Within130=Object.entries(p14Avg).filter(([,v])=>v>=p14Optimum/1.3).map(([k])=>k);
console.log("Strategie P14 per seed×persona:",JSON.stringify(p14Wins),"/",P14_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(p14Avg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${p14Within130.join(", ")} (${p14Within130.length}/6); odmowa wygrywa ${p14Wins.refuse}/80`);
const p14AvgB=Object.fromEntries(Object.entries(p14Binder).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p14AvgF=Object.fromEntries(Object.entries(p14Fail).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
console.log("Tabela80 P14 Pareto (wynik/Spoiwo/porażki/wygrane):",JSON.stringify(Object.fromEntries(Object.keys(P14_STRATEGIES).map(k=>[k,{score:+p14Avg[k].toFixed(2),binder:+p14AvgB[k].toFixed(2),failures:+p14AvgF[k].toFixed(2),wins:p14Wins[k]}]))));
const p14RoutePareto=!Object.keys(P14_STRATEGIES).some(k=>k!=="route"&&p14Avg[k]>=p14Avg.route&&p14AvgB[k]>=p14AvgB.route&&(p14Avg[k]>p14Avg.route||p14AvgB[k]>p14AvgB.route));
console.log(`P14 trasy Pareto (oś Spoiwa/odciążenia): ${p14RoutePareto?"TAK":"NIE"}, Spoiwo trasy ${p14AvgB.route.toFixed(2)} vs maks inne ${Math.max(...Object.entries(p14AvgB).filter(([k])=>k!=="route").map(([,v])=>v)).toFixed(2)}`);
let p14On=0,p14Off=0,p14DecOn=0,p14DecOff=0,p14AblN=0;
for(let seed=1;seed<=P14_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  const on=runOrbitsPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,true);
  const off=runOrbitsPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,false);
  p14On+=on.score;p14Off+=off.score;p14DecOn+=on.decisions;p14DecOff+=off.decisions;p14AblN++;
}
p14On/=p14AblN;p14Off/=p14AblN;p14DecOn/=p14AblN;p14DecOff/=p14AblN;
console.log(`Ablacja P14 seed80: n=${p14AblN}`);
console.log(`Ablacja orbit/ech/wszechświatów: wynik ${p14On.toFixed(2)} vs bez ${p14Off.toFixed(2)}, decyzje/35 ${C.decisionRate(p14DecOn,70).toFixed(1)} vs ${C.decisionRate(p14DecOff,70).toFixed(1)}`);
assert.ok(p14Within130.length>=4,"co najmniej 4 strategie P14 w 130% optimum");
assert.ok(Math.max(...Object.values(p14Wins))/80<=0.6,"jedna strategia P14 nie dominuje ponad 60%");
assert.ok(p14Wins.refuse>0,"odmowa/domowy wszechświat wygrywa część z 80 seedów");
assert.ok(p14Wins.refuse<=16,"Debug11: odmowa P14 nie dominuje (<=16/80, bylo 24)");
assert.ok(p14Avg.adaptive>p14Avg.refuse,"Debug11: adaptacyjna P14 srednio lepsza od odmowy");
assert.ok(p14On>p14Off*1.05,"Debug11: ablacja P14 >= +5% (bylo +0,9%)");
assert.ok(p14RoutePareto,"trasy P14 mają oś Pareto (Spoiwo/odciążenie), nie tylko wynik");
assert.ok(p14AvgB.route>Math.max(...Object.entries(p14AvgB).filter(([k])=>k!=="route").map(([,v])=>v)),"trasy najlepsze na osi Spoiwa w tabeli80");
assert.ok(p14DecOn>p14DecOff+1,"ablacja P14 zmienia decyzje");
console.log("PERSONY P14 OK — KEEP warunkowy orbit, ech i wszechświatów (nie final product)");
} // koniec sekcji p14


if (want("boss")) {
// ---------- Persony bossa Regulatora ----------
// 16 seedów × 5 person = 80, prawdziwe API, 70 ręcznych kulek (2 próby).
console.log("\nPersony bossa Regulatora (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const BOSS_STRATEGIES={
  refuse:{label:"odmowa/powrót później",rule:null},
  center:{label:"wąski środek",rule:"narrow_center"},
  edge:{label:"podatek krawędzi",rule:"edge_tax"},
  cool:{label:"limit ciepła",rule:"cool_cap"},
  diversity:{label:"audyt różnorodności",rule:"diversity_audit"},
  adaptive:{label:"adaptacyjna",rule:"adaptive"}
};
function runBossPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=BOSS_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=75;s.mutationOffers=[];s.prestiges=13;s.sparks=5500;
  s.stage=5;s.highestStage=5;s.coins=20000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.universes.changes=1;s.layers.contractClauses.precedent=60;
  s.layers.constitution.legitimacy=3;
  if(ctx<=1){s.parts=10;s.layers.contractClauses.precedent=2;s.layers.constitution.legitimacy=99;}
  if(!layersEnabled)C.setLayerEnabled(s,"bossRegulator",false);
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,legitimacy:s.layers.constitution.legitimacy};
  const step=()=>{
    if(!layersEnabled)return;
    if(!strat.rule){if(C.applyBossRegulator(s,"refuse").ok)decisions++;return;}
    let rule=strat.rule;
    if(rule==="adaptive")rule=C.REGULATOR_RULE_IDS.slice().sort((a,b)=>
      C.previewBossRegulator(s,a).forecast-C.previewBossRegulator(s,b).forecast)[0];
    if(C.applyBossRegulator(s,rule).ok)decisions++;
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    const br=s.layers.bossRegulator;
    if(layersEnabled&&br.active){
      if(s.heat>82&&br.active.vents<3&&C.applyBossRegulator(s,"intervene:vent").ok){decisions++;interventions++;}
      else if(br.active.progress>=28&&br.active.hits<br.active.target&&!br.active.anchored&&
        C.applyBossRegulator(s,"intervene:anchor").ok){decisions++;interventions++;}
      else if(br.active.progress>=20&&br.active.hits<br.active.target-4&&!br.active.focus&&
        C.applyBossRegulator(s,"intervene:focus").ok){decisions++;interventions++;}
    }
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const active=br.active;
    if(layersEnabled&&active&&rand()<0.3){
      if(active.id==="narrow_center")aimSlot=3;
      else if(active.id==="edge_tax")aimSlot=2+(i%3);
      else if(active.id==="diversity_audit")aimSlot=i%7;
    }
    const heatTarget=active&&active.id==="cool_cap"?30:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.18+(rand()*2-1)*5));
    const before=br.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat)*(s.heat>=88?0.35:1),
      slotIndex:aimSlot,events:[],material:"standard",heatAtSettle:s.heat,automated:false,
      countsForContract:true,topologyEdges:[],fieldCrossings:rand()<0.3?1:0});
    interventions+=Math.max(0,br.interventions-before);
    bailout(s,300);
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.parts));
  }
  const br=s.layers.bossRegulator,partsValue=ctx<=1?14:6;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*partsValue
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.constitution.legitimacy-start.legitimacy)*8;
  const score=net/balls+br.wins*0.5-br.failures*0.4+br.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    wins:br.wins,failures:br.failures,recoveries:br.recoveries};
}
const BOSS_SEEDS=16,bossWins={},bossScores={};
for(const id of Object.keys(BOSS_STRATEGIES)){bossWins[id]=0;bossScores[id]=[];}
for(let seed=1;seed<=BOSS_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(BOSS_STRATEGIES)){
    const r=runBossPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    bossScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  bossWins[best.strategy]++;
}
const bossAvg=Object.fromEntries(Object.entries(bossScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const bossOptimum=Math.max(...Object.values(bossAvg));
const bossWithin130=Object.entries(bossAvg).filter(([,v])=>v>=bossOptimum/1.3).map(([k])=>k);
console.log("Strategie bossa per seed×persona:",JSON.stringify(bossWins),"/",BOSS_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(bossAvg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${bossWithin130.join(", ")} (${bossWithin130.length}/6); odmowa wygrywa ${bossWins.refuse}/80`);
console.log("Tabela80 boss (wynik/wygrane):",JSON.stringify(Object.fromEntries(Object.keys(BOSS_STRATEGIES).map(k=>[k,{score:+bossAvg[k].toFixed(2),wins:bossWins[k]}]))));
let bossOn=0,bossOff=0,bossDecOn=0,bossDecOff=0,bossAblN=0;
for(let seed=1;seed<=BOSS_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  const on=runBossPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,true);
  const off=runBossPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,false);
  bossOn+=on.score;bossOff+=off.score;bossDecOn+=on.decisions;bossDecOff+=off.decisions;bossAblN++;
}
bossOn/=bossAblN;bossOff/=bossAblN;bossDecOn/=bossAblN;bossDecOff/=bossAblN;
console.log(`Ablacja boss seed80: n=${bossAblN}`);
console.log(`Ablacja Regulatora: wynik ${bossOn.toFixed(2)} vs bez ${bossOff.toFixed(2)}, decyzje/35 ${C.decisionRate(bossDecOn,70).toFixed(1)} vs ${C.decisionRate(bossDecOff,70).toFixed(1)}`);
assert.ok(bossWithin130.length>=4,"co najmniej 4 strategie bossa w 130% optimum");
assert.ok(Math.max(...Object.values(bossWins))/80<=0.6,"jedna strategia bossa nie dominuje ponad 60%");
assert.ok(bossWins.edge>=5,"edge Regulatora wygrywa >=5/80");
assert.ok(bossWins.diversity>=5,"diversity Regulatora wygrywa >=5/80");
assert.ok(bossWins.adaptive>=5,"adaptive Regulatora wygrywa >=5/80");
assert.ok(bossWins.refuse>=5,"odmowa Regulatora wygrywa >=5/80 seedów");
assert.ok(bossWithin130.length===6,"wszystkie strategie bossa w 130% optimum");
assert.ok(bossAvg.adaptive>=bossOptimum/1.1,"adaptacyjna bossa srednia w 110% optimum (remisy wygranych z centrum)");
assert.ok(bossDecOn>bossDecOff+1,"ablacja bossa zmienia decyzje");
console.log("PERSONY BOSS OK — KEEP warunkowy Regulatora (nie final product)");
} // koniec sekcji boss
