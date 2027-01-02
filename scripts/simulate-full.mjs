import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");

// Pełna progresja botem przez wszystkie warstwy: aktywna gra + idle/offline,
// prestiże, doktryny, galaktyki, drzewa, mutacje, mistrzostwo.
// Czas = czas gry (aktywny + offline), nie czas wykonania skryptu.
const seed = Number(process.argv[2] || 42);
const s = C.defaultState(0);
s.theme = "amoled";
s.contractSeed = seed;
C.refreshOffers(s);
const rng = C.mulberry32(seed * 977 + 13);
const runtime = { bubbles: {}, rng };
let board = C.createBoard(s);
let activeSec = 0, offlineSec = 0, drops = 0, autoDrops = 0, offlineCoins = 0, offlineParts = 0;
let decisions = 0, interventions = 0;
const negotiatedContracts = new Set();
const milestones = {}; const milestonesRaw = {};
const seen = { modules: new Set(), generators: new Set(), doctrines: new Set(), galaxies: new Set(), duty: new Set() };
const fmtT = (sec) => sec < 3600 ? (sec / 60).toFixed(1) + " min" : (sec / 3600).toFixed(2) + " h";
const now = () => activeSec + offlineSec;
const mark = (name) => { if (!(name in milestones)) { milestones[name] = { t: fmtT(now()), active: fmtT(activeSec), offline: fmtT(offlineSec) }; milestonesRaw[name] = { activeSec, offlineSec }; } };
const finite = () => {
  for (const k of ["coins", "parts", "sparks", "cores", "heat", "runCoins", "lifetimeCoins", "researchData"])
    if (!Number.isFinite(s[k])) throw new Error("NaN/overflow: " + k + "=" + s[k]);
};

