// Diagnoza edges P3 (Puszek, baza 44381d8).
// Cel: oddzielic sile presetu od persony. W simulate-personas.mjs preset
// porownywano przy aim/route/law persony, wiec funnel dostawal celowanie
// w srodek, a edges celowanie na boki niezaleznie od presetu. Tutaj kazdy
// preset jest testowany w tych samych warunkach kontrolowanych oraz
// w warunkach dopasowanych do presetu, a wynik raportuje osobno monety,
// Spoiwo, czesci, cieplo, przeciazenia i rozklad slotow.
//
// Jedna definicja decyzji (do wszystkich raportow P1-P5):
// decyzja = swiadomy wybor gracza zmieniajacy konfiguracje albo nastepna
// kulke: zmiana presetu/blueprintu/krawedzi/membrany, start kontraktu
// trasy, odciazenie tras, interwencja lancucha, wybor prawa/strefy pola,
// cash/dive w rekurencji. Nie liczymy: samego rzutu, losowego aimu,
// automatyki ani zdarzen fizyki. Raportujemy decyzje na 100 kulek
// z rozbiciem na kategorie, zeby etapy byly porownywalne.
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

const MODULE_TYPES = ["bumper", "bubble", "cooler", "gate", "rotor", "pocket",
  "portal", "magnet", "splitter", "bumper", "gate", "rotor"];

// Warunki kontrolowane: identyczne dla kazdego presetu.
// Warunki dopasowane: aim/route zgodne z tozsamoscia presetu.
const CONDITIONS = {
  controlled: { aim: [150, 270], route: "center", law: ["well", "center"] },
  funnel: { aim: [180, 240], route: "center", law: ["sticky", "center"] },
  edges: { aim: [60, 140], route: "edge", law: ["well", "center"], alternateSides: true },
  zigzag: { aim: [70, 135], route: "zigzag", law: ["mirror", "right"], alternateSides: true },
  none: { aim: [150, 270], route: null, law: ["well", "center"] }
};

function baseState(presetId, condition) {
  const s = C.defaultState(0);
  s.contractsDone = 2;
  s.mutationOffers = [];
  s.prestiges = 1;
  s.coins = 5000;
  s.parts = 0;
  s.balls = 9999;
  s.materials = { heavy: 999, light: 999, copper: 999 };
  s.heat = 55;
  s.layers.recursion.entries = 3;
  C.SOCKETS.forEach((sock, i) => {
    s.placedModules[sock.id] = { type: MODULE_TYPES[i], hp: 99 };
  });
  assert.equal(C.chooseFieldLaw(s, condition.law[0], condition.law[1]).ok, true);
  if (presetId) assert.equal(C.setTopologyPreset(s, presetId).ok, true);
  return s;
}

function run(presetId, conditionName, seed, balls = 120) {
  const condition = CONDITIONS[conditionName];
  const rand = rng(seed);
  const s = baseState(presetId, condition);
  const board = C.createBoard(s);
  const decisions = { config: presetId ? 1 : 0, route: 0, vent: 0, membrane: 0 };
  let coins = 0, routeBalls = 0, edgeHits = 0, overloads = 0;
  const slots = new Array(7).fill(0);
  const payouts = [];
  const startBinder = s.layers.topology.binder;
  const startParts = s.parts;

  if (presetId && condition.route && C.startTopologyRoute(s, condition.route).ok) {
    decisions.route++;
  }
  for (let i = 0; i < balls; i++) {
    const topo = s.layers.topology;
    if (presetId && condition.route && !topo.route && i > 0 && i % 28 === 0 &&
        C.startTopologyRoute(s, condition.route).ok) {
      decisions.route++;
    }
    const maxLoad = Math.max(0, ...Object.values(topo.loads || {}));
    if (presetId && maxLoad >= 4 && topo.binder >= 1 && C.spendBinder(s, "vent").ok) {
      decisions.vent++;
    } else if (presetId && s.layers.chain.value >= 4 && topo.membrane &&
        rand() < 0.35 && C.spendChain(s, "reroute").ok) {
      decisions.membrane++;
    }
    let aim = condition.aim[0] + rand() * (condition.aim[1] - condition.aim[0]);
    if (condition.alternateSides && i % 2 === 1) aim = 420 - aim;
    const ball = C.createBall(s, { x: aim, material: "standard", power: 0.45, rng: rand });
    const runtime = { bubbles: {}, rng: rand };
    for (let step = 0; step < 1200 && !ball.settled; step++) {
      C.stepBall(s, board, ball, 1 / 60, runtime);
    }
    assert.ok(ball.settled, `kulka musi sie rozliczyc preset=${presetId} seed=${seed}`);
    const result = C.settleBall(s, {
      coins: C.payoutForBall(s, ball), slotIndex: ball.slotIndex, events: ball.events,
      material: ball.material, heatAtSettle: s.heat, automated: false,
      countsForContract: true, contractId: null,
      fieldCrossings: ball.fieldCrossings || 0,
      topologyEdges: ball.topologyEdges || [],
      topologyNodes: ball.topologyNodes || [],
      topologyHits: ball.topologyHits || 0,
      topologyOverloads: ball.topologyOverloads || 0
    });
    coins += result.coins || 0;
    payouts.push(result.coins || 0);
    slots[ball.slotIndex]++;
    if ((ball.topologyEdges || []).length >= 2) routeBalls++;
    edgeHits += ball.topologyHits || 0;
    overloads += ball.topologyOverloads || 0;
    s.heat = Math.max(0, Math.min(90, s.heat + (55 - s.heat) * 0.08 + (rand() * 2 - 1) * 5));
  }
  const mean = coins / balls;
  const totalDecisions = Object.values(decisions).reduce((a, b) => a + b, 0);
  return {
    preset: presetId || "none",
    condition: conditionName,
    coinsPerBall: mean,
    stdDev: Math.sqrt(payouts.reduce((a, v) => a + (v - mean) ** 2, 0) / balls),
    slots: slots.map((n) => n / balls),
    centerRate: slots[3] / balls,
    outerRate: (slots[0] + slots[6]) / balls,
    routeRate: routeBalls / balls,
    edgeHitsPerBall: edgeHits / balls,
    overloadsPer100: (overloads / balls) * 100,
    binderGained: s.layers.topology.binder - startBinder,
    partsGained: s.parts - startParts,
    routesDone: s.layers.topology.routesDone,
    routesFailed: s.layers.topology.routesFailed,
    decisionsPer100: (totalDecisions / balls) * 100,
    decisions
  };
}

