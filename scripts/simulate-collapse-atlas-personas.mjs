import {createRequire} from "node:module";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok,detail="")=>{console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" "+detail:""}`);if(!ok)failed++;};
function rich(){const s=C.defaultState(0);s.contractsDone=48;s.prestiges=7;s.sparks=1500;s.stage=5;
 s.coins=20000;s.parts=80;s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=50;
 s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;return s;}

// P12 kolaps+atlas: raport brakow API zamiast falszywego PASS person.
// Pelne persony powstana z wdzeniem etapu w simulate-personas.mjs.
const api=["collapseUnlocked", "collapseConfig", "previewCollapse", "applyCollapse", "atlasUnlocked", "atlasConfig", "previewAtlasEntry", "applyAtlasEntry"];
const missing=api.filter(name=>typeof C[name]!=="function");
check("API kompletne",missing.length===0,missing.join(","));
if(missing.length)console.log("BRAK API P12 kolaps+atlas: "+missing.join(", ")+" (etap niewdrozony, persony nieudawane)");
else console.log("API P12 kolaps+atlas kompletne: "+api.join(", "));
console.log("GAP REPORT P12 kolaps+atlas OK");

if(failed)process.exit(1);