function spend() {
  // P1/P2: bot wybiera pole, głęboki slot i wydaje łańcuch/Głębię jak gracz.
  if (s.contractsDone >= 2 && !C.fieldConfig(s)) {
    if (C.chooseFieldLaw(s, "well", "center").ok) mark("pole lokalne: well/center");
  }
  if (C.recursionUnlocked(s) && !s.layers.recursion.slotChosen) {
    if (C.chooseDeepSlot(s, 2).ok) mark("rekurencja lite: głęboki slot 3");
  }
  if (s.layers.chain.value >= 4 && !s.activeContract) C.spendChain(s, "shield");
  if (C.topologyUnlocked(s) && !s.layers.topology.edges.length) {
    if (C.setTopologyPreset(s, "funnel").ok) { decisions++; mark("topologia lite: Lejek środka"); board = C.createBoard(s); }
  }
  if (C.topologyUnlocked(s) && s.layers.topology.edges.length && !s.layers.topology.route && !(s.activeContract && s.activeContract.boss)) {
    const routeKind = ["center","edge","zigzag"][s.layers.topology.routesDone % 3];
    const presetFor = { center:"funnel", edge:"edges", zigzag:"zigzag" }[routeKind];
    const current = Object.values(C.TOPOLOGY_PRESETS).find(pr => pr.edges.join(",")===s.layers.topology.edges.join(","));
    if ((!current || current.id !== presetFor) && s.layers.topology.binder >= 1) {
      if (C.setTopologyPreset(s, presetFor).ok) { decisions++; board = C.createBoard(s); }
    }
    if (C.startTopologyRoute(s, routeKind).ok) decisions++;
  }
  const maxLoad = Math.max(0, ...Object.values(s.layers.topology.loads || {}));
  if (maxLoad >= 4 && s.layers.topology.binder >= 1 && C.spendBinder(s, "vent").ok) { decisions++; interventions++; }
  if (s.layers.chain.value >= 4 && s.layers.topology.membrane && rng() < 0.2 && C.spendChain(s, "reroute").ok) { decisions++; interventions++; }
  // P4: skala prestiżu — bot wybiera politykę/próg i uruchamia paczki aktywną serią.
  if (C.scaleUnlocked(s)) {
    mark("skala prestiżu odblokowana");
    const sc = s.layers.scale;
    const wantPolicy = sc.packsDone >= 6 ? "archivist"
      : sc.packsDone >= 3 ? "guardian"
      : s.layers.topology.routesDone >= 3 ? "cartographer"
      : s.heat > 65 ? "guardian" : s.prestiges >= 4 ? "archivist" : "sprinter";
    if (sc.policy !== wantPolicy && C.applyScalePolicy(s, wantPolicy).ok) { decisions++; mark("polityka imperium: " + wantPolicy); }
    const wantThreshold = C.SCALE_POLICIES[wantPolicy].threshold;
    if (sc.threshold !== wantThreshold && C.setScaleThreshold(s, wantThreshold).ok) decisions++;
    if (sc.queueRemaining <= 0 && sc.cyclesDone < 1400 && !(s.activeContract && s.activeContract.boss) && !(s.mutationOffers || []).length) {
      const size = sc.cycles >= 8 && sc.cyclesDone >= 20 && s.sparks >= 1500 ? 100 : 10;
      if (C.startPrestigePack(s, size).ok) { decisions++; mark("paczka prestiżu " + size); }
    }
  }
  // P5: żywy stół — bot wybiera postawę z nastroju, wydaje Więź i pozwala
  // na senne przestawienie tylko po zapowiedzianym planie.
  if (C.liveTableUnlocked(s)) {
    mark("żywy stół odblokowany");
    const lv = s.layers.liveTable;
    const wantStance = lv.burn >= 55 ? "heal" : lv.satiety <= 35 ? "feed" : "train";
    if (lv.stance !== wantStance && C.chooseLivingStance(s, wantStance).ok) { decisions++; mark("postawa żywego stołu: " + wantStance); }
    if (lv.bond >= 2 && lv.burn >= 65 && C.spendBond(s, "soothe").ok) { decisions++; interventions++; mark("ukojenie żywego stołu"); }
    else if (lv.bond >= 5 && lv.anchorBalls <= 0 && lv.imprintSlot != null && C.spendBond(s, "anchor", lv.imprintSlot).ok) { decisions++; interventions++; mark("kotwica odcisku"); }
    if (!lv.dreamPlan && lv.dreamShifts < 1 && C.setLivingDreamAllowed(s, true).ok) { decisions++; mark("sen żywego stołu zapowiedziany"); }
  }
  // P6: ewolucja — bot hoduje różnorodność, stabilizuje znane linie,
  // odrzuca tylko monokulturę środka, gdy ma już 3+ cechy.
  if (C.evolutionUnlocked(s)) {
    mark("ewolucja odblokowana");
    const ev = s.layers.evolution;
    if (ev.pendingChoice) {
      const trait = ev.pendingChoice.trait;
      const cfg = C.evolutionConfig(s);
      const level = ev.traits[trait]?.level || 0;
      let choice = `breed:${trait}`;
      if (trait === "center" && cfg.diversity >= 3 && level >= 2) choice = `reject:${trait}`;
      else if (ev.biomass >= C.evolutionStabilizeCost(ev) + 2 && level >= 1) choice = `stabilize:${trait}`;
      const r = C.applyEvolutionChoice(s, choice);
      if (r.ok) { decisions++; if (choice.startsWith("stabilize")) interventions++;
        mark("generacja ewolucji: " + choice); }
    }
  }
  // P7: klauzule — bot negocjuje jak gracz: maks. 2 o dobrej prognozie,
  // inaczej świadoma odmowa. Decyzje liczone osobno od checklisty endgame.
  if (C.contractClausesUnlocked(s) && s.activeContract &&
      s.layers.contractClauses.boundContractId === s.activeContract.id &&
      !negotiatedContracts.has(s.activeContract.id)) {
    negotiatedContracts.add(s.activeContract.id);
    mark("klauzule kontraktów odblokowane");
    const offered = C.contractClausesConfig(s).offered.slice().sort((a, b) => b.forecast - a.forecast);
    let accepted = 0;
    for (const o of offered) {
      if (accepted < 2 && o.forecast >= 55 && C.applyContractClause(s, o.id).ok) {
        decisions++; accepted++; mark("klauzula przyjęta: " + o.id);
      }
    }
    if (accepted === 0 && C.applyContractClause(s, "refuse-all").ok) {
      decisions++; mark("klauzule: odmowa negocjacji");
    }
  }
  // P8: frakcje + reaktory — bot zobowiązuje się do Tkaczy (aim pod trasy),
  // potem zmienia na Archiwistów i rozwiązuje reaktory aktywną serią.
  // Ujście Precedensów/biomasy capowanych w endgame; negocjacje osobno.
  if (C.factionsUnlocked(s)) {
    mark("frakcje i reaktory odblokowane");
    const fa = s.layers.factions;
    if (fa.faction === "neutral" && fa.switches === 0 &&
        s.layers.contractClauses.precedent >= 2 && s.layers.evolution.biomass >= 1) {
      if (C.applyFaction(s, "weavers").ok) { decisions++; mark("zobowiązanie: Tkacze Tras"); }
    } else if (fa.faction === "weavers" && fa.commitmentBalls <= 0 && fa.cyclesDone >= 200 &&
        s.layers.contractClauses.precedent >= 8 && s.layers.evolution.biomass >= 5) {
      if (C.applyFaction(s, "archivists").ok) { decisions++; mark("zmiana zobowiązania: Archiwiści Cykli"); }
    }
    if (!fa.reactor && fa.cyclesDone < 300 && !(s.activeContract && s.activeContract.boss) &&
        !(s.mutationOffers || []).length &&
        s.layers.contractClauses.precedent >= 10 && s.layers.evolution.biomass >= 6) {
      const size = fa.packsDone === 0 && s.layers.contractClauses.precedent >= 25 && s.layers.evolution.biomass >= 12 ? 1000 : 100;
      if (C.applyStatisticalReactor(s, { size, risk: fa.faction === "archivists" ? "wild" : "balanced" }).ok) {
        decisions++; mark("reaktor statystyczny " + size);
      }
    }
    if (fa.faction !== "neutral" && (fa.standing[fa.faction] || 0) >= 6) {
      if (C.applyFaction(s, "action").ok) { decisions++; interventions++; }
    }
  }

  // P9: fabryka stołów — bot wybiera profil pod frakcję/ciepło, testuje
  // partię aktywną serią i decyduje wysyłka/złom/przeróbka po przyczynie wady.
  if (C.factoryUnlocked(s)) {
    mark("fabryka stołów odblokowana");
    const fc = s.layers.factory;
    if (fc.batch && fc.batch.phase === "decision") {
      const b = fc.batch;
      let action = "ship";
      if (b.defect && !b.reworked && b.quality >= 42 && s.parts >= 6 && s.layers.evolution.biomass >= 3) action = "rework";
      else if (b.defect) action = "scrap";
      else if (b.quality < 58) action = "scrap";
      if (C.applyFactoryChoice(s, action).ok) { decisions++; if (action === "rework") interventions++; mark("fabryka: decyzja partii " + action); }
    } else if (!fc.batch && fc.batchesDone < 6 && !(s.activeContract && s.activeContract.boss)) {
      const profile = s.layers.factions.faction === "weavers" ? "route"
        : s.layers.factions.faction === "guardians" || s.heat > 70 ? "cool"
        : s.heat < 40 ? "balanced" : "careful";
      if (s.parts >= 20 && s.layers.contractClauses.precedent >= 10 && s.layers.evolution.biomass >= 8 && s.coins >= 2000 && s.sparks >= 200) {
        if (C.applyFactoryChoice(s, "batch:50:" + profile).ok) { decisions++; mark("fabryka: partia 50 " + profile); }
      } else if (fc.decisions === 0 && C.applyFactoryChoice(s, "refuse").ok) {
        decisions++; mark("fabryka: odmowa jako strategia");
      }
    }
  }
  // P10: sny + Kompilator — hipotezy tylko z prawdziwego offline bota,
  // test aktywną serią, reguły z dodatnią prognozą, złe usuwane od ręki.
  if (C.dreamsUnlocked(s)) {
    mark("sny odblokowane");
    const d = s.layers.dreams;
    if (d.test && d.test.phase === "decision") {
      const action = d.test.hits >= d.test.target ? "confirm"
        : d.test.reinterpreted ? "abandon" : "reinterpret";
      if (C.applyDreamChoice(s, action).ok) { decisions++; if (action !== "confirm") interventions++; mark("sen: decyzja " + action); }
    } else if (!d.test && d.proposals.length && d.confirmed < 4) {
      const best = d.proposals.slice().sort((a, b) => b.forecast - a.forecast)[0];
      if (C.applyDreamChoice(s, "test:" + best.kind).ok) { decisions++; mark("sen: test " + best.kind); }
    } else if (!d.test && !d.proposals.length && d.decisions === 0 && C.applyDreamChoice(s, "refuse").ok) {
      decisions++; mark("sen: odmowa jako strategia");
    }
  }
  if (C.policyCompilerUnlocked(s)) {
    mark("Kompilator polityk odblokowany");
    const pc = s.layers.policyCompiler;
    if (pc.rules.length < 2 && pc.activated < 4 && s.parts >= 10 &&
        s.layers.contractClauses.precedent >= 4 && s.layers.evolution.biomass >= 2) {
      let best = null;
      for (const id of C.POLICY_RULE_IDS) {
        if (pc.rules.some((r) => r.id === id)) continue;
        const pv = C.previewPolicyRule(s, { id, charges: 2 });
        if (pv.ok && pv.canAfford && (!best || pv.forecast.chance > best.chance)) best = { id, chance: pv.forecast.chance };
      }
      if (best && best.chance >= 5 && C.applyPolicyRule(s, "add:" + best.id + ":2").ok) {
        decisions++; mark("Kompilator: reguła " + best.id);
      }
    }
  }
  // P11: konstytucja + czas — artykuł z najlepszą prognozą, czas pod ryzyko.
  if (C.constitutionUnlocked(s)) {
    mark("konstytucja odblokowana");
    const cn = s.layers.constitution;
    if (cn.rules.length === 0 && cn.adopted < 4 && s.parts >= 8 && s.layers.contractClauses.precedent >= 3) {
      let best = null;
      for (const id of C.CONSTITUTION_RULE_IDS) {
        const pv = C.previewConstitutionRule(s, id);
        if (pv.ok && pv.canAfford && (!best || pv.forecast > best.forecast)) best = { id, forecast: pv.forecast };
      }
      if (best && C.applyConstitutionRule(s, "add:" + best.id).ok) {
        decisions++; mark("konstytucja: artykuł " + best.id);
      }
    } else if (cn.decisions === 0 && C.applyConstitutionRule(s, "refuse").ok) {
      decisions++; mark("konstytucja: odmowa jako strategia");
    }
  }
  if (C.timeUnlocked(s)) {
    mark("czas lite odblokowany");
    const tm = s.layers.time;
    if (tm.mode === "normal" && tm.changes < 4 && s.parts >= 8) {
      const mode = s.heat > 70 ? "slow" : s.layers.dreams.lucidity >= 2 ? "rewind" : "fast";
      if (C.applyTimeChange(s, mode).ok) { decisions++; mark("czas: tryb " + mode); }
    }
  }
  // P12: kolaps + atlas — prawo z najlepszą prognozą, wpis po odkryciu.
  if (C.collapseUnlocked(s)) {
    mark("kolaps odblokowany");
    const cl = s.layers.collapse, at = s.layers.atlas;
    if (at.entries.length && !at.active && at.applied < 2 && s.parts >= 8) {
      if (C.applyAtlasEntry(s, at.entries[at.entries.length - 1]).ok) {
        decisions++; mark("atlas: wpis " + at.entries[at.entries.length - 1]);
      }
    } else if (!cl.active && cl.collapses < 2 && s.parts >= 10 && s.layers.contractClauses.precedent >= 3) {
      let best = null;
      for (const id of C.COLLAPSE_LAW_IDS) {
        const pv = C.previewCollapse(s, id);
        if (pv.ok && pv.canAfford && (!best || pv.forecast > best.forecast)) best = { id, forecast: pv.forecast };
      }
      if (best && C.applyCollapse(s, best.id).ok) {
        decisions++; mark("kolaps: prawo " + best.id);
      }
    } else if (cl.decisions === 0 && C.applyCollapse(s, "refuse").ok) {
      decisions++; mark("kolaps: odmowa jako strategia");
    }
  }
  // P13: rynek + pogoda — decyzja raz na epokę z prognozy cen/pogody.
  if (C.marketUnlocked(s)) {
    mark("rynek i pogoda odblokowane");
    const mk = s.layers.market, wt = s.layers.weather;
    if (mk.decisions < 6 && mk.tradesLeft === 3) {
      const pv = C.previewMarket(s);
      const choice = pv.prices.partsSell >= 28 && s.parts >= 15 ? "sell"
        : pv.prices.partsBuy <= 25 && s.coins >= pv.prices.partsBuy * 5 + 500 ? "buy"
        : pv.prices.nextSell < pv.prices.partsSell - 6 && s.parts >= 10 ? "hedge" : "refuse";
      if (C.applyMarketChoice(s, choice).ok) { decisions++; mark("rynek: " + choice); }
    }
    if (wt.decisions < 6 && wt.stance === "none") {
      const wv = C.previewWeather(s);
      const stance = (wv.forecast.current === "storm" || wv.forecast.current === "heatwave") && s.heat > 60 && s.parts >= 10
        ? "shelter" : (wv.forecast.current === "storm" || wv.forecast.current === "heatwave") ? "ride" : "none";
      if (C.applyWeatherChoice(s, stance).ok) { decisions++; mark("pogoda: postawa " + stance); }
    }
  }
  // P14: orbity/echa/wszechświaty — prawa z najlepszą prognozą.
  if (C.orbitsUnlocked(s)) {
    mark("orbity, echa i wszechświaty odblokowane");
    const ob = s.layers.orbits, ec = s.layers.echoes, un = s.layers.universes;
    if (un.decisions === 0 && s.parts >= 12 && s.layers.contractClauses.precedent >= 4) {
      const universe = s.heat > 70 ? "cold" : s.layers.topology.edges.length >= 3 ? "route" : "inverted";
      if (C.applyUniverse(s, universe).ok) { decisions++; mark("wszechświat: " + universe); }
    }
    if (!ob.active && ob.completed + ob.failures < 2 && s.parts >= 10 && s.layers.contractClauses.precedent >= 3) {
      let best = null;
      for (const id of C.ORBIT_IDS) {
        const pv = C.previewOrbit(s, id);
        if (pv.ok && pv.canAfford && (!best || pv.forecast > best.forecast)) best = { id, forecast: pv.forecast };
      }
      if (best && C.applyOrbit(s, best.id).ok) { decisions++; mark("orbita: " + best.id); }
    } else if (ob.decisions === 0 && C.applyOrbit(s, "refuse").ok) {
      decisions++; mark("orbita: odmowa jako strategia");
    }
    if (!ec.active && ec.completed + ec.failures < 2 && s.parts >= 10 && s.layers.contractClauses.precedent >= 3) {
      let best = null;
      for (const id of C.ECHO_IDS) {
        const pv = C.previewEcho(s, id);
        if (pv.ok && pv.canAfford && (!best || pv.forecast > best.forecast)) best = { id, forecast: pv.forecast };
      }
      if (best && C.applyEcho(s, best.id).ok) { decisions++; mark("echo: " + best.id); }
    }
  }
  // Boss Regulatora: reguła z najlepszą prognozą, interwencje w serii.
  if (C.bossRegulatorUnlocked(s)) {
    mark("boss Regulatora odblokowany");
    const br = s.layers.bossRegulator;
    if (br.active) {
      if (s.heat > 82 && br.active.vents < 3 && C.applyBossRegulator(s, "intervene:vent").ok) {
        decisions++; interventions++; mark("Regulator: wentylacja");
      } else if (br.active.progress >= 28 && br.active.hits < br.active.target && !br.active.anchored &&
          C.applyBossRegulator(s, "intervene:anchor").ok) {
        decisions++; interventions++; mark("Regulator: kotwica");
      }
    } else if (br.wins < 1 && br.decisions < 4 && s.parts >= 12 && s.layers.contractClauses.precedent >= 4) {
      let best = null;
      for (const id of C.REGULATOR_RULE_IDS) {
        const pv = C.previewBossRegulator(s, id);
        if (pv.ok && pv.canAfford && (!best || pv.forecast > best.forecast)) best = { id, forecast: pv.forecast };
      }
      if (best && C.applyBossRegulator(s, best.id).ok) { decisions++; mark("Regulator: reguła " + best.id); }
    } else if (br.decisions < 2 && C.applyBossRegulator(s, "refuse").ok) {
      decisions++; mark("Regulator: odmowa jako strategia");
    }
  }
  if (s.layers.recursion.depth >= 3 && s.heat > 78) C.spendDepth(s, "stabilize");
  else if (s.layers.recursion.depth >= 7 && !s.layers.recursion.echo) C.spendDepth(s, "echo");
  let changed = true, guard = 0;
  while (changed && guard++ < 60) {
    changed = false;
    if (s.activeContract && s.activeContract.boss) break;
    // Drzewa trwałe: kupuj, gdy waluta jest (nie blokuje monet).
    for (const treeId of ["sparks", "cores", "challenges"])
      for (const node of C.TREES[treeId].nodes)
        if (C.buyTreeNode(s, treeId, node.id).ok) { changed = true; mark("drzewo " + treeId + ": " + node.id); }
    // Generatory najpierw brakujace typy (inaczej badania/build zjadaja
    // monety i factory/aux nigdy nie wchodza przed prestizem).
    for (const g of Object.values(C.GENERATORS).sort((a,b)=>
        ((seen.generators.has(a.id))-(seen.generators.has(b.id))) || a.baseCost-b.baseCost)) {
      if (s.stage >= g.unlockStage && s.coins > C.generatorCost(s, g.id) + 120 &&
          (seen.generators.size >= Object.keys(C.GENERATORS).length || !seen.generators.has(g.id)))
        if (C.buyGenerator(s, g.id).ok) { changed = true; seen.generators.add(g.id); mark("generator: " + g.id); }
    }
    // Build: wszystkie pary, wybór pod bota (regen/cooling/sight/durability/negotiator).
    const buildPick = { supply: "regen", heat: "cooling", aim: "sight", workshop: "durability", contract: "negotiator" };
    for (const pair of C.UPGRADE_PAIRS)
      if (!s.upgrades[pair.id] && s.coins > pair.options[0].cost + 120)
        if (C.chooseUpgrade(s, pair.id, buildPick[pair.id]).ok) { changed = true; mark("build: " + pair.id); }
    // Badania: od najtańszych, z rezerwą na stawki.
    for (const node of [...C.TREES.research.nodes].sort((a, b) => a.cost - b.cost))
      if (!C.hasNode(s, "research", node.id) && s.coins > node.cost + 120)
        if (C.buyTreeNode(s, "research", node.id).ok) { changed = true; mark("badanie: " + node.id); }
    // Moduły: kupuj brakujące typy, stawiaj, naprawiaj.
    for (const m of Object.values(C.MODULES)) {
      if (s.stage >= m.unlockStage && !(s.ownedModules[m.id] > 0) && s.parts >= C.moduleCostParts(s, m.id))
        if (C.buyModule(s, m.id).ok) { changed = true; seen.modules.add(m.id); mark("moduł: " + m.id); }
    }
    for (const socket of C.SOCKETS) {
      if (!s.placedModules[socket.id]) {
        const type = Object.keys(C.MODULES).find((t) => C.availableModuleCount(s, t) > 0);
        if (type && C.placeModule(s, socket.id, type).ok) { changed = true; board = C.createBoard(s); }
      }
    }
    for (const socket of C.SOCKETS) {
      const placed = s.placedModules[socket.id];
      if (placed && placed.hp < C.moduleMaxHp(s, placed.type) * 0.3 && s.coins > 80)
        if (C.repairModule(s, socket.id).ok) changed = true;
    }
    // Materiały i dane badawcze.
    if (s.parts >= 6 && (s.materials.light || 0) < 8 && C.craftMaterial(s, "light").ok) changed = true;
    if (s.parts >= 6 && (s.materials.heavy || 0) < 8 && C.craftMaterial(s, "heavy").ok) changed = true;
    if (s.stage >= 2 && s.parts >= 8 && (s.materials.copper || 0) < 6 && C.craftMaterial(s, "copper").ok) changed = true;
    if ((s.researchData || 0) >= 6 && C.exchangeResearchData(s).ok) changed = true;
    // Mutacja 1 z 3.
    if ((s.mutationOffers || []).length && !s.activeContract) {
      const pref = ["cool_reactor", "gravity_well", "fragile_rich", "heavy_air_rich", "slick_pegs", "magnetic_drift", "edge_jackpot", "splitter_echo"];
      const pick = pref.find((id) => s.mutationOffers.includes(id)) || s.mutationOffers[0];
      if (C.chooseMutation(s, pick).ok) { changed = true; mark("mutacja aktywna: " + pick); }
    }
  }
  for (const t of Object.keys(s.ownedModules)) if (s.ownedModules[t] > 0) seen.modules.add(t);
  for (const g of Object.keys(s.generators)) if (s.generators[g] > 0) seen.generators.add(g);
}

