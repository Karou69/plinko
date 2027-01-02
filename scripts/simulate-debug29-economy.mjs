// Debug29 ekonomia: idle dominance, offline split (cap na okres), Marka sink.
// Bramki (audyt debug27/28): idle share mediana <=40%, p90 <=55% (80 seedow,
// aktywna sesja etap 6); offline split vs jednorazowe <=1% monet/czesci/danych
// (1x12h vs 8x1.5h vs 48x15min oraz 1x8h vs 8x1h vs 48x10min, cap 6h i 12h);
// Marka sink i odmowa uzyte >=5/80 seedow. Exit 1 przy dowolnej bramce FAIL.
// Nie deklaruje finalu: full sim i telefon sa osobnymi bramkami.
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../src/core.js");

let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " " + detail : ""}`);
  if (!ok) failed++;
};
const pct = (x) => (x * 100).toFixed(1) + "%";
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

// ---------- 1. Offline split: cap na laczny okres, nie na rozliczenie ----------
function offlineState(cap12) {
  const s = C.defaultState(0);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 100; s.prestiges = 11;
  s.generators = { feeder: 20, sorter: 10, refinery: 5 };
  if (cap12) s.trees.cores = ["deep_offline"];
  s.lastSavedAt = 0;
  return s;
}
function offlineRun(cap12, stepsHours) {
  const s = offlineState(cap12);
  let t = 0, coins = 0, parts = 0, data = 0;
  for (const h of stepsHours) {
    t += h * 3600 * 1000;
    const r = C.applyOffline(s, t);
    coins += r.coins; parts += r.parts; data += r.researchData;
  }
  const repeat = C.applyOffline(s, t); // to samo rozliczenie drugi raz
  return { coins, parts, data, repeatCoins: repeat.coins, age: s.offlineAgeSeconds,
    period: s.offlinePeriodSeconds, state: s };
}
console.log("== Offline split (te same generatory/etap, tylko podzial rozliczen) ==");
for (const cap12 of [false, true]) {
  const capH = cap12 ? 12 : 6;
  for (const [label, single, splits] of [
    ["12h", [12], [["8x1.5h", Array(8).fill(1.5)], ["48x15min", Array(48).fill(0.25)]]],
    ["8h", [8], [["8x1h", Array(8).fill(1)], ["48x10min", Array(48).fill(1 / 6)]]]
  ]) {
    const base = offlineRun(cap12, single);
    for (const [splitLabel, steps] of splits) {
      const split = offlineRun(cap12, steps);
      const dCoins = base.coins ? (split.coins - base.coins) / base.coins : 0;
      const dParts = base.parts ? (split.parts - base.parts) / base.parts : 0;
      const dData = base.data ? (split.data - base.data) / base.data : 0;
      console.log(`cap${capH}h ${label}: 1x=${base.coins}c/${base.parts}p/${base.data}d ` +
        `${splitLabel}=${split.coins}c/${split.parts}p/${split.data}d ` +
        `delta monety ${pct(dCoins)} czesci ${pct(dParts)} dane ${pct(dData)} repeat=${split.repeatCoins}`);
      check(`offline split cap${capH}h ${label} ${splitLabel} <=1%`,
        Math.abs(dCoins) <= 0.01 && Math.abs(dParts) <= 0.01 && Math.abs(dData) <= 0.01 &&
        split.repeatCoins === 0,
        `dCoins=${pct(dCoins)}`);
    }
  }
}
// Okres resetuje aktywna gra (reczny zrzut), nie samo otwarcie/odebranie raportu.
{
  const s = offlineState(false);
  const first = C.applyOffline(s, 12 * 3600 * 1000);
  const checkin = C.applyOffline(s, 13 * 3600 * 1000); // check-in bez gry: okres wyczerpany
  s.balls = 10;
  const drop = C.consumeDrop(s, "standard", 0.35, false);
  const afterPlay = C.applyOffline(s, 14 * 3600 * 1000);
  console.log(`offline okres: 12h=${first.coins}c check-in+1h=${checkin.coins}c ` +
    `po recznym zrzucie +1h=${afterPlay.coins}c dropOk=${drop.ok}`);
  check("offline okres: check-in bez gry nie resetuje capu, reczny zrzut tak",
    first.coins > 0 && checkin.coins === 0 && drop.ok && afterPlay.coins > 0);
}

// ---------- 2. Idle share: aktywna sesja etap 6, 80 seedow, 4 persony ----------
const PERSONAS = [
  { id: "greedy", aim: [170, 250], power: [0.3, 0.6], reserve: 120, buy: true },
  { id: "saver", aim: [180, 240], power: [0.15, 0.4], reserve: 2000, buy: true },
  { id: "active", aim: [190, 230], power: [0.5, 0.9], reserve: 0, buy: false },
  { id: "contract", aim: [160, 260], power: [0.25, 0.5], reserve: 500, buy: true }
];
function idleSession(seed) {
  const persona = PERSONAS[seed % PERSONAS.length];
  const rng = C.mulberry32(seed * 7919 + 13);
  const s = C.defaultState(0);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 50; s.coins = 4000;
  s.parts = 60; s.materials = { heavy: 99, light: 99, copper: 99 };
  s.generators = { feeder: 5, sorter: 2 };
  s.balls = C.maxBalls(s); s.heat = 40;
  const board = C.createBoard(s);
  const coinsStart = s.coins;
  let spent = 0, idleCoins = 0, flightSec = 0, waitSec = 0, balls = 0;
  let decisions = 0, genBuys = 0, contracts = 0;
  const tickTracked = (dt, isWait) => {
    const before = s.coins;
    C.tick(s, dt);
    idleCoins += Math.max(0, s.coins - before);
    if (isWait) waitSec += dt; else flightSec += dt;
  };
  const spend = () => {
    if (!persona.buy) return;
    let changed = true, guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (const g of Object.values(C.GENERATORS)) {
        if (s.stage >= g.unlockStage && s.coins > C.generatorCost(s, g.id) + persona.reserve) {
          const cost = C.generatorCost(s, g.id);
          if (C.buyGenerator(s, g.id).ok) { spent += cost; genBuys++; decisions++; changed = true; }
        }
      }
    }
  };
  for (let i = 0; i < 210; i++) {
    if (i % 7 === 0) spend();
    if (!s.activeContract) {
      C.refreshOffers(s);
      const offer = s.offers.find((o) => !o.boss && s.coins >= o.stake);
      if (offer && C.startContract(s, offer.id).ok) { spent += offer.stake; contracts++; decisions++; }
    }
    if (s.balls <= 0) { tickTracked(Math.max(1, C.regenSeconds(s) - s.regenTimer), true); }
    if (s.heat > 85) { C.ventHeat(s); decisions++; tickTracked(8, true); }
    const power = persona.power[0] + rng() * (persona.power[1] - persona.power[0]);
    const drop = C.consumeDrop(s, "standard", power, false);
    if (!drop.ok) { tickTracked(5, true); continue; }
    balls++;
    const ball = C.createBall(s, {
      x: persona.aim[0] + rng() * (persona.aim[1] - persona.aim[0]),
      material: "standard", power, rng
    });
    ball.reserved = !!drop.reserved;
    let steps = 0;
    while (!ball.settled && steps++ < 900) C.stepBall(s, board, ball, 1 / 60, { bubbles: {}, rng });
    const flight = Math.max(1.2, steps / 60);
    tickTracked(flight + 0.56, false); // lot + przerwa decyzyjna 0.56s (audyt: lot3.45 wait0.56)
    C.settleBall(s, {
      coins: C.payoutForBall(s, ball), slotIndex: ball.slotIndex, events: ball.events,
      material: "standard", heatAtSettle: s.heat, automated: false,
      contractId: ball.contractId, countsForContract: ball.countsForContract !== false,
      reserved: !!ball.reserved, fieldCrossings: ball.fieldCrossings || 0,
      topologyEdges: ball.topologyEdges || [], topologyNodes: ball.topologyNodes || []
    });
    if (s.layers.recursion.pending) C.cashOutRecursion(s);
  }
  const totalGained = s.coins - coinsStart + spent;
  const sources = s.coinSources ? { ...s.coinSources } : null;
  return {
    seed, persona: persona.id, balls, idleCoins, totalGained,
    share: totalGained > 0 ? idleCoins / totalGained : 0,
    flightPerBall: flightSec / Math.max(1, balls), waitSec,
    activeSec: flightSec + waitSec, decisions, genBuys, contracts,
    generators: { ...s.generators }, idleRate: C.idleRates(s).coinsPerSec, sources
  };
}
console.log("\n== Idle share: 80 seedow x 210 recznych kulek, etap 6, kontrakty, zakupy person ==");
const sessions = [];
for (let seed = 1; seed <= 80; seed++) sessions.push(idleSession(seed));
const shares = sessions.map((r) => r.share).sort((a, b) => a - b);
const median = quantile(shares, 0.5), p90 = quantile(shares, 0.9);
for (const p of PERSONAS) {
  const rows = sessions.filter((r) => r.persona === p.id);
  const sh = rows.map((r) => r.share).sort((a, b) => a - b);
  console.log(`${p.id.padEnd(9)} n=${rows.length} idle share med=${pct(quantile(sh, 0.5))} ` +
    `p90=${pct(quantile(sh, 0.9))} idleRate koncowy med=${quantile(rows.map((r) => r.idleRate).sort((a, b) => a - b), 0.5).toFixed(2)}/s ` +
    `genBuys med=${quantile(rows.map((r) => r.genBuys).sort((a, b) => a - b), 0.5)}`);
}
const flightMed = quantile(sessions.map((r) => r.flightPerBall).sort((a, b) => a - b), 0.5);
const activeH = quantile(sessions.map((r) => r.activeSec).sort((a, b) => a - b), 0.5) / 3600;
const decPerH = quantile(sessions.map((r) => r.decisions / (r.activeSec / 3600)).sort((a, b) => a - b), 0.5);
console.log(`RAZEM idle share mediana=${pct(median)} p90=${pct(p90)} min=${pct(shares[0])} max=${pct(shares[shares.length - 1])}`);
console.log(`aktywny sklad: lot+0.56s/kulke med=${flightMed.toFixed(2)}s, sesja 210 kulek med=${activeH.toFixed(2)}h, ` +
  `decyzje (kontrakt/generator/vent) med=${decPerH.toFixed(0)}/h aktywna; checklisty w tej sesji nie mierzone`);
check("idle share mediana <=40%", median <= 0.40, pct(median));
check("idle share p90 <=55%", p90 <= 0.55, pct(p90));
// Liczniki zrodel: suma zrodel monet w sesji vs zysk calkowity (kontrakt netto
// ze stawka jest w spent, wiec zrodla brutto moga byc wyzsze o stawki).
{
  const withSources = sessions.filter((r) => r.sources);
  const idleFromSources = withSources.reduce((n, r) => n + (r.sources.idle || 0), 0);
  const idleTracked = withSources.reduce((n, r) => n + r.idleCoins, 0);
  console.log(`coinSources: sesje=${withSources.length}/80 idle ze zrodel=${idleFromSources} idle z tick=${idleTracked}`);
  check("coinSources.idle zgadza sie z tick", withSources.length === 80 && idleFromSources === idleTracked);
}
// Cap idle vs etap: legacy sufit min(stage,6) i cap wzgledem wyplaty kulki.
console.log("cap idle wg etapu (generatory 100 kazdy):");
for (const stage of [1, 2, 3, 6, 10, 20, 41, 96]) {
  const s = C.defaultState(0);
  s.stage = stage; s.highestStage = stage;
  s.generators = Object.fromEntries(Object.keys(C.GENERATORS).map((id) => [id, 100]));
  const bd = C.generatorBreakdown(s);
  console.log(` etap ${String(stage).padStart(2)}: idle=${C.idleRates(s).coinsPerSec.toFixed(2)}/s ` +
    `cap=${bd.capCoinsPerSec.toFixed(2)}/s czesci=${C.idleRates(s).partsPerMin.toFixed(2)}/min ` +
    `expectedPayout=${C.expectedPayout(s, "standard", 0.35).toFixed(2)}`);
}
{
  const s = C.defaultState(0);
  s.stage = 41; s.highestStage = 41;
  s.generators = Object.fromEntries(Object.keys(C.GENERATORS).map((id) => [id, 100]));
  check("idle cap etap41 << 850/s (stary cap 30+stage*20)", C.idleRates(s).coinsPerSec < 20,
    C.idleRates(s).coinsPerSec.toFixed(2) + "/s");
  const capped = C.defaultState(0);
  capped.stage = 6; capped.highestStage = 6; capped.contractsDone = 50; capped.coins = 1e9;
  capped.generators = { feeder: 50, sorter: 50, refinery: 50, laboratory: 50, factory: 50, aux_reactor: 50 };
  const buy = C.buyGenerator(capped, "feeder");
  check("zakup generatora przy pelnym capie zablokowany bez kosztu",
    !buy.ok && capped.coins === 1e9, buy.reason || "");
}

// ---------- 3. Marka: sink vs odmowa, 80 seedow parami ----------
function factoryRun(seed, policy) {
  const rng = C.mulberry32(seed * 104729 + 7);
  const s = C.defaultState(0);
  s.stage = 5; s.highestStage = 5; s.contractsDone = 48; s.prestiges = 7;
  s.coins = 20000; s.parts = 80; s.sparks = 3000; s.heat = 40;
  s.layers.contractClauses.precedent = 50;
  s.layers.evolution.biomass = 40;
  s.layers.factory.brand = [3, 6, 9][seed % 3];
  s.layers.factory.batchesDone = 2; s.layers.factory.shipped = 3;
  const profiles = C.FACTORY_PROFILE_IDS;
  const profile = profiles[seed % profiles.length];
  const coins0 = s.coins, parts0 = s.parts, brand0 = s.layers.factory.brand;
  const sparks0 = s.sparks, prec0 = s.layers.contractClauses.precedent, bio0 = s.layers.evolution.biomass;
  const size = [10, 50, 50, 200][seed % 4];
  let sinkUses = 0, refusals = 0, reworks = 0, scraps = 0, ships = 0;
  const testBalls = (n) => {
    for (let i = 0; i < n; i++) {
      C.settleBall(s, { coins: 5, slotIndex: Math.floor(rng() * 7), events: [],
        material: "copper", heatAtSettle: 40, automated: false,
        countsForContract: true, topologyEdges: ["a", "b"] });
      if (s.layers.recursion.pending) C.cashOutRecursion(s);
    }
  };
  const batch = C.applyFactoryChoice(s, `batch:${size}:${profile}`);
  if (!batch.ok) return { seed, policy, ok: false, reason: batch.reason };
  let guard = 0;
  while (s.layers.factory.batch && s.layers.factory.batch.phase === "testing" && guard++ < 30) testBalls(1);
  const b = s.layers.factory.batch;
  if (b && b.phase === "decision") {
    if (!b.defect) {
      if (C.applyFactoryChoice(s, "ship").ok) ships++;
    } else if (policy === "brand") {
      const r = C.applyFactoryChoice(s, "brand:rework");
      if (r.ok) { sinkUses++; reworks++; }
      else if (C.applyFactoryChoice(s, "rework").ok) reworks++;
      guard = 0;
      while (s.layers.factory.batch && s.layers.factory.batch.phase === "testing" && guard++ < 30) testBalls(1);
      if (s.layers.factory.batch && C.applyFactoryChoice(s, "ship").ok) ships++;
    } else { // refusal: zlomu zamiast wysylki/przerobki wadliwej partii
      if (C.applyFactoryChoice(s, "scrap").ok) { scraps++; refusals++; }
    }
  }
  const dCoins = s.coins - coins0, dParts = s.parts - parts0;
  // Wycena zgodna z personami P9: czesc=5, Marka=18, Precedens/biomasa=8, Iskra=1.
  const net = dCoins + 5 * dParts + 18 * (s.layers.factory.brand - brand0)
    - 8 * (prec0 - s.layers.contractClauses.precedent)
    - 8 * (bio0 - s.layers.evolution.biomass) - (sparks0 - s.sparks);
  return { seed, policy, ok: true, profile, size, defect: !!(b && b.defect),
    dCoins, dParts, brandEnd: s.layers.factory.brand,
    brandSpent: s.layers.factory.brandSpent || 0,
    net, sinkUses, refusals, reworks, scraps, ships };
}
console.log("\n== Marka: 80 seedow, polityka brand:rework vs odmowa (zlom wadliwej) ==");
let brandWins = 0, refusalWins = 0, ties = 0, sinkTotal = 0, refusalTotal = 0, defects = 0;
let brandNet = 0, refusalNet = 0;
for (let seed = 1; seed <= 80; seed++) {
  const brand = factoryRun(seed, "brand");
  const refusal = factoryRun(seed, "refusal");
  if (!brand.ok || !refusal.ok) { console.log(`seed ${seed} FAIL start`, brand.reason, refusal.reason); failed++; continue; }
  sinkTotal += brand.sinkUses; refusalTotal += refusal.refusals;
  if (brand.defect) defects++;
  brandNet += brand.net; refusalNet += refusal.net;
  if (brand.net > refusal.net) brandWins++;
  else if (refusal.net > brand.net) refusalWins++;
  else ties++;
}
console.log(`wadliwe partie=${defects}/80 sink brand:rework uzyc=${sinkTotal} odmow(zlom)=${refusalTotal}`);
console.log(`netto (wycena P9: czesc=5, Marka=18, Precedens/biomasa=8): brand srednia=${(brandNet / 80).toFixed(1)} ` +
  `odmowa srednia=${(refusalNet / 80).toFixed(1)}; wygrane brand=${brandWins}/80 odmowa=${refusalWins}/80 remisy=${ties}`);
check("Marka sink uzyty >=5/80", sinkTotal >= 5, String(sinkTotal));
check("odmowa (zlom wadliwej) >=5/80", refusalTotal >= 5, String(refusalTotal));
check("Marka nie dominuje (<=60% seedow)", brandWins <= 48, `brand=${brandWins}/80`);
check("obie polityki wygrywaja czesc seedow", brandWins >= 5 && refusalWins >= 5,
  `brand=${brandWins} odmowa=${refusalWins}`);
// Exploity Marki: spam bez Marki/partii, podwojne wydanie.
{
  const s = C.defaultState(0);
  s.stage = 5; s.contractsDone = 48; s.coins = 20000; s.parts = 80; s.sparks = 3000;
  s.layers.contractClauses.precedent = 50; s.layers.evolution.biomass = 40;
  const noBatch = C.applyFactoryChoice(s, "brand:rework");
  s.layers.factory.brand = 2;
  C.applyFactoryChoice(s, "batch:50:balanced");
  for (let i = 0; i < 12 && s.layers.factory.batch.phase === "testing"; i++)
    C.settleBall(s, { coins: 5, slotIndex: 1, events: [], material: "copper",
      heatAtSettle: 40, automated: false, countsForContract: true, topologyEdges: ["a", "b"] });
  const poor = C.applyFactoryChoice(s, "brand:rework");
  check("brand:rework bez partii / bez 5 Marki odrzucone bez kosztu",
    !noBatch.ok && !poor.ok && s.layers.factory.brand === 2,
    `${noBatch.reason || ""} | ${poor.reason || ""}`);
}

console.log(failed ? `\nDEBUG29 ECONOMY FAIL (${failed} bramek)` : "\nDEBUG29 ECONOMY OK (bramki idle/offline/Marka; final osobno)");
process.exit(failed ? 1 : 0);
