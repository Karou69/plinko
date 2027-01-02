import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok,detail="")=>{console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" "+detail:""}`);if(!ok)failed++;};
function rich(){const s=C.defaultState(0);s.contractsDone=48;s.prestiges=7;s.sparks=1500;s.stage=5;
 s.coins=20000;s.parts=80;s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=50;
 s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;return s;}

// P14 orbity+echa+wszechswiaty: raport brakow API zamiast falszywego PASS person.
// Pelne persony powstana z wdzeniem etapu w simulate-personas.mjs.
const api=["orbitsUnlocked", "orbitsConfig", "previewOrbit", "applyOrbit", "echoesUnlocked", "echoesConfig", "previewEcho", "applyEcho", "universesUnlocked", "universesConfig", "previewUniverse", "applyUniverse"];
const missing=api.filter(name=>typeof C[name]!=="function");
check("API kompletne",missing.length===0,missing.join(","));
if(missing.length)console.log("BRAK API P14 orbity+echa+wszechswiaty: "+missing.join(", ")+" (etap niewdrozony, persony nieudawane)");
else console.log("API P14 orbity+echa+wszechswiaty kompletne: "+api.join(", "));
console.log("GAP REPORT P14 orbity+echa+wszechswiaty OK");

if(failed)process.exit(1);
