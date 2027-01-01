// Kryteria P7 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["contractClausesUnlocked","contractClausesConfig","previewContractClause","applyContractClause"])
  assert.equal(typeof C[n],"function",n);
function st(){const s=C.defaultState(0);s.contractsDone=12;s.coins=1000;s.balls=99;
  s.materials={heavy:99,light:99,copper:99};s.mutationOffers=[];C.refreshOffers(s);return s;}
const s=st();
for(const f of ["enabled","unlockedEver","active","offered","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.contractClauses,f);
assert.equal(C.contractClausesUnlocked(s),true);
assert.equal(C.previewContractClause(C.defaultState(0),"no_heavy").ok,false);
C.startContract(s,s.offers[0].id);
s.layers.contractClauses.offered=["heat_band"];s.layers.contractClauses.offerClosed=false;
const pv=C.previewContractClause(s,"heat_band");
assert.equal(pv.ok,true);assert.ok(pv.condition&&pv.reward&&pv.penalty&&pv.duration&&pv.forecast>0,"warunek/nagroda/kara/czas jawne");
assert.equal(C.applyContractClause(s,"heat_band").ok,true);
const s2=st();C.startContract(s2,s2.offers[0].id);const coins=s2.coins;
assert.equal(C.applyContractClause(s2,"refuse-all").ok,true);
assert.equal(s2.coins,coins,"odmowa bez kary");
assert.equal(C.applyContractClause(s2,"refuse-all").ok,false,"spam odmów blokowany");
console.log("KRYTERIA P7 OK (prawdziwe API): klauzula jawna, odmowa bez kary/spamu");
