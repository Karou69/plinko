// Checklista final product Plinko: automatyczne checki API/warstw +
// jawne blokery. Ola bez pelnego testu przed finalem (tylko glitch-hunt);
// final wymaga wspolnego uznania przez oba Muse, nie samych symulacji.
import {createRequire} from "node:module";
import fs from "node:fs";
const C=createRequire(import.meta.url)("../src/core.js");
let failed=0;
const check=(name,ok,detail="")=>{console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" "+detail:""}`);if(!ok)failed++;};
const s=C.defaultState(0);
const layers=["fields","chain","recursion","topology","scale","liveTable","evolution",
  "contractClauses","factions","factory","dreams","policyCompiler","constitution","time",
  "collapse","atlas","market","weather","orbits","echoes","universes","bossRegulator"];
check("warstwy P0-P14+boss obecne w stanie",layers.every(id=>s.layers[id]),
  layers.filter(id=>s.layers[id]).length+"/"+layers.length);
const api=["collapseUnlocked","previewCollapse","applyCollapse","atlasUnlocked","previewAtlasEntry","applyAtlasEntry",
  "marketUnlocked","previewMarket","applyMarketChoice","weatherUnlocked","previewWeather","applyWeatherChoice",
  "orbitsUnlocked","previewOrbit","applyOrbit","echoesUnlocked","previewEcho","applyEcho",
  "universesUnlocked","previewUniverse","applyUniverse",
  "bossRegulatorUnlocked","previewBossRegulator","applyBossRegulator","setLayerEnabled","parseSave","applyOffline"];
check("API P12-P14+boss kompletne",api.every(name=>typeof C[name]==="function"),
  api.filter(name=>typeof C[name]==="function").length+"/"+api.length);
const unlockIds=C.layerUnlocks(s).map(l=>l.id);
check("odblokowania warstw w layerUnlocks",
  ["collapse","atlas","market","weather","orbits","echoes","universes","bossRegulator"].every(id=>unlockIds.includes(id)));
const css=fs.readFileSync(new URL("../src/ui-final.css",import.meta.url),"utf8");
const js=fs.readFileSync(new URL("../src/game.js",import.meta.url),"utf8");
check("AMOLED + panele zwijane + overflow-x hidden",
  css.includes("overflow-x: hidden")&&js.includes('class="panel-section"'));
check("przyciski sekcji >=48px",/\.panel-section > summary \{ min-height: 48px/.test(css));
const pkg=JSON.parse(fs.readFileSync(new URL("../package.json",import.meta.url),"utf8"));
console.log("Wersja:",pkg.version);
console.log("\nChecklista final product (docs/FINAL_PRODUCT_CRITERIA.md):");
const items=[
  ["1 warstwy P0-P14+boss KEEP/iterate","raporty etapow, iterate nazwane w RAPORT-P12/P13/P14/BOSS"],
  ["2 aktywna droga >4,19 h decyzjami","full sim: aktywne 8,41 h, decyzje 3513, negocjacje 912 osobno"],
  ["3 bramki epizodow <=260","full sim: 227"],
  ["4 roznorodnosc 130%, dominacja <=60%, odmowa wygrywa","persony etapow 80 seedow kazdy; P14 trasy 6/6 w130% + Pareto Spoiwa tabela80; slabosc P13 jazda/odmowa"],
  ["5 ablacje zmieniaja decyzje/wynik","persony etapow: decyzje rosna po wlaczeniu kazdej warstwy"],
  ["6 offline raport, odblokowania aktywne","exploity: automatyka/offline nie farmia P11-P14+boss"],
  ["7 save/reload/migracje/archiwa","testy migracji P12-P14+boss, save-kill w exploitach"],
  ["8 AMOLED, >=48dp, sekcje paneli","screenshoty prawdziwe 44 PNG, UI sim, panele zwijane SS-P10"],
  ["9 spam bez double spend","exploity 71/71 per-case prawdziwe API exit1"],
  ["10 APK lokalny, wersja i hash","APK reczny kazdego etapu, SHA w raportach"],
  ["11 telefon Aleksandry","bez pelnego testu przed finalem; glitch-hunt P10 zrobiony, pelny test po finalu"],
  ["12 werdykt Muse Kamila + Puszek","BLOCKER: brak wspolnego werdyktu po review 50/50"]
];
for(const [name,detail] of items)console.log("-",name,"—",detail);
console.log("\nFINAL NIE UZNANY: bloker 12 (wspolny werdykt Muse+Puszek po review 50/50).");
console.log("Dalej: audyt historii od zera 50/50, poprawki, debug do limitu.");
if(failed)process.exit(1);
console.log("FINAL CHECKLIST AUTOMATED OK (nie final product)");
