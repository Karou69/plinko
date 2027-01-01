// Kryteria P9 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["factoryUnlocked","factoryConfig","previewFactory","applyFactoryChoice"])
  assert.equal(typeof C[n],"function",n);
const s=C.defaultState(0);s.contractsDone=40;s.prestiges=5;s.sparks=3000;s.stage=5;s.coins=20000;s.parts=80;s.heat=40;
s.layers.contractClauses.precedent=50;s.layers.contractClauses.fulfilled=8;
s.layers.evolution.biomass=40;s.layers.evolution.generation=6;s.layers.scale.cyclesDone=120;
s.layers.factions.cyclesDone=150;s.layers.factions.packsDone=3;s.layers.liveTable.satiety=70;
for(const f of ["enabled","unlockedEver","blueprintId","lines","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.factory,f);
assert.equal(C.factoryUnlocked(s),true);
const cfg=C.factoryConfig(s);assert.ok(cfg.currentBlueprintId.includes("bp1"),"ten sam blueprint");
const pv=C.previewFactory(s,{size:50,profile:"route"});
assert.equal(pv.ok,true);assert.match(pv.detail,/szansa wady/);
const coins=s.coins;assert.equal(C.applyFactoryChoice(s,"refuse").ok,true);
assert.equal(s.coins,coins,"odmowa bez kary");
assert.equal(C.applyFactoryChoice(s,"batch:50:balanced").ok,true);
const snap=JSON.stringify(s.layers.factory.batch);
C.settleBall(s,{coins:5,slotIndex:1,events:[],material:"copper",heatAtSettle:40,automated:true,countsForContract:true,topologyEdges:["a","b"]});
assert.equal(s.layers.factory.batch.progress,0,"automatyka nie testuje partii");
assert.ok(snap.includes("blueprint"),"snapshot partii zamrożony");
console.log("KRYTERIA P9 OK (prawdziwe API): blueprint, snapshot, odmowa, automatyka nie testuje");
