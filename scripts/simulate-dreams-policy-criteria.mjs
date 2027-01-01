// Kryteria P10 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["dreamsUnlocked","dreamsConfig","previewDream","applyDreamChoice","policyCompilerUnlocked","policyCompilerConfig","previewPolicyRule","applyPolicyRule"])
  assert.equal(typeof C[n],"function",n);
const s=C.defaultState(0);s.contractsDone=40;s.prestiges=5;s.sparks=3000;s.stage=5;s.coins=20000;s.parts=80;s.heat=40;
s.layers.contractClauses.precedent=50;s.layers.contractClauses.fulfilled=8;
s.layers.evolution.biomass=40;s.layers.evolution.generation=6;s.layers.scale.cyclesDone=120;
s.layers.factions.cyclesDone=150;s.layers.factions.packsDone=3;
s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;
for(const f of ["enabled","unlockedEver","report","proposals","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.dreams,"dreams."+f);
for(const f of ["enabled","unlockedEver","rules","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.policyCompiler,"policyCompiler."+f);
assert.equal(C.dreamsUnlocked(s),true);assert.equal(C.policyCompilerUnlocked(s),true);
const coins=s.coins,parts=s.parts;
const r=C.applyDreamHypothesis(s,8*3600);
assert.ok(r&&r.proposals.length===3,"sen = 3 hipotezy");
assert.equal(s.coins,coins);assert.equal(s.parts,parts,"offline bez nagrody");
assert.equal(C.applyDreamChoice(s,"refuse").ok,true);
assert.equal(C.applyDreamChoice(s,"refuse").ok,false,"spam odmów blokowany");
const pv=C.previewPolicyRule(s,{id:"cool_guard",charges:2});
assert.equal(pv.ok,true);assert.match(pv.detail,/WARUNEK/);assert.match(pv.detail,/AKCJA/);
assert.equal(C.applyPolicyRule(s,"add:cool_guard:2").ok,true);
assert.equal(C.applyPolicyRule(s,"add:cool_guard:2").ok,false,"duplikat blokowany");
assert.equal(C.applyPolicyRule(s,"remove:cool_guard").ok,true,"usunięcie za darmo");
console.log("KRYTERIA P10 OK (prawdziwe API): sen hipoteza, kompilator jawny, odmowa/spam");
