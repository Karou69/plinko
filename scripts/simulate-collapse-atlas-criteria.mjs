// Kryteria P12 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
const s=C.defaultState(0);s.prestiges=10;s.parts=80;s.layers.contractClauses.precedent=30;
s.layers.constitution.fulfilled=1;
assert.equal(C.collapseUnlocked(s),true);
assert.equal(C.atlasUnlocked(s),true);
const pv=C.previewCollapse(s,"cool_collapse");
assert.ok(pv.ok&&/ZOSTAJE/.test(pv.detail)&&/ZNIKA/.test(pv.detail)&&/PRAWO/.test(pv.detail)&&pv.forecast>0);
assert.equal(C.applyAtlasEntry(s,"atlas_cool").ok,false,"wpis bez odkrycia");
assert.equal(C.applyCollapse(s,"cool_collapse").ok,true);
for(let i=0;i<35;i++){s.heat=30;C.settleBall(s,{coins:5,slotIndex:2+(i%3),events:[],material:"standard",heatAtSettle:30,automated:false,countsForContract:true,topologyEdges:[]});}
assert.equal(s.layers.collapse.collapses,1,"kolaps spełniony aktywną serią");
assert.deepEqual(s.layers.atlas.entries,["atlas_cool"]);
assert.equal(C.applyAtlasEntry(s,"atlas_cool").ok,true);
const r=C.defaultState(0);r.prestiges=10;r.parts=80;r.layers.contractClauses.precedent=30;
assert.equal(C.applyCollapse(r,"refuse").ok,true);
assert.equal(C.applyCollapse(r,"refuse").ok,false,"spam odmów blokowany");
console.log("KRYTERIA P12 OK (prawdziwe API): kolaps jawny, atlas jako wybór, odmowa, spam");
