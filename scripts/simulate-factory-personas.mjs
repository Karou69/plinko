import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok,detail="")=>{console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" "+detail:""}`);if(!ok)failed++;};
function rich(){const s=C.defaultState(0);s.contractsDone=48;s.prestiges=7;s.sparks=1500;s.stage=5;
 s.coins=20000;s.parts=80;s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=50;
 s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;return s;}

// Persony fabryki przeciw prawdziwemu API; pelne persony fizyczne:
// scripts/simulate-personas.mjs sekcja P9.
for(const profile of C.FACTORY_PROFILE_IDS){
 const s=rich();const pv=C.previewFactory(s,{size:50,profile});
 check("fabryka profil "+profile,pv.ok&&pv.forecast&&pv.cost.parts>0,
  `defekt=${Math.round(pv.forecast.defectChance*100)}% jakosc=${Math.round(pv.forecast.qualityMean)}`);
}
{const s=rich();const r=C.applyFactoryChoice(s,"refuse");
 check("fabryka odmowa bez kary",r.ok&&s.layers.factory.refused===1);}
if(failed)process.exit(1);
console.log("FACTORY PERSONAS API OK (pelne: simulate-personas P9)");