function pickContract() {
  const score = (c) => (c.boss ? -1000 : 0) + ({ earn: 0, bet: 1, material: 2, heat: 3, precision: 5, sequence: 7 }[c.type] ?? 9) + c.stake / 50;
  const offer = [...s.offers].sort((a, b) => score(a) - score(b)).find((o) => s.coins >= o.stake);
  if (offer) C.startContract(s, offer.id);
  else if (s.coins < 30) { // farmienie bez kontraktu, aż stać na stawkę
    return false;
  }
  return !!s.activeContract;
}

function dropOne(automated) {
  const contract = s.activeContract;
  let material = "standard";
  if (contract && contract.type === "material" && (s.materials[contract.material] || 0) > 0) material = contract.material;
  else if ((s.materials.light || 0) > 3 && rng() < 0.35) material = "light";
  else if ((s.materials.copper || 0) > 2 && rng() < 0.15) material = "copper";
  const power = contract && contract.type === "heat" ? 0.8 : 0.32;
  const drop = C.consumeDrop(s, material, power, !!automated);
  if (!drop.ok) return false;
  drops++; if (automated) autoDrops++;
  let aimX = 86 + rng() * 55;
  // P6: bot celuje pod dowody cechy, jak gracz hodujący populację.
  if (!automated && C.evolutionUnlocked(s) && !s.layers.evolution.pendingChoice) {
    const ev = s.layers.evolution;
    const target = Object.keys(C.EVOLUTION_TRAITS)
      .filter((id) => (ev.traits[id]?.level || 0) < 3 && (ev.suppressed[id] || 0) <= ev.generation)
      .sort((a, b) => (ev.evidence[b] || 0) - (ev.evidence[a] || 0))[0];
    if (target === "center") aimX = 185 + rng() * 50;
    else if (target === "edge" || target === "route") aimX = drops % 2 ? 300 + rng() * 60 : 60 + rng() * 60;
    else if (target === "field") aimX = 150 + rng() * 120;
  }
  const fbatch = !automated ? s.layers.factory.batch : null;
  if (fbatch && fbatch.phase === "testing" && fbatch.profile === "route")
    aimX = drops % 2 ? 310 + rng() * 50 : 55 + rng() * 50;
  else if (fbatch && fbatch.phase === "testing" && fbatch.profile === "cool")
    aimX = 150 + rng() * 120;
  if (!automated && s.layers.factions.faction === "weavers" && !s.layers.topology.route)
    aimX = drops % 2 ? 310 + rng() * 50 : 55 + rng() * 50;
  const dreamTest = !automated ? s.layers.dreams.test : null;
  if (dreamTest && dreamTest.phase === "testing") {
    if (dreamTest.kind === "edge") aimX = drops % 2 ? 350 + rng() * 40 : 30 + rng() * 40;
    else if (dreamTest.kind === "center") aimX = 185 + rng() * 50;
    else if (dreamTest.kind === "cool") aimX = 150 + rng() * 120;
    else if (dreamTest.kind === "route") aimX = drops % 2 ? 310 + rng() * 50 : 55 + rng() * 50;
    else if (dreamTest.kind === "diversity") aimX = [50, 110, 170, 230, 290, 350, 210][drops % 7] + rng() * 20;
    else if (dreamTest.kind === "field") aimX = 160 + rng() * 100;
  }
  const clauseIds = !automated ? s.layers.contractClauses.active.map((e) => e.id) : [];
  if (clauseIds.includes("edge_duty")) aimX = drops % 2 ? 320 + rng() * 45 : 55 + rng() * 45;
  else if (clauseIds.includes("center_rival")) aimX = drops % 2 ? 290 + rng() * 65 : 65 + rng() * 65;
  else if (clauseIds.includes("slot_diversity")) aimX = [60, 140, 210, 280, 350][drops % 5] + rng() * 30 - 15;
  const route = s.layers.topology.route;
  if (!automated && route) aimX = route.id === "center" ? 175 + rng() * 70
    : route.id === "edge" ? (rng() < 0.5 ? 55 + rng() * 70 : 295 + rng() * 70)
    : (drops % 2 ? 285 + rng() * 70 : 65 + rng() * 70);
  const ball = C.createBall(s, { x: aimX, material, power, rng }); ball.reserved = !!drop.reserved;
  ball.automated = !!automated;
  ball.overheated = drop.overheated;
  if (drop.overheated) C.triggerOverheat(s);
  let steps = 0;
  while (!ball.settled && steps++ < 3000) C.stepBall(s, board, ball, 1 / 120, runtime);
  const flight = Math.max(2.4, steps / 120);
  activeSec += flight; C.tick(s, flight);
  const coins = C.payoutForBall(s, ball);
  let result = C.settleBall(s, { coins, slotIndex: ball.slotIndex, events: ball.events, material, heatAtSettle: s.heat, overheated: !!ball.overheated, contractId: ball.contractId, countsForContract: ball.countsForContract !== false,
    automated: !!automated, reserved: !!ball.reserved, fieldCrossings: ball.fieldCrossings || 0,
    topologyEdges: ball.topologyEdges || [], topologyNodes: ball.topologyNodes || [],
    topologyHits: ball.topologyHits || 0, topologyOverloads: ball.topologyOverloads || 0 });
  if (result.recursionPending) {
    mark("rekurencja: pierwsze wejście w głęboki slot");
    const pending = s.layers.recursion.pending;
    const cash = pending.phase === "choice1" && (s.heat > 78 || pending.heldCoins > 28 + s.stage * 6 || rng() < 0.22 ||
      (contract && (contract.type === "precision" || contract.type === "sequence")));
    if (cash) {
      result = C.cashOutRecursion(s);
    } else if (pending.phase === "innerReady" || C.beginRecursionDive(s).ok) {
      const inner = C.createInnerBall(s, { aimX: pending.slotIndex >= 3 ? 315 : 105, power: 0.32, rng });
      const innerBoard = C.createBoard(s, C.tableBlueprint(s, 1));
      let innerSteps = 0;
      while (inner && !inner.settled && innerSteps++ < 3000) C.stepBall(s, innerBoard, inner, 1 / 120, runtime);
      activeSec += Math.max(1.2, innerSteps / 120);
      const innerResult = C.settleInnerBall(s, inner);
      if (!innerResult.ok) throw new Error("Bot: mini-stół nie rozliczył kulki");
      result = !s.layers.recursion.pending ? innerResult
        : s.layers.recursion.pending.heldCoins <= 22 + s.stage * 5 && s.heat < 82
        ? C.resolveRecursionLevel2(s, rng)
        : C.cashOutRecursion(s);
    }
    if (s.layers.recursion.pending) throw new Error("Bot: pending rekurencji nie rozliczony");
  }
  if (result.contractResult && result.contractResult.stageAdvanced) board = C.createBoard(s);
  return true;
}

