// Kryteria bossa Regulatora przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
const s=C.defaultState(0);s.prestiges=13;s.parts=80;s.layers.contractClauses.precedent=30;
assert.equal(C.bossRegulatorUnlocked(s),true);
const pv=C.previewBossRegulator(s,"cool_cap");
assert.ok(pv.ok&&/REGUŁA/.test(pv.detail)&&/Nagroda/.test(pv.detail)&&pv.forecast>0);
assert.equal(C.applyBossRegulator(s,"cool_cap").ok,true);
assert.equal(C.applyBossRegulator(s,"intervene:anchor").ok,true);
for(let i=0;i<35;i++){s.heat=30;C.settleBall(s,{coins:5,slotIndex:3,events:[],material:"standard",heatAtSettle:30,automated:false,countsForContract:true,topologyEdges:[]});}
assert.equal(s.layers.bossRegulator.wins,1);
const r=C.defaultState(0);r.prestiges=13;r.parts=80;r.layers.contractClauses.precedent=30;
assert.equal(C.applyBossRegulator(r,"refuse").ok,true);
assert.equal(C.applyBossRegulator(r,"refuse").ok,false,"spam odmów blokowany");
console.log("KRYTERIA BOSS OK (prawdziwe API): zapowiedź, interwencje, wygrana, odmowa");
