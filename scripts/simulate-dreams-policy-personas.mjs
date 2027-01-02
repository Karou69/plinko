import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok,detail="")=>{console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" "+detail:""}`);if(!ok)failed++;};
function rich(){const s=C.defaultState(0);s.contractsDone=48;s.prestiges=7;s.sparks=1500;s.stage=5;
 s.coins=20000;s.parts=80;s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=50;
 s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;return s;}

// Persony P10 przeciw prawdziwemu API; pelne persony fizyczne:
// scripts/simulate-personas.mjs sekcja P10.
for(const kind of C.DREAM_KIND_IDS){
 const s=rich();const pv=C.previewDream(s,kind);
 check("sen "+kind,pv.ok&&pv.forecast>=5&&pv.forecast<=95,`prognoza=${pv.forecast}% cel=${pv.def.target}/${pv.def.need}`);
}
for(const id of C.POLICY_RULE_IDS){
 const s=rich();const pv=C.previewPolicyRule(s,{id,charges:2});
 check("regula "+id,pv.ok&&pv.cost.parts===2*2&&pv.cost.precedent===Math.ceil(2/2),
  `szansa=${pv.forecast.chance}% wyzwalacze=${pv.forecast.expectedTriggers}`);
}
{const s=rich();C.applyDreamHypothesis(s,8*3600);
 check("odmowa snu bez kary",C.applyDreamChoice(s,"refuse").ok&&s.layers.dreams.refused===1);}
{const s=rich();check("brak reguly bez kary",C.applyPolicyRule(s,"refuse").ok);}
if(failed)process.exit(1);
console.log("DREAMS/POLICY PERSONAS API OK (pelne: simulate-personas P10)");
