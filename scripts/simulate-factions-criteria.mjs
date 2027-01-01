// Kryteria P8 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["factionsUnlocked","factionsConfig","previewFaction","applyFaction","previewStatisticalReactor","applyStatisticalReactor"])
  assert.equal(typeof C[n],"function",n);
const s=C.defaultState(0);s.contractsDone=40;s.prestiges=5;s.sparks=700;s.stage=5;
s.layers.contractClauses.precedent=40;s.layers.contractClauses.fulfilled=8;
s.layers.evolution.biomass=30;s.layers.evolution.generation=6;s.layers.scale.cyclesDone=120;
for(const f of ["enabled","unlockedEver","faction","standing","reactor","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.factions,f);
assert.equal(C.factionsUnlocked(s),true);
assert.equal(C.factionsConfig(s).faction,"neutral","neutralność grywalna");
const pv=C.previewFaction(s,"weavers");assert.equal(pv.ok,true);
assert.match(pv.detail,/Tabu/);
assert.equal(C.applyFaction(s,"weavers").ok,true);
const rp=C.previewStatisticalReactor(s,{size:100,risk:"balanced"});
assert.equal(rp.ok,true);
assert.ok(rp.forecast.mean>rp.forecast.median&&rp.forecast.p90>rp.forecast.p10,"średnia/mediana/rozrzut");
assert.equal(C.applyStatisticalReactor(s,{size:100,risk:"balanced"}).ok,true);
C.settleBall(s,{coins:5,slotIndex:3,events:[],material:"standard",heatAtSettle:50,automated:true,countsForContract:true});
assert.equal(s.layers.factions.reactor.progress,0,"automatyka nie rozwiązuje reaktora");
console.log("KRYTERIA P8 OK (prawdziwe API): frakcja/tabu, reaktor rozkład, neutralność");
