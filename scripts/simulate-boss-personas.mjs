// Persony bossa standalone (sekcja monolitu simulate-personas).
// Persony botów P1: ocena pól lokalnych i Łańcucha Rezonansu.
// Nie tylko dochód: decyzje, interwencje, różnorodność praw, ablacja,
// powroty po złamaniu łańcucha, wariancja i dominacja jednej opcji.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERSONAS = {
  fast:      { label: "szybka",          aim: [190, 230], power: [0.75, 1],   material: "standard", spendAt: 3, objective: "center" },
  safe:      { label: "bezpieczna",      aim: [180, 240], power: [0.15, 0.4], material: "heavy",    spendAt: 4, objective: "safe" },
  economic:  { label: "ekonomiczna",     aim: [170, 250], power: [0.3, 0.6],  material: "standard", spendAt: 4, objective: "coins" },
  experiment:{ label: "eksperymentalna", aim: [70, 350],  power: [0.1, 1],    material: "light",    spendAt: 3, objective: "crossings" },
  optimal:   { label: "optymalna",       aim: [195, 225], power: [0.3, 0.5],  material: "standard", spendAt: 3, objective: "coinsChain" }
};

// ---------- Persony bossa Regulatora ----------
// 16 seedów × 5 person = 80, prawdziwe API, 70 ręcznych kulek (2 próby).
console.log("\nPersony bossa Regulatora (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const BOSS_STRATEGIES={
  refuse:{label:"odmowa/powrót później",rule:null},
  center:{label:"wąski środek",rule:"narrow_center"},
  edge:{label:"podatek krawędzi",rule:"edge_tax"},
  cool:{label:"limit ciepła",rule:"cool_cap"},
  diversity:{label:"audyt różnorodności",rule:"diversity_audit"},
  adaptive:{label:"adaptacyjna",rule:"adaptive"}
};
function runBossPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=BOSS_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractsDone=75;s.mutationOffers=[];s.prestiges=13;s.sparks=5500;
  s.stage=5;s.highestStage=5;s.coins=20000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.universes.changes=1;s.layers.contractClauses.precedent=60;
  s.layers.constitution.legitimacy=3;
  if(ctx<=1){s.parts=10;s.layers.contractClauses.precedent=2;s.layers.constitution.legitimacy=99;}
  if(!layersEnabled)C.setLayerEnabled(s,"bossRegulator",false);
  let decisions=0,interventions=0,bailoutCount=0,bailoutCoins=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,legitimacy:s.layers.constitution.legitimacy};
  const step=()=>{
    if(!layersEnabled)return;
    if(!strat.rule){if(C.applyBossRegulator(s,"refuse").ok)decisions++;return;}
    let rule=strat.rule;
    if(rule==="adaptive")rule=C.REGULATOR_RULE_IDS.slice().sort((a,b)=>
      C.previewBossRegulator(s,a).forecast-C.previewBossRegulator(s,b).forecast)[0];
    if(C.applyBossRegulator(s,rule).ok)decisions++;
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    const br=s.layers.bossRegulator;
    if(layersEnabled&&br.active){
      if(s.heat>82&&br.active.vents<3&&C.applyBossRegulator(s,"intervene:vent").ok){decisions++;interventions++;}
      else if(br.active.progress>=28&&br.active.hits<br.active.target&&!br.active.anchored&&
        C.applyBossRegulator(s,"intervene:anchor").ok){decisions++;interventions++;}
      else if(br.active.progress>=20&&br.active.hits<br.active.target-4&&!br.active.focus&&
        C.applyBossRegulator(s,"intervene:focus").ok){decisions++;interventions++;}
    }
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const active=br.active;
    if(layersEnabled&&active&&rand()<0.3){
      if(active.id==="narrow_center")aimSlot=3;
      else if(active.id==="edge_tax")aimSlot=2+(i%3);
      else if(active.id==="diversity_audit")aimSlot=i%7;
    }
    const heatTarget=active&&active.id==="cool_cap"?30:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.18+(rand()*2-1)*5));
    const before=br.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat)*(s.heat>=88?0.35:1),
      slotIndex:aimSlot,events:[],material:"standard",heatAtSettle:s.heat,automated:false,
      countsForContract:true,topologyEdges:[],fieldCrossings:rand()<0.3?1:0});
    interventions+=Math.max(0,br.interventions-before);
    if(s.coins<300){bailoutCoins+=300-s.coins;bailoutCount++;s.coins=300;}
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.parts));
  }
  const br=s.layers.bossRegulator,partsValue=ctx<=1?14:6;
  const net=(s.coins-start.coins-bailoutCoins)+(s.parts-start.parts)*partsValue
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.constitution.legitimacy-start.legitimacy)*8;
  const score=net/balls+br.wins*0.5-br.failures*0.4+br.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    wins:br.wins,failures:br.failures,recoveries:br.recoveries,bailoutCount,bailoutCoins};
}
const BOSS_SEEDS=16,bossWins={},bossScores={};
for(const id of Object.keys(BOSS_STRATEGIES)){bossWins[id]=0;bossScores[id]=[];}
for(let seed=1;seed<=BOSS_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(BOSS_STRATEGIES)){
    const r=runBossPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    bossScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  bossWins[best.strategy]++;
}
const bossAvg=Object.fromEntries(Object.entries(bossScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const bossOptimum=Math.max(...Object.values(bossAvg));
const bossWithin130=Object.entries(bossAvg).filter(([,v])=>v>=bossOptimum/1.3).map(([k])=>k);
console.log("Strategie bossa per seed×persona:",JSON.stringify(bossWins),"/",BOSS_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(bossAvg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${bossWithin130.join(", ")} (${bossWithin130.length}/6); odmowa wygrywa ${bossWins.refuse}/80`);
console.log("Tabela80 boss (wynik/wygrane):",JSON.stringify(Object.fromEntries(Object.keys(BOSS_STRATEGIES).map(k=>[k,{score:+bossAvg[k].toFixed(2),wins:bossWins[k]}]))));
let bossOn=0,bossOff=0,bossDecOn=0,bossDecOff=0,bossAblN=0;
for(let seed=1;seed<=BOSS_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  const on=runBossPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,true);
  const off=runBossPersona(personaId,"adaptive",seed*1234567+personaId.length*7919,70,false);
  bossOn+=on.score;bossOff+=off.score;bossDecOn+=on.decisions;bossDecOff+=off.decisions;bossAblN++;
}
bossOn/=bossAblN;bossOff/=bossAblN;bossDecOn/=bossAblN;bossDecOff/=bossAblN;
console.log(`Ablacja boss seed80: n=${bossAblN}`);
console.log(`Ablacja Regulatora: wynik ${bossOn.toFixed(2)} vs bez ${bossOff.toFixed(2)}, decyzje/35 ${C.decisionRate(bossDecOn,70).toFixed(1)} vs ${C.decisionRate(bossDecOff,70).toFixed(1)}`);
assert.ok(bossWithin130.length>=4,"co najmniej 4 strategie bossa w 130% optimum");
assert.ok(Math.max(...Object.values(bossWins))/80<=0.6,"jedna strategia bossa nie dominuje ponad 60%");
assert.ok(bossWins.edge>=5,"edge Regulatora wygrywa >=5/80");
assert.ok(bossWins.diversity>=5,"diversity Regulatora wygrywa >=5/80");
assert.ok(bossWins.adaptive>=5,"adaptive Regulatora wygrywa >=5/80");
assert.ok(bossWins.refuse>=5,"odmowa Regulatora wygrywa >=5/80 seedów");
assert.ok(bossWithin130.length===6,"wszystkie strategie bossa w 130% optimum");
assert.ok(bossAvg.adaptive>=bossOptimum/1.1,"adaptacyjna bossa srednia w 110% optimum (remisy wygranych z centrum)");
assert.ok(bossDecOn>bossDecOff+1,"ablacja bossa zmienia decyzje");
{let bc=0,bn=0;for(const id of Object.keys(BOSS_STRATEGIES))for(let seed=1;seed<=4;seed++){const r=runBossPersona("economic",id,seed*99991);bc+=r.bailoutCount;bn+=r.bailoutCoins;}
console.log(`Bailouty boss (probka 24 przebiegi): ${bc} dopłat, ${bn} monet, odliczone od net`);}
console.log("PERSONY BOSS OK — KEEP warunkowy Regulatora (nie final product)");
