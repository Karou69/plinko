// Kryteria P5 przeciw prawdziwemu API, exit 1 przy FAIL (assert).
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
for(const n of ["liveTableUnlocked","liveTableConfig","previewLiveTableChange","applyLiveTableChange"])
  assert.equal(typeof C[n],"function",n);
const s=C.defaultState(0);s.prestiges=5;s.sparks=1000;s.contractsDone=40;s.stage=5;
s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=120;s.heat=50;
for(const f of ["enabled","unlockedEver","mode","pendingChange","announcedAt","decisions","interventions","failures","recoveries","lastOutcome","archived"])
  assert.ok(f in s.layers.liveTable,f);
assert.equal(C.liveTableUnlocked(s),true);
assert.equal(C.liveTableUnlocked(C.defaultState(0)),false);
const stance=s.layers.liveTable.stance;
const pv=C.previewLiveTableChange(s,"heal");
assert.equal(pv.ok,true);assert.ok(pv.before.samples>0&&Number.isFinite(pv.delta.meanPayout));
assert.equal(s.layers.liveTable.stance,stance,"preview nie mutuje");
assert.equal(C.applyLiveTableChange(s,"heal").ok,true);
assert.equal(s.layers.liveTable.pendingChange.id,"heal","zapowiedź przed skutkiem");
assert.equal(C.applyLiveTableChange(s,"nope").ok,false);
const off=C.setLayerEnabled(s,"liveTable",false);assert.equal(off.ok,true);
assert.equal(C.previewLiveTableChange(s,"heal").ok,false,"ablacja wyłącza warstwę");
console.log("KRYTERIA P5 OK (prawdziwe API): zapowiedź, preview bez mutacji, ablacja");
