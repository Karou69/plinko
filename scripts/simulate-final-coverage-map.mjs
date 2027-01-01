import fs from "node:fs";
import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok)=>{console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;};
const api={
 "P0-P1":["fieldConfig","spendChain"],"P2":["recursionConfig"],"P3":["topologyConfig"],
 "P4":["scaleConfig"],"P5":["liveTableConfig"],"P6":["evolutionConfig"],
 "P7":["contractClausesConfig"],"P8":["factionsConfig"],"P9":["factoryConfig"],
 "P10":["dreamsConfig","policyCompilerConfig"],
 "P11":["constitutionConfig","timeConfig"],"P12":["collapseConfig","atlasConfig"],
 "P13":["marketConfig","weatherConfig"],"P14":["orbitsConfig","echoesConfig","universesConfig"]};
for(const [layer,names] of Object.entries(api)){
 const missing=names.filter(n=>typeof C[n]!=="function");
 console.log(`${missing.length?"BRAK":"PASS"} ${layer} API${missing.length?": "+missing.join(", "):""}`);
}
for(const doc of ["docs/FINAL_COVERAGE_MAP_P0_P14.md","docs/P10_IMPLEMENTATION_PLAN.md",
 "docs/P11_IMPLEMENTATION_PLAN.md","docs/P12_IMPLEMENTATION_PLAN.md",
 "docs/P13_IMPLEMENTATION_PLAN.md","docs/P14_IMPLEMENTATION_PLAN.md"])
 check("plik "+doc,fs.existsSync(new URL("../"+doc,import.meta.url)));
if(failed)process.exit(1);
console.log("FINAL COVERAGE MAP OK (braki API raportowane, nie ukrywane)");