function summarize(presetId, conditionName, seeds = 24, balls = 120) {
  const runs = [];
  for (let seed = 1; seed <= seeds; seed++) {
    runs.push(run(presetId, conditionName, seed * 49979687 + 7919, balls));
  }
  const avg = (key) => runs.reduce((a, r) => a + r[key], 0) / runs.length;
  return {
    preset: presetId || "none",
    condition: conditionName,
    coinsPerBall: avg("coinsPerBall"),
    stdDev: avg("stdDev"),
    centerRate: avg("centerRate"),
    outerRate: avg("outerRate"),
    routeRate: avg("routeRate"),
    edgeHitsPerBall: avg("edgeHitsPerBall"),
    overloadsPer100: avg("overloadsPer100"),
    binderGained: avg("binderGained"),
    partsGained: avg("partsGained"),
    routesDone: avg("routesDone"),
    routesFailed: avg("routesFailed"),
    decisionsPer100: avg("decisionsPer100")
  };
}

function printRow(r) {
  console.log(
    `${r.preset.padEnd(7)} ${r.condition.padEnd(11)} ` +
    `monet/kulke ${r.coinsPerBall.toFixed(2)} sigma ${r.stdDev.toFixed(1)} ` +
    `srodek ${(r.centerRate * 100).toFixed(0)}% skraj ${(r.outerRate * 100).toFixed(0)}% ` +
    `trasy>=2 ${(r.routeRate * 100).toFixed(0)}% trafienia/kulke ${r.edgeHitsPerBall.toFixed(2)} ` +
    `przeciazenia/100 ${r.overloadsPer100.toFixed(1)} ` +
    `Spoiwo +${r.binderGained.toFixed(1)} czesci +${r.partsGained.toFixed(1)} ` +
    `kontrakty ${r.routesDone.toFixed(1)}/${(r.routesDone + r.routesFailed).toFixed(1)} ` +
    `decyzje/100 ${r.decisionsPer100.toFixed(1)}`
  );
}

console.log("Diagnoza edges P3: warunki kontrolowane (ten sam aim/route/law dla presetow)");
for (const preset of ["funnel", "edges", "zigzag", null]) {
  printRow(summarize(preset, "controlled"));
}
console.log("\nDiagnoza edges P3: warunki dopasowane do tozsamosci presetu");
for (const preset of ["funnel", "edges", "zigzag"]) {
  printRow(summarize(preset, preset));
}
console.log(
  "\nInterpretacja: jesli edges przegrywa w kontrolowanych, ale wygrywa " +
  "Spoiwo/czesci/kontrakty w dopasowanych, problemem jest wycena tozsamosci " +
  "w score person, nie sam preset. Jesli przegrywa wszedzie, preset wymaga " +
  "tozsamosci ekonomicznej (patrz docs/EDGES_DIAGNOSIS_P3.md), nie nerfa funnel/zigzag."
);
