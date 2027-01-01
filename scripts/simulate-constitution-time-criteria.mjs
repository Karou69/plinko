// Kryteria P11 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
const s=C.defaultState(0);s.contractsDone=55;s.prestiges=9;s.sparks=2500;
s.parts=80;s.layers.contractClauses.precedent=30;s.layers.dreams.confirmed=1;s.layers.dreams.lucidity=6;
assert.equal(C.constitutionUnlocked(s),true);
assert.equal(C.timeUnlocked(s),true);
const pv=C.previewConstitutionRule(s,"cool_head");
assert.ok(pv.ok&&/WARUNEK/.test(pv.detail)&&/naruszenie/.test(pv.detail)&&pv.forecast>0);
assert.equal(C.applyConstitutionRule(s,"add:cool_head").ok,true);
assert.equal(C.applyTimeChange(s,"slow").ok,true);
for(let i=0;i<35;i++){s.heat=30;C.settleBall(s,{coins:5,slotIndex:2+(i%3),events:[],material:"standard",heatAtSettle:30,automated:false,countsForContract:true,topologyEdges:[]});}
assert.equal(s.layers.constitution.fulfilled,1,"artykuł spełniony aktywną serią");
const r=C.defaultState(0);r.prestiges=9;r.parts=80;r.layers.contractClauses.precedent=30;
assert.equal(C.applyConstitutionRule(r,"refuse").ok,true);
assert.equal(C.applyConstitutionRule(r,"refuse").ok,false,"spam odmów blokowany");
console.log("KRYTERIA P11 OK (prawdziwe API): artykuł, czas, odmowa, spam");