function wait(sec) { activeSec += sec; C.tick(s, sec); }
function offline(hours, mode) {
  C.setDutyMode(s, mode); seen.duty.add(mode);
  s.lastSavedAt = 0;
  const report = C.applyOffline(s, hours * 3600 * 1000);
  offlineSec += report.seconds; offlineCoins += report.coins; offlineParts += report.parts;
  if (report.liveTableDreamShift) { board = C.createBoard(s); mark("sen żywego stołu: moduł przestawiony"); }
  mark("dyżur offline: " + mode);
  return report;
}

const doctrines = ["controller", "gambler", "engineer", "alchemist"];
const galaxies = ["glass", "magnetic", "heavy", "twin"];
let run = 0, stuckDrops = 0, lastProgressMark = "";
const maxActive = 60 * 3600; // 60 h aktywnej gry bota jako bezpiecznik
while (activeSec < maxActive) {
  spend(); finite();
  // Kamienie milowe warstw
  if (s.contractsDone >= 1) mark("pierwszy kontrakt");
  if ((s.mutationOffers || []).length || s.activeMutation) mark("pierwsza mutacja 1 z 3");
  if (C.layerUnlocked(s, "idle")) mark("generatory idle");
  if (C.layerUnlocked(s, "duty")) mark("dyżur offline");
  if (C.layerUnlocked(s, "build")) mark("build");
  if (C.layerUnlocked(s, "research")) mark("badania");
  if (C.layerUnlocked(s, "fields")) mark("pola lokalne + łańcuch");
  if (C.layerUnlocked(s, "recursion")) mark("rekurencja lite odblokowana");
  if (C.layerUnlocked(s, "topology")) mark("topologia lite odblokowana");
  if (s.bossesDone >= 1) mark("boss etapu 1");
  if (s.stage >= 2) mark("etap 2");
  if (s.stage >= 5) mark("etap 5");
  if (s.stage >= 6) mark("etap 6");
  if (C.prestigeGain(s) > 0) mark("prestiż dostępny");
  if (s.prestiges >= 1) mark("pierwszy prestiż");
  if (s.cores >= 1 || s.galaxiesDone.length >= 1) mark("pierwszy Rdzeń");
  if (s.automation.unlocked) mark("automatyzacja");
  if (s.permanentMutations.length >= 1) mark("mutacja trwała");
  if (s.achievements.length >= 6) mark("wszystkie osiągnięcia");
  if (s.layers.contractClauses.fulfilled >= 6 && s.layers.contractClauses.decisions >= 10 &&
      s.layers.contractClauses.refused >= 2) mark("checklista klauzul P7 ukończona");
  if (s.layers.factions.decisions >= 3 && s.layers.factions.cyclesDone >= 300 &&
      s.layers.factions.packsDone >= 2) mark("checklista frakcji/reaktorów P8 ukończona");
  if (s.layers.factory.batchesDone >= 3 && s.layers.factory.shipped >= 1 &&
      s.layers.factory.decisions >= 6) mark("checklista fabryki P9 ukończona");
  if (s.layers.dreams.confirmed >= 2 && s.layers.dreams.decisions >= 4 &&
      s.layers.policyCompiler.activated >= 2 && s.layers.policyCompiler.triggers >= 1)
    mark("checklista snów/Kompilatora P10 ukończona");
  if (s.layers.constitution.adopted >= 2 && s.layers.constitution.decisions >= 3 &&
      s.layers.time.changes >= 2)
    mark("checklista konstytucji/czasu P11 ukończona");
  if (s.layers.collapse.collapses >= 1 && s.layers.collapse.decisions >= 2 &&
      s.layers.atlas.applied >= 1)
    mark("checklista kolapsu/atlasu P12 ukończona");
  if (s.layers.market.decisions >= 3 && s.layers.weather.decisions >= 3 &&
      s.layers.market.epoch >= 2)
    mark("checklista rynku/pogody P13 ukończona");
  if (s.layers.orbits.decisions >= 2 && s.layers.echoes.decisions >= 2 &&
      s.layers.universes.decisions >= 1 && (s.layers.orbits.completed + s.layers.echoes.completed) >= 1)
    mark("checklista orbit/ech/wszechświatów P14 ukończona");
  if (s.layers.bossRegulator.wins >= 1 && s.layers.bossRegulator.decisions >= 2)
    mark("checklista bossa Regulatora ukończona");

  const endgame =
    s.galaxiesDone.length >= 4 &&
    C.TREES.sparks.nodes.every((n) => C.hasNode(s, "sparks", n.id)) &&
    C.TREES.cores.nodes.every((n) => C.hasNode(s, "cores", n.id)) &&
    C.TREES.challenges.nodes.every((n) => C.hasNode(s, "challenges", n.id)) &&
    C.TREES.research.nodes.every((n) => C.hasNode(s, "research", n.id)) &&
    C.UPGRADE_PAIRS.every((p) => s.upgrades[p.id]) &&
    seen.modules.size >= 9 && seen.generators.size >= Object.keys(C.GENERATORS).length &&
    seen.doctrines.size >= 4 && s.permanentMutations.length >= 4 &&
    s.layers.topology.routesDone >= 6 && s.layers.topology.decisions >= 12 &&
    s.layers.scale.cyclesDone >= 1200 && s.layers.scale.packsDone >= 7 && s.layers.scale.policyChanges >= 2 &&
    s.layers.liveTable.requestsDone >= 3 && s.layers.liveTable.decisions >= 4 && s.layers.liveTable.interventions >= 1 &&
    s.layers.liveTable.dreamShifts >= 1 &&
    s.layers.evolution.generation >= 18 && s.layers.evolution.decisions >= 18 &&
    C.evolutionConfig(s).diversity >= 6 &&
    s.layers.contractClauses.fulfilled >= 6 && s.layers.contractClauses.decisions >= 10 &&
    s.layers.contractClauses.refused >= 2 &&
    s.layers.factions.decisions >= 3 && s.layers.factions.cyclesDone >= 300 &&
    s.layers.factions.packsDone >= 2 &&
    s.layers.factory.batchesDone >= 3 && s.layers.factory.shipped >= 1 &&
    s.layers.factory.decisions >= 6 &&
    s.layers.dreams.confirmed >= 2 && s.layers.dreams.decisions >= 4 &&
    s.layers.policyCompiler.activated >= 2 && s.layers.policyCompiler.triggers >= 1 &&
    s.layers.constitution.adopted >= 2 && s.layers.constitution.decisions >= 3 &&
    s.layers.time.changes >= 2 &&
    s.layers.collapse.collapses >= 1 && s.layers.collapse.decisions >= 2 &&
    s.layers.atlas.applied >= 1 &&
    s.layers.market.decisions >= 3 && s.layers.weather.decisions >= 3 &&
    s.layers.market.epoch >= 2 &&
    s.layers.orbits.decisions >= 2 && s.layers.echoes.decisions >= 2 &&
    s.layers.universes.decisions >= 1 && (s.layers.orbits.completed + s.layers.echoes.completed) >= 1 &&
    s.layers.bossRegulator.wins >= 1 && s.layers.bossRegulator.decisions >= 2 &&
    s.automation.unlocked;
  if (endgame) { mark("ENDGAME (checklista)"); break; }

  const permanentDone = s.galaxiesDone.length >= 4 &&
    C.TREES.sparks.nodes.every((n) => C.hasNode(s, "sparks", n.id)) &&
    C.TREES.cores.nodes.every((n) => C.hasNode(s, "cores", n.id)) &&
    C.TREES.challenges.nodes.every((n) => C.hasNode(s, "challenges", n.id));
  if (permanentDone && !s.activeContract) {
    // Endgame run: dokup badania/build/generatory, farmiąc idle i dyżury.
    mark("faza endgame (farmienie jednego biegu)");
    // Endgame ma być aktywny: dyżur tylko jako dodatek, potem kontrakty/zrzuty poniżej.
    if (offlineSec < 12 * 3600) { offline(1, "safe"); spend(); }
  }

  // Decyzja o prestiżu: po bossie etapu 5 (etap 6) albo gdy run się dłuży na etapie 5.
  const wantPrestige = !permanentDone && !s.activeContract && C.prestigeGain(s) > 0 &&
    (s.stage >= 6 || (s.stage >= 5 && s.signals === 0 && s.bossesDone >= 4 && run > 0 && s.galaxy === "none"));
  // Na etapie 6 najpierw kup brakujace generatory (aux_reactor), potem prestiz.
  const farmGenerators = s.stage >= 6 && seen.generators.size < Object.keys(C.GENERATORS).length;
  if ((wantPrestige || (!permanentDone && !s.activeContract && s.stage >= 6)) && !farmGenerators) {
    offline(1, ["safe", "experimental", "risky"][run % 3]);
    spend();
    const doctrine = doctrines[run % 4];
    const before = { sparks: s.sparks, theme: s.theme };
    const r = C.doPrestige(s, doctrine);
    if (r.ok) {
      run++; seen.doctrines.add(doctrine);
      if (s.theme !== before.theme) throw new Error("Prestiż zmienił motyw!");
      if (run <= 15) mark("prestiż #" + run + " (" + doctrine + ", +" + r.gain + " Iskier)");
      // Galaktyka na nowy bieg: najpierw niedokończone, potem farmienie Rdzeni.
      const galaxy = galaxies.find((g) => !s.galaxiesDone.includes(g)) || galaxies[run % 4];
      const gr = C.selectGalaxy(s, galaxy);
      if (gr.ok) { seen.galaxies.add(galaxy); mark("galaktyka: " + galaxy); }
      board = C.createBoard(s);
      continue;
    }
  }

  if (s.automation.unlocked && autoDrops < 5 && !s.activeContract && s.balls > 3) {
    s.automation.on = true;
    if (dropOne(true)) { mark("auto-zrzut automatyzacji"); continue; }
  }
  if (!s.activeContract) pickContract();
  if (s.automation.unlocked) s.automation.on = true;
  // Automatyzacja: czasem auto-zrzut poza kontraktem (jak w grze).
  if (s.automation.unlocked && !s.activeContract && s.balls > 3 && rng() < 0.2) {
    if (dropOne(true)) continue;
  }
  if (s.balls <= 0 || s.overheatLock > 0) { wait(Math.max(1, Math.min(15, C.regenSeconds(s)))); continue; }
  if (s.heat > 85) { if (s.balls > 2) C.ventHeat(s); wait(8); continue; }
  const progressMark = [s.stage, s.signals, s.contractsDone, s.prestiges, s.galaxiesDone.length, s.layers.evolution.generation, s.layers.liveTable.requestsDone, s.layers.scale.cyclesDone].join("/");
  if (progressMark !== lastProgressMark) { lastProgressMark = progressMark; stuckDrops = 0; }
  if (!dropOne(false)) { wait(5); continue; }
  if (++stuckDrops > 4000) { console.log("BOT UTKNĄŁ przy", progressMark, JSON.stringify({ stage: s.stage, coins: s.coins, parts: s.parts })); break; }
}

