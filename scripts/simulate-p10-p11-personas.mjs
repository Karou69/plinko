// Standalone persony P10+P11 (sekcje monolitu simulate-personas.mjs).
// Szybka iteracja balansu bez 25-min monolitu; liczby musza zgadzac sie z monolitem.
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

const P4_PERSONAS={
  fast:{label:"szybka",policy:"sprinter",threshold:8,pack:10,preset:"zigzag",law:["mirror","right"]},
  safe:{label:"bezpieczna",policy:"guardian",threshold:16,pack:10,preset:"funnel",law:["sticky","center"]},
  economic:{label:"ekonomiczna",policy:"cartographer",threshold:16,pack:10,preset:"edges",law:["well","center"]},
  experiment:{label:"eksperymentalna",policy:"archivist",threshold:28,pack:10,preset:"zigzag",law:["mirror","left"]},
  optimal:{label:"optymalna",policy:"cartographer",threshold:16,pack:100,preset:"funnel",law:["well","center"]}
};
// ---------- Persony P10: sny + Kompilator polityk ----------
// Offline daje tylko hipotezy; test i reguły działają wyłącznie na
// ręcznych kulkach. Odmowa oszczędza części/Precedensy i wygrywa seedy,
// w których prognoza reguły jest słaba.
console.log("\nPersony P10 sny+Kompilator (12 seedów × 70 ręcznych kulek, strategie hipotez/reguł):");
const P10_STRATEGIES={
  refuse:{label:"odmowa/ręczna",dream:null,rule:null},
  cool:{label:"Sen chłodu+Strażnik",dream:"cool",rule:"cool_guard"},
  edge:{label:"Sen krawędzi+Strażnik",dream:"edge",rule:"edge_guard"},
  route:{label:"Sen tras+Pamięć",dream:"route",rule:"route_memory"},
  chain:{label:"Sen pola+Ratownik",dream:"field",rule:"chain_saver"},
  factory:{label:"Sen różnorodności+QC",dream:"diversity",rule:"factory_qc"},
  adaptive:{label:"adaptacyjna",dream:"adaptive",rule:"adaptive"}
};
function runDreamPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const base=PERSONAS[personaId],p4=P4_PERSONAS[personaId],strat=P10_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractSeed=1000+(Math.abs(seed)%90000);s.contractsDone=48;s.mutationOffers=[];s.prestiges=7;s.sparks=1500;
  s.stage=5;s.highestStage=5;s.coins=8000;s.parts=60;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const presets=["funnel","edges","zigzag"],heats=[30,55,88],factions=["neutral","weavers","guardians"];
  const ctx=Math.abs(seed)%9;
  s.heat=heats[ctx%3];
  s.layers.recursion.entries=3;s.layers.topology.routesDone=3;s.layers.scale.cyclesDone=150;
  s.layers.liveTable.requestsDone=3;s.layers.liveTable.satiety=ctx%3===0?75:45;
  s.layers.evolution.generation=6;s.layers.evolution.biomass=40;
  s.layers.contractClauses.precedent=50;s.layers.contractClauses.fulfilled=8;
  s.layers.factions.cyclesDone=150;s.layers.factions.packsDone=3;s.layers.factions.faction=factions[Math.floor(ctx/3)%3];
  s.layers.factory.batchesDone=2;s.layers.factory.shipped=3;s.layers.factory.brand=4;
  const types=["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock,i)=>{s.placedModules[sock.id]={type:types[i],hp:99};});
  assert.equal(C.chooseFieldLaw(s,p4.law[0],p4.law[1]).ok,true);
  assert.equal(C.setTopologyPreset(s,presets[ctx%3]).ok,true);
  assert.equal(C.chooseDeepSlot(s,3).ok,true);
  if(!layersEnabled){C.setLayerEnabled(s,"dreams",false);C.setLayerEnabled(s,"policyCompiler",false);}
  let decisions=3,interventions=0,negotiations=0,contracts=0;
  const board=C.createBoard(s),payouts=[];
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,biomass:s.layers.evolution.biomass};
  const dreamStep=()=>{
    if(!layersEnabled)return;
    const d=s.layers.dreams;
    if(d.test&&d.test.phase==="decision"){
      const action=d.test.hits>=d.test.target?"confirm":(d.test.reinterpreted?"abandon":"reinterpret");
      if(C.applyDreamChoice(s,action).ok){decisions++;if(action!=="confirm")interventions++;}
      return;
    }
    if(d.test)return;
    if(!d.proposals.length){
      if(C.applyDreamHypothesis(s,8*3600))decisions++;
      if(!d.proposals.length)return;
    }
    if(!strat.dream){if(C.applyDreamChoice(s,"refuse").ok)decisions++;return;}
    let kind=strat.dream;
    if(kind==="adaptive")kind=d.proposals.slice().sort((a,b)=>b.forecast-a.forecast)[0].kind;
    const proposal=d.proposals.find(p=>p.kind===kind)||d.proposals[0];
    if(C.applyDreamChoice(s,"test:"+proposal.kind).ok)decisions++;
  };
  const ruleStep=()=>{
    if(!layersEnabled||!strat.rule)return;
    const pc=s.layers.policyCompiler;
    if(pc.rules.length>=pc.maxRules||pc.rules.length>=2)return;
    let rule=strat.rule;
    if(rule==="adaptive"){
      let best=null;
      for(const id of C.POLICY_RULE_IDS){
        if(pc.rules.some(r=>r.id===id))continue;
        const pv=C.previewPolicyRule(s,{id,charges:2});
        if(pv.ok&&pv.canAfford&&(!best||pv.forecast.chance>best.chance))best={id,chance:pv.forecast.chance};
      }
      if(!best||best.chance<10)return;
      rule=best.id;
    }
    if(pc.rules.some(r=>r.id===rule))return;
    if(C.applyPolicyRule(s,"add:"+rule+":2").ok)decisions++;
  };
  for(let i=0;i<balls;i++){
    if(i%35===0){dreamStep();ruleStep();}
    else if(s.layers.dreams.test&&s.layers.dreams.test.phase==="decision")dreamStep();
    if(!s.activeContract){
      if(s.mutationOffers.length)s.mutationOffers=[];
      if(!s.offers.length)C.refreshOffers(s);
      const offer=s.offers.find(o=>!o.boss)||s.offers[0];
      if(offer&&C.startContract(s,offer.id).ok){contracts++;
        const cfg=C.contractClausesConfig(s);
        const offered=cfg.offered.slice().sort((a,b)=>b.forecast-a.forecast);
        let accepted=0;
        for(const o of offered)if(accepted<2&&o.forecast>=55&&C.applyContractClause(s,o.id).ok)accepted++;
        if(accepted===0)C.applyContractClause(s,"refuse-all");
        negotiations++;
      }
    }
    let aim=base.aim[0]+rand()*(base.aim[1]-base.aim[0]);
    let material=base.material,heatTarget=heats[ctx%3];
    const test=s.layers.dreams.test;
    if(layersEnabled&&test&&test.phase==="testing"){
      if(test.kind==="edge")aim=i%2?380+rand()*30:10+rand()*30;
      else if(test.kind==="center")aim=190+rand()*40;
      else if(test.kind==="cool"){heatTarget=28;aim=150+rand()*120;material="heavy";}
      else if(test.kind==="route"){aim=i%2?320+rand()*40:50+rand()*40;material="copper";}
      else if(test.kind==="diversity")aim=30+(i%7)*60+rand()*20;
      else if(test.kind==="field")aim=170+rand()*80;
    }
    const active=s.layers.contractClauses.active.map(e=>e.id);
    if(active.includes("light_series"))material="light";
    else if(active.includes("no_heavy")&&material==="heavy")material="standard";
    if(active.includes("heat_band"))heatTarget=55;
    if(active.includes("cool_head"))heatTarget=30;
    if(s.layers.chain.value>=4&&C.spendChain(s,"shield").ok){decisions++;interventions++;}
    const power=base.power[0]+rand()*(base.power[1]-base.power[0]);
    const ball=C.createBall(s,{x:aim,material,power,rng:rand});
    const runtime={bubbles:{},rng:rand};
    for(let step=0;step<1200&&!ball.settled;step++)C.stepBall(s,board,ball,1/60,runtime);
    assert.ok(ball.settled,`P10 kulka musi się rozliczyć ${personaId}/${strategyId} seed=${seed}`);
    let result=C.settleBall(s,{coins:C.payoutForBall(s,ball),slotIndex:ball.slotIndex,events:ball.events,
      material:ball.material,heatAtSettle:s.heat,automated:false,countsForContract:true,
      contractId:s.activeContract?s.activeContract.id:null,
      fieldCrossings:ball.fieldCrossings||0,topologyEdges:ball.topologyEdges||[],topologyNodes:ball.topologyNodes||[],
      topologyHits:ball.topologyHits||0,topologyOverloads:ball.topologyOverloads||0});
    if(result.recursionPending)result=C.cashOutRecursion(s);
    payouts.push(result.coins||0);
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.15+(rand()*2-1)*4));
    if(s.coins<500)s.coins=500;
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.dreams.lucidity));
  }
  if(layersEnabled&&s.layers.dreams.test&&s.layers.dreams.test.phase==="decision")dreamStep();
  const d=s.layers.dreams,pc=s.layers.policyCompiler;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*5
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.evolution.biomass-start.biomass)*8;
  const mean=net/balls;
  const payoutMean=payouts.reduce((a,v)=>a+v,0)/balls;
  const variance=payouts.reduce((a,v)=>a+(v-payoutMean)**2,0)/balls;
  const insights=Object.keys(d.insights).length;
  const score=mean+insights*0.8+d.lucidity*0.15+pc.triggers*0.1-(d.failures+pc.failures)*0.4+(d.recoveries+pc.recoveries)*0.2;
  return{persona:personaId,strategy:strategyId,coinsPerBall:mean,decisions,interventions,negotiations,score,
    contracts,insights,lucidity:d.lucidity,confirmed:d.confirmed,refused:d.refused,
    triggers:pc.triggers,failures:d.failures+pc.failures,recoveries:d.recoveries+pc.recoveries,
    rulesAdded:pc.rulesAdded,stdDev:Math.sqrt(variance)};
}
const P10_SEEDS=12,p10Best={},dreamWins={},dreamScores={};
for(const id of Object.keys(P10_STRATEGIES)){dreamWins[id]=0;dreamScores[id]=[];}
for(const personaId of Object.keys(PERSONAS)){
  const runs=[];for(let seed=1;seed<=P10_SEEDS;seed++)runs.push(runDreamPersona(personaId,"adaptive",seed*104729+personaId.length*7919));
  const avg=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length;
  const r={coinsPerBall:avg("coinsPerBall"),decisions:avg("decisions"),interventions:avg("interventions"),
    negotiations:avg("negotiations"),insights:avg("insights"),lucidity:avg("lucidity"),confirmed:avg("confirmed"),
    triggers:avg("triggers"),failures:avg("failures"),recoveries:avg("recoveries"),stdDev:avg("stdDev"),score:avg("score")};
  p10Best[personaId]=r;
  console.log(`${PERSONAS[personaId].label.padEnd(17)} adaptacyjnie netto/kulkę ${r.coinsPerBall.toFixed(2)}, decyzje w serii/35 ${C.decisionRate(r.decisions,70).toFixed(1)}, negocjacje osobno ${r.negotiations.toFixed(1)}, wglądy ${r.insights.toFixed(1)}, Świadomość ${r.lucidity.toFixed(1)}, potwierdzone sny ${r.confirmed.toFixed(1)}, wyzwalacze reguł ${r.triggers.toFixed(1)}, porażki ${r.failures.toFixed(1)}, powroty ${r.recoveries.toFixed(1)}, σ ${r.stdDev.toFixed(1)}`);
}
for(let seed=1;seed<=P10_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P10_STRATEGIES)){
    const r=runDreamPersona(personaId,strategyId,seed*424243+personaId.length*7919);
    dreamScores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  dreamWins[best.strategy]++;
}
const dreamAvg=Object.fromEntries(Object.entries(dreamScores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const dreamOptimum=Math.max(...Object.values(dreamAvg));
const dreamWithin130=Object.entries(dreamAvg).filter(([,v])=>v>=dreamOptimum/1.3).map(([k])=>k);
console.log("Strategie P10 per seed×persona:",JSON.stringify(dreamWins),"/",P10_SEEDS*5,"średnie wyniki",JSON.stringify(Object.fromEntries(Object.entries(dreamAvg).map(([k,v])=>[k,+v.toFixed(1)]))));
console.log(`Strategie w 130% optimum: ${dreamWithin130.join(", ")} (${dreamWithin130.length}/7); odmowa wygrywa ${dreamWins.refuse} seedów`);
let dreamOn=0,dreamOff=0,dreamDecOn=0,dreamDecOff=0;
for(let seed=1;seed<=P10_SEEDS;seed++){
  const on=runDreamPersona("economic","adaptive",seed*1234567,70,true);
  const off=runDreamPersona("economic","adaptive",seed*1234567,70,false);
  dreamOn+=on.score;dreamOff+=off.score;dreamDecOn+=on.decisions;dreamDecOff+=off.decisions;
}
dreamOn/=P10_SEEDS;dreamOff/=P10_SEEDS;dreamDecOn/=P10_SEEDS;dreamDecOff/=P10_SEEDS;
console.log(`Ablacja snów/Kompilatora: wynik ${dreamOn.toFixed(1)} vs bez ${dreamOff.toFixed(1)}, decyzje w serii/35 ${C.decisionRate(dreamDecOn,70).toFixed(1)} vs ${C.decisionRate(dreamDecOff,70).toFixed(1)}`);
const maxDreamShare=Math.max(...Object.values(dreamWins))/(P10_SEEDS*5);
assert.ok(dreamWithin130.length>=4,"co najmniej 4 strategie P10 w 130% optimum");
assert.ok(maxDreamShare<=0.6,"jedna strategia P10 nie dominuje ponad 60% buildów");
assert.ok(dreamWins.refuse>0,"odmowa/brak snów i reguł wygrywa część seedów");
assert.ok(Object.values(p10Best).every(r=>r.confirmed>=1&&r.decisions>5),"każda persona potwierdza sen aktywną serią");
assert.ok(dreamDecOn>dreamDecOff+1,"ablacja snów/Kompilatora zmienia decyzje");
assert.ok(dreamOn>dreamOff,"ablacja P10: warstwa placi wynikiem, nie tylko decyzjami");
console.log("PERSONY P10 OK — werdykt wstępny: KEEP warunkowy snów i Kompilatora polityk (nie final product, feel do testu z Puszkiem)");

// ---------- Persony P11: konstytucja + czas lite ----------
// 16 seedów × 5 person = 80 kombinacji (review Puszka: nie 60).
// Prawdziwe API rdzenia, outcome z rozkładu persony; ablacja osobno
// wynik i decyzje.
console.log("\nPersony P11 konstytucja+czas (16 seedów × 5 person = 80, 70 ręcznych kulek):");
const P11_STRATEGIES={
  refuse:{label:"odmowa/zwykły",article:null,mode:"normal"},
  cool:{label:"chłód+spowolnienie",article:"cool_head",mode:"slow"},
  route:{label:"trasy+zwykły",article:"open_routes",mode:"normal"},
  diversity:{label:"różnorodność+cofnięcie",article:"no_monoculture",mode:"rewind"},
  edge:{label:"krawędzie+przyspieszenie",article:"edge_rights",mode:"fast"},
  chain:{label:"łańcuch+cofnięcie",article:"chain_oath",mode:"rewind"},
  adaptive:{label:"adaptacyjna",article:"adaptive",mode:"adaptive"}
};
function runConstitutionPersona(personaId,strategyId,seed,balls=70,layersEnabled=true){
  const strat=P11_STRATEGIES[strategyId],rand=rng(seed);
  const s=C.defaultState(0);s.contractSeed=1000+(Math.abs(seed)%90000);s.contractsDone=55;s.mutationOffers=[];s.prestiges=9;s.sparks=2500;
  s.stage=5;s.highestStage=5;s.coins=10000;s.parts=80;s.balls=9999;
  s.materials={heavy:999,light:999,copper:999};
  const heats=[30,55,88],ctx=Math.abs(seed)%9;s.heat=heats[ctx%3];
  s.layers.evolution.biomass=40;s.layers.contractClauses.precedent=60;
  s.layers.dreams.confirmed=2;s.layers.dreams.lucidity=12;
  // Konteksty niedoboru: odmowa ma wygrywac, gdy artykul/czas zjada zasoby.
  if(ctx===0){s.parts=8;s.layers.contractClauses.precedent=2;s.layers.dreams.lucidity=0;s.layers.constitution.legitimacy=99;}
  s.layers.policyCompiler.activated=2;s.layers.factory.shipped=4;
  s.layers.topology.edges=ctx%3===0?["a","b","c"]:ctx%3===1?["a"]:[];
  if(!layersEnabled){C.setLayerEnabled(s,"constitution",false);C.setLayerEnabled(s,"time",false);}
  let decisions=0,interventions=0;
  const start={coins:s.coins,parts:s.parts,precedent:s.layers.contractClauses.precedent,lucidity:s.layers.dreams.lucidity,legitimacy:s.layers.constitution.legitimacy};
  const step=()=>{
    if(!layersEnabled)return;
    const cn=s.layers.constitution,tm=s.layers.time;
    if(!strat.article){if(C.applyConstitutionRule(s,"refuse").ok)decisions++;
      if(C.applyTimeChange(s,"refuse").ok)decisions++;return;}
    if(cn.rules.length===0){
      let article=strat.article;
      if(article==="adaptive"){
        article=C.CONSTITUTION_RULE_IDS.slice().sort((a,b)=>
          C.previewConstitutionRule(s,b).forecast-C.previewConstitutionRule(s,a).forecast)[0];
      }
      if(C.applyConstitutionRule(s,"add:"+article).ok)decisions++;
    }
    if(tm.mode==="normal"){
      let mode=strat.mode;
      if(mode==="adaptive")mode=s.heat>70?"slow":s.heat<40?"fast":"rewind";
      if(mode!=="normal"&&C.applyTimeChange(s,mode).ok)decisions++;
    }
  };
  const slotWeights={fast:[.06,.12,.2,.24,.2,.12,.06],safe:[.04,.12,.22,.24,.22,.12,.04],
    economic:[.07,.13,.2,.2,.2,.13,.07],experiment:[.16,.14,.14,.12,.14,.14,.16],
    optimal:[.05,.12,.21,.24,.21,.12,.05]}[personaId];
  for(let i=0;i<balls;i++){
    if(i%35===0)step();
    let aimSlot=3,roll=rand(),acc=0;
    for(let sl=0;sl<7;sl++){acc+=slotWeights[sl];if(roll<=acc){aimSlot=sl;break;}}
    const article=s.layers.constitution.rules[0];
    if(layersEnabled&&article){
      if(article.id==="edge_rights"&&rand()<0.45)aimSlot=rand()<0.5?0:6;
      else if(article.id==="no_monoculture")aimSlot=i%7;
      else if(article.id==="open_routes"&&rand()<0.4)aimSlot=rand()<0.5?1:5;
    }
    const heatTarget=article&&article.id==="cool_head"?28:heats[ctx%3];
    s.heat=Math.max(5,Math.min(95,s.heat+(heatTarget-s.heat)*0.2+(rand()*2-1)*5));
    const edges=s.layers.topology.edges.length>=2&&rand()<0.55?["a","b"]:[];
    const beforeInterventions=s.layers.constitution.interventions+s.layers.time.interventions;
    C.settleBall(s,{coins:(4+C.BOARD.slotMultipliers[aimSlot]*3)*C.heatPayoutMultiplier(s,s.heat),slotIndex:aimSlot,events:[],
      material:"standard",heatAtSettle:s.heat,automated:false,countsForContract:true,
      topologyEdges:edges,fieldCrossings:rand()<0.3?1:0});
    interventions+=s.layers.constitution.interventions+s.layers.time.interventions-beforeInterventions;
    if(s.coins<500)s.coins=500;
    assert.ok(Number.isFinite(s.coins)&&Number.isFinite(s.layers.constitution.legitimacy));
  }
  const cn=s.layers.constitution,tm=s.layers.time;
  const net=(s.coins-start.coins)+(s.parts-start.parts)*5
    +(s.layers.contractClauses.precedent-start.precedent)*8
    +(s.layers.dreams.lucidity-start.lucidity)*4+(cn.legitimacy-start.legitimacy)*8;
  const score=net/balls+tm.rewinds*0.3-cn.broken*0.5+cn.recoveries*0.2;
  return{persona:personaId,strategy:strategyId,score,decisions,interventions,
    fulfilled:cn.fulfilled,broken:cn.broken,recoveries:cn.recoveries,legitimacy:cn.legitimacy,
    rewinds:tm.rewinds,partsFromFast:tm.partsFromFast};
}
const P11_SEEDS=16,p11Wins={},p11Scores={};
for(const id of Object.keys(P11_STRATEGIES)){p11Wins[id]=0;p11Scores[id]=[];}
for(let seed=1;seed<=P11_SEEDS;seed++)for(const personaId of Object.keys(PERSONAS)){
  let best=null;
  for(const strategyId of Object.keys(P11_STRATEGIES)){
    const r=runConstitutionPersona(personaId,strategyId,seed*31337+personaId.length*7919);
    p11Scores[strategyId].push(r.score);if(!best||r.score>best.score)best={strategy:strategyId,score:r.score};
  }
  p11Wins[best.strategy]++;
}
const p11Avg=Object.fromEntries(Object.entries(p11Scores).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
const p11Optimum=Math.max(...Object.values(p11Avg));
const p11Within130=Object.entries(p11Avg).filter(([,v])=>v>=p11Optimum/1.3).map(([k])=>k);
console.log("Strategie P11 per seed×persona:",JSON.stringify(p11Wins),"/",P11_SEEDS*5,
  "średnie",JSON.stringify(Object.fromEntries(Object.entries(p11Avg).map(([k,v])=>[k,+v.toFixed(2)]))));
console.log(`Strategie w 130% optimum: ${p11Within130.join(", ")} (${p11Within130.length}/7); odmowa wygrywa ${p11Wins.refuse}/80`);
let p11On=0,p11Off=0,p11DecOn=0,p11DecOff=0;
for(let seed=1;seed<=P11_SEEDS;seed++){
  const on=runConstitutionPersona("economic","adaptive",seed*1234567,70,true);
  const off=runConstitutionPersona("economic","adaptive",seed*1234567,70,false);
  p11On+=on.score;p11Off+=off.score;p11DecOn+=on.decisions;p11DecOff+=off.decisions;
}
p11On/=P11_SEEDS;p11Off/=P11_SEEDS;p11DecOn/=P11_SEEDS;p11DecOff/=P11_SEEDS;
console.log(`Ablacja konstytucji/czasu: wynik ${p11On.toFixed(2)} vs bez ${p11Off.toFixed(2)}, decyzje/35 ${C.decisionRate(p11DecOn,70).toFixed(1)} vs ${C.decisionRate(p11DecOff,70).toFixed(1)}`);
assert.ok(p11Within130.length>=4,"co najmniej 4 strategie P11 w 130% optimum");
assert.ok(Math.max(...Object.values(p11Wins))/80<=0.6,"jedna strategia P11 nie dominuje ponad 60%");
assert.ok(p11Wins.refuse>0,"odmowa/brak konstytucji wygrywa część z 80 seedów");
assert.ok(p11DecOn>p11DecOff+1,"ablacja P11 zmienia decyzje");
assert.ok(p11On>p11Off,"ablacja P11: warstwa placi wynikiem");
assert.ok(p11Wins.refuse<=24,"odmowa P11 nie dominuje (<=30% z 80)");
console.log("PERSONY P11 OK — KEEP warunkowy konstytucji i czasu lite (nie final product)");
