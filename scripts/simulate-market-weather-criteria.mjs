// Kryteria P13 przeciw prawdziwemu API, exit 1 przy FAIL.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
const s=C.defaultState(0);s.prestiges=11;s.parts=80;s.coins=20000;
assert.equal(C.marketUnlocked(s),true);
assert.equal(C.weatherUnlocked(s),true);
const pv=C.previewMarket(s),wv=C.previewWeather(s);
assert.ok(pv.ok&&/Następna epoka/.test(pv.detail)&&pv.prices.partsBuy>pv.prices.partsSell);
assert.ok(wv.ok&&/następna/.test(wv.detail));
assert.equal(C.applyMarketChoice(s,"sell").ok,true);
assert.equal(C.applyWeatherChoice(s,"shelter").ok,true);
for(let i=0;i<35;i++)C.settleBall(s,{coins:5,slotIndex:3,events:[],material:"standard",heatAtSettle:30,automated:true,countsForContract:true});
assert.equal(s.layers.market.epoch,0,"automatyka nie rusza epoki");
for(let i=0;i<35;i++){s.heat=40;C.settleBall(s,{coins:5,slotIndex:3,events:[],material:"standard",heatAtSettle:40,automated:false,countsForContract:true,topologyEdges:[]});}
assert.equal(s.layers.market.epoch,1,"epoka ręcznymi kulkami");
const r=C.defaultState(0);r.prestiges=11;r.parts=80;r.coins=20000;
assert.equal(C.applyMarketChoice(r,"refuse").ok,true);
assert.equal(C.applyMarketChoice(r,"refuse").ok,false,"spam odmów blokowany");
console.log("KRYTERIA P13 OK (prawdziwe API): ceny/pogoda zapowiedziane, spread, epoka ręczna, odmowa");