// Zapis/przeładowanie na późnym etapie + migracja
const savedText = JSON.stringify(s);
const reloaded = C.parseSave(savedText, null, Date.now());
const reloadOk = reloaded.theme === s.theme && reloaded.prestiges === s.prestiges &&
  reloaded.galaxiesDone.length === s.galaxiesDone.length && reloaded.cores === s.cores;
const legacy = C.parseSave(null, JSON.stringify({ coins: 999999, theme: "amoled", sparks: 5, highestStage: 9 }), 1000);

console.log("=== Pełna progresja bota (seed " + seed + ") ===");
for (const [name, m] of Object.entries(milestones)) console.log(name.padEnd(42), m.t, "(aktywny " + m.active + ", offline " + m.offline + ")");
console.log(JSON.stringify({
  czasGry: fmtT(now()), aktywny: fmtT(activeSec), offline: fmtT(offlineSec),
  ENDGAME_czas: { razem: fmtT(now()), aktywny: fmtT(activeSec), offline: fmtT(offlineSec),
    aktywnyProcent: Math.round(activeSec / Math.max(1, now()) * 1000) / 10 + "%",
    offlineProcent: Math.round(offlineSec / Math.max(1, now()) * 1000) / 10 + "%" },
  rekurencja: { ...s.layers.recursion, pending: undefined, archived: undefined },
  topologia: { binder: s.layers.topology.binder, edges: s.layers.topology.edges,
    membrane: s.layers.topology.membrane, traversals: s.layers.topology.traversals,
    overloads: s.layers.topology.overloads, routesDone: s.layers.topology.routesDone,
    routesFailed: s.layers.topology.routesFailed, decisions: s.layers.topology.decisions },
  skala: { policy: s.layers.scale.policy, threshold: s.layers.scale.threshold,
    cycles: s.layers.scale.cycles, cyclesDone: s.layers.scale.cyclesDone,
    packsDone: s.layers.scale.packsDone, sparksFromPacks: s.layers.scale.sparksFromPacks,
    gateStops: s.layers.scale.gateStops, policyChanges: s.layers.scale.policyChanges,
    lastReport: s.layers.scale.lastReport },
  zywyStol: { mood: s.layers.liveTable.lastMood, bond: s.layers.liveTable.bond,
    satiety: Math.round(s.layers.liveTable.satiety), burn: Math.round(s.layers.liveTable.burn),
    stance: s.layers.liveTable.stance, requestsDone: s.layers.liveTable.requestsDone,
    requestsFailed: s.layers.liveTable.requestsFailed, recoveries: s.layers.liveTable.recoveries,
    decisions: s.layers.liveTable.decisions, interventions: s.layers.liveTable.interventions,
    dreamShifts: s.layers.liveTable.dreamShifts, causes: s.layers.liveTable.lastCauses },
  ewolucja: { generation: s.layers.evolution.generation, diversity: C.evolutionConfig(s).diversity,
    traits: Object.fromEntries(C.evolutionConfig(s).traits.map(t => [t.def.id, t.level])),
    biomass: s.layers.evolution.biomass, decisions: s.layers.evolution.decisions,
    interventions: s.layers.evolution.interventions, failures: s.layers.evolution.failures,
    recoveries: s.layers.evolution.recoveries, parents: s.layers.evolution.parents.length },
  klauzule: { precedent: s.layers.contractClauses.precedent, accepted: s.layers.contractClauses.accepted,
    refused: s.layers.contractClauses.refused, fulfilled: s.layers.contractClauses.fulfilled,
    broken: s.layers.contractClauses.brokenTotal, recoveries: s.layers.contractClauses.recoveries,
    decisions: s.layers.contractClauses.decisions, interventions: s.layers.contractClauses.interventions },
  frakcje: { faction: s.layers.factions.faction, standing: s.layers.factions.standing,
    switches: s.layers.factions.switches, decisions: s.layers.factions.decisions,
    interventions: s.layers.factions.interventions, failures: s.layers.factions.failures,
    recoveries: s.layers.factions.recoveries, cyclesDone: s.layers.factions.cyclesDone,
    packsDone: s.layers.factions.packsDone, sparksFromReactor: s.layers.factions.sparksFromReactor,
    precedentSpent: s.layers.factions.precedentSpent, biomassSpent: s.layers.factions.biomassSpent },
  fabryka: { brand: s.layers.factory.brand, batchesDone: s.layers.factory.batchesDone,
    shipped: s.layers.factory.shipped, scrapped: s.layers.factory.scrapped, reworked: s.layers.factory.reworked,
    refused: s.layers.factory.refused, tablesShipped: s.layers.factory.tablesShipped,
    coinsFromFactory: s.layers.factory.coinsFromFactory, decisions: s.layers.factory.decisions,
    interventions: s.layers.factory.interventions, failures: s.layers.factory.failures,
    recoveries: s.layers.factory.recoveries, offlineReports: s.layers.factory.offlineReports },
  sny: { lucidity: s.layers.dreams.lucidity, insights: s.layers.dreams.insights,
    reports: s.layers.dreams.reports, confirmed: s.layers.dreams.confirmed,
    refused: s.layers.dreams.refused, decisions: s.layers.dreams.decisions,
    interventions: s.layers.dreams.interventions, failures: s.layers.dreams.failures,
    recoveries: s.layers.dreams.recoveries },
  kompilator: { rules: s.layers.policyCompiler.rules.map((r) => r.id),
    activated: s.layers.policyCompiler.activated, triggers: s.layers.policyCompiler.triggers,
    refused: s.layers.policyCompiler.refused, decisions: s.layers.policyCompiler.decisions,
    interventions: s.layers.policyCompiler.interventions, failures: s.layers.policyCompiler.failures,
    recoveries: s.layers.policyCompiler.recoveries },
  konstytucja: { rules: s.layers.constitution.rules.map((r) => r.id),
    legitimacy: s.layers.constitution.legitimacy, adopted: s.layers.constitution.adopted,
    fulfilled: s.layers.constitution.fulfilled, broken: s.layers.constitution.broken,
    refused: s.layers.constitution.refused, amended: s.layers.constitution.amended,
    decisions: s.layers.constitution.decisions, interventions: s.layers.constitution.interventions,
    failures: s.layers.constitution.failures, recoveries: s.layers.constitution.recoveries },
  czas: { mode: s.layers.time.mode, ballsLeft: s.layers.time.ballsLeft,
    changes: s.layers.time.changes, refused: s.layers.time.refused,
    rewinds: s.layers.time.rewinds, partsFromFast: s.layers.time.partsFromFast,
    decisions: s.layers.time.decisions, interventions: s.layers.time.interventions,
    failures: s.layers.time.failures, recoveries: s.layers.time.recoveries },
  kolaps: { collapses: s.layers.collapse.collapses, active: s.layers.collapse.active?.id || null,
    decisions: s.layers.collapse.decisions, interventions: s.layers.collapse.interventions,
    failures: s.layers.collapse.failures, recoveries: s.layers.collapse.recoveries,
    refused: s.layers.collapse.refused },
  atlas: { entries: s.layers.atlas.entries, applied: s.layers.atlas.applied,
    decisions: s.layers.atlas.decisions, interventions: s.layers.atlas.interventions,
    failures: s.layers.atlas.failures, recoveries: s.layers.atlas.recoveries },
  rynek: { epoch: s.layers.market.epoch, trades: s.layers.market.trades,
    decisions: s.layers.market.decisions, interventions: s.layers.market.interventions,
    failures: s.layers.market.failures, recoveries: s.layers.market.recoveries,
    refused: s.layers.market.refused, prices: C.previewMarket(s).prices },
  pogoda: { epoch: s.layers.weather.epoch, stance: s.layers.weather.stance,
    forecast: C.previewWeather(s).forecast, decisions: s.layers.weather.decisions,
    interventions: s.layers.weather.interventions, failures: s.layers.weather.failures,
    recoveries: s.layers.weather.recoveries, refused: s.layers.weather.refused },
  orbity: { active: s.layers.orbits.active?.id || null, completed: s.layers.orbits.completed,
    decisions: s.layers.orbits.decisions, interventions: s.layers.orbits.interventions,
    failures: s.layers.orbits.failures, recoveries: s.layers.orbits.recoveries },
  echa: { active: s.layers.echoes.active?.id || null, completed: s.layers.echoes.completed,
    decisions: s.layers.echoes.decisions, interventions: s.layers.echoes.interventions,
    failures: s.layers.echoes.failures, recoveries: s.layers.echoes.recoveries },
  wszechswiaty: { active: s.layers.universes.active, changes: s.layers.universes.changes,
    decisions: s.layers.universes.decisions, interventions: s.layers.universes.interventions,
    failures: s.layers.universes.failures, recoveries: s.layers.universes.recoveries },
  regulator: { active: s.layers.bossRegulator.active?.id || null, wins: s.layers.bossRegulator.wins,
    decisions: s.layers.bossRegulator.decisions, interventions: s.layers.bossRegulator.interventions,
    failures: s.layers.bossRegulator.failures, recoveries: s.layers.bossRegulator.recoveries,
    refused: s.layers.bossRegulator.refused, targetRelief: s.layers.bossRegulator.targetRelief },
  audytBoss: (() => { const chk = milestonesRaw["checklista bossa Regulatora ukończona"];
    const prevActive = 6.88 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    const manual = Math.max(1, drops - autoDrops);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: manual, autoKulki: autoDrops,
      udzialRecznychKulek: Math.round(manual / Math.max(1, drops) * 1000) / 10 + "%",
      bramkiEpizodow: s.layers.scale.gateStops,
      checklistaBossAktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      przyrostVsP14H: Math.round((activeSec - prevActive) / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP14: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  audytP14: (() => { const chk = milestonesRaw["checklista orbit/ech/wszechświatów P14 ukończona"];
    const prevActive = 6.82 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    const manual = Math.max(1, drops - autoDrops);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: manual, autoKulki: autoDrops,
      udzialRecznychKulek: Math.round(manual / Math.max(1, drops) * 1000) / 10 + "%",
      bramkiEpizodow: s.layers.scale.gateStops,
      checklistaP14AktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      przyrostVsP13H: Math.round((activeSec - prevActive) / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP13: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  audytP13: (() => { const chk = milestonesRaw["checklista rynku/pogody P13 ukończona"];
    const prevActive = 6.44 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    const manual = Math.max(1, drops - autoDrops);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: manual, autoKulki: autoDrops,
      udzialRecznychKulek: Math.round(manual / Math.max(1, drops) * 1000) / 10 + "%",
      bramkiEpizodow: s.layers.scale.gateStops,
      checklistaP13AktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      przyrostVsP12H: Math.round((activeSec - prevActive) / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP12: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  audytP12: (() => { const chk = milestonesRaw["checklista kolapsu/atlasu P12 ukończona"];
    const prevActive = 6.82 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    const manual = Math.max(1, drops - autoDrops);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: manual, autoKulki: autoDrops,
      udzialRecznychKulek: Math.round(manual / Math.max(1, drops) * 1000) / 10 + "%",
      bramkiEpizodow: s.layers.scale.gateStops,
      checklistaP12AktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      przyrostVsP11H: Math.round((activeSec - prevActive) / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP11: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  audytP11: (() => { const chk = milestonesRaw["checklista konstytucji/czasu P11 ukończona"];
    const prevActive = 6.78 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    const manual = Math.max(1, drops - autoDrops);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: manual, autoKulki: autoDrops,
      udzialRecznychKulek: Math.round(manual / Math.max(1, drops) * 1000) / 10 + "%",
      decyzjeZAutomatyzacjiMin50: "decyzje liczone tylko z akcji bota-gracza; automatyka nie podejmuje decyzji warstw",
      bramkiEpizodow: s.layers.scale.gateStops,
      checklistaP11AktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      przyrostVsP10H: Math.round((activeSec - prevActive) / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP10: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  audytP10: (() => { const chk = milestonesRaw["checklista snów/Kompilatora P10 ukończona"];
    const prevActive = 6.46 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: drops - autoDrops, bramkiEpizodow: s.layers.scale.gateStops,
      checklistaP10AktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP9: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null,
      wyjasnienieWzrostuP9: "checklista fabryki kończy się wcześnie; aktywny wzrost 4,04->6,46 h to dalsze kontrakty, paczki, reaktory i partie po checkliście, nie sama checklista" };
  })(),
  audytP9: (() => { const chk = milestonesRaw["checklista fabryki P9 ukończona"];
    const prevActive = 4.04 * 3600;
    const ext = Math.max(1, activeSec - prevActive);
    return { aktywneDecyzje: decisions, interwencje: interventions,
      negocjacjeKlauzulOsobno: negotiatedContracts.size,
      aktywneKulki: drops - autoDrops, bramkiEpizodow: s.layers.scale.gateStops,
      checklistaFabrykiAktywnyCzas: chk ? fmtT(chk.activeSec) : null,
      aktywnyCzasH: Math.round(activeSec / 360) / 10,
      decyzjeNaGodzineAktywna: Math.round(decisions / Math.max(0.01, activeSec / 3600)),
      udzialChecklistyWWydluzeniuVsP8: chk ? Math.round(Math.max(0, chk.activeSec - prevActive) / ext * 1000) / 10 + "%" : null };
  })(),
  decyzjeAktywne: decisions, interwencje: interventions,
  decyzjeNa35: Math.round(C.decisionRate(decisions, Math.max(1, drops - autoDrops)) * 10) / 10,
  interwencjeNa35: Math.round(C.decisionRate(interventions, Math.max(1, drops - autoDrops)) * 10) / 10,
  definicjaDecyzji: C.DECISION_DEFINITION,
  udzialAktywnejGryCzas: Math.round(activeSec / Math.max(1, now()) * 1000) / 10 + "%",
  monetyOffline: offlineCoins, czesciOffline: offlineParts,
  udzialOfflineWMonetachLifetime: Math.round(offlineCoins / Math.max(1, s.lifetimeCoins) * 1000) / 10 + "%",
  zrzuty: drops, autoZrzuty: autoDrops, prestize: s.prestiges, etap: s.stage, najwyzszyEtap: s.highestStage,
  kontrakty: s.contractsDone, oblane: s.contractsFailed, bossowie: s.bossesDone, przegrzania: s.overheats,
  monety: s.coins, czesci: s.parts, iskry: s.sparks, rdzenie: s.cores, zetony: s.challengeTokens,
  galaktyki: s.galaxiesDone, doktryny: [...seen.doctrines], moduly: [...seen.modules], generatory: s.generators,
  idle: C.idleRates(s), mutacjeTrwale: s.permanentMutations, osiagniecia: s.achievements,
  drzewa: Object.fromEntries(Object.entries(s.trees).map(([k, v]) => [k, v.length + "/" + C.TREES[k].nodes.length])),
  badaniaWBiegu: s.trees.research.length + "/" + C.TREES.research.nodes.length,
  build: s.upgrades, automatyzacja: s.automation,
  mistrzostwoModulow: Object.fromEntries(Object.entries(s.mastery.modules).map(([k, v]) => [k, C.masteryLevel(s, "modules", k)])),
  mistrzostwoMaterialow: Object.fromEntries(Object.entries(s.mastery.materials).map(([k, v]) => [k, C.masteryLevel(s, "materials", k)])),
  dyzury: [...seen.duty], zapisRozmiar: savedText.length, reloadOk, migracjaTheme: legacy.theme
}, null, 2));
if (!reloadOk) throw new Error("Reload późnego zapisu nie zgadza się");
if (!milestones["ENDGAME (checklista)"]) {
  const missing = [];
  if (seen.generators.size < Object.keys(C.GENERATORS).length) missing.push("generatory " + [...seen.generators].join(","));
  if (seen.modules.size < 9) missing.push("moduly " + seen.modules.size);
  if (s.layers.scale.cyclesDone < 1200) missing.push("scale.cycles " + s.layers.scale.cyclesDone);
  if (s.layers.factions.cyclesDone < 300) missing.push("factions.cycles " + s.layers.factions.cyclesDone);
  if (s.layers.evolution.generation < 18) missing.push("evolution.gen " + s.layers.evolution.generation);
  if (C.evolutionConfig(s).diversity < 6) missing.push("evolution.diversity " + C.evolutionConfig(s).diversity);
  if (!C.TREES.research.nodes.every((n) => C.hasNode(s, "research", n.id))) missing.push("research");
  if (!C.UPGRADE_PAIRS.every((p) => s.upgrades[p.id])) missing.push("build");
  throw new Error("Full sim nie doszedl do ENDGAME (cap czasu/stuck); brakuje: " + (missing.join("; ") || "inny warunek checklisty"));
}
finite();
console.log("FULL SIM DONE");
