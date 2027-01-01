// Kryteria P6 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["evolutionUnlocked","evolutionConfig","previewEvolution","applyEvolutionChoice"])
  assert.equal(typeof C[n],"function",n);
const s=C.defaultState(0);s.prestiges=3;s.sparks=320;s.contractsDone=30;s.coins=5000;s.parts=20;s.mutationOffers=[];
for(const f of ["enabled","unlockedEver","generation","traits","parents","pendingChoice","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.evolution,f);
assert.equal(C.evolutionUnlocked(s),true);
const ball=(slot,auto=false)=>C.settleBall(s,{coins:25,slotIndex:slot,events:[],material:"standard",heatAtSettle:50,automated:auto,countsForContract:true});
for(let i=0;i<5;i++)ball(3);
const p=s.layers.evolution.pendingChoice;
assert.ok(p&&p.trait==="center"&&p.parent&&p.cause&&p.chance>=45&&p.chance<=92,"rodzic/przyczyna/szansa jawne");
const pv=C.previewEvolution(s,"breed:center");
assert.equal(pv.ok,true);assert.equal(s.layers.evolution.generation,0,"preview nie mutuje");
assert.equal(C.applyEvolutionChoice(s,"breed:center").ok,true);
assert.equal(s.layers.evolution.generation,1);
const ev=s.layers.evolution.evidence.edge||0;ball(0,true);
assert.equal(s.layers.evolution.evidence.edge||0,ev,"automatyka nie hoduje");
assert.equal(C.setLayerEnabled(s,"evolution",false).ok,true);
console.log("KRYTERIA P6 OK (prawdziwe API): dziedziczenie jawne, automatyka nie hoduje, ablacja");
