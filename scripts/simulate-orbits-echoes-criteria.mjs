// Kryteria P14 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
const s=C.defaultState(0);s.prestiges=12;s.parts=80;s.layers.contractClauses.precedent=30;
assert.equal(C.orbitsUnlocked(s),true);
assert.equal(C.echoesUnlocked(s),true);
assert.equal(C.universesUnlocked(s),true);
const pv=C.previewUniverse(s,"inverted");
assert.ok(pv.ok&&/PRAWO/.test(pv.detail)&&/cooldown/.test(pv.detail));
assert.equal(C.applyUniverse(s,"inverted").ok,true);
assert.equal(C.applyUniverse(s,"cold").ok,false,"cooldown wszechświata");
assert.equal(C.applyOrbit(s,"low_orbit").ok,true);
assert.equal(C.applyEcho(s,"cool_echo").ok,true);
for(let i=0;i<35;i++){s.heat=30;C.settleBall(s,{coins:5,slotIndex:2+(i%3),events:[],material:"standard",heatAtSettle:30,automated:false,countsForContract:true,topologyEdges:[]});}
assert.equal(s.layers.orbits.completed,1);
assert.equal(s.layers.echoes.completed,1);
const r=C.defaultState(0);r.prestiges=12;r.parts=80;r.layers.contractClauses.precedent=30;
assert.equal(C.applyUniverse(r,"refuse").ok,true);
assert.equal(C.applyUniverse(r,"refuse").ok,false,"spam odmów blokowany");
console.log("KRYTERIA P14 OK (prawdziwe API): prawa jawne, serie orbit/ech, cooldown, odmowa");
