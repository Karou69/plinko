import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const C = require("../src/core.js");

test("nowa gra nie zalewa kulkami", () => {
  const s = C.defaultState(0);
  assert.equal(s.balls, 6);
  assert.equal(C.maxBalls(s), 6);
  assert.equal(C.regenSeconds(s), 10);
  assert.equal(C.maxActiveBalls(s), 3);
  assert.equal(s.offers.length, 3);
  assert.equal(s.automation.unlocked, false);
});

test("migracja starego zapisu zachowuje postęp w skali", () => {
  const legacy = JSON.stringify({
    coins: 5000000, sparks: 21, cores: 2, highestStage: 18,
    achievements: ["a", "b", "c", "d", "e"]
  });
  const s = C.parseSave(null, legacy, 1000);
  assert.equal(s.migratedFrom, "plinko_imperium_ad_v7");
  assert.equal(s.sparks, 21);
  assert.equal(s.cores, 2);
  assert.ok(s.coins > 42 && s.coins <= 942);
  assert.ok(s.parts >= 9);
  assert.ok(s.stage >= 2 && s.stage <= 6);
  assert.equal(s.offers.length, 3);
});

test("motyw AMOLED: domyślny AMOLED, migracja i sanityzacja", () => {
  assert.equal(C.defaultState(0).theme, "amoled");
  const legacy = JSON.stringify({ coins: 100, theme: "amoled" });
  assert.equal(C.parseSave(null, legacy, 1000).theme, "amoled");
  assert.equal(C.sanitizeState({ theme: "amoled" }, 1000).theme, "amoled");
  assert.equal(C.sanitizeState({ theme: "neon" }, 1000).theme, "amoled");
  assert.equal(C.sanitizeState({}, 1000).theme, "amoled");
  assert.equal(C.sanitizeState({ theme: "dark" }, 1000).theme, "dark", "zapisany dark zostaje");
});

test("uszkodzony zapis daje nową grę, nie crash", () => {
  const s = C.parseSave("{zepsuty", "{też zepsuty", 1000);
  assert.equal(s.version, C.SAVE_VERSION);
  assert.equal(s.balls, 6);
  const weird = C.sanitizeState({ coins: -50, balls: 9999, heat: 500, stage: "x", placedModules: { zzz: { type: "bumper" } } }, 1000);
  assert.equal(weird.coins, 0);
  assert.ok(weird.balls <= C.maxBalls(weird));
  assert.equal(weird.heat, 100);
  assert.deepEqual(weird.placedModules, {});
});

test("kontrakt: stawka, sukces i sygnał", () => {
  const s = C.defaultState(0);
  s.contractSeed = 42;
  C.refreshOffers(s);
  const offer = s.offers.find((o) => o.type === "earn") || s.offers[0];
  const coinsBefore = s.coins;
  assert.equal(C.startContract(s, offer.id).ok, true);
  assert.equal(s.coins, coinsBefore - offer.stake);
  s.activeContract.type = "earn";
  s.activeContract.target = 10;
  const result = C.settleBall(s, { coins: 12, slotIndex: 3, events: ["bumper"], material: "standard", heatAtSettle: 30, contractId: s.activeContract.id });
  assert.equal(result.contractResult.success, true);
  assert.equal(s.signals, 1);
  assert.equal(s.contractsDone, 1);
  assert.equal(s.offers.length, 3);
});

test("kontrakt: porażka zabiera stawkę", () => {
  const s = C.defaultState(0);
  const offer = s.offers[0];
  C.startContract(s, offer.id);
  s.activeContract.ballsLeft = 1;
  s.activeContract.target = 999999;
  s.activeContract.rule = null;
  const coinsBefore = s.coins;
  const result = C.settleBall(s, { coins: 1, slotIndex: 0, events: [], material: "standard", heatAtSettle: 10, contractId: s.activeContract.id });
  assert.equal(result.contractResult.success, false);
  assert.equal(s.coins, coinsBefore + 1);
  assert.equal(s.contractsFailed, 1);
});

test("ciepło: zrzut grzeje, upust chłodzi kosztem kulki", () => {
  const s = C.defaultState(0);
  const ballsBefore = s.balls;
  const drop = C.consumeDrop(s, "standard", 1, false);
  assert.equal(drop.ok, true);
  assert.ok(s.heat > 12);
  assert.equal(s.balls, ballsBefore - 1);
  const vent = C.ventHeat(s);
  assert.equal(vent.ok, true);
  assert.equal(s.heat, 0);
});

test("budowa stołu: postawienie, zdjęcie i rozbiórka modułu", () => {
  const s = C.defaultState(0);
  s.ownedModules.rotor = 1;
  assert.equal(C.placeModule(s, "s0", "rotor").ok, true);
  assert.equal(C.availableModuleCount(s, "rotor"), 0);
  assert.equal(C.removeModule(s, "s0", false).ok, true);
  assert.equal(C.availableModuleCount(s, "rotor"), 1);
  C.placeModule(s, "s0", "rotor");
  const partsBefore = s.parts;
  const scrap = C.removeModule(s, "s0", true);
  assert.equal(scrap.ok, true);
  assert.ok(s.parts > partsBefore);
});

test("drzewa: wymagania wstępne i waluty", () => {
  const s = C.defaultState(0);
  s.coins = 10000; s.stage = 3; s.highestStage = 3; s.contractsDone = 8; s.prestiges = 1;
  assert.equal(C.buyTreeNode(s, "research", "ball_silo").ok, false);
  assert.equal(C.buyTreeNode(s, "research", "fast_feeder").ok, true);
  assert.equal(C.buyTreeNode(s, "research", "ball_silo").ok, true);
  assert.equal(C.maxBalls(s), 8);
  s.sparks = 3;
  assert.equal(C.buyTreeNode(s, "sparks", "big_magazine").ok, true);
  assert.equal(C.maxBalls(s), 12);
});

test("idle i offline z raportem oraz limitem", () => {
  const s = C.defaultState(0);
  s.stage = 3; s.highestStage = 3; s.coins = 10000; s.contractsDone = 8;
  assert.equal(C.buyGenerator(s, "feeder").ok, true);
  const rates = C.idleRates(s);
  assert.ok(rates.coinsPerSec > 0);
  s.lastSavedAt = 0;
  const report = C.applyOffline(s, 3600 * 1000);
  assert.equal(report.seconds, 3600);
  assert.ok(report.coins > 0);
  assert.equal(report.efficiency, 0.18);
  // Debug29: cap na okres od ręcznego zrzutu: po rozliczonej 1 h zostaje 5 h.
  s.lastSavedAt = 0;
  const capped = C.applyOffline(s, 100 * 3600 * 1000);
  assert.equal(capped.capped, true);
  assert.equal(capped.seconds, 5 * 3600);
  s.balls = 5;
  assert.equal(C.consumeDrop(s, "standard", 0.35, false).ok, true);
  s.lastSavedAt = 0;
  assert.equal(C.applyOffline(s, 100 * 3600 * 1000).seconds, 6 * 3600);
});

test("prestiż wymaga progu i zachowuje drzewa trwałe", () => {
  const s = C.defaultState(0);
  assert.equal(C.prestigeGain(s), 0);
  s.stage = 5; s.highestStage = 5; s.runCoins = 13000; s.sparks = 3; s.contractsDone = 8;
  C.buyTreeNode(s, "sparks", "big_magazine");
  s.coins = 5000;
  C.buyTreeNode(s, "research", "fast_feeder");
  const result = C.doPrestige(s, "engineer");
  assert.equal(result.ok, true);
  assert.equal(s.stage, 1);
  assert.equal(s.doctrine, "engineer");
  assert.equal(C.hasNode(s, "sparks", "big_magazine"), true);
  assert.equal(C.hasNode(s, "research", "fast_feeder"), false);
  assert.equal(s.prestiges, 1);
});

test("fizyka: kulka spada do slotu i buduje wartość", () => {
  const s = C.defaultState(0);
  const board = C.createBoard(s);
  const rng = C.mulberry32(7);
  const runtime = { bubbles: {}, rng };
  const ball = C.createBall(s, { x: 210, material: "standard", power: 0.35, rng });
  let steps = 0;
  while (!ball.settled && steps < 3000) {
    C.stepBall(s, board, ball, 1 / 120, runtime);
    steps++;
  }
  assert.equal(ball.settled, true);
  assert.ok(ball.slotIndex >= 0 && ball.slotIndex <= 6);
  assert.ok(C.payoutForBall(s, ball) >= 0);
});

test("fizyka anti-stuck: balans na kolku i pionowe petle modulow nie zamieraja", () => {
  const run = (setup, opts) => {
    const s = C.defaultState(0);
    if (setup) setup(s);
    const board = C.createBoard(s);
    const ball = C.createBall(s, { x: 210, material: "standard", power: 0, rng: () => 0.5, ...opts });
    for (const k of ["x", "y", "vx", "vy"]) if (opts[k] !== undefined) ball[k] = opts[k];
    let timeout = false;
    while (!ball.settled && ball.age < 20) {
      if (C.stepBall(s, board, ball, 1 / 120, { bubbles: {}, rng: C.mulberry32(1) }).includes("timeout_slot")) timeout = true;
    }
    assert.equal(ball.settled, true);
    assert.equal(timeout, false, "bez timeoutu 18 s");
    assert.ok(ball.age <= 10, "rozliczenie <=10 s, age=" + ball.age);
    return ball;
  };
  // Etap 1, dokladna symetria nad kolkami pierwszego rzedu (screenshot Kamila).
  for (const material of ["standard", "heavy", "copper"]) {
    for (const x of [48, 104, 160, 272, 328]) run(null, { material, x, vx: 0, vy: 45 });
  }
  // Pionowa petla na module srodkowym kazdego typu.
  for (const type of Object.keys(C.MODULES)) {
    run((s) => { s.placedModules = { s1: { type, hp: 99 } }; }, { x: 210, y: 60, vx: 0, vy: 60 });
  }
  // Pola sticky/mirror/well w srodku, vx=0.
  for (const law of Object.keys(C.FIELD_LAWS)) {
    run((s) => {
      s.layers.fields.enabled = true; s.layers.fields.law = law; s.layers.fields.zone = "center";
    }, { x: 210, vx: 0, vy: 60 });
  }
});

test("mutacje: oferta 1 z 3, wybór i odblokowanie po kontrakcie", () => {
  const state = C.defaultState(1700000000000);
  state.mutationOffers = C.generateMutationOffers(state);
  assert.equal(state.mutationOffers.length, 3);
  assert.equal(new Set(state.mutationOffers).size, 3);
  const picked = state.mutationOffers[0];
  assert.equal(C.chooseMutation(state, picked).ok, true);
  assert.equal(state.activeMutation, picked);
  const offer = state.offers[0];
  C.startContract(state, offer.id);
  C.finishContract(state, true);
  assert.ok(state.permanentMutations.includes(picked));
});

test("pierwsza mutacja po drugim kontrakcie, przed bossem", () => {
  const s = C.defaultState(0);
  s.coins = 500;
  C.startContract(s, s.offers[0].id);
  C.finishContract(s, true);
  assert.equal(s.mutationOffers.length, 0);
  C.startContract(s, s.offers[0].id);
  const result = C.finishContract(s, true);
  assert.equal(s.bossesDone, 0);
  assert.equal(s.mutationOffers.length, 3);
  assert.match(result.message, /Pierwsza mutacja/);
  assert.match(C.currentGoal(s).title, /Wybierz mutację/);
});

test("dyżur offline: tryby dają różne nagrody i histogram", () => {
  function run(mode) {
    const state = C.defaultState(1700000000000);
    state.stage = 4; state.highestStage = 4; state.contractsDone = 8;
    state.generators = { feeder: 20, sorter: 10 };
    C.setDutyMode(state, mode);
    state.lastSavedAt = 1700000000000;
    return C.applyOffline(state, 1700000000000 + 4 * 3600 * 1000);
  }
  const safe = run("safe");
  const experimental = run("experimental");
  const risky = run("risky");
  assert.ok(safe.coins > experimental.coins);
  assert.ok(experimental.researchData > safe.researchData);
  assert.ok(risky.parts >= safe.parts);
  assert.equal(safe.histogram.length, 7);
  assert.ok(safe.histogram.reduce((a, b) => a + b, 0) > 0);
  assert.ok(safe.calibrationTarget > 0);
});

test("kontrakt zakładu na rozkład liczy strefę slotów", () => {
  const state = C.defaultState(1700000000000);
  state.activeContract = {
    id: "bet1", type: "bet", boss: false, rule: null, title: "Zakład", desc: "",
    stake: 0, rewardCoins: 10, rewardParts: 1, ballsLeft: 7, ballsTotal: 7,
    progress: 0, target: 3, material: null, sequence: null, zone: "center", edges: 0, edgeLimit: 99, stage: 1
  };
  C.settleBall(state, { coins: 5, slotIndex: 3, material: "standard", heatAtSettle: 10, events: [], contractId: "bet1" });
  C.settleBall(state, { coins: 5, slotIndex: 0, material: "standard", heatAtSettle: 10, events: [], contractId: "bet1" });
  assert.equal(state.activeContract.progress, 1);
});

test("kulka z innego kontraktu i bliźniak nie zjadają limitu", () => {
  const s = C.defaultState(0);
  C.startContract(s, s.offers[0].id);
  const left = s.activeContract.ballsLeft;
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [], contractId: "inny", countsForContract: true });
  assert.equal(s.activeContract.ballsLeft, left);
  assert.equal(s.activeContract.progress, 0);
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [], contractId: s.activeContract.id, countsForContract: false });
  assert.equal(s.activeContract.ballsLeft, left);
});

test("uszkodzony kontrakt w zapisie nie daje NaN", () => {
  const s = C.sanitizeState({ coins: 100, offers: [{ id: "x" }], activeContract: { type: "earn" } }, 1000);
  assert.equal(s.offers.length, 0);
  assert.ok(Number.isFinite(s.activeContract.ballsLeft));
  assert.ok(Number.isFinite(s.activeContract.target));
});

test("Rdzenie są powtarzalne, prestiż blokuje aktywny kontrakt", () => {
  const s = C.defaultState(0);
  s.stage = 5; s.galaxy = "glass"; s.prestiges = 1;
  s.activeContract = { id: "boss1", type: "earn", boss: true, stage: 5, stake: 0, ballsLeft: 1, totalBalls: 9, progress: 999, target: 10, edges: 0, edgeLimit: 2, rewardCoins: 10, rewardParts: 1, sequence: [], seqIndex: 0, material: "standard", title: "Boss", desc: "" };
  assert.equal(C.doPrestige(s, "controller").ok, false);
  C.finishContract(s, true);
  assert.equal(s.cores, 1);
});

test("stopniowe odblokowywanie warstw i cel bieżący", () => {
  const s = C.defaultState(0);
  const atStart = Object.fromEntries(C.layerUnlocks(s).map((l) => [l.id, l.unlocked]));
  assert.equal(atStart.contracts, true);
  assert.equal(atStart.table, false);
  assert.equal(atStart.idle, false);
  assert.equal(atStart.prestige, false);
  assert.equal(atStart.galaxies, false);
  assert.match(C.currentGoal(s).title, /Upuść pierwszą kulkę/);
  assert.match(C.currentGoal(s).next, /Budowa stołu/);
  assert.equal(C.currentGoal(s).progress.current, 0);
  assert.equal(C.currentGoal(s).action.tab, "contracts");
  s.contractsDone = 1;
  assert.equal(C.layerUnlocked(s, "table"), true);
  assert.equal(C.layerUnlocked(s, "materials"), true);
  assert.equal(C.layerUnlocked(s, "mutations"), false);
  s.contractsDone = 2;
  assert.equal(C.layerUnlocked(s, "mutations"), true);
  s.signals = 3;
  assert.equal(C.layerUnlocked(s, "boss"), true);
  assert.match(C.currentGoal(s).title, /Pokonaj bossa/);
  assert.equal(C.currentGoal(s).progress.current, 3);
  s.bossesDone = 1; s.stage = 2; s.highestStage = 2; s.signals = 0; s.contractsDone = 3;
  for (const id of ["idle", "duty", "build", "research"])
    assert.equal(C.layerUnlocked(s, id), false, id + " nie od razu na etapie 2");
  s.contractsDone = 4;
  assert.equal(C.layerUnlocked(s, "idle"), true);
  assert.equal(C.layerUnlocked(s, "duty"), false);
  s.contractsDone = 5;
  assert.equal(C.layerUnlocked(s, "duty"), true);
  assert.equal(C.layerUnlocked(s, "challenges"), true);
  assert.equal(C.layerUnlocked(s, "build"), false);
  s.contractsDone = 6;
  assert.equal(C.layerUnlocked(s, "build"), true);
  assert.equal(C.layerUnlocked(s, "research"), false);
  s.contractsDone = 8;
  assert.equal(C.layerUnlocked(s, "research"), true);
  assert.equal(C.layerUnlocked(s, "galaxies"), false);
  s.stage = 3; s.highestStage = 3;
  assert.equal(C.layerUnlocked(s, "prestige"), true);
  assert.equal(C.layerUnlocked(s, "doctrines"), false);
  s.stage = 5; s.highestStage = 5;
  assert.equal(C.layerUnlocked(s, "doctrines"), true);
  const r = C.doPrestige(s, "controller");
  assert.equal(r.ok, true);
  assert.equal(C.layerUnlocked(s, "galaxies"), true);
  assert.equal(C.layerUnlocked(s, "sparksTree"), true);
  assert.match(C.currentGoal(s).title, /Wybierz galaktykę/);
});

test("seenUnlocks: stary zapis bez pola nie zalewa toastami, prestiż zachowuje", () => {
  const old = C.sanitizeState({ stage: 4, highestStage: 4, bossesDone: 3, contractsDone: 9, theme: "amoled" }, 1000);
  assert.ok(old.seenUnlocks.includes("idle"));
  assert.ok(old.seenUnlocks.includes("mutations"));
  assert.equal(old.theme, "amoled");
  const s = C.defaultState(0);
  s.stage = 5; s.highestStage = 5; s.seenUnlocks = ["contracts", "table", "idle"];
  assert.equal(C.doPrestige(s, "gambler").ok, true);
  assert.deepEqual(s.seenUnlocks, ["contracts", "table", "idle"]);
  const reloaded = C.parseSave(JSON.stringify(s), null, 2000);
  assert.deepEqual(reloaded.seenUnlocks, ["contracts", "table", "idle"]);
  assert.equal(reloaded.theme, s.theme);
});


test("porzucenie drugiego kontraktu generuje pierwszą mutację", () => {
  const s = C.defaultState(0);
  s.coins = 500;
  C.startContract(s, s.offers[0].id);
  C.finishContract(s, true);
  assert.equal(s.mutationOffers.length, 0);
  C.startContract(s, s.offers[0].id);
  const researchBefore = s.researchData || 0;
  const result = C.abandonContract(s);
  assert.equal(result.ok, true);
  assert.equal(result.abandoned, true);
  assert.equal(result.success, false);
  assert.equal(result.researchDataGained, 0);
  assert.equal(s.researchData || 0, researchBefore);
  assert.equal(s.contractsDone + s.contractsFailed, 2);
  assert.equal(s.mutationOffers.length, 3);
  assert.match(result.message, /Pierwsza mutacja/);
});

test("offline v6: limit 6 h, spadek wydajności po pierwszej godzinie", () => {
  const s = C.defaultState(0);
  s.stage = 3; s.highestStage = 3; s.contractsDone = 8;
  s.generators = { feeder: 20, sorter: 10 };
  assert.equal(C.offlineCapSeconds(s), 6 * 3600);
  assert.equal(C.offlineEfficiency(s), 0.18);
  function coinsFor(hours) {
    const state = C.defaultState(0);
    state.stage = 3; state.highestStage = 3; state.contractsDone = 8;
    state.generators = { feeder: 20, sorter: 10 };
    state.lastSavedAt = 0;
    return C.applyOffline(state, hours * 3600 * 1000).coins;
  }
  const oneHour = coinsFor(1);
  const twoHours = coinsFor(2);
  assert.ok(oneHour > 0);
  assert.ok(twoHours > oneHour);
  assert.ok(twoHours < oneHour * 2, "druga godzina offline ma być słabsza od pierwszej");
});

test("slick_pegs wzmacnia odbicia od kołków w JS", () => {
  const plain = C.defaultState(0);
  const slick = C.defaultState(0);
  slick.activeMutation = "slick_pegs";
  assert.equal(C.pegRestitutionMultiplier(plain), 1);
  assert.ok(C.pegRestitutionMultiplier(slick) > 1);
  assert.ok(C.pegRestitution(slick, "standard") > C.pegRestitution(plain, "standard"));

  function bounce(state) {
    const board = { pegs: [{ x: 210, y: 200, r: 5 }], modules: [] };
    const ball = {
      x: 210, y: 187, vx: 0, vy: 100, r: 9, material: "standard",
      valueMult: 1, events: [], hitCooldowns: {}, age: 0, captured: 0,
      splitDone: false, settled: false, slotIndex: null
    };
    C.stepBall(state, board, ball, 0.001, { bubbles: {}, rng: C.mulberry32(1) });
    return ball.vy;
  }
  assert.ok(bounce(slick) < bounce(plain), "mocniejsze odbicie ma dać większą prędkość w górę");
});

test("repairCost zgadza się z repairModule", () => {
  const s = C.defaultState(0);
  s.placedModules.s1.hp = 5;
  const cost = C.repairCost(s, "s1");
  assert.ok(cost > 0);
  const coins = s.coins;
  const r = C.repairModule(s, "s1");
  assert.equal(r.ok, true);
  assert.equal(r.cost, cost);
  assert.equal(s.coins, coins - cost);
  assert.equal(C.repairCost(s, "s1"), 0);
});

test("exploit: kulka sprzed kontraktu nie zalicza nowego kontraktu", () => {
  const s = C.defaultState(0);
  s.coins = 500;
  // Kulka wyrzucona bez aktywnego kontraktu.
  const early = C.createBall(s, { x: 210, material: "standard", power: 0.3, rng: C.mulberry32(3) });
  assert.equal(early.contractId, null);
  C.startContract(s, s.offers[0].id);
  s.activeContract.type = "earn";
  s.activeContract.target = 999999;
  s.activeContract.rule = null;
  const left = s.activeContract.ballsLeft;
  // Lądowanie starej kulki: monety tak, postęp i limit kontraktu nie.
  const coinsBefore = s.coins;
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [], contractId: early.contractId, countsForContract: true });
  assert.equal(s.coins, coinsBefore + 50);
  assert.equal(s.activeContract.ballsLeft, left);
  assert.equal(s.activeContract.progress, 0);
  // Stary outcome bez pola contractId też nie zalicza.
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [] });
  assert.equal(s.activeContract.ballsLeft, left);
  assert.equal(s.activeContract.progress, 0);
  // Kulka z innego kontraktu nie zalicza.
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [], contractId: "inny-kontrakt" });
  assert.equal(s.activeContract.ballsLeft, left);
  // Kulka wyrzucona już w trakcie kontraktu zalicza normalnie.
  const during = C.createBall(s, { x: 210, material: "standard", power: 0.3, rng: C.mulberry32(4) });
  assert.equal(during.contractId, s.activeContract.id);
  C.settleBall(s, { coins: 50, slotIndex: 3, material: "standard", events: [], contractId: during.contractId, countsForContract: during.countsForContract });
  assert.equal(s.activeContract.ballsLeft, left - 1);
  assert.equal(s.activeContract.progress, 50);
});

test("offline histogram: symulacja stołu, deterministyczna, moduły zmieniają wynik", () => {
  function run(placedModules) {
    const state = C.defaultState(1700000000000);
    state.stage = 4; state.highestStage = 4; state.contractsDone = 8;
    state.generators = { feeder: 20, sorter: 10 };
    state.placedModules = placedModules;
    const hpBefore = JSON.stringify(state.placedModules);
    const heatBefore = state.heat;
    state.lastSavedAt = 1700000000000;
    const report = C.applyOffline(state, 1700000000000 + 4 * 3600 * 1000);
    // Symulacja na kopii: nie zużywa modułów.
    assert.equal(JSON.stringify(state.placedModules), hpBefore);
    assert.equal(report.histogramSource, "simulation-estimate");
    assert.ok(report.histogram.every((n) => Number.isFinite(n) && n >= 0));
    assert.equal(report.histogram.reduce((a, b) => a + b, 0), report.histogramSamples);
    assert.ok(report.histogramSamples > 0 && report.histogramSamples <= 180);
    assert.ok(report.bestSequence && report.bestSequence.length >= 1);
    return report;
  }
  const empty = run({});
  const emptyAgain = run({});
  assert.deepEqual(emptyAgain.histogram, empty.histogram);
  assert.deepEqual(emptyAgain.bestSequence, empty.bestSequence);
  const withMagnets = run({
    s1: { type: "magnet", hp: 14 }, s4: { type: "magnet", hp: 14 },
    s5: { type: "magnet", hp: 14 }, s8: { type: "pocket", hp: 14 },
    s10: { type: "bumper", hp: 18 }, s11: { type: "bumper", hp: 18 }
  });
  assert.notDeepEqual(withMagnets.histogram, empty.histogram);
});


test("audyt3 offline: częste rozliczenia nie resetują spadku wydajności", () => {
  function make() {
    const state = C.defaultState(1700000000000);
    state.stage = 6; state.highestStage = 6; state.contractsDone = 100; state.prestiges = 11;
    state.generators = { feeder: 50, sorter: 40, refinery: 30, laboratory: 20, factory: 15, aux_reactor: 10 };
    state.trees.research = ["fast_feeder", "ball_silo", "idle_synergy", "offline_lab", "gyro", "alloys", "auto_dropper", "heat_pipes", "heat_battery", "overclock"];
    state.trees.sparks = ["big_magazine", "eternal_feeder", "gold_contracts", "spark_magnet", "offline_crew", "long_offline", "doctrine_mastery"];
    state.trees.cores = ["auto_core", "smart_auto", "deep_offline", "twin_core", "gravity_lens"];
    state.lastSavedAt = 1700000000000;
    return state;
  }
  function run(stepMinutes, totalHours) {
    const state = make();
    let t = state.lastSavedAt, coins = 0, parts = 0, data = 0, done = 0;
    const total = totalHours * 3600;
    while (done < total) {
      const step = Math.min(stepMinutes * 60, total - done);
      t += step * 1000;
      const report = C.applyOffline(state, t);
      coins += report.coins; parts += report.parts; data += report.researchData;
      done += step;
      assert.ok([coins, parts, data, state.coins].every(Number.isFinite));
    }
    return { coins, parts, data, age: state.offlineAgeSeconds };
  }
  const frequent = run(31, 96);
  const rare = run(12 * 60, 96);
  assert.equal(frequent.age, 96 * 3600);
  assert.equal(rare.age, 96 * 3600);
  const ratio = frequent.coins / rare.coins;
  assert.ok(ratio > 0.95 && ratio < 1.05, `stosunek 31 min / 12 h = ${ratio}`);
  assert.ok(Math.abs(frequent.parts - rare.parts) <= 1);
  assert.ok(Math.abs(frequent.data - rare.data) <= 1);
});

test("audyt3 offline: aktywna gra odbudowuje wydajność, odebranie raportu nie", () => {
  const s = C.defaultState(0);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 100;
  s.generators = { aux_reactor: 10 };
  s.trees.cores = ["deep_offline"];
  s.lastSavedAt = 0;
  const first = C.applyOffline(s, 12 * 3600 * 1000);
  assert.ok(first.coins > 0);
  assert.equal(s.offlineAgeSeconds, 12 * 3600);
  assert.equal(C.offlineDecayAt(s.offlineAgeSeconds), 0.3);
  // Samo kolejne odebranie raportu nie cofa wieku.
  s.lastSavedAt = 12 * 3600 * 1000;
  C.applyOffline(s, 12 * 3600 * 1000 + 31 * 60 * 1000);
  assert.equal(s.offlineAgeSeconds, 12 * 3600 + 31 * 60);
  // Auto-zrzut nie odbudowuje, ręczna seria tak.
  s.balls = 20;
  const ageBeforeAuto = s.offlineAgeSeconds;
  assert.equal(C.consumeDrop(s, "standard", 0.35, true).ok, true);
  assert.equal(s.offlineAgeSeconds, ageBeforeAuto);
  for (let i = 0; i < 5; i++) assert.equal(C.consumeDrop(s, "standard", 0.35, false).ok, true);
  assert.equal(s.offlineAgeSeconds, ageBeforeAuto - 5 * 120, "wiek cofa się proporcjonalnie: 2 min/zrzut");
  // Porzucenie kontraktu nie resetuje, ukończenie tak.
  s.coins = 1000;
  C.startContract(s, s.offers[0].id);
  C.abandonContract(s);
  assert.ok(s.offlineAgeSeconds > 0);
  C.startContract(s, s.offers[0].id);
  const ageBeforeFinish = s.offlineAgeSeconds;
  C.finishContract(s, true);
  assert.equal(s.offlineAgeSeconds, ageBeforeFinish - 3600, "wygrana cofa wiek o 1 h, nie resetuje");
  assert.ok(s.offlineAgeSeconds > 0);
});

test("audyt3 zapis v8 bez nowych pól: migracja pól offline i emitera", () => {
  const old = C.sanitizeState({ coins: 100, stage: 3, highestStage: 3 }, 1000);
  assert.equal(old.offlineAgeSeconds, 0);
  assert.equal(old.offlineCoinAcc, 0);
  assert.equal(old.lastEmitterX, 210);
  assert.equal(old.lastEmitterPower, 0.35);
  assert.equal(old.lastMaterial, "standard");
  const weird = C.sanitizeState({
    offlineAgeSeconds: -5, offlineCoinAcc: "x", lastEmitterX: 9999,
    lastEmitterPower: 7, lastMaterial: "neon"
  }, 1000);
  assert.equal(weird.offlineAgeSeconds, 0);
  assert.equal(weird.offlineCoinAcc, 0);
  assert.equal(weird.lastEmitterX, 384);
  assert.equal(weird.lastEmitterPower, 1);
  assert.equal(weird.lastMaterial, "standard");
});

test("audyt3 kalibracja: cel z mediany 5 kulek, nie z ogromnego dochodu offline", () => {
  const s = C.defaultState(1700000000000);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 100; s.prestiges = 11;
  s.generators = { feeder: 100, sorter: 100, refinery: 100, laboratory: 100, factory: 100, aux_reactor: 100 };
  s.trees.cores = ["deep_offline"];
  s.lastEmitterX = 210; s.lastEmitterPower = 0.35; s.lastMaterial = "standard";
  s.lastSavedAt = 1700000000000;
  const report = C.applyOffline(s, 1700000000000 + 31 * 60 * 1000);
  // Debug29 cap idle: dawny ogromny offline (>100000) ucięty.
  assert.ok(report.coins > 100 && report.coins < 10000, "dochód offline po capie: " + report.coins);
  const expectedFive = C.expectedPayout(s, "standard", 0.35) * 5;
  assert.ok(report.calibrationTarget > 0);
  assert.ok(report.calibrationTarget < expectedFive * 2.5,
    `cel ${report.calibrationTarget} vs oczekiwane 5 kulek ${expectedFive}`);
  assert.ok(report.calibrationTarget > expectedFive * 0.25);
  assert.ok(Math.abs(report.calibrationTarget - report.calibrationMedianFive * 0.9) <=
    Math.max(2, report.calibrationMedianFive * 0.6));
  assert.ok(report.calibrationReward >= Math.round(report.calibrationTarget * 0.4));
  assert.ok(report.calibrationReward <= Math.round(report.calibrationTarget * 0.75));
});

test("audyt3 histogram: estymacja wokół ostatniego emitera gracza", () => {
  const s = C.defaultState(0);
  const ball = C.createBall(s, { x: 120, material: "light", power: 0.6, rng: C.mulberry32(5) });
  assert.ok(ball);
  assert.equal(s.lastEmitterX, 120);
  assert.equal(s.lastEmitterPower, 0.6);
  assert.equal(s.lastMaterial, "light");
  s.stage = 4; s.highestStage = 4; s.contractsDone = 8;
  s.generators = { feeder: 20, sorter: 10 };
  s.lastSavedAt = 1700000000000;
  const report = C.applyOffline(s, 1700000000000 + 4 * 3600 * 1000);
  assert.equal(report.histogramSource, "simulation-estimate");
  assert.equal(report.histogram.reduce((a, b) => a + b, 0), report.histogramSamples);
});

function unlockedFieldState(law = "sticky", zone = "center") {
  const s = C.defaultState(0);
  s.contractsDone = 2;
  s.mutationOffers = [];
  if (law) assert.equal(C.chooseFieldLaw(s, law, zone).ok, true);
  return s;
}
function settleManual(s, outcome = {}) {
  return C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 50, automated: false, fieldCrossings: 0, ...outcome });
}

test("P0: stary zapis v8 bez warstw migruje do namespace P1", () => {
  const old = C.defaultState(0);
  delete old.layers; delete old.schemaVersion; delete old.rngStreams; delete old.eventLog;
  old.coins = 1234; old.contractsDone = 2;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.coins, 1234);
  assert.equal(s.layers.fields.enabled, true);
  assert.equal(s.layers.chain.enabled, true);
  assert.equal(s.layers.fields.law, null);
  assert.ok(Array.isArray(s.eventLog));
  assert.ok(s.rngStreams.fields > 0);
});

test("P0: nieznany namespace warstwy z nowszego zapisu jest zachowany", () => {
  const raw = C.defaultState(0);
  raw.layers.futureLayer = { enabled: true, depth: 3, nested: { tables: [1, 2] } };
  raw.layers.recursion.futureField = { nested: [3, 4] };
  const s = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.deepEqual(s.layers.futureLayer, { enabled: true, depth: 3, nested: { tables: [1, 2] } });
  assert.deepEqual(s.layers.recursion.futureField, { nested: [3, 4] });
});

test("P0/P1: wyłączenie pól konwertuje odłamki, ponowne włączenie nie duplikuje", () => {
  const s = unlockedFieldState("well", "left");
  s.layers.fields.shards = 9;
  const partsBefore = s.parts;
  const off = C.setLayerEnabled(s, "fields", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.parts, 2);
  assert.equal(s.parts, partsBefore + 2);
  assert.equal(s.layers.fields.shards, 0);
  assert.equal(C.fieldConfig(s), null);
  // Baza nadal grywalna bez warstwy.
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true);
  const on = C.setLayerEnabled(s, "fields", true);
  assert.equal(on.ok, true);
  assert.equal(C.fieldConfig(s).law.id, "well");
  assert.equal(C.fieldConfig(s).zone.id, "left");
  assert.equal(s.layers.fields.shards, 0);
  assert.ok(Number.isFinite(s.coins) && Number.isFinite(s.parts));
});

test("P0/P1: wyłączenie łańcucha archiwizuje wartość bez duplikacji", () => {
  const s = unlockedFieldState();
  s.layers.chain.value = 5;
  assert.equal(C.setLayerEnabled(s, "chain", false).ok, true);
  assert.equal(s.layers.chain.value, 0);
  assert.equal(s.layers.chain.archivedValue, 5);
  assert.equal(settleManual(s, { fieldCrossings: 1 }).chainResult, null);
  assert.equal(C.setLayerEnabled(s, "chain", true).ok, true);
  assert.equal(s.layers.chain.value, 5);
  assert.equal(s.layers.chain.archivedValue, 0);
});

test("P1: pierwsze pole darmowe, zmiana prawa kosztuje Odłamki Prawa", () => {
  const s = C.defaultState(0);
  assert.equal(C.chooseFieldLaw(s, "sticky", "center").ok, false);
  s.contractsDone = 2;
  assert.equal(C.chooseFieldLaw(s, "sticky", "center").cost, 0);
  assert.equal(C.chooseFieldLaw(s, "mirror", "center").ok, false);
  s.layers.fields.shards = 8;
  assert.equal(C.chooseFieldLaw(s, "mirror", "center").ok, true);
  assert.equal(s.layers.fields.shards, 0);
  assert.equal(C.fieldConfig(s).law.id, "mirror");
});

test("P1: łańcuch rośnie, łamanie obniża o połowę, interwencja wydaje", () => {
  const s = unlockedFieldState("sticky", "center");
  s.layers.chain.condition = "boundary";
  assert.equal(settleManual(s, { fieldCrossings: 1 }).chainResult.after, 1);
  assert.equal(s.layers.fields.shards, 1);
  s.layers.chain.condition = "boundary"; s.layers.chain.seriesBalls = 0;
  assert.equal(settleManual(s, { fieldCrossings: 2 }).chainResult.after, 2);
  assert.equal(s.layers.fields.shards, 2, "maks. 1 odłamek za kulkę");
  s.layers.chain.condition = "boundary"; s.layers.chain.seriesBalls = 0;
  settleManual(s, { fieldCrossings: 1 });
  assert.equal(s.layers.chain.value, 3);
  const spent = C.spendChain(s, "rotate");
  assert.equal(spent.ok, true);
  assert.equal(s.layers.chain.value, 0);
  assert.equal(s.layers.fields.direction, -1);
  s.layers.chain.value = 7;
  s.layers.chain.condition = "boundary"; s.layers.chain.seriesBalls = 0;
  const broken = settleManual(s, { fieldCrossings: 0 });
  assert.equal(broken.chainResult.result, "break");
  assert.equal(s.layers.chain.value, 3);
  assert.match(s.layers.chain.lastReason, /ominęła/);
});

test("P1: tarcza chroni przed jednym złamaniem, warunek da się zmienić", () => {
  const s = unlockedFieldState();
  s.layers.chain.value = 7;
  assert.equal(C.spendChain(s, "shield").ok, true);
  assert.equal(s.layers.chain.value, 3);
  s.layers.chain.condition = "boundary"; s.layers.chain.seriesBalls = 0;
  const r = settleManual(s, { fieldCrossings: 0 });
  assert.equal(r.chainResult.shieldUsed, true);
  assert.equal(s.layers.chain.value, 3);
  assert.equal(C.spendChain(s, "condition").ok, true);
  assert.equal(s.layers.chain.value, 0);
});

test("P1: automatyka trzyma maks. 2 łańcucha i nie łamie ręcznego", () => {
  const s = unlockedFieldState();
  s.layers.chain.condition = "boundary";
  for (let i = 0; i < 6; i++) settleManual(s, { automated: true, fieldCrossings: 1 });
  assert.equal(s.layers.chain.value, 2);
  assert.equal(s.layers.fields.shards, 0, "automatyka nie farmi odłamków");
  settleManual(s, { automated: true, fieldCrossings: 0 });
  assert.equal(s.layers.chain.value, 2);
});

test("P1: offline daje zero łańcucha i nie resetuje aktywnej serii", () => {
  const s = unlockedFieldState();
  s.layers.chain.value = 4;
  s.layers.chain.seriesBalls = 3;
  s.generators.peg_bot = 2;
  s.stage = 2; s.highestStage = 2;
  const report = C.applyOffline(s, 4 * 3600);
  assert.ok(report.coins >= 0);
  assert.equal(s.layers.chain.value, 4);
  assert.equal(s.layers.chain.seriesBalls, 3);
});

test("P1: pola zmieniają fizykę JS czytelnie i bez NaN", () => {
  for (const law of ["sticky", "mirror", "well"]) {
    const plain = unlockedFieldState(null);
    const field = unlockedFieldState(law, "center");
    const run = (state) => {
      const board = C.createBoard(state);
      const ball = C.createBall(state, { x: 210, material: "standard", power: 0.35, rng: () => 0.5 });
      ball.vx = 120;
      const runtime = { bubbles: {} };
      for (let i = 0; i < 240 && !ball.settled; i++) C.stepBall(state, board, ball, 1 / 60, runtime);
      return ball;
    };
    const a = run(plain), b = run(field);
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy), law);
    assert.ok(b.fieldCrossings > 0, law + " wykrywa granicę");
    assert.ok(Math.abs(a.x - b.x) + Math.abs(a.vx - b.vx) > 1, law + " zmienia tor");
    if (law === "sticky") assert.ok(b.fieldCharge > 0 && b.valueMult > a.valueMult);
  }
});

test("P1: bliźniak/echo nie farmi łańcucha ani odłamków", () => {
  const s = unlockedFieldState();
  s.layers.chain.condition = "boundary";
  const r = settleManual(s, { countsForContract: false, fieldCrossings: 3 });
  assert.equal(r.chainResult, null);
  assert.equal(s.layers.chain.value, 0);
  assert.equal(s.layers.fields.shards, 0);
});

test("P0: wielkie liczby formatują się bez zmiany fizyki", () => {
  assert.equal(C.formatBigNumber(9999), "9999");
  assert.match(C.formatBigNumber(1234567), /M$/);
  assert.match(C.formatBigNumber(1.5e30), /e30$/);
  assert.equal(C.bigParts(0).exponent, 0);
});

test("P1: zdarzenia mają przyczynę i dziennik jest ograniczony", () => {
  const s = unlockedFieldState();
  s.layers.chain.condition = "boundary";
  settleManual(s, { fieldCrossings: 1 });
  assert.ok(s.eventLog.some((e) => e.type === "chain.gained" && e.cause === "player"));
  for (let i = 0; i < 60; i++) C.emitEvent(s, "test", "player", "x" + i);
  assert.ok(s.eventLog.length <= 40);
});

function recursionState(law = "mirror", zone = "right", deepSlot = 3) {
  const s = unlockedFieldState(law, zone);
  s.prestiges = 1;
  s.heat = 55;
  s.balls = 20;
  assert.equal(C.chooseDeepSlot(s, deepSlot).ok, true);
  return s;
}
function settleDeep(s, coins = 50, outcome = {}) {
  return C.settleBall(s, { coins, slotIndex: s.layers.recursion.deepSlot, events: [],
    material: "standard", heatAtSettle: 55, automated: false, fieldCrossings: 1,
    countsForContract: true, contractId: null, ...outcome });
}

test("P2: migracja P0/P1 dodaje namespace rekurencji bez utraty postępu", () => {
  const old = unlockedFieldState("well", "left");
  delete old.layers.recursion;
  old.coins = 4321; old.prestiges = 1; old.layers.fields.shards = 7;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.coins, 4321);
  assert.equal(s.layers.fields.shards, 7);
  assert.equal(s.layers.recursion.enabled, true);
  assert.equal(s.layers.recursion.depth, 0);
  assert.equal(C.recursionUnlocked(s), true);
  assert.ok(s.rngStreams.recursion > 0);
});

test("P2: odblokowanie po prestiżu albo 50 Iskrach, wybór slotu darmowy", () => {
  const s = unlockedFieldState();
  assert.equal(C.recursionUnlocked(s), false);
  assert.equal(C.chooseDeepSlot(s, 3).ok, false);
  s.sparks = 50;
  assert.equal(C.recursionUnlocked(s), true);
  assert.equal(C.chooseDeepSlot(s, 2).cost, 0);
  assert.equal(C.chooseDeepSlot(s, 4).ok, false, "przeniesienie kosztuje Głębię");
  s.layers.recursion.depth = 3;
  assert.equal(C.chooseDeepSlot(s, 4).ok, true);
  assert.equal(s.layers.recursion.depth, 0);
});

test("P2: głęboki slot wstrzymuje wypłatę, wypłata daje Głębię i nie pieczętuje", () => {
  const s = recursionState();
  const coinsBefore = s.coins;
  const pending = settleDeep(s, 50);
  assert.equal(pending.recursionPending, true);
  assert.equal(s.coins, coinsBefore);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, false, "decyzja blokuje następny zrzut");
  const cashed = C.cashOutRecursion(s);
  assert.equal(cashed.ok, true);
  assert.equal(s.coins, coinsBefore + 50);
  assert.equal(s.layers.recursion.depth, 1);
  assert.equal(s.layers.recursion.seal, 0);
  assert.equal(s.layers.recursion.pending, null);
});

test("P2: nurkowanie fizyczne i poziom 2 zmieniają wynik, pieczęć i następny cel", () => {
  const s = recursionState();
  s.layers.chain.value = 4;
  assert.equal(settleDeep(s, 60).recursionPending, true);
  assert.equal(C.beginRecursionDive(s).ok, true);
  const ball = C.createInnerBall(s, { aimX: 315, rng: C.mulberry32(123) });
  const board = C.createBoard(s, C.tableBlueprint(s, 1));
  for (let i = 0; i < 900 && !ball.settled; i++) C.stepBall(s, board, ball, 1 / 60, { bubbles: {} });
  assert.equal(ball.settled, true);
  assert.ok(ball.slotIndex >= 0 && ball.slotIndex <= 4);
  const inner = C.settleInnerBall(s, ball);
  assert.equal(inner.ok, true);
  assert.equal(s.layers.recursion.pending.phase, "choice2");
  const deep = C.resolveRecursionLevel2(s, () => 0.99);
  assert.equal(deep.ok, true);
  assert.equal(s.layers.recursion.pending, null);
  assert.equal(s.layers.recursion.seal, 2);
  assert.equal(s.layers.recursion.deepDives, 1);
  assert.ok(Number.isFinite(s.coins) && Number.isFinite(deep.coins));
  // Zapieczętowany głęboki slot płaci normalnie i odlicza pieczęć.
  const sealed = settleDeep(s, 40);
  assert.notEqual(sealed.recursionPending, true);
  assert.equal(s.layers.recursion.seal, 1);
});

test("P2: blueprint i sampler są wspólne dla histogramu i mini-stołu", () => {
  const s = recursionState("well", "center", 2);
  const bp = C.tableBlueprint(s, 1);
  assert.equal(bp.deepSlot, 2);
  assert.equal(bp.field.law, "well");
  assert.equal(bp.innerSlots.length, 5);
  assert.equal(bp.policy.recursion, "ask");
  assert.ok(bp.modules.length > 0);
  const before = C.sampleDistribution(s, { samples: 120, seed: 4242,
    field: { law: "well", zone: "center", direction: 1 } });
  const after = C.sampleDistribution(s, { samples: 120, seed: 4242,
    field: { law: "mirror", zone: "right", direction: 1 } });
  assert.equal(before.slots.reduce((a, b) => a + b, 0), 120);
  assert.equal(after.slots.reduce((a, b) => a + b, 0), 120);
  assert.notDeepEqual(before.slots, after.slots);
  assert.ok(Number.isFinite(before.meanPayout) && Number.isFinite(after.meanPayout));
  const inner = C.sampleDistribution(s, { depth: 1, blueprint: bp, samples: 160, seed: 777, aimX: 315 });
  assert.equal(inner.slots.length, 5);
  assert.ok(inner.meanMult > 0.5 && inner.meanMult < 1.6);
});

test("P2: model statystyczny poziomu 2 i sampler mieszczą się w progach fizyki", () => {
  const s = recursionState("sticky", "center", 3);
  const bp = C.tableBlueprint(s, 1);
  const forecast = C.sampleDistribution(s, { depth: 1, blueprint: bp, samples: 400, seed: 777, aimX: 315 });
  const physical = C.sampleDistribution(s, { depth: 1, blueprint: bp, samples: 400, seed: 888, aimX: 315 });
  assert.ok(Math.abs(forecast.meanMult - physical.meanMult) / physical.meanMult <= 0.10,
    `średnia samplera ${forecast.meanMult} vs fizyka ${physical.meanMult}`);
  for (let i = 0; i < 5; i++) {
    assert.ok(Math.abs(forecast.probabilities[i] - physical.probabilities[i]) <= 0.05,
      `slot ${i}: ${forecast.probabilities[i]} vs ${physical.probabilities[i]}`);
  }
  const level2 = C.recursionLevel2Distribution(s, C.tableBlueprint(s, 2));
  const probSum = level2.outcomes.reduce((a, o) => a + o.probability, 0);
  assert.ok(Math.abs(probSum - 1) < 1e-9);
  assert.ok(level2.ev > 0.85 && level2.ev < 1.2);
  assert.ok(level2.medianMult <= 1.45);
});

test("P2: automatyka, bliźniaki, boss i offline nie farmią Głębi", () => {
  const s = recursionState();
  assert.notEqual(settleDeep(s, 50, { automated: true }).recursionPending, true);
  assert.notEqual(settleDeep(s, 50, { countsForContract: false }).recursionPending, true);
  s.activeContract = { id: "boss1", boss: true, type: "earn", progress: 0, target: 999,
    ballsLeft: 5, totalBalls: 5, edges: 0, edgeLimit: 99, stake: 10, rewardCoins: 10, rewardParts: 1, stage: 1 };
  assert.notEqual(settleDeep(s, 50, { contractId: "boss1" }).recursionPending, true);
  s.activeContract = null;
  const depthBefore = s.layers.recursion.depth;
  s.generators.peg_bot = 2; s.stage = 2; s.highestStage = 2;
  C.applyOffline(s, 4 * 3600);
  assert.equal(s.layers.recursion.depth, depthBefore);
  assert.equal(s.layers.recursion.pending, null);
});

test("P2: flaga wyłączenia rozlicza pending, konwertuje Głębię i archiwizuje bez duplikacji", () => {
  const s = recursionState("well", "left", 2);
  s.layers.recursion.depth = 23;
  const sparksBefore = s.sparks;
  assert.equal(settleDeep(s, 44).recursionPending, true);
  s.layers.recursion.policy = "dive1";
  const coinsBeforeOff = s.coins;
  const off = C.setLayerEnabled(s, "recursion", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.sparks, 2);
  assert.equal(off.conversion.archivedDepth, 4);
  assert.equal(s.sparks, sparksBefore + 2);
  assert.equal(s.coins, coinsBeforeOff + 44, "pending rozliczony przed wyłączeniem");
  assert.equal(s.layers.recursion.depth, 0);
  assert.equal(s.layers.recursion.pending, null);
  // Baza i P1 grywalne bez P2.
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true);
  assert.notEqual(settleManual(s, { slotIndex: 2, coins: 30 }).recursionPending, true);
  const on = C.setLayerEnabled(s, "recursion", true);
  assert.equal(on.ok, true);
  assert.equal(s.layers.recursion.depth, 4);
  assert.equal(s.layers.recursion.deepSlot, 2);
  assert.equal(s.layers.recursion.policy, "dive1");
  assert.equal(s.sparks, sparksBefore + 2, "brak duplikacji Iskier");
  assert.ok([s.coins, s.sparks, s.layers.recursion.depth].every(Number.isFinite));
});

test("P2: polityki, echo i stabilizacja wydają Głębię na decyzje", () => {
  const s = recursionState();
  assert.equal(C.setRecursionPolicy(s, "cash_small").ok, true);
  const small = settleDeep(s, 10);
  assert.equal(small.recursion.auto, true);
  assert.equal(s.layers.recursion.depth, 1);
  s.layers.recursion.depth = 8;
  s.heat = 80;
  assert.equal(C.spendDepth(s, "stabilize").ok, true);
  assert.equal(s.heat, 55);
  assert.equal(s.layers.chain.shield, true);
  assert.equal(C.spendDepth(s, "echo").ok, true);
  const ball = C.createBall(s, { x: 210, material: "standard", power: 0.3, rng: () => 0.5 });
  assert.equal(ball.recursionEcho, true);
  assert.ok(ball.valueMult > 1.15);
  assert.equal(s.layers.recursion.echo, 0);
});

test("P2: uszkodzony pending i wielkie liczby nie dają NaN/Infinity", () => {
  const raw = recursionState();
  raw.layers.recursion.pending = { phase: "innerFlying", slotIndex: 99, baseCoins: "x",
    heldCoins: Infinity, outcome: { events: [1, 2], material: "nope" } };
  raw.layers.recursion.depth = NaN;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.equal(s.layers.recursion.pending.phase, "innerReady");
  assert.ok(Number.isFinite(s.layers.recursion.pending.heldCoins));
  assert.equal(s.layers.recursion.depth, 0);
  const big = recursionState();
  assert.equal(settleDeep(big, 1000000000).recursionPending, true);
  const cashed = C.cashOutRecursion(big);
  assert.ok(Number.isFinite(cashed.coins) && Number.isFinite(big.coins));
});

function topologyState(law = "well", zone = "center", preset = "funnel") {
  const s = recursionState(law, zone, 3);
  s.layers.recursion.entries = 3;
  const types = ["bumper","bubble","cooler","gate","rotor","pocket","portal","magnet","splitter","bumper","gate","rotor"];
  C.SOCKETS.forEach((sock, i) => { s.placedModules[sock.id] = { type: types[i], hp: 99 }; });
  if (preset) assert.equal(C.setTopologyPreset(s, preset).ok, true);
  return s;
}
function settleTopology(s, outcome = {}) {
  return C.settleBall(s, { coins: 20, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 55, automated: false, countsForContract: true, contractId: null,
    topologyEdges: ["s0-s4","s4-s8"], topologyNodes: ["s0","s4","s8"],
    topologyHits: 2, topologyOverloads: 0, ...outcome });
}

test("P3: diagnoza sticky — ładunek maleje i ciepło osłabia trzymanie", () => {
  const ball = { fieldCharge: 0, fieldTime: 0 };
  const early = C.stickyChargeDelta(ball, 1, 55);
  ball.fieldCharge = 0.12; ball.fieldTime = 2;
  const late = C.stickyChargeDelta(ball, 1, 55);
  assert.ok(early > late * 3, `${early} vs ${late}`);
  ball.fieldCharge = 0; ball.fieldTime = 0;
  assert.ok(C.stickyChargeDelta(ball, 1, 80) < C.stickyChargeDelta(ball, 1, 35));
  ball.fieldCharge = 0.11;
  assert.equal(C.stickyChargeDelta(ball, 1, 80), 0, "gorący cap ładunku");
});

test("P3: migracja P2 dodaje topologię, odblokowanie po rekurencji", () => {
  const old = recursionState("well", "center", 3);
  delete old.layers.topology; old.coins = 7777;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.coins, 7777);
  assert.equal(s.layers.topology.enabled, true);
  assert.equal(C.topologyUnlocked(s), false);
  s.layers.recursion.entries = 3;
  assert.equal(C.topologyUnlocked(s), true);
  assert.equal(C.setTopologyPreset(s, "zigzag").cost, 0);
  assert.equal(s.layers.topology.edges.length, 5);
  assert.ok(s.rngStreams.topology > 0);
});

test("P3: krawędzie zmieniają fizykę, obciążenie i membranę widać w wyniku", () => {
  const plain = topologyState("well", "center", null);
  const topo = topologyState("well", "center", "funnel");
  const run = (state) => {
    const board = C.createBoard(state);
    const ball = C.createBall(state, { x: 210, material: "standard", power: 0.35, rng: C.mulberry32(99) });
    for (let i = 0; i < 900 && !ball.settled; i++) C.stepBall(state, board, ball, 1 / 60, { bubbles: {} });
    return ball;
  };
  const a = run(plain), b = run(topo);
  assert.equal(b.settled, true);
  assert.ok(Number.isFinite(b.x) && Number.isFinite(b.vx));
  assert.ok(b.topologyHits > 0 || Math.abs(a.x - b.x) > 1);
  const bp = C.tableBlueprint(topo, 0);
  assert.equal(bp.topology.edges.length, 5);
  const before = C.sampleDistribution(topo, { samples: 160, seed: 4242, topology: null });
  const after = C.sampleDistribution(topo, { samples: 160, seed: 4242, topology: C.TOPOLOGY_PRESETS.edges });
  assert.notDeepEqual(before.slots, after.slots);
  assert.ok(after.routeRate > 0.2);
  assert.ok(Number.isFinite(after.meanPayout));
});

test("P3: Spoiwo tylko za ręczne trasy, kontrakt trasy premiuje inne prawa", () => {
  const s = topologyState("mirror", "right", "edges");
  assert.equal(C.startTopologyRoute(s, "edge").ok, true);
  for (let i = 0; i < 3; i++) {
    const r = settleTopology(s, { slotIndex: 1, topologyEdges: ["s0-s3"], topologyNodes: ["s0","s3"], topologyHits: 1 });
    assert.ok(r.topologyResult);
  }
  assert.equal(s.layers.topology.route, null);
  assert.equal(s.layers.topology.routesDone, 1);
  assert.equal(s.layers.topology.binder, 5, "3 Spoiwa + premia za zwierciadło + szyna brzegowa");
  const auto = settleTopology(s, { automated: true });
  assert.equal(auto.topologyResult, null);
  assert.equal(s.layers.topology.binder, 5, "automatyka nie farmi Spoiwa");
  const twin = settleTopology(s, { countsForContract: false });
  assert.equal(twin.topologyResult, null);
});

test("P3: blueprinty, membrana łańcuchem i odciążenie są decyzjami", () => {
  const s = topologyState("well", "center", "funnel");
  s.layers.topology.binder = 5;
  assert.equal(C.saveTopologyBlueprint(s, 0).ok, true);
  assert.equal(C.setTopologyPreset(s, "edges").ok, true);
  assert.equal(C.applyTopologyBlueprint(s, 0).ok, true);
  assert.deepEqual(s.layers.topology.edges, C.TOPOLOGY_PRESETS.funnel.edges);
  s.layers.chain.value = 4;
  const dir = s.layers.topology.membraneDir;
  assert.equal(C.spendChain(s, "reroute").ok, true);
  assert.equal(s.layers.topology.membraneDir, -dir);
  s.layers.topology.loads["s4-s8"] = 6;
  assert.equal(C.spendBinder(s, "vent").ok, true);
  assert.equal(s.layers.topology.loads["s4-s8"], 0);
});

test("P3: flaga wyłączenia konwertuje Spoiwo i archiwizuje układ bez duplikacji", () => {
  const s = topologyState("well", "center", "zigzag");
  s.layers.topology.binder = 12;
  assert.equal(C.saveTopologyBlueprint(s, 1).ok, true);
  assert.equal(C.startTopologyRoute(s, "zigzag").ok, true);
  const partsBefore = s.parts;
  const off = C.setLayerEnabled(s, "topology", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.parts, 2);
  assert.equal(off.conversion.archivedBinder, 2);
  assert.equal(s.parts, partsBefore + 2);
  assert.equal(s.layers.topology.edges.length, 0);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "baza/P1/P2 grywalne bez P3");
  const on = C.setLayerEnabled(s, "topology", true);
  assert.equal(on.ok, true);
  assert.equal(s.layers.topology.binder, 2);
  assert.deepEqual(s.layers.topology.edges, C.TOPOLOGY_PRESETS.zigzag.edges);
  assert.equal(s.layers.topology.route.id, "zigzag");
  assert.equal(s.parts, partsBefore + 2, "brak duplikacji części");
  assert.ok([s.coins, s.parts, s.layers.topology.binder].every(Number.isFinite));
});

test("P3: offline i boss nie farmią Spoiwa, uszkodzony zapis bez NaN", () => {
  const s = topologyState();
  const binder = s.layers.topology.binder;
  s.generators.peg_bot = 2; s.stage = 2; s.highestStage = 2;
  C.applyOffline(s, 4 * 3600);
  assert.equal(s.layers.topology.binder, binder);
  const raw = topologyState();
  raw.layers.topology.edges = ["s0-s4", "nope", "s0-s4"];
  raw.layers.topology.binder = NaN;
  raw.layers.topology.loads = { "s0-s4": Infinity };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.deepEqual(clean.layers.topology.edges, ["s0-s4"]);
  assert.equal(clean.layers.topology.binder, 0);
  assert.ok(Number.isFinite(clean.layers.topology.loads["s0-s4"]));
});


function scaleState() {
  const s = topologyState("well", "center", "edges");
  s.prestiges = 2; s.sparks = 160; s.stage = 5; s.highestStage = 5;
  s.contractsDone = 30; s.signals = 0; s.mutationOffers = []; s.galaxy = "none";
  s.layers.topology.routesDone = 3;
  return s;
}
function settleScaleManual(s, extra = {}) {
  return C.settleBall(s, { coins: 10, slotIndex: 2, events: [], material: "standard",
    heatAtSettle: s.heat, automated: false, countsForContract: true, contractId: null,
    fieldCrossings: 0, topologyEdges: [], topologyNodes: [], topologyHits: 0,
    topologyOverloads: 0, ...extra });
}

test("P4: migracja P3 dodaje skalę, odblokowanie stopniowe i definicja decyzji", () => {
  const old = topologyState(); delete old.layers.scale; old.coins = 8888;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.coins, 8888);
  assert.equal(s.layers.scale.enabled, true);
  assert.equal(C.scaleUnlocked(s), false);
  s.prestiges = 2;
  assert.equal(C.scaleUnlocked(s), true);
  assert.ok(s.rngStreams.scale > 0);
  assert.match(C.DECISION_DEFINITION, /decyzje\/35/);
  assert.equal(C.decisionRate(70, 70), 35);
  assert.equal(C.decisionRate(17.1, 90), 6.65);
});

test("P4: polityki zmieniają bramki, rekurencję i automatykę, nie tylko mnożnik", () => {
  const s = scaleState();
  s.mutationOffers = ["cool_reactor"];
  assert.equal(C.applyScalePolicy(s, "guardian").ok, true);
  assert.equal(C.scaleGate(s).id, "mutation");
  assert.equal(s.layers.recursion.policy, "ask");
  assert.equal(C.applyScalePolicy(s, "sprinter").ok, true);
  assert.equal(C.scaleGate(s), null, "sprinter świadomie omija bramkę mutacji");
  assert.equal(s.layers.recursion.policy, "cash_small");
  assert.equal(s.automation.heatCap, 65);
  assert.equal(C.applyScalePolicy(s, "cartographer").ok, true);
  assert.equal(s.layers.recursion.policy, "dive1");
  assert.ok(C.scaleModel(s).mean > 0);
  assert.equal(C.setScaleThreshold(s, 28).ok, true);
  assert.equal(s.layers.scale.threshold, 28);
});

test("P4: paczka rozwiązuje się aktywną serią, automatyka i offline nie farmią", () => {
  const s = scaleState();
  assert.equal(C.applyScalePolicy(s, "sprinter").ok, true);
  assert.equal(C.setScaleThreshold(s, 8).ok, true);
  const prestiges = s.prestiges, sparks = s.sparks;
  assert.equal(C.startPrestigePack(s, 10).ok, true);
  settleScaleManual(s, { automated: true });
  assert.equal(s.layers.scale.cyclesDone, 0, "automatyka nie rozwiązuje cykli");
  s.generators.peg_bot = 2; s.lastSavedAt = 0;
  C.applyOffline(s, 4 * 3600 * 1000);
  assert.equal(s.layers.scale.cyclesDone, 0, "offline nie rozwiązuje cykli");
  for (let i = 0; i < 40 && s.layers.scale.queueRemaining > 0; i++) settleScaleManual(s);
  assert.equal(s.layers.scale.queueRemaining, 0);
  assert.equal(s.layers.scale.cyclesDone, 10);
  assert.equal(s.prestiges, prestiges + 10);
  assert.ok(s.sparks > sparks);
  assert.equal(s.layers.scale.packsDone, 1);
  assert.ok(s.layers.scale.lastReport.sparks > 0);
  assert.ok([s.sparks, s.prestiges, s.layers.scale.cycles].every(Number.isFinite));
});

test("P4: bramka boss/mutacja zatrzymuje paczkę z przyczyną i wznawia po decyzji", () => {
  const s = scaleState();
  C.applyScalePolicy(s, "guardian"); C.setScaleThreshold(s, 8);
  assert.equal(C.startPrestigePack(s, 10).ok, true);
  s.signals = 3;
  const stopped = settleScaleManual(s);
  assert.equal(s.layers.scale.cyclesDone, 0);
  assert.match(s.layers.scale.lastGate, /boss/);
  assert.ok(stopped.scaleResult.gate);
  s.signals = 0;
  for (let i = 0; i < 40 && s.layers.scale.queueRemaining > 0; i++) settleScaleManual(s);
  assert.equal(s.layers.scale.cyclesDone, 10);
  assert.ok(s.layers.scale.gateStops >= 1);
});

test("P4: model paczki skaluje się do miliona bez alokacji i waliduje z samplerem", () => {
  const s = scaleState();
  const forecast = C.simulatePrestigePack(s, { count: 1000000, packSize: 1000, policy: "archivist", threshold: 28 });
  assert.equal(forecast.prestiges, 1000000);
  assert.ok(forecast.sparks > 1000000 && Number.isFinite(forecast.sparks));
  assert.ok(forecast.medianSparks > 0 && forecast.p90Sparks >= forecast.p10Sparks);
  const dist = C.sampleDistribution(s, { samples: 160, seed: 4242, topology: C.TOPOLOGY_PRESETS.edges });
  assert.ok(dist.meanPayout > 0 && dist.routeRate > 0.15);
  const model = C.scaleModel(s, { policy: "guardian", threshold: 16 });
  assert.ok(model.mean >= 1 && model.mean <= 40);
});

test("P4: flaga wyłączenia konwertuje Cykle i archiwizuje paczkę bez duplikacji", () => {
  const s = scaleState();
  C.applyScalePolicy(s, "cartographer"); C.setScaleThreshold(s, 16);
  s.layers.scale.cycles = 12;
  assert.equal(C.startPrestigePack(s, 10).ok, true);
  const sparks = s.sparks;
  const off = C.setLayerEnabled(s, "scale", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.sparks, 2);
  assert.equal(off.conversion.archivedCycles, 2);
  assert.equal(s.sparks, sparks + 2);
  assert.equal(s.layers.scale.queueRemaining, 0);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "wcześniejsze warstwy grywalne bez P4");
  const on = C.setLayerEnabled(s, "scale", true);
  assert.equal(on.ok, true);
  assert.equal(s.layers.scale.cycles, 2);
  assert.equal(s.layers.scale.queueRemaining, 10);
  assert.equal(s.layers.scale.policy, "cartographer");
  assert.equal(s.sparks, sparks + 2, "brak duplikacji Iskier");
});

test("P4: uszkodzony zapis skali i wielkie prestiże bez NaN/Infinity", () => {
  const raw = scaleState();
  raw.prestiges = 999999999; raw.sparks = Infinity;
  raw.layers.scale = { enabled: true, cycles: NaN, policy: "nope", threshold: 999,
    packSize: 777, queueRemaining: Infinity, lastReport: { sparks: Infinity } };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.ok(Number.isFinite(clean.prestiges));
  assert.ok(Number.isFinite(clean.sparks));
  assert.equal(clean.layers.scale.policy, "guardian");
  assert.ok(C.SCALE_THRESHOLDS.includes(clean.layers.scale.threshold));
  assert.ok(C.SCALE_PACKS.includes(clean.layers.scale.packSize));
  assert.ok(Number.isFinite(clean.layers.scale.queueRemaining));
});

function livingState() {
  const s = scaleState();
  s.sparks = 220; s.heat = 50;
  return s;
}
function settleLivingManual(s, extra = {}) {
  return C.settleBall(s, { coins: 20, slotIndex: 2, events: [], material: "standard",
    heatAtSettle: 50, automated: false, countsForContract: true, contractId: null,
    fieldCrossings: 0, topologyEdges: [], topologyNodes: [], topologyHits: 0,
    topologyOverloads: 0, ...extra });
}

test("P5: migracja P4 dodaje żywy stół, odblokowanie stopniowe i przyczyny nastroju", () => {
  const old = scaleState(); delete old.layers.liveTable; old.sparks = 120; old.prestiges = 1;
  old.layers.topology.routesDone = 1; old.layers.scale.cyclesDone = 0;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.layers.liveTable.enabled, true);
  assert.equal(C.liveTableUnlocked(s), false);
  s.prestiges = 2;
  assert.equal(C.liveTableUnlocked(s), true);
  s.layers.liveTable.burn = 80; s.layers.liveTable.satiety = 20;
  const cfg = C.liveTableConfig(s);
  assert.equal(cfg.mood.id, "burned");
  assert.ok(cfg.causes.length >= 1 && cfg.causes.length <= 2);
  assert.match(cfg.prediction, /bez kary|ukojenie/);
  assert.ok(s.rngStreams.liveTable > 0);
});

test("P5: postawa i prośba zmieniają decyzje, porażka bez kary i powrót po porażce", () => {
  const s = livingState();
  assert.equal(C.chooseLivingStance(s, "feed").ok, true);
  for (let i = 0; i < 7; i++) settleLivingManual(s, { slotIndex: 2, material: "standard" });
  assert.equal(s.layers.liveTable.requestsFailed, 1);
  assert.equal(s.layers.liveTable.awaitingRecovery, true);
  const coins = s.coins;
  assert.equal(C.chooseLivingStance(s, "heal").ok, true);
  for (let i = 0; i < 3; i++) settleLivingManual(s, { slotIndex: i, heatAtSettle: 50 });
  assert.equal(s.layers.liveTable.requestsDone, 1);
  assert.equal(s.layers.liveTable.recoveries, 1);
  assert.ok(s.layers.liveTable.bond >= 2);
  assert.ok(s.coins >= coins);
  assert.ok(s.layers.liveTable.decisions >= 2);
});

test("P5: metabolizm jest przewidywalny: różnorodność syci, przegrzanie i przeciążenie oparzają", () => {
  const s = livingState();
  C.chooseLivingStance(s, "feed");
  const sat0 = s.layers.liveTable.satiety;
  settleLivingManual(s, { slotIndex: 1, material: "heavy", topologyEdges: ["s0-s3", "s3-s7"], fieldCrossings: 1 });
  assert.ok(s.layers.liveTable.satiety > sat0);
  const burn0 = s.layers.liveTable.burn;
  settleLivingManual(s, { slotIndex: 1, heatAtSettle: 90, topologyOverloads: 2, overheated: true });
  assert.ok(s.layers.liveTable.burn > burn0 + 20);
  assert.equal(s.layers.liveTable.imprintSlot, 1);
  assert.ok(s.layers.liveTable.imprintCount >= 2);
  const autoBond = s.layers.liveTable.bond;
  settleLivingManual(s, { automated: true, slotIndex: 5, heatAtSettle: 50 });
  assert.equal(s.layers.liveTable.bond, autoBond, "automatyka nie farmi Więzi");
});

test("P5: Więź wydaje się na ukojenie i kotwicę odcisku, nie na czysty mnożnik", () => {
  const s = livingState();
  s.layers.liveTable.bond = 6; s.layers.liveTable.burn = 70; s.heat = 80;
  assert.equal(C.spendBond(s, "soothe").ok, true);
  assert.equal(s.layers.liveTable.burn, 35);
  assert.equal(s.heat, 68);
  assert.equal(C.spendBond(s, "anchor", 3).ok, true);
  const coins = s.coins;
  const r = settleLivingManual(s, { coins: 100, slotIndex: 2 });
  assert.ok(r.liveTableResult.bonusCoins >= 2);
  assert.ok(s.coins > coins + 100);
  assert.equal(s.layers.liveTable.interventions, 2);
});

test("P5: sen offline nie farmi Więzi i przestawia moduł tylko po zapowiedzi oraz zgodzie", () => {
  const s = livingState();
  s.generators.peg_bot = 2; s.layers.liveTable.bond = 3; s.layers.liveTable.burn = 60;
  const before = JSON.stringify(s.placedModules);
  s.lastSavedAt = 0;
  let report = C.applyOffline(s, 3600 * 1000);
  assert.equal(s.layers.liveTable.bond, 3);
  assert.equal(JSON.stringify(s.placedModules), before, "bez zgody build nieruchomy");
  assert.ok(s.layers.liveTable.burn < 60);
  assert.equal(report.liveTableDreamShift, null);
  const plan = C.setLivingDreamAllowed(s, true);
  assert.equal(plan.ok, true);
  assert.ok(plan.plan.from && plan.plan.to && plan.plan.reason.length > 10);
  s.lastSavedAt = 0;
  report = C.applyOffline(s, 3600 * 1000);
  assert.ok(report.liveTableDreamShift);
  assert.equal(s.layers.liveTable.dreamShifts, 1);
  assert.equal(Object.keys(s.placedModules).length, JSON.parse(before) ? Object.keys(JSON.parse(before)).length : 0);
});

test("P5: flaga wyłączenia konwertuje Więź i archiwizuje pamięć bez duplikacji", () => {
  const s = livingState();
  C.chooseLivingStance(s, "train");
  s.layers.liveTable.bond = 12; s.layers.liveTable.satiety = 73; s.layers.liveTable.burn = 22;
  const parts = s.parts;
  const off = C.setLayerEnabled(s, "liveTable", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.parts, 2);
  assert.equal(off.conversion.archivedBond, 2);
  assert.equal(s.parts, parts + 2);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "wcześniejsze warstwy grywalne bez P5");
  const on = C.setLayerEnabled(s, "liveTable", true);
  assert.equal(on.ok, true);
  assert.equal(s.layers.liveTable.bond, 2);
  assert.equal(s.layers.liveTable.stance, "train");
  assert.equal(s.layers.liveTable.satiety, 73);
  assert.equal(s.parts, parts + 2, "brak duplikacji części");
});

test("P5: uszkodzony zapis żywego stołu bez NaN/Infinity i bez losowej kary", () => {
  const raw = livingState();
  raw.layers.liveTable = { enabled: true, bond: Infinity, satiety: NaN, burn: 999,
    stance: "nope", request: { stance: "nope" }, dreamPlan: { from: "x", to: "y" },
    imprintSlot: 99, lastCauses: [123] };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.ok(Number.isFinite(clean.layers.liveTable.bond));
  assert.ok(Number.isFinite(clean.layers.liveTable.satiety));
  assert.equal(clean.layers.liveTable.burn, 100);
  assert.equal(clean.layers.liveTable.stance, "feed");
  assert.equal(clean.layers.liveTable.request, null);
  assert.equal(clean.layers.liveTable.dreamPlan, null);
});

test("P5: API kryteriów Puszka — liveTable, preview/apply i zapowiedź zmiany", () => {
  const s = livingState();
  assert.equal(C.liveTableUnlocked(s), true);
  const cfg = C.liveTableConfig(s);
  assert.equal(cfg.mode, s.layers.liveTable.mode);
  assert.ok("pendingChange" in s.layers.liveTable);
  assert.ok("announcedAt" in s.layers.liveTable);
  assert.ok("failures" in s.layers.liveTable);
  const preview = C.previewLiveTableChange(s, "heal");
  assert.equal(preview.ok, true);
  assert.equal(preview.seed, s.rngStreams.liveTable);
  assert.ok(preview.before.samples === 160 && preview.after.samples === 160);
  assert.ok(Number.isFinite(preview.delta.meanPayout));
  assert.equal(s.layers.liveTable.stance, "feed", "preview nie mutuje stanu");
  const applied = C.applyLiveTableChange(s, "heal");
  assert.equal(applied.ok, true);
  assert.equal(s.layers.liveTable.mode, "heal");
  assert.equal(s.layers.liveTable.pendingChange.id, "heal");
  assert.equal(C.applyLiveTableChange(s, "nope").ok, false);
});

// ---------- P6: ewolucja lite ----------
function evolutionState() {
  const s = C.defaultState(0);
  s.prestiges = 3; s.sparks = 320; s.contractsDone = 30; s.coins = 5000; s.parts = 20;
  s.mutationOffers = [];
  return s;
}
function evoBall(s, slotIndex, heat, extra = {}) {
  return C.settleBall(s, { coins: 25, slotIndex, events: [], material: "standard",
    heatAtSettle: heat, contractId: null, automated: false, countsForContract: true, ...extra });
}

test("P6: migracja P5, odblokowanie i pola kryteriów Puszka", () => {
  const old = evolutionState(); delete old.layers.evolution; old.prestiges = 2; old.sparks = 220;
  old.layers.liveTable.requestsDone = 0; old.layers.scale.cyclesDone = 0;
  const s = C.sanitizeState(JSON.parse(JSON.stringify(old)), 1000);
  assert.equal(s.layers.evolution.enabled, true);
  assert.equal(C.evolutionUnlocked(s), false);
  for (const f of ["enabled","unlockedEver","generation","traits","parents","pendingChoice",
    "decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in s.layers.evolution, f);
  s.layers.liveTable.requestsDone = 3;
  assert.equal(C.evolutionUnlocked(s), true);
  assert.ok(s.rngStreams.evolution > 0);
});

test("P6: jawne dziedziczenie — rodzic, przyczyna i szansa przed wyborem", () => {
  const s = evolutionState();
  evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50);
  assert.equal(s.layers.evolution.pendingChoice, null);
  evoBall(s, 3, 50);
  const p = s.layers.evolution.pendingChoice;
  assert.equal(p.trait, "center");
  assert.match(p.parent, /dzika linia/);
  assert.match(p.cause, /5 dowodów/);
  assert.ok(p.chance >= 45 && p.chance <= 92);
  const preview = C.previewEvolution(s, "breed:center");
  assert.equal(preview.ok, true);
  assert.equal(preview.chance, p.chance);
  assert.equal(preview.levelAfterFail, 0, "porażka hodowli nic nie zabiera");
  assert.equal(s.layers.evolution.generation, 0, "preview nie mutuje");
  const applied = C.applyEvolutionChoice(s, "breed:center");
  assert.equal(applied.ok, true);
  assert.equal(s.layers.evolution.generation, 1);
  assert.equal(s.layers.evolution.parents.length, 1);
  assert.equal(s.layers.evolution.parents[0].parent, p.parent);
  assert.ok(s.eventLog.some((e) => e.type.startsWith("evolution.")));
});

test("P6: cechy z zachowania, bonus, automatyka i offline nie hodują", () => {
  const s = evolutionState();
  s.layers.evolution.traits = { edge: { level: 2, parent: "dzika linia stołu", cause: "test", chance: 80, generation: 1 } };
  const coins = s.coins;
  const r = evoBall(s, 0, 50);
  assert.equal(r.evolutionResult.bonusPct, 20);
  assert.ok(r.evolutionResult.bonusCoins >= 2);
  assert.ok(s.coins > coins + 25);
  const evidence = s.layers.evolution.evidence.edge;
  const auto = C.settleBall(s, { coins: 25, slotIndex: 0, events: [], material: "standard",
    heatAtSettle: 50, contractId: null, automated: true, countsForContract: true });
  assert.equal(auto.evolutionResult, null);
  assert.equal(s.layers.evolution.evidence.edge, evidence, "automatyka nie buduje dowodów");
  s.generators.peg_bot = 2; s.lastSavedAt = 0;
  const report = C.applyOffline(s, 2 * 3600 * 1000);
  assert.ok(report.evolutionHypothesis);
  assert.match(report.evolutionHypothesis.detail, /Offline nie hoduje/);
  assert.equal(s.layers.evolution.generation, 0, "offline nie robi generacji");
});

test("P6: stabilizacja, odrzucenie, ryzyko i powrót po porażce", () => {
  const s = evolutionState();
  s.layers.evolution.biomass = 2;
  evoBall(s, 0, 50); evoBall(s, 6, 50); evoBall(s, 1, 50); evoBall(s, 0, 50); evoBall(s, 6, 50);
  assert.equal(s.layers.evolution.pendingChoice.trait, "edge");
  const stab = C.applyEvolutionChoice(s, "stabilize:edge");
  assert.equal(stab.ok, true); assert.equal(stab.level, 1); assert.equal(stab.biomass, 1);
  assert.equal(s.layers.evolution.interventions, 1);
  // Odrzucenie: celowe unikanie z przerwą i biomasą.
  evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50);
  assert.equal(s.layers.evolution.pendingChoice.trait, "center");
  const rej = C.applyEvolutionChoice(s, "reject:center");
  assert.equal(rej.ok, true); assert.equal(rej.biomass, 3);
  evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50); evoBall(s, 3, 50);
  assert.notEqual(s.layers.evolution.pendingChoice && s.layers.evolution.pendingChoice.trait, "center",
    "odrzucona cecha nie wraca od razu");
  // Ryzyko: zapowiedziana strata maks. 1 poziom.
  const s2 = evolutionState();
  s2.layers.evolution.traits = { heat: { level: 2, parent: "x", cause: "y", chance: 70, generation: 1 } };
  evoBall(s2, 2, 70); evoBall(s2, 4, 70); evoBall(s2, 2, 70); evoBall(s2, 4, 70); evoBall(s2, 2, 70);
  const prev = C.previewEvolution(s2, "risk:heat");
  assert.equal(prev.ok, true);
  assert.equal(prev.levelAfterSuccess, 3);
  assert.equal(prev.levelAfterFail, 1);
  const risk = C.applyEvolutionChoice(s2, "risk:heat");
  assert.equal(risk.ok, true);
  assert.ok(risk.level === 3 || risk.level === 1);
  if (!risk.success) assert.equal(s2.layers.evolution.awaitingRecovery, true);
});

test("P6: przycięcie, flaga wyłączenia i archiwum bez duplikacji", () => {
  const s = evolutionState();
  s.layers.evolution.traits = { cool: { level: 2, parent: "x", cause: "y", chance: 70, generation: 2 } };
  s.layers.evolution.generation = 2; s.layers.evolution.biomass = 12;
  const cull = C.applyEvolutionChoice(s, "cull:cool");
  assert.equal(cull.ok, true); assert.equal(cull.level, 1); assert.equal(cull.biomass, 11);
  const parts = s.parts;
  const off = C.setLayerEnabled(s, "evolution", false);
  assert.equal(off.ok, true);
  assert.equal(off.conversion.parts, 2);
  assert.equal(off.conversion.archivedBiomass, 1);
  assert.equal(s.parts, parts + 2);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "wcześniejsze warstwy grywalne bez P6");
  const on = C.setLayerEnabled(s, "evolution", true);
  assert.equal(on.ok, true);
  assert.equal(s.layers.evolution.traits.cool.level, 1);
  assert.equal(s.layers.evolution.biomass, 1);
  assert.equal(s.parts, parts + 2, "brak duplikacji części");
});

test("P6: uszkodzony zapis ewolucji bez NaN i bez ukrytych cech", () => {
  const raw = evolutionState();
  raw.layers.evolution = { enabled: true, generation: NaN, biomass: Infinity,
    traits: { center: { level: 99 }, nope: { level: 3 } },
    pendingChoice: { trait: "nope", chance: 999 }, parents: [{ trait: "nope" }] };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.ok(Number.isFinite(clean.layers.evolution.generation));
  assert.ok(Number.isFinite(clean.layers.evolution.biomass));
  assert.equal(clean.layers.evolution.traits.center.level, 3);
  assert.equal(clean.layers.evolution.traits.nope, undefined);
  assert.equal(clean.layers.evolution.pendingChoice, null);
});

function clauseState() {
  const s = C.defaultState(0);
  s.contractsDone = 12; s.coins = 1000; s.balls = 99;
  s.materials = { heavy: 99, light: 99, copper: 99 };
  s.mutationOffers = [];
  C.refreshOffers(s);
  return s;
}
function clauseBall(s, slotIndex, material = "light", heat = 50) {
  return C.settleBall(s, { coins: 30, slotIndex, events: ["bumper", "gate", "rotor"],
    material, heatAtSettle: heat, automated: false, countsForContract: true,
    contractId: s.activeContract ? s.activeContract.id : null,
    fieldCrossings: 1, topologyEdges: ["e1", "e2"], topologyNodes: [], topologyHits: 2, topologyOverloads: 0 });
}

test("P7: migracja P6, odblokowanie i pola kryteriów Puszka", () => {
  const s = clauseState();
  const cc = s.layers.contractClauses;
  for (const f of ["enabled", "unlockedEver", "active", "offered", "decisions",
    "interventions", "failures", "recoveries", "lastOutcome", "archived"])
    assert.ok(f in cc, "pole " + f);
  assert.equal(C.contractClausesUnlocked(s), true);
  const cfg = C.contractClausesConfig(s);
  assert.equal(cfg.offered.length, 3);
  assert.equal(new Set(cfg.offered.map((o) => o.def.type)).size, 3, "oferta różnych typów");
  const fresh = C.defaultState(0);
  assert.equal(C.contractClausesUnlocked(fresh), false);
  assert.equal(C.previewContractClause(fresh, "no_heavy").ok, false);
});

test("P7: jawny warunek, nagroda, kara, czas i prognoza przed przyjęciem", () => {
  const s = clauseState();
  assert.equal(C.startContract(s, s.offers[0].id).ok, true);
  s.layers.contractClauses.offered = ["heat_band"]; s.layers.contractClauses.offerClosed = false;
  const prev = C.previewContractClause(s, "heat_band");
  assert.equal(prev.ok, true);
  assert.match(prev.condition, /40–70%/);
  assert.match(prev.reward, /\+13%/);
  assert.match(prev.penalty, /-11%/);
  assert.match(prev.duration, /aktywnego kontraktu/);
  assert.ok(prev.forecast >= 8 && prev.forecast <= 94);
  assert.match(prev.decision, /ryzyko serii/);
});

test("P7: algebra maks. 3, konflikt typu i odmowa bez kary", () => {
  const s = clauseState();
  C.startContract(s, s.offers[0].id);
  s.layers.contractClauses.offered = ["no_heavy", "heat_band", "route_flow"];
  s.layers.contractClauses.offerClosed = false;
  assert.equal(C.applyContractClause(s, "no_heavy").ok, true);
  const conflict = C.applyContractClause(s, "no_copper");
  assert.equal(conflict.ok, false);
  assert.match(conflict.reason, /Konflikt algebry/);
  assert.equal(C.applyContractClause(s, "heat_band").ok, true);
  assert.equal(C.applyContractClause(s, "route_flow").ok, true);
  const fourth = C.applyContractClause(s, "edge_duty");
  assert.equal(fourth.ok, false);
  assert.match(fourth.reason, /Maks\. 3/);
  const s2 = clauseState();
  C.startContract(s2, s2.offers[0].id);
  const coins = s2.coins;
  const refuse = C.applyContractClause(s2, "refuse-all");
  assert.equal(refuse.ok, true);
  assert.equal(s2.coins, coins, "odmowa bez kary monetowej");
  assert.equal(C.applyContractClause(s2, "no_heavy").ok, false, "odmowa zamyka negocjacje tego kontraktu");
});

test("P7: spełnienie płaci premię i Precedens, złamanie nie kasuje buildu", () => {
  const s = clauseState();
  s.placedModules = { a: { type: "bumper", hp: 9 } };
  C.startContract(s, s.offers[0].id);
  s.layers.contractClauses.offered = ["no_heavy", "center_rival"];
  s.layers.contractClauses.offerClosed = false;
  C.applyContractClause(s, "no_heavy");
  C.applyContractClause(s, "center_rival");
  let r = clauseBall(s, 3, "heavy"); // łamie obie
  assert.equal(s.layers.contractClauses.active.filter((e) => e.broken).length, 2);
  assert.equal(s.placedModules.a.type, "bumper", "build zostaje");
  r = clauseBall(s, 0, "light"); // powrót w tej samej serii
  assert.ok(s.layers.contractClauses.recoveries >= 1);
  for (let i = 0; i < 6 && s.activeContract; i++) r = clauseBall(s, 1, "light");
  assert.ok(r.contractResult);
  assert.equal(s.layers.contractClauses.active.length, 0);
  assert.ok(s.layers.contractClauses.brokenTotal >= 2);
  const s2 = clauseState();
  C.startContract(s2, s2.offers[0].id);
  s2.activeContract.type = "earn"; s2.activeContract.target = 210; s2.activeContract.ballsLeft = 7; s2.activeContract.ballsTotal = 7; // sukces dokładnie na końcu serii
  s2.layers.contractClauses.offered = ["light_series"];
  s2.layers.contractClauses.offerClosed = false;
  C.applyContractClause(s2, "light_series");
  let r2;
  for (let i = 0; i < 7 && s2.activeContract; i++) r2 = clauseBall(s2, 1, "light");
  assert.ok(r2.contractResult.clauseResult.fulfilled >= 1);
  assert.ok(s2.layers.contractClauses.precedent >= 1);
});

test("P7: usunięcie w serii kosztuje łańcuch, flaga archiwizuje bez duplikacji", () => {
  const s = clauseState();
  C.startContract(s, s.offers[0].id);
  s.layers.contractClauses.offered = ["no_heavy", "heat_band", "route_flow"];
  s.layers.contractClauses.offerClosed = false;
  s.layers.chain.value = 1;
  C.applyContractClause(s, "no_heavy");
  assert.equal(C.applyContractClause(s, "remove:no_heavy").ok, true, "przed serią za 1 Łańcucha");
  assert.equal(s.layers.chain.value, 0);
  C.applyContractClause(s, "heat_band");
  clauseBall(s, 1, "light", 50);
  const denied = C.applyContractClause(s, "remove:heat_band");
  assert.equal(denied.ok, false, "w serii wymaga łańcucha");
  s.layers.chain.value = 4;
  assert.equal(C.applyContractClause(s, "remove:heat_band").ok, true);
  assert.equal(s.layers.chain.value, 2);
  assert.equal(s.layers.contractClauses.interventions, 2);
  s.layers.contractClauses.precedent = 12;
  s.layers.contractClauses.offered = ["route_flow"];
  C.applyContractClause(s, "route_flow");
  const parts = s.parts;
  const off = C.setLayerEnabled(s, "contractClauses", false);
  assert.equal(off.conversion.parts, 2);
  assert.equal(off.conversion.archivedPrecedent, 2);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "baza grywalna bez P7");
  assert.equal(C.setLayerEnabled(s, "contractClauses", true).ok, true);
  assert.equal(s.layers.contractClauses.precedent, 2);
  assert.equal(s.layers.contractClauses.active.length, 1);
  assert.equal(s.parts, parts + 2, "brak duplikacji");
});

test("P7: uszkodzony zapis klauzul bez NaN i bez ukrytych umów", () => {
  const raw = clauseState();
  raw.layers.contractClauses = { enabled: true, precedent: Infinity,
    active: [{ id: "no_heavy", progress: NaN }, { id: "no_copper" }, { id: "nope" },
      { id: "heat_band" }, { id: "route_flow" }, { id: "edge_duty" }],
    offered: ["nope", "heat_band", "heat_band"] };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.ok(Number.isFinite(clean.layers.contractClauses.precedent));
  assert.ok(clean.layers.contractClauses.active.length <= 3);
  assert.equal(new Set(clean.layers.contractClauses.active.map((e) =>
    C.CONTRACT_CLAUSES[e.id].type)).size, clean.layers.contractClauses.active.length);
  assert.deepEqual(clean.layers.contractClauses.offered, ["heat_band"]);
});

test("P6/P7: koszt stabilizacji rośnie z generacją i różnorodnością", () => {
  const s = clauseState();
  s.prestiges = 3; s.sparks = 320;
  const ev = s.layers.evolution;
  assert.equal(C.evolutionStabilizeCost(ev), 2);
  ev.generation = 36;
  ev.traits = { edge: { level: 1 }, center: { level: 1 }, heat: { level: 1 },
    cool: { level: 1 }, route: { level: 1 } };
  assert.equal(C.evolutionStabilizeCost(ev), 2 + 3 + 2);
});

function factionState() {
  const s = C.defaultState(0);
  s.contractsDone = 40; s.prestiges = 5; s.sparks = 700; s.stage = 5;
  s.layers.contractClauses.precedent = 40;
  s.layers.contractClauses.fulfilled = 8;
  s.layers.evolution.biomass = 30;
  s.layers.evolution.generation = 6;
  s.layers.scale.cyclesDone = 120;
  return s;
}

test("P8: migracja P7, odblokowanie i pola kryteriów Puszka", () => {
  const s = factionState();
  const fa = s.layers.factions;
  for (const k of ["enabled","unlockedEver","faction","standing","reactor","decisions",
    "interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(k in fa, k);
  assert.equal(C.factionsUnlocked(s), true);
  const cfg = C.factionsConfig(s);
  assert.equal(cfg.faction, "neutral");
  assert.equal(cfg.catalog.length, 5);
  assert.equal(C.factionsUnlocked(C.defaultState(0)), false);
});

test("P8: zobowiązanie kosztuje Precedensy i biomasę, zdrada w trakcie droższa", () => {
  const s = factionState();
  const preview = C.previewFaction(s, "weavers");
  assert.equal(preview.ok, true);
  assert.match(preview.detail, /popyt/);
  assert.match(preview.detail, /Tabu/);
  assert.equal(C.applyFaction(s, "weavers").ok, true);
  assert.equal(s.layers.contractClauses.precedent, 38);
  assert.equal(s.layers.evolution.biomass, 29);
  assert.equal(s.layers.factions.commitmentBalls, 35);
  const betrayal = C.previewFaction(s, "archivists");
  assert.equal(betrayal.cost.precedent, 16); // (5+3) x2 w trakcie zobowiązania
  s.layers.factions.commitmentBalls = 0;
  assert.equal(C.previewFaction(s, "archivists").cost.precedent, 8);
  s.layers.factions.standing.weavers = 10;
  assert.equal(C.applyFaction(s, "archivists").ok, true);
  assert.equal(s.layers.factions.standing.weavers, 5);
});

test("P8: popyt i tabu zmieniają Wpływ, konflikt i powrót bez kasowania buildu", () => {
  const s = factionState();
  C.applyFaction(s, "weavers");
  const coins = s.coins;
  C.settleBall(s, { coins: 5, slotIndex: 0, events: [], material: "standard",
    heatAtSettle: 50, automated: false, countsForContract: true, topologyEdges: ["a","b"] });
  assert.equal(s.layers.factions.standing.weavers, 1);
  for (let i = 0; i < 2; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 50, automated: false, countsForContract: true, topologyEdges: [] });
  assert.ok(s.layers.factions.standing.weavers < 0);
  assert.ok(s.layers.factions.failures >= 1);
  assert.equal(s.layers.factions.awaitingRecovery, true);
  C.settleBall(s, { coins: 5, slotIndex: 6, events: [], material: "standard",
    heatAtSettle: 50, automated: false, countsForContract: true, topologyEdges: ["a","b"] });
  assert.ok(s.layers.factions.recoveries >= 1);
  assert.ok(s.coins >= coins);
  // Automatyka nie farmi Wpływu.
  const before = s.layers.factions.standing.weavers;
  C.settleBall(s, { coins: 5, slotIndex: 0, events: [], material: "standard",
    heatAtSettle: 50, automated: true, countsForContract: true, topologyEdges: ["a","b"] });
  assert.equal(s.layers.factions.standing.weavers, before);
});

test("P8: reaktor pokazuje średnią, medianę i rozrzut, rozwiązuje aktywna seria", () => {
  const s = factionState();
  const preview = C.previewStatisticalReactor(s, { size: 100, risk: "balanced" });
  assert.equal(preview.ok, true);
  assert.ok(preview.forecast.mean > preview.forecast.median);
  assert.ok(preview.forecast.p90 > preview.forecast.p10);
  assert.equal(preview.forecast.manualBalls, 50);
  assert.match(preview.detail, /średnia/);
  assert.match(preview.detail, /mediana/);
  assert.match(preview.detail, /rozrzut/);
  assert.equal(C.applyStatisticalReactor(s, { size: 100, risk: "balanced" }).ok, true);
  assert.equal(s.layers.contractClauses.precedent, 35);
  assert.equal(s.layers.evolution.biomass, 27);
  // Automatyka nie rozwiązuje fragmentu.
  C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 50, automated: true, countsForContract: true });
  assert.equal(s.layers.factions.reactor.progress, 0);
  let chunk = null;
  for (let i = 0; i < 10; i++) {
    const r = C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 50, automated: false, countsForContract: true });
    if (r.reactorResult && r.reactorResult.chunk) chunk = r.reactorResult;
  }
  assert.ok(chunk && chunk.chunk === 20 && chunk.sparks > 0);
  assert.equal(s.layers.factions.cyclesDone, 20);
});

test("P8: akcja frakcji, neutralność i flaga archiwizuje bez duplikacji", () => {
  const s = factionState();
  C.applyFaction(s, "guardians");
  s.layers.factions.standing.guardians = 6;
  s.layers.liveTable.satiety = 40; s.layers.liveTable.burn = 60;
  const action = C.applyFaction(s, "action");
  assert.equal(action.ok, true);
  assert.equal(s.layers.liveTable.satiety, 55);
  assert.equal(s.layers.liveTable.burn, 45);
  assert.equal(s.layers.factions.standing.guardians, 3);
  C.applyStatisticalReactor(s, { size: 10, risk: "safe" });
  const off = C.setLayerEnabled(s, "factions", false);
  assert.equal(off.ok, true);
  assert.equal(s.layers.factions.faction, "neutral");
  assert.equal(s.layers.factions.reactor, null);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true, "baza grywalna bez P8");
  assert.equal(C.setLayerEnabled(s, "factions", true).ok, true);
  assert.equal(s.layers.factions.faction, "guardians");
  assert.ok(s.layers.factions.reactor);
});

test("P8: uszkodzony zapis frakcji bez NaN i bez ukrytego reaktora", () => {
  const raw = C.defaultState(0);
  raw.layers.factions = { enabled: true, faction: "nope", standing: { weavers: Infinity },
    reactor: { size: 999, remaining: 5 }, decisions: Infinity };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.equal(clean.layers.factions.faction, "neutral");
  assert.ok(Number.isFinite(clean.layers.factions.standing.weavers));
  assert.equal(clean.layers.factions.reactor, null);
  assert.ok(Number.isFinite(clean.layers.factions.decisions));
});

// ---------- P9 fabryka + regresje ekonomii P8 ----------
function factoryState() {
  const s = factionState();
  s.coins = 20000; s.parts = 80; s.sparks = 3000; s.heat = 40;
  s.layers.factions.cyclesDone = 150; s.layers.factions.packsDone = 3;
  s.layers.contractClauses.precedent = 50; s.layers.evolution.biomass = 40;
  s.layers.liveTable.satiety = 70;
  return s;
}
function factoryBall(s, slot = 1, edges = ["a", "b"], automated = false) {
  return C.settleBall(s, { coins: 5, slotIndex: slot, events: [], material: "copper",
    heatAtSettle: 40, automated, countsForContract: true, topologyEdges: edges });
}

test("P9: migracja P8, odblokowanie i pola kryteriów Puszka", () => {
  const s = factoryState();
  const fc = s.layers.factory;
  for (const k of ["enabled","unlockedEver","blueprintId","lines","decisions","interventions",
    "failures","recoveries","lastOutcome","archived"]) assert.ok(k in fc, k);
  assert.equal(C.factoryUnlocked(s), true);
  assert.equal(C.factoryUnlocked(C.defaultState(0)), false);
  const cfg = C.factoryConfig(s);
  assert.equal(cfg.catalog.length, 5);
  assert.ok(cfg.currentBlueprintId.includes("bp1"));
  const old = C.sanitizeState({ coins: 100, layers: { factions: { cyclesDone: 150 } } }, 1000);
  assert.ok(old.layers.factory && Array.isArray(old.layers.factory.lines));
});

test("P9: prognoza z blueprintu, koszt ujścia i odmowa bez kary", () => {
  const s = factoryState();
  const pv = C.previewFactory(s, { size: 50, profile: "route" });
  assert.equal(pv.ok, true);
  assert.match(pv.detail, /jakości średnia/);
  assert.match(pv.detail, /szansa wady/);
  assert.ok(pv.cost.coins > 0 && pv.cost.sparks === 12);
  const coins = s.coins;
  assert.equal(C.applyFactoryChoice(s, "refuse").ok, true);
  assert.equal(s.coins, coins);
  assert.equal(s.layers.factory.refused, 1);
  assert.equal(C.previewFactory(s, { size: 51, profile: "route" }).ok, false);
});

test("P9: partię testuje tylko ręczna seria, automatyka i offline nie farmią", () => {
  const s = factoryState();
  assert.equal(C.applyFactoryChoice(s, "batch:50:balanced").ok, true);
  assert.equal(s.layers.factory.batch.phase, "testing");
  factoryBall(s, 1, ["a","b"], true);
  assert.equal(s.layers.factory.batch.progress, 0, "automatyka nie testuje");
  s.lastSavedAt = 0;
  const report = C.applyOffline(s, 2 * 3600 * 1000);
  assert.ok(report.factoryHypothesis, "offline daje hipotezę");
  assert.equal(s.layers.factory.batch.phase, "testing", "offline nie ukończył partii");
  assert.equal(s.layers.factory.brand, 0, "offline nie farmi Marki");
  for (let i = 0; i < 7; i++) factoryBall(s, [0,1,2,4,5,6,3][i]);
  assert.equal(s.layers.factory.batch.phase, "decision");
  assert.ok(Number.isFinite(s.layers.factory.batch.quality));
});

test("P9: wysyłka, złom, przeróbka i powrót po awarii bez kasowania buildu", () => {
  const s = factoryState();
  C.applyFactoryChoice(s, "batch:10:fast");
  for (let i = 0; i < 5; i++) factoryBall(s, 3, []);
  assert.equal(s.layers.factory.batch.phase, "decision");
  const brandBefore = s.layers.factory.brand;
  const ship = C.applyFactoryChoice(s, "ship");
  assert.equal(ship.ok, true);
  assert.equal(s.layers.factory.batchesDone, 1);
  if (ship.defect) {
    assert.equal(s.layers.factory.failures, 1);
    assert.equal(s.layers.factory.awaitingRecovery, true);
    assert.ok(s.layers.factory.brand <= brandBefore);
  }
  // Złom kolejnej partii: odzysk części, build zostaje.
  const modulesBefore = JSON.stringify(s.placedModules);
  C.applyFactoryChoice(s, "batch:10:careful");
  for (let i = 0; i < 10; i++) factoryBall(s, [0,1,2,4,5,6,3,1,2,4][i]);
  assert.equal(s.layers.factory.batch.phase, "decision");
  const scrap = C.applyFactoryChoice(s, "scrap");
  assert.equal(scrap.ok, true);
  assert.ok(scrap.salvage >= 1);
  assert.equal(JSON.stringify(s.placedModules), modulesBefore);
  if (ship.defect) assert.ok(s.layers.factory.recoveries >= 1, "powrót po awarii złomem");
});

test("P9: flaga archiwizuje Markę/partię bez duplikacji, uszkodzony zapis bez NaN", () => {
  const s = factoryState();
  s.layers.factory.brand = 12;
  C.applyFactoryChoice(s, "batch:10:balanced");
  const parts = s.parts;
  const off = C.setLayerEnabled(s, "factory", false);
  assert.equal(off.conversion.parts, 2);
  assert.equal(s.layers.factory.batch, null);
  assert.equal(C.setLayerEnabled(s, "factory", true).ok, true);
  assert.equal(s.layers.factory.brand, 2);
  assert.ok(s.layers.factory.batch, "partia wróciła z archiwum");
  assert.equal(s.parts, parts + 2);
  const raw = C.defaultState(0);
  raw.layers.factory = { enabled: true, brand: Infinity, lines: [{ profile: "nope" }],
    batch: { size: 999, profile: "nope" }, decisions: Infinity };
  const clean = C.sanitizeState(JSON.parse(JSON.stringify(raw)), 1000);
  assert.ok(Number.isFinite(clean.layers.factory.brand));
  assert.equal(clean.layers.factory.batch, null);
  assert.equal(clean.layers.factory.lines[0].profile, "balanced");
});

test("ekonomia P8: toggle frakcji nie duplikuje Wpływu w części", () => {
  const s = factionState();
  s.layers.factions.faction = "weavers";
  s.layers.factions.standing = { weavers: 30, guardians: 30, negotiators: 30, archivists: 30 };
  const parts0 = s.parts;
  for (let i = 0; i < 100; i++) {
    C.setLayerEnabled(s, "factions", false);
    C.setLayerEnabled(s, "factions", true);
  }
  assert.equal(s.parts, parts0 + 24, "konwersja 120 Wpływu 5:1 tylko raz");
  const total = Object.values(s.layers.factions.standing).reduce((a, v) => a + Math.max(0, v), 0);
  assert.ok(total < 5, "w archiwum tylko reszta");
});

test("ekonomia P8: spam odmów klauzul nie farmi Precedensu ani oferty", () => {
  const s = clauseState();
  s.layers.contractClauses.precedent = 0;
  let okCount = 0;
  for (let i = 0; i < 300; i++) if (C.applyContractClause(s, "refuse-all").ok) okCount++;
  assert.equal(okCount, 1, "odmowa raz na następny kontrakt");
  assert.equal(s.layers.contractClauses.precedent, 0);
  const s2 = clauseState();
  C.startContract(s2, s2.offers[0].id);
  const offered = C.contractClausesConfig(s2).offered.map((o) => o.id);
  assert.equal(C.applyContractClause(s2, "refuse:" + offered[0]).ok, true);
  assert.equal(C.applyContractClause(s2, "refuse:" + offered[0]).ok, false);
  assert.ok(C.contractClausesConfig(s2).offered.length <= 2, "odmowa nie losuje nowej oferty");
  const notOffered = C.CONTRACT_CLAUSE_IDS.find((id) => !offered.includes(id));
  assert.equal(C.applyContractClause(s2, notOffered).ok, false, "accept tylko z oferty");
});

test("ekonomia P8: wiek offline cofa się proporcjonalnie, nie resetuje tanim kontraktem", () => {
  const s = C.defaultState(0);
  s.coins = 1000; s.offlineAgeSeconds = 12 * 3600;
  C.startContract(s, s.offers[0].id);
  C.finishContract(s, false);
  assert.equal(s.offlineAgeSeconds, 12 * 3600 - 900, "porażka cofa 15 min");
  s.balls = 30;
  for (let i = 0; i < 24; i++) C.consumeDrop(s, "standard", 0.3, false);
  assert.ok(s.offlineAgeSeconds > 10 * 3600, "24 zrzuty nie kasują wieku");
});

test("ekonomia P8: paczka 1000 nie oddaje netto Cykli, kulki rosną z rozmiarem", () => {
  const s = factionState();
  s.sparks = 100000; s.layers.scale.cycles = 100;
  const f10 = C.simulatePrestigePack(s, { count: 10, packSize: 10 });
  const f100 = C.simulatePrestigePack(s, { count: 100, packSize: 100 });
  const f1000 = C.simulatePrestigePack(s, { count: 1000, packSize: 1000 });
  assert.ok(f100.manualBalls > f10.manualBalls && f1000.manualBalls > f100.manualBalls * 2);
  const start = C.startPrestigePack(s, 1000);
  assert.equal(start.ok, true);
  assert.ok(start.cost > f1000.cyclesCurrency, "koszt Cykli powyżej zwrotu");
  assert.ok(start.sparkCost > 0, "ujście Iskier");
  // Próg: wyższy = niższa średnia, węższy rozrzut.
  const lo = C.scaleModel(s, { threshold: 8 });
  const hi = C.scaleModel(s, { threshold: 28 });
  assert.ok(hi.mean < lo.mean && (hi.p90 - hi.p10) < (lo.p90 - lo.p10));
});

test("ekonomia P8: porażki reaktora realne i zgodne z prognozą, koszt zmiany capowany", () => {
  const s = factionState();
  s.sparks = 100000; s.layers.contractClauses.precedent = 99; s.layers.evolution.biomass = 60;
  s.layers.factions.faction = "archivists";
  const pv = C.previewStatisticalReactor(s, { size: 1000, risk: "wild" });
  assert.equal(pv.forecast.failureChance, 20);
  assert.equal(pv.forecast.manualBalls, 140);
  let failures = 0, chunks = 0;
  for (let run = 0; run < 20; run++) {
    s.layers.factions.reactor = null;
    s.layers.contractClauses.precedent = 99; s.layers.evolution.biomass = 60; s.sparks = 100000;
    assert.equal(C.applyStatisticalReactor(s, { size: 1000, risk: "wild" }).ok, true);
    for (let i = 0; i < 140 && s.layers.factions.reactor; i++) {
      const r = C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
        heatAtSettle: 50, automated: false, countsForContract: true });
      if (r.reactorResult && r.reactorResult.chunk) { chunks++; if (r.reactorResult.failed) failures++; }
    }
  }
  assert.ok(chunks >= 190);
  assert.ok(failures / chunks > 0.08 && failures / chunks < 0.35,
    `częstość porażek ${failures}/${chunks} zgodna z prognozą 20%`);
  s.layers.factions.switches = 100; s.layers.factions.faction = "weavers";
  s.layers.factions.commitmentBalls = 0;
  const cost = C.previewFaction(s, "archivists").cost;
  assert.ok(cost.precedent <= 20 && cost.biomass <= 12, "brak permanentnej ściany kosztu");
});

// ---- P10: sny + Kompilator polityk ----
function dreamState() {
  const s = factoryState();
  s.layers.factory.batchesDone = 2; s.layers.factory.shipped = 3;
  return s;
}
function dreamBall(s, slot = 3, automated = false) {
  return C.settleBall(s, { coins: 5, slotIndex: slot, events: [], material: "copper",
    heatAtSettle: 30, automated, countsForContract: true, topologyEdges: ["a", "b"] });
}

test("P10: migracja P9, odblokowanie i pola kryteriów Puszka", () => {
  const s = C.defaultState(0);
  assert.equal(C.dreamsUnlocked(s), false);
  assert.equal(C.policyCompilerUnlocked(s), false);
  const d = dreamState();
  assert.equal(C.dreamsUnlocked(d), true);
  assert.equal(C.policyCompilerUnlocked(d), true);
  for (const f of ["enabled","unlockedEver","report","proposals","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.dreams, "dreams." + f);
  for (const f of ["enabled","unlockedEver","rules","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.policyCompiler, "policyCompiler." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.dreams; delete legacy.layers.policyCompiler;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.dreams && m.layers.policyCompiler);
  assert.equal(C.dreamsConfig(m).catalog.length, 6);
  assert.equal(C.policyCompilerConfig(m).catalog.length, 5);
});

test("P10: offline daje hipotezy bez nagrody, odmowa bez kary i bez farmy", () => {
  const s = dreamState();
  const coins = s.coins, parts = s.parts;
  const r = C.applyDreamHypothesis(s, 8 * 3600);
  assert.ok(r && r.proposals.length === 3);
  assert.equal(s.coins, coins); assert.equal(s.parts, parts);
  assert.equal(s.layers.dreams.lucidity, 0);
  assert.equal(C.applyDreamHypothesis(s, 8 * 3600), null, "pending blokuje nowy raport");
  assert.equal(C.applyDreamChoice(s, "refuse").ok, true);
  assert.equal(C.applyDreamChoice(s, "refuse").ok, false, "spam odmów blokowany");
  assert.equal(C.applyDreamHypothesis(s, 8 * 3600), null, "cooldown 35 ręcznych kulek");
  for (let i = 0; i < 35; i++) dreamBall(s);
  assert.ok(C.applyDreamHypothesis(s, 8 * 3600), "po 35 ręcznych kulkach nowy sen");
});

test("P10: sen potwierdza tylko aktywna seria, automatyka nie testuje", () => {
  const s = dreamState();
  C.applyDreamHypothesis(s, 8 * 3600);
  const kind = s.layers.dreams.proposals[0].kind;
  assert.equal(C.applyDreamChoice(s, "test:" + kind).ok, true);
  for (let i = 0; i < 7; i++) dreamBall(s, 3, true);
  assert.equal(s.layers.dreams.test.progress, 0, "automatyka nie testuje snu");
  for (let i = 0; i < 7; i++) dreamBall(s, 3);
  assert.equal(s.layers.dreams.test.phase, "decision");
  const before = s.parts;
  const c = C.applyDreamChoice(s, "confirm");
  assert.equal(c.ok, true);
  assert.equal(s.layers.dreams.insights[kind], 1);
  assert.ok(s.layers.dreams.lucidity >= 3);
  assert.equal(s.parts, before + 6);
  assert.ok(C.policyCompilerConfig(s).maxRules >= 3, "wgląd daje slot reguły");
});

test("P10: porażka snu, reinterpretacja i powrót bez kasowania buildu", () => {
  const s = dreamState();
  C.applyDreamHypothesis(s, 8 * 3600);
  const kind = s.layers.dreams.proposals.find(p => p.kind === "edge")?.kind || s.layers.dreams.proposals[0].kind;
  C.applyDreamChoice(s, "test:" + kind);
  for (let i = 0; i < 7; i++) dreamBall(s, 3);
  const t = s.layers.dreams.test;
  if (t.hits < t.target) {
    assert.equal(C.applyDreamChoice(s, "confirm").ok, false);
    const parts = s.parts;
    assert.equal(C.applyDreamChoice(s, "reinterpret").ok, true);
    assert.ok(s.parts < parts || s.layers.dreams.lucidity >= 0);
    for (let i = 0; i < 3; i++) dreamBall(s, 0);
    assert.equal(s.layers.dreams.test.phase, "decision");
  }
  const coins = s.coins;
  assert.equal(C.applyDreamChoice(s, "abandon").ok, true);
  assert.ok(s.coins >= coins - 1, "porzucenie nie kasuje buildu");
});

test("P10: Kompilator jawny koszt/prognoza, ładunki, ujście i usunięcie za darmo", () => {
  const s = dreamState();
  const pv = C.previewPolicyRule(s, { id: "cool_guard", charges: 2 });
  assert.equal(pv.ok, true);
  assert.deepEqual(pv.cost, { parts: 4, precedent: 1, biomass: 0 });
  assert.match(pv.detail, /WARUNEK/); assert.match(pv.detail, /AKCJA/);
  const parts = s.parts, prec = s.layers.contractClauses.precedent;
  assert.equal(C.applyPolicyRule(s, "add:cool_guard:2").ok, true);
  assert.equal(s.parts, parts - 4);
  assert.equal(s.layers.contractClauses.precedent, prec - 1);
  assert.equal(C.applyPolicyRule(s, "add:cool_guard:2").ok, false, "duplikat blokowany");
  s.heat = 90;
  C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "copper",
    heatAtSettle: 90, automated: false, countsForContract: true, topologyEdges: ["a", "b"] });
  assert.ok(s.heat < 90, "reguła wyzwolona ręczną kulką");
  assert.equal(s.layers.policyCompiler.rules[0].charges, 1);
  assert.equal(C.applyPolicyRule(s, "remove:cool_guard").ok, true);
  assert.equal(s.layers.policyCompiler.rules.length, 0);
});

test("P10: automatyka i offline nie wyzwalają reguł, wygaśnięcie to porażka bez kary", () => {
  const s = dreamState();
  C.applyPolicyRule(s, "add:cool_guard:1");
  s.heat = 95;
  for (let i = 0; i < 40; i++) dreamBall(s, 3, true);
  assert.equal(s.layers.policyCompiler.rules.length, 1, "automatyka nie zużywa okna");
  assert.equal(s.layers.policyCompiler.rules[0].ballsLeft, 35);
  const coins = s.coins;
  for (let i = 0; i < 35; i++) { s.heat = 10; dreamBall(s, 3); }
  assert.equal(s.layers.policyCompiler.rules.length, 0, "reguła wygasła bez wyzwalacza");
  assert.ok(s.layers.policyCompiler.failures >= 1);
  assert.ok(s.coins >= coins, "porażka reguły bez kary dla buildu");
  assert.equal(C.applyPolicyRule(s, "refuse").ok, true);
  assert.equal(C.applyPolicyRule(s, "refuse").ok, false, "spam odmów Kompilatora blokowany");
});

test("P10: flaga archiwizuje sny/reguły bez duplikacji, uszkodzony zapis bez NaN", () => {
  const s = dreamState();
  C.applyDreamHypothesis(s, 8 * 3600);
  s.layers.dreams.lucidity = 11;
  C.applyPolicyRule(s, "add:route_memory:2");
  const parts = s.parts;
  assert.equal(C.setLayerEnabled(s, "dreams", false).ok, true);
  assert.equal(s.parts, parts + 2, "Świadomość 11 -> 2 części, reszta 1 w archiwum");
  assert.equal(C.setLayerEnabled(s, "policyCompiler", false).ok, true);
  assert.equal(C.setLayerEnabled(s, "dreams", true).ok, true);
  assert.equal(C.setLayerEnabled(s, "policyCompiler", true).ok, true);
  assert.equal(s.layers.dreams.lucidity, 1);
  assert.equal(s.layers.dreams.proposals.length, 3);
  assert.equal(s.layers.policyCompiler.rules.length, 1);
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.dreams.lucidity = "x"; bad.layers.dreams.proposals = [{ kind: "nope" }];
  bad.layers.policyCompiler.rules = [{ id: "nope", charges: 99 }, { id: "cool_guard", charges: 99, ballsLeft: 999 }];
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.ok(Number.isFinite(m.layers.dreams.lucidity));
  assert.equal(m.layers.dreams.proposals.length, 0);
  assert.ok(m.layers.policyCompiler.rules.every(r => r.charges <= 3 && r.ballsLeft <= 35));
});

test("P10: toggle frakcji ma limit konwersji raz na 35 ręcznych kulek", () => {
  const s = dreamState();
  const f = s.layers.factions;
  f.standing = { weavers: 30, guardians: 30, negotiators: 30, archivists: 30 };
  f.lastConversionManualBalls = -999;
  const parts = s.parts;
  for (let i = 0; i < 20; i++) {
    C.setLayerEnabled(s, "factions", false);
    C.setLayerEnabled(s, "factions", true);
  }
  assert.equal(s.parts - parts, 24, "jedna konwersja, potem archiwum wraca w całości");
  for (let i = 0; i < 35; i++) dreamBall(s);
  C.setLayerEnabled(s, "factions", false);
  assert.ok(s.parts > parts + 24, "po 35 ręcznych kulkach konwersja znowu możliwa");
});

test("P10: pierwszy kontrakt mieści się w magazynie kulek", () => {
  const s = C.defaultState(0);
  assert.ok(s.offers.every(o => o.ballsLeft <= C.maxBalls(s)));
});

// ---- P11: konstytucja + czas lite ----
function constitutionState() {
  const s = dreamState();
  s.layers.dreams.confirmed = 1; s.layers.dreams.lucidity = 6;
  s.parts = 80; s.layers.contractClauses.precedent = 30;
  return s;
}
test("P11: migracja P10, odblokowanie i pola kryteriów Puszka", () => {
  const s = C.defaultState(0);
  assert.equal(C.constitutionUnlocked(s), false);
  assert.equal(C.timeUnlocked(s), false);
  const d = constitutionState();
  assert.equal(C.constitutionUnlocked(d), true);
  assert.equal(C.timeUnlocked(d), true);
  for (const f of ["enabled","unlockedEver","rules","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.constitution, "constitution." + f);
  for (const f of ["enabled","unlockedEver","mode","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.time, "time." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.constitution; delete legacy.layers.time;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.constitution && m.layers.time);
  assert.equal(C.constitutionConfig(m).catalog.length, 5);
  assert.equal(C.timeConfig(m).catalog.length, 4);
});
test("P11: artykuł jawny koszt/prognoza, spełnienie aktywną serią, odmowa bez farmy", () => {
  const s = constitutionState();
  const pv = C.previewConstitutionRule(s, "cool_head");
  assert.equal(pv.ok, true); assert.match(pv.detail, /WARUNEK/); assert.match(pv.detail, /naruszenie/);
  const parts = s.parts;
  assert.equal(C.applyConstitutionRule(s, "add:cool_head").ok, true);
  assert.equal(s.parts, parts - pv.cost.parts);
  assert.equal(C.applyConstitutionRule(s, "add:cool_head").ok, false, "duplikat blokowany");
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 2 + (i % 3)); }
  assert.equal(s.layers.constitution.rules.length, 0);
  assert.equal(s.layers.constitution.fulfilled, 1);
  assert.ok(s.layers.constitution.legitimacy >= 2);
  const r = constitutionState();
  assert.equal(C.applyConstitutionRule(r, "refuse").ok, true);
  assert.equal(C.applyConstitutionRule(r, "refuse").ok, false, "spam odmów blokowany");
});
test("P11: złamanie artykułu bez kasowania buildu, nowelizacja i powrót", () => {
  const s = constitutionState();
  C.applyConstitutionRule(s, "add:cool_head");
  const coins = s.coins;
  for (let i = 0; i < 4; i++) C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 95, automated: false, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.constitution.broken, 1);
  assert.ok(s.coins >= coins, "złamanie bez kary dla buildu");
  C.applyConstitutionRule(s, "add:no_monoculture");
  assert.equal(C.applyConstitutionRule(s, "amend:no_monoculture").ok, true);
  assert.ok(s.layers.constitution.recoveries >= 1, "nowelizacja po porażce to powrót");
});
test("P11: czas zmienia ryzyko serii, automatyka/offline nie zużywają, cofnięcie kasuje naruszenie", () => {
  const s = constitutionState();
  const pv = C.previewTimeChange(s, "slow");
  assert.equal(pv.ok, true); assert.match(pv.detail, /35 ręcznych/);
  assert.equal(C.applyTimeChange(s, "slow").ok, true);
  s.heat = 80;
  for (let i = 0; i < 10; i++) dreamBall(s, 3, true);
  assert.equal(s.layers.time.ballsLeft, 35, "automatyka nie zużywa czasu");
  dreamBall(s, 3);
  assert.equal(s.layers.time.ballsLeft, 34);
  assert.ok(s.heat < 80, "spowolnienie chłodzi serię");
  const r = constitutionState();
  C.applyConstitutionRule(r, "add:cool_head");
  assert.equal(C.applyTimeChange(r, "rewind").ok, true);
  C.settleBall(r, { coins: 5, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 95, automated: false, countsForContract: true, topologyEdges: [] });
  assert.equal(r.layers.constitution.rules[0].breaches, 0, "cofnięcie skasowało naruszenie");
  assert.equal(r.layers.time.rewinds, 1);
  const f = constitutionState();
  C.applyTimeChange(f, "fast");
  const parts = f.parts;
  for (let i = 0; i < 7; i++) dreamBall(f, 3);
  assert.ok(f.parts > parts, "przyspieszenie płaci części z tempa");
});
test("P11: flaga archiwizuje konstytucję/czas bez duplikacji, uszkodzony zapis bez NaN", () => {
  const s = constitutionState();
  s.layers.constitution.legitimacy = 11;
  C.applyConstitutionRule(s, "add:edge_rights");
  C.applyTimeChange(s, "slow");
  const parts = s.parts;
  assert.equal(C.setLayerEnabled(s, "constitution", false).ok, true);
  assert.equal(s.parts, parts + 2, "Legitymacja 11 -> 2 części, reszta 1");
  assert.equal(C.setLayerEnabled(s, "time", false).ok, true);
  assert.equal(C.setLayerEnabled(s, "constitution", true).ok, true);
  assert.equal(C.setLayerEnabled(s, "time", true).ok, true);
  assert.equal(s.layers.constitution.legitimacy, 1);
  assert.equal(s.layers.constitution.rules.length, 1);
  assert.equal(s.layers.time.mode, "slow");
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.constitution.rules = [{ id: "nope" }, { id: "cool_head", progress: 999, hits: "x" }];
  bad.layers.time.mode = "nope"; bad.layers.time.ballsLeft = 999;
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.ok(m.layers.constitution.rules.every(r => r.progress <= 99 && Number.isFinite(r.hits)));
  assert.equal(m.layers.time.mode, "normal");
});
test("P11/GPT: fabryka rozlicza snapshot partii, nie zmieniony stół", () => {
  const s = factoryState();
  s.coins = 100000; s.parts = 100; s.sparks = 1000;
  s.layers.contractClauses.precedent = 30; s.layers.evolution.biomass = 30;
  const pv = C.previewFactory(s, { size: 10, profile: "balanced" });
  assert.equal(C.applyFactoryChoice(s, "batch:10:balanced").ok, true);
  const snapCoins = s.layers.factory.batch.snapshot.forecast.shipCoins;
  assert.equal(snapCoins, pv.forecast.shipCoins);
  for (let i = 0; i < 20 && s.layers.factory.batch.phase === "testing"; i++) dreamBall(s, 3);
  assert.equal(s.layers.factory.batch.phase, "decision");
  const quality = s.layers.factory.batch.quality;
  const defect = s.layers.factory.batch.defect;
  s.stage = 9; s.heat = 99; s.galaxy = "ember"; // zmiana stołu po teście
  const coins = s.coins;
  const r = C.applyFactoryChoice(s, "ship");
  assert.equal(r.ok, true);
  const expected = Math.round(snapCoins * (quality / Math.max(1, pv.forecast.qualityMean)) * (defect ? 0.45 : 1));
  assert.equal(s.coins - coins, expected, "wysyłka ze snapshotu prognozy testu");
});

// ---- P12: kolaps + atlas ----
function collapseState() {
  const s = constitutionState();
  s.layers.constitution.fulfilled = 1; s.layers.constitution.legitimacy = 3;
  s.parts = 80; s.layers.contractClauses.precedent = 30;
  return s;
}
test("P12: migracja P11, odblokowanie i pola kryteriów Puszka", () => {
  const s = C.defaultState(0);
  assert.equal(C.collapseUnlocked(s), false);
  assert.equal(C.atlasUnlocked(s), false);
  const d = collapseState();
  assert.equal(C.collapseUnlocked(d), true);
  assert.equal(C.atlasUnlocked(d), true);
  for (const f of ["enabled","unlockedEver","collapses","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.collapse, "collapse." + f);
  for (const f of ["enabled","unlockedEver","entries","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.atlas, "atlas." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.collapse; delete legacy.layers.atlas;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.collapse && m.layers.atlas);
  assert.equal(C.collapseConfig(m).catalog.length, 4);
  assert.equal(C.atlasConfig(m).catalog.length, 4);
});
test("P12: kolaps jawny zostaje/znika/prawo/koszt, sukces odkrywa atlas jako wybór", () => {
  const s = collapseState();
  const pv = C.previewCollapse(s, "cool_collapse");
  assert.equal(pv.ok, true);
  assert.match(pv.detail, /ZOSTAJE/); assert.match(pv.detail, /ZNIKA/);
  assert.match(pv.detail, /PRAWO/); assert.match(pv.detail, /Prognoza/);
  assert.equal(C.applyAtlasEntry(s, "atlas_cool").ok, false, "wpis bez odkrycia nie działa");
  const parts = s.parts;
  assert.equal(C.applyCollapse(s, "cool_collapse").ok, true);
  assert.equal(s.parts, parts - pv.cost.parts);
  assert.equal(s.heat, 35);
  assert.equal(C.applyCollapse(s, "edge_collapse").ok, false, "drugi kolaps w serii blokowany");
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 2 + (i % 3)); }
  assert.equal(s.layers.collapse.collapses, 1);
  assert.deepEqual(s.layers.atlas.entries, ["atlas_cool"]);
  assert.equal(C.applyAtlasEntry(s, "atlas_cool").ok, true);
  assert.equal(C.applyAtlasEntry(s, "atlas_cool").ok, false, "duplikat wpisu blokowany");
  const r = collapseState();
  assert.equal(C.applyCollapse(r, "refuse").ok, true);
  assert.equal(C.applyCollapse(r, "refuse").ok, false, "spam odmów kolapsu blokowany");
  assert.equal(C.applyAtlasEntry(r, "refuse").ok, true);
  assert.equal(C.applyAtlasEntry(r, "refuse").ok, false, "spam odmów atlasu blokowany");
});
test("P12: zły kolaps bez kasowania buildu/atlasu, powrót kolejną serią, automatyka nie farmi", () => {
  const s = collapseState();
  s.layers.atlas.entries = ["atlas_edge"];
  C.applyCollapse(s, "cool_collapse");
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 95, automated: true, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.collapse.active.progress, 0, "automatyka nie posuwa kolapsu");
  const coins = s.coins;
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 95, automated: false, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.collapse.failures, 1);
  assert.deepEqual(s.layers.atlas.entries, ["atlas_edge"], "atlas przetrwał porażkę");
  assert.ok(s.coins >= coins, "porażka bez kary dla buildu");
  C.applyCollapse(s, "diversity_collapse");
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, i % 7); }
  assert.equal(s.layers.collapse.collapses, 1);
  assert.ok(s.layers.collapse.recoveries >= 1, "powrót po złym kolapsie");
});
test("P12: flaga archiwizuje kolaps/atlas bez duplikacji, uszkodzony zapis bez NaN", () => {
  const s = collapseState();
  C.applyCollapse(s, "edge_collapse");
  s.layers.atlas.entries = ["atlas_cool", "atlas_cool", "nope"];
  const parts = s.parts;
  assert.equal(C.setLayerEnabled(s, "collapse", false).ok, true);
  assert.equal(C.setLayerEnabled(s, "atlas", false).ok, true);
  assert.equal(s.parts, parts, "archiwum bez konwersji walut (brak farmy toggle)");
  for (let i = 0; i < 20; i++) { C.setLayerEnabled(s, "collapse", true); C.setLayerEnabled(s, "collapse", false); }
  assert.equal(s.parts, parts);
  assert.equal(C.setLayerEnabled(s, "collapse", true).ok, true);
  assert.equal(C.setLayerEnabled(s, "atlas", true).ok, true);
  assert.equal(s.layers.collapse.active.id, "edge_collapse");
  assert.deepEqual(s.layers.atlas.entries, ["atlas_cool"]);
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.collapse.active = { id: "nope", progress: 999 };
  bad.layers.atlas.entries = ["atlas_cool", "atlas_cool", 42];
  bad.layers.atlas.active = { id: "atlas_route", progress: 999 };
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.equal(m.layers.collapse.active, null);
  assert.deepEqual(m.layers.atlas.entries, ["atlas_cool"]);
  assert.equal(m.layers.atlas.active, null, "aktywny wpis spoza odkryć kasowany");
});

// ---- P13: rynek + pogoda ----
function marketState() {
  const s = collapseState();
  s.layers.collapse.collapses = 1; s.parts = 80; s.coins = 20000;
  return s;
}
test("P13: migracja P12, odblokowanie i pola kryteriów Puszka", () => {
  const s = C.defaultState(0);
  assert.equal(C.marketUnlocked(s), false);
  assert.equal(C.weatherUnlocked(s), false);
  const d = marketState();
  assert.equal(C.marketUnlocked(d), true);
  assert.equal(C.weatherUnlocked(d), true);
  for (const f of ["enabled","unlockedEver","prices","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.market, "market." + f);
  for (const f of ["enabled","unlockedEver","forecast","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.weather, "weather." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.market; delete legacy.layers.weather;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.market && m.layers.weather);
});
test("P13: ceny i pogoda zapowiedziane, spread i limit transakcji blokują arbitraż", () => {
  const s = marketState();
  const pv = C.previewMarket(s);
  assert.equal(pv.ok, true);
  assert.match(pv.detail, /Następna epoka/); assert.match(pv.detail, /spread/);
  assert.ok(pv.prices.partsBuy > pv.prices.partsSell);
  const wv = C.previewWeather(s);
  assert.equal(wv.ok, true); assert.match(wv.detail, /następna/);
  const parts = s.parts, coins = s.coins;
  assert.equal(C.applyMarketChoice(s, "sell").ok, true);
  assert.equal(s.parts, parts - 5);
  assert.equal(s.coins, coins + pv.prices.partsSell * 5);
  assert.equal(C.applyMarketChoice(s, "buy").ok, true);
  assert.equal(C.applyMarketChoice(s, "sell").ok, true);
  assert.equal(C.applyMarketChoice(s, "sell").ok, false, "limit 3 transakcji w epoce");
  const r = marketState();
  assert.equal(C.applyMarketChoice(r, "refuse").ok, true);
  assert.equal(C.applyMarketChoice(r, "refuse").ok, false, "spam trzymania blokowany");
  assert.equal(C.applyWeatherChoice(r, "refuse").ok, true);
  assert.equal(C.applyWeatherChoice(r, "refuse").ok, false, "spam braku postawy blokowany");
});
test("P13: epoka tylko ręcznymi kulkami, hedge płaci przy spadku, pogoda zmienia serię", () => {
  const s = marketState();
  s.layers.market.epoch = 1; s.layers.weather.epoch = 1; // sprzedaż 34 -> następna 15
  assert.equal(C.applyMarketChoice(s, "hedge").ok, true);
  assert.equal(C.applyMarketChoice(s, "hedge").ok, false, "jedno zabezpieczenie na epokę");
  assert.equal(C.applyWeatherChoice(s, "shelter").ok, true);
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 30, automated: true, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.market.epoch, 1, "automatyka nie rusza epoki rynku");
  assert.equal(s.layers.weather.epoch, 1, "automatyka nie rusza epoki pogody");
  const coins = s.coins;
  for (let i = 0; i < 35; i++) { s.heat = 60; dreamBall(s, 3); }
  assert.equal(s.layers.market.epoch, 2);
  assert.ok(s.coins > coins + 50, "hedge dopłacił różnicę ceny (34-15)*3=57");
  assert.equal(s.layers.weather.stance, "none", "postawa kończy się z epoką");
});
test("P13: flaga archiwizuje rynek/pogodę bez duplikacji, uszkodzony zapis bez NaN", () => {
  const s = marketState();
  C.applyMarketChoice(s, "hedge");
  C.applyWeatherChoice(s, "anchor");
  const parts = s.parts;
  assert.equal(C.setLayerEnabled(s, "market", false).ok, true);
  assert.equal(C.setLayerEnabled(s, "weather", false).ok, true);
  for (let i = 0; i < 20; i++) { C.setLayerEnabled(s, "market", true); C.setLayerEnabled(s, "market", false); }
  assert.equal(s.parts, parts, "toggle rynku bez farmy części");
  assert.equal(C.setLayerEnabled(s, "market", true).ok, true);
  assert.equal(C.setLayerEnabled(s, "weather", true).ok, true);
  assert.ok(s.layers.market.hedge, "zabezpieczenie wróciło z archiwum");
  assert.equal(s.layers.weather.stance, "anchor");
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.market.ballsLeft = 999; bad.layers.market.tradesLeft = 99;
  bad.layers.weather.stance = "nope"; bad.layers.weather.ballsLeft = -5;
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.ok(m.layers.market.ballsLeft <= 35 && m.layers.market.tradesLeft <= 3);
  assert.equal(m.layers.weather.stance, "none");
  assert.ok(m.layers.weather.ballsLeft >= 0);
});

// ---- P14: orbity + echa + wszechświaty ----
function orbitsState() {
  const s = marketState();
  s.layers.market.trades = 1; s.parts = 80; s.layers.contractClauses.precedent = 30;
  return s;
}
test("P14: migracja P13, odblokowanie i pola kryteriów Puszka", () => {
  const s = C.defaultState(0);
  assert.equal(C.orbitsUnlocked(s), false);
  assert.equal(C.echoesUnlocked(s), false);
  assert.equal(C.universesUnlocked(s), false);
  const d = orbitsState();
  assert.equal(C.orbitsUnlocked(d), true);
  assert.equal(C.echoesUnlocked(d), true);
  assert.equal(C.universesUnlocked(d), true);
  for (const key of ["orbits", "echoes", "universes"])
    for (const f of ["enabled","unlockedEver","active","decisions","interventions","failures","recoveries","lastOutcome","archived"])
      assert.ok(f in d.layers[key], key + "." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.orbits; delete legacy.layers.echoes; delete legacy.layers.universes;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.orbits && m.layers.echoes && m.layers.universes);
  assert.equal(m.layers.universes.active, "home");
});
test("P14: prawa jawne przed wyborem, sukces serii, odmowa i cooldown wszechświata", () => {
  const s = orbitsState();
  const pv = C.previewUniverse(s, "inverted");
  assert.equal(pv.ok, true); assert.match(pv.detail, /PRAWO/); assert.match(pv.detail, /cooldown/);
  assert.equal(C.applyUniverse(s, "inverted").ok, true);
  assert.equal(C.applyUniverse(s, "cold").ok, false, "cooldown zmiany wszechświata");
  assert.equal(C.applyOrbit(s, "low_orbit").ok, true);
  assert.equal(C.applyOrbit(s, "hot_orbit").ok, false, "druga orbita w serii blokowana");
  assert.equal(C.applyEcho(s, "cool_echo").ok, true);
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 2 + (i % 3)); }
  assert.equal(s.layers.orbits.completed, 1);
  assert.equal(s.layers.echoes.completed, 1);
  assert.equal(C.applyUniverse(s, "home").ok, true, "powrót do domowego po 35 kulkach");
  const r = orbitsState();
  assert.equal(C.applyOrbit(r, "refuse").ok, true);
  assert.equal(C.applyOrbit(r, "refuse").ok, false, "spam odmów orbity blokowany");
  assert.equal(C.applyEcho(r, "refuse").ok, true);
  assert.equal(C.applyEcho(r, "refuse").ok, false, "spam odmów echa blokowany");
  assert.equal(C.applyUniverse(r, "refuse").ok, true);
  assert.equal(C.applyUniverse(r, "refuse").ok, false, "spam odmów wszechświata blokowany");
});
test("P14: porażka orbity/echa bez kasowania buildu, automatyka nie farmi, powrót", () => {
  const s = orbitsState();
  C.applyOrbit(s, "edge_orbit");
  C.applyEcho(s, "cool_echo");
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 95, automated: true, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.orbits.active.progress, 0, "automatyka nie posuwa orbity");
  const coins = s.coins;
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 95, automated: false, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.orbits.failures, 1);
  assert.equal(s.layers.echoes.failures, 1);
  assert.ok(s.coins >= coins, "porażka bez kary dla buildu");
  C.applyOrbit(s, "low_orbit");
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 3); }
  assert.ok(s.layers.orbits.recoveries >= 1, "powrót po złej orbicie");
});
test("P14: flaga archiwizuje orbity/echa/wszechświaty bez duplikacji, zły zapis bez NaN", () => {
  const s = orbitsState();
  C.applyUniverse(s, "cold");
  C.applyOrbit(s, "low_orbit");
  C.applyEcho(s, "diversity_echo");
  const parts = s.parts;
  for (const id of ["orbits", "echoes", "universes"])
    assert.equal(C.setLayerEnabled(s, id, false).ok, true);
  assert.equal(s.layers.universes.active, "home");
  for (let i = 0; i < 20; i++) { C.setLayerEnabled(s, "universes", true); C.setLayerEnabled(s, "universes", false); }
  assert.equal(s.parts, parts, "toggle wszechświatów bez farmy części");
  for (const id of ["orbits", "echoes", "universes"])
    assert.equal(C.setLayerEnabled(s, id, true).ok, true);
  assert.equal(s.layers.orbits.active.id, "low_orbit");
  assert.equal(s.layers.echoes.active.id, "diversity_echo");
  assert.equal(s.layers.universes.active, "cold");
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.orbits.active = { id: "nope", progress: 999 };
  bad.layers.universes.active = "nope";
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.equal(m.layers.orbits.active, null);
  assert.equal(m.layers.universes.active, "home");
});

// ---- Boss Regulatora ----
function bossState() {
  const s = orbitsState();
  s.layers.universes.changes = 1; s.parts = 80; s.layers.contractClauses.precedent = 30;
  return s;
}
test("Boss: migracja P14, odblokowanie i pola warstwy", () => {
  const s = C.defaultState(0);
  assert.equal(C.bossRegulatorUnlocked(s), false);
  const d = bossState();
  assert.equal(C.bossRegulatorUnlocked(d), true);
  for (const f of ["enabled","unlockedEver","active","decisions","interventions","failures","recoveries","lastOutcome","archived"])
    assert.ok(f in d.layers.bossRegulator, "bossRegulator." + f);
  const legacy = JSON.parse(JSON.stringify(d));
  delete legacy.layers.bossRegulator;
  const m = C.parseSave(JSON.stringify(legacy), null, 1000);
  assert.ok(m.layers.bossRegulator);
});
test("Boss: zapowiedź reguły/celu/kosztu/nagrody, interwencje w serii, wygrana", () => {
  const s = bossState();
  const pv = C.previewBossRegulator(s, "cool_cap");
  assert.equal(pv.ok, true);
  assert.match(pv.detail, /REGUŁA/); assert.match(pv.detail, /Nagroda/); assert.match(pv.detail, /Interwencje/);
  assert.equal(C.applyBossRegulator(s, "intervene:vent").ok, false, "interwencja bez serii blokowana");
  assert.equal(C.applyBossRegulator(s, "cool_cap").ok, true);
  assert.equal(C.applyBossRegulator(s, "edge_tax").ok, false, "drugi boss w serii blokowany");
  s.heat = 90;
  assert.equal(C.applyBossRegulator(s, "intervene:vent").ok, true);
  assert.ok(s.heat <= 78, "wentylacja chłodzi serię");
  assert.equal(C.applyBossRegulator(s, "intervene:anchor").ok, true);
  assert.equal(C.applyBossRegulator(s, "intervene:anchor").ok, false, "kotwica raz w serii");
  assert.equal(C.applyBossRegulator(s, "intervene:focus").ok, true);
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 3); }
  assert.equal(s.layers.bossRegulator.wins, 1);
  const r = bossState();
  assert.equal(C.applyBossRegulator(r, "refuse").ok, true);
  assert.equal(C.applyBossRegulator(r, "refuse").ok, false, "spam odmów Regulatora blokowany");
});
test("Boss: porażka bez kasowania buildu, ulga celu i powrót, automatyka nie wygrywa", () => {
  const s = bossState();
  C.applyBossRegulator(s, "narrow_center");
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
      heatAtSettle: 30, automated: true, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.bossRegulator.active.progress, 0, "automatyka nie posuwa bossa");
  const coins = s.coins;
  for (let i = 0; i < 35; i++)
    C.settleBall(s, { coins: 5, slotIndex: 0, events: [], material: "standard",
      heatAtSettle: 30, automated: false, countsForContract: true, topologyEdges: [] });
  assert.equal(s.layers.bossRegulator.failures, 1);
  assert.equal(s.layers.bossRegulator.targetRelief, 2, "cel spada o 2 po porażce");
  assert.ok(s.coins >= coins, "porażka bez kary dla buildu");
  const pv = C.previewBossRegulator(s, "narrow_center");
  assert.equal(pv.target, 10);
  C.applyBossRegulator(s, "narrow_center");
  for (let i = 0; i < 35; i++) { s.heat = 30; dreamBall(s, 3); }
  assert.equal(s.layers.bossRegulator.wins, 1);
  assert.ok(s.layers.bossRegulator.recoveries >= 1, "powrót po porażce z Regulatorem");
  assert.equal(s.layers.bossRegulator.targetRelief, 0);
});
test("Boss: flaga archiwizuje serię bez duplikacji, zły zapis bez NaN", () => {
  const s = bossState();
  C.applyBossRegulator(s, "edge_tax");
  const parts = s.parts;
  assert.equal(C.setLayerEnabled(s, "bossRegulator", false).ok, true);
  for (let i = 0; i < 20; i++) { C.setLayerEnabled(s, "bossRegulator", true); C.setLayerEnabled(s, "bossRegulator", false); }
  assert.equal(s.parts, parts, "toggle Regulatora bez farmy części");
  assert.equal(C.setLayerEnabled(s, "bossRegulator", true).ok, true);
  assert.equal(s.layers.bossRegulator.active.id, "edge_tax");
  const bad = JSON.parse(JSON.stringify(s));
  bad.layers.bossRegulator.active = { id: "nope", progress: 999 };
  bad.layers.bossRegulator.targetRelief = 99;
  const m = C.parseSave(JSON.stringify(bad), null, 1000);
  assert.equal(m.layers.bossRegulator.active, null);
  assert.ok(m.layers.bossRegulator.targetRelief <= 4);
});
test("Debug3: prototype-ID odrzucane przez API katalogów, eksport/import z checksumą", () => {
  for (const id of ["toString", "constructor", "__proto__", "hasOwnProperty", "valueOf"]) {
    const s = C.defaultState(0); s.sparks = 99999; s.parts = 999;
    for (const r of [C.chooseMutation(s, id), C.buyModule(s, id), C.selectGalaxy(s, id),
      C.chooseFieldLaw(s, id, "center"), C.toggleTopologyEdge(s, id), C.chooseLivingStance(s, id),
      C.applyTimeChange(s, id), C.applyCollapse(s, id), C.applyOrbit(s, id), C.applyEcho(s, id),
      C.applyUniverse(s, id), C.applyBossRegulator(s, id), C.setLayerEnabled(s, id, false),
      C.buyGenerator(s, id), C.craftMaterial(s, id), C.setDutyMode(s, id)])
      assert.equal(r.ok, false, id + " nie przechodzi");
    assert.equal(s.parts, 999);
  }
  const s = C.defaultState(0); s.parts = 7;
  const exp = C.exportSave(s, 1000);
  assert.equal(C.importSave(exp, 2000).state.parts, 7);
  assert.equal(C.importSave(exp.replace("7", "9"), 2000).ok, false, "checksuma łapie podmianę");
  assert.equal(C.importSave(exp, 2000, s).already, true, "import tego samego zapisu idempotentny");
  assert.equal(C.importSave(JSON.stringify({ version: 8, coins: 5 }), 2000).ok, false, "niekompletny v8 odrzucony");
  assert.equal(C.importSave("x".repeat(2000001), 2000).ok, false, "oversize odrzucony");
  const imp = C.importSave(JSON.stringify({ activeMutation: "toString", doctrine: "constructor",
    galaxy: "__proto__", ownedModules: { toString: 9 } }), 0);
  assert.equal(imp.state.activeMutation, null); assert.equal(imp.state.doctrine, null);
  assert.equal(imp.state.galaxy, "none"); assert.deepEqual(imp.state.ownedModules, {});
});

test("Debug5: sanitize limity namespace/rng, legacy klucz", () => {
  const big = C.sanitizeState({ layers: { future: { blob: "x".repeat(20000) }, small: { a: 1 } },
    rngStreams: { contracts: 5, evil1: 1, evil2: 2 } }, 0);
  assert.equal(big.layers.future, undefined);
  assert.deepEqual(big.layers.small, { a: 1 });
  assert.equal(big.rngStreams.contracts, 5);
  assert.equal(big.rngStreams.evil1, undefined);
  const m = C.parseSave(null, JSON.stringify({ coins: 5000, stage: 8 }), 0, "plinko_imperium_opt_v6");
  assert.equal(m.migratedFrom, "plinko_imperium_opt_v6");
});

test("Debug6: sanitize cap extra pol warstw/kontraktu/mutacji", () => {
  const s = C.sanitizeState({ layers:{fields:{evil:"x".repeat(1500000)},scale:{gateEpisode:["a".repeat(5000)]}}, activeContract:{type:"earn",evil:"x".repeat(100000)}, permanentMutations:Array(10000).fill(Object.keys(C.MUTATIONS||{})[0]||"cool_reactor") }, 0);
  assert.ok(JSON.stringify(s).length < 100000);
});

test("Debug7: kill-before-settle zjada limit kontraktu, settle nie zjada drugi raz", () => {
  const s = C.defaultState(0); s.coins = 10000; s.balls = 99;
  C.refreshOffers(s); assert.equal(C.startContract(s, s.offers[0].id).ok, true);
  const left = s.activeContract.ballsLeft, id = s.activeContract.id;
  const drop = C.consumeDrop(s, "standard", 0.3, false);
  assert.equal(drop.ok, true); assert.equal(drop.reserved, true);
  assert.equal(s.activeContract.ballsLeft, left - 1);
  const m = C.parseSave(JSON.stringify(C.sanitizeState(s, 1000)), null, 1000);
  assert.equal(m.activeContract.ballsLeft, left - 1, "kill bez settle nie zwraca limitu");
  assert.equal(m.activeContract.inFlight, 0);
  C.settleBall(s, { coins: 5, slotIndex: 3, events: [], material: "standard",
    heatAtSettle: 30, automated: false, countsForContract: true, contractId: id, reserved: true });
  assert.equal(s.activeContract.ballsLeft, left - 1, "settle po rezerwacji bez drugiego zjazdu");
  // overcommit: ostatni limit w locie blokuje kolejny reczny zrzut
  s.activeContract.ballsLeft = 1; s.activeContract.inFlight = 0;
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, true);
  assert.equal(C.consumeDrop(s, "standard", 0.3, false).ok, false);
  // mini-stol: pierwszy kill przebaczony, drugi rozlicza Pustke
  const base = { phase: "innerFlying", slotIndex: 3, baseCoins: 100, heldCoins: 100,
    outcome: { slotIndex: 3, reserved: true, topologyEdges: ["a", "b"] } };
  const p1 = C.sanitizeState({ layers: { recursion: { pending: { ...base, innerAttempts: 1 } } } }, 0).layers.recursion.pending;
  assert.equal(p1.phase, "innerReady"); assert.equal(p1.outcome.reserved, true);
  assert.deepEqual(p1.outcome.topologyEdges, ["a", "b"]);
  const p2 = C.sanitizeState({ layers: { recursion: { pending: { ...base, innerAttempts: 2 } } } }, 0).layers.recursion.pending;
  assert.equal(p2.phase, "choice2"); assert.equal(p2.innerMult, 0.1); assert.equal(p2.innerSlotIndex, 2);
});

test("Debug8: capy lifetime/import i zegar offline wstecz", () => {
  const s = C.sanitizeState({ coins: 1e18, prestiges: 1e15, researchData: 1e15,
    challengeTokens: 1e15, contractsDone: 1e15, drops: 1e18, lifetimeCoins: 1e20 }, 0);
  assert.ok(s.prestiges <= 1e9 && s.researchData <= 1e6 && s.challengeTokens <= 1e6);
  assert.ok(s.contractsDone <= 1e9 && s.drops <= 1e12 && s.lifetimeCoins <= 9e15);
  const r = C.defaultState(0); r.coins = 5000; r.lastSavedAt = 5000000;
  const a = C.applyOffline(r, 1000000);
  assert.equal(a.seconds, 0); assert.equal(r.coins, 5000);
  const r2 = C.defaultState(0); r2.offlineAgeSeconds = 100000; r2.lastSavedAt = 1000000;
  const a2 = C.applyOffline(r2, 1000000 + 3600 * 1000);
  assert.ok(a2.seconds > 0 && r2.offlineAgeSeconds > 90000, "wiek offline nie resetuje sie");
});

test("Debug9: ubezpieczenie+pocieszenie cap 75% stawki, samo pocieszenie 50%", () => {
  const mk = (insurance) => { const s = C.defaultState(0); s.coins = 10000;
    if (insurance) s.upgrades.contract = "insurance";
    s.activeContract = { id: "x", type: "earn", title: "t", stake: 1000, target: 100,
      progress: 90, ballsLeft: 0, totalBalls: 5, edges: 0, edgeLimit: 3,
      stage: s.stage, rewardCoins: 0, rewardParts: 0 };
    const before = s.coins; C.finishContract(s, false, "brak kulek");
    return s.coins - before; };
  assert.equal(mk(true), 750);
  assert.equal(mk(false), 500);
});

test("Debug10: P12-P14/boss spam decyzji, preview=kod, atlas/hedge sanitize", () => {
  const rich = () => { const s = C.defaultState(0); s.prestiges = 20; s.sparks = 99999;
    s.parts = 500; s.coins = 100000; s.layers.contractClauses.precedent = 100; return s; };
  // darmowy cykl ride<->none nie farmi decyzji ani nie odblokowuje P14
  const w = rich(); w.prestiges = 0; w.sparks = 0; w.layers.collapse.collapses = 1;
  for (let i = 0; i < 20; i++) { C.applyWeatherChoice(w, "ride"); C.applyWeatherChoice(w, "none"); }
  assert.equal(w.layers.weather.decisions, 1);
  assert.equal(w.layers.weather.refused, 0, "pierwsza decyzja to ride, none w tym samym oknie bez odmowy");
  assert.equal(C.orbitsUnlocked(w), false, "cykl postaw bez kulki nie odblokowuje orbit");
  assert.equal(w.layers.weather.stance, "none", "zmiana postawy nadal wolna, gracz nie uwieziony w ride");
  // odmowa po transakcji nie jest refuse (semantyka GPT audit)
  const m = rich(); assert.equal(C.applyMarketChoice(m, "sell").ok, true);
  for (let i = 0; i < 20; i++) C.applyMarketChoice(m, "refuse");
  assert.equal(m.layers.market.refused, 0);
  // preview pogody/hedge/bossa zgodne z kodem
  const pv = C.previewWeather(rich()).detail;
  assert.match(pv, /schronienie 4 części/); assert.match(pv, /kotwica 2 części/);
  assert.match(pv, /\+6% ciepła \/ kulkę; w burzy\/fali \+1 część co 24/);
  assert.match(C.previewMarket(rich()).detail, /różnicę ×3/);
  assert.match(C.previewBossRegulator(rich(), "diversity_audit").detail, /Nagroda: \+12 części/);
  assert.match(C.previewBossRegulator(rich(), "narrow_center").detail, /Nagroda: \+8 części/);
  assert.match(C.previewEcho(rich(), "diversity_echo").detail, /cel 6 z 7.*cel 6 trafień/);
  // focus w audycie roznorodnosci odrzucany bez kosztu
  const b = rich(); C.applyBossRegulator(b, "diversity_audit");
  const bp = b.parts;
  assert.equal(C.applyBossRegulator(b, "intervene:focus").ok, false);
  assert.equal(b.parts, bp);
  // wpis atlasu odkryty przy wylaczonym atlasie nie znika po re-enable
  const a = rich(); C.applyCollapse(a, "diversity_collapse");
  C.setLayerEnabled(a, "atlas", false);
  for (let i = 0; i < 35; i++) C.settleBall(a, { coins: 0, slotIndex: i % 7, events: [],
    material: "standard", heatAtSettle: 50, automated: false });
  C.setLayerEnabled(a, "atlas", true);
  assert.deepEqual(a.layers.atlas.entries, ["atlas_diversity"]);
  // importowany hedge z falszywa cena kasowany, prawdziwy zostaje
  const h = rich(); C.applyMarketChoice(h, "hedge");
  const good = C.sanitizeState(JSON.parse(JSON.stringify(h)), 0);
  assert.ok(good.layers.market.hedge, "prawdziwy hedge przezywa sanitize");
  const fake = JSON.parse(JSON.stringify(h));
  fake.layers.market.hedge = { price: 999, epoch: fake.layers.market.epoch };
  assert.equal(C.sanitizeState(fake, 0).layers.market.hedge, null);
});

test("Debug11: balans P12/P14 preview=kod, sfalszowana seria bez nagrody", () => {
  const rich = () => { const s = C.defaultState(0); s.prestiges = 12; s.parts = 80;
    s.coins = 20000; s.layers.contractClauses.precedent = 30;
    s.layers.constitution.legitimacy = 3; s.layers.market.trades = 1; return s; };
  // koszty/nagrody jawne w preview i zgodne z kodem
  assert.match(C.previewCollapse(rich(), "route_collapse").detail, /koszt 4 części i 1 Precedensów.*Sukces: \+13 części/);
  assert.match(C.previewCollapse(rich(), "diversity_collapse").detail, /Sukces: \+7 części/);
  assert.match(C.previewOrbit(rich(), "low_orbit").detail, /Koszt: 3 części i 1 Precedens\. Sukces: części maleją/);
  assert.match(C.previewEcho(rich(), "cool_echo").detail, /Koszt: 2 części i 1 Precedens\. Sukces: części maleją/);
  assert.match(C.previewUniverse(rich(), "cold").detail, /Koszt zmiany: 3 części i 1 Precedensów/);
  const a = rich(); a.layers.atlas.entries = ["atlas_cool"];
  assert.match(C.previewAtlasEntry(a, "atlas_cool").detail, /\+1 część co 14 chłodnych kulek\. Koszt włączenia: 2 części/);
  // wpis chłodu faktycznie płaci co 14 chłodnych kulek
  const p0 = a.parts; assert.equal(C.applyAtlasEntry(a, "atlas_cool").ok, true);
  for (let i = 0; i < 28; i++) C.settleBall(a, { coins: 0, slotIndex: 3, events: [],
    material: "standard", heatAtSettle: 30, automated: false });
  assert.ok(a.parts >= p0, "atlas_cool zwraca koszt w serii (2 części za 28 chłodnych)");
  // sfalszowany zapis: hits>progress i progress>=35 nie płacą nagrody po 1 kulce
  for (const [layer, active] of [["collapse", { id: "cool_collapse", progress: 34, hits: 35, slots: [0,1,2,3,4,5,6], forecast: 50 }],
      ["orbits", { id: "low_orbit", progress: 35, hits: 35, slots: [], forecast: 50 }],
      ["echoes", { id: "cool_echo", progress: 34, hits: 35, slots: [], forecast: 50 }]]) {
    const f = rich(); f.layers[layer].active = active;
    const m = C.sanitizeState(JSON.parse(JSON.stringify(f)), 0);
    assert.ok(m.layers[layer].active.progress <= 99, layer + " progress cap 35 (rezerwacja)");
    assert.ok(m.layers[layer].active.hits <= m.layers[layer].active.progress, layer + " hits<=progress");
  }
  // farma kolapsu różnorodności zjada Precedens (brak zwrotu = brak pętli)
  const g = rich(); const prec0 = g.layers.contractClauses.precedent;
  for (let k = 0; k < 4; k++) { C.applyCollapse(g, "diversity_collapse");
    for (let i = 0; i < 35; i++) C.settleBall(g, { coins: 0, slotIndex: i % 7, events: [],
      material: "standard", heatAtSettle: 50, automated: false }); }
  assert.equal(g.layers.contractClauses.precedent, prec0 - 4);
  assert.equal(g.layers.collapse.collapses, 4);
});

test("Debug13: zegar offline high-water i capy importu P1", () => {
  const s = C.defaultState(0); s.generators = { feeder: 10, sorter: 10 }; s.lastSavedAt = 0;
  C.applyOffline(s, 6 * 3600 * 1000); const coins = s.coins, mark = s.lastSavedAt;
  C.applyOffline(s, 0); C.applyOffline(s, 6 * 3600 * 1000);
  assert.equal(s.coins, coins); assert.equal(s.lastSavedAt, mark);
  const f = C.defaultState(0); f.idleCoinAcc = 1e9; f.offlineCoinAcc = 1e12;
  f.offers = [{ type: "earn", id: "fake", boss: true, stake: 0, totalBalls: 5, ballsLeft: 1,
    progress: 100, target: 100, rewardCoins: 5000, rewardParts: 100, title: "x", desc: "y" }];
  const m = C.sanitizeState(JSON.parse(JSON.stringify(f)), 0);
  assert.ok(m.idleCoinAcc < 1 && m.offlineCoinAcc < 1);
  assert.equal(m.offers[0].progress, 0); assert.equal(m.offers[0].boss, false);
});

test("Debug15: hedge po buy przezywa reload", () => {
  const s = C.defaultState(0); s.coins = 100000; s.parts = 100; s.prestiges = 20;
  assert.equal(C.applyMarketChoice(s, "buy").ok, true);
  assert.equal(C.applyMarketChoice(s, "hedge").ok, true);
  const price = s.layers.market.hedge.price;
  const back = C.parseSave(JSON.stringify(s), null, 2000);
  assert.equal(back.layers.market.hedge.price, price);
});

test("Debug27: czesciowy zapis bez seenUnlocks, kontrakt po killu, odmowa fabryki, cap idle", () => {
  const layers = {}; for (const k of ["fields","chain","recursion","topology","scale","liveTable","evolution","contractClauses","factions","factory","dreams","policyCompiler","constitution","time","collapse","atlas","market","weather","orbits","echoes","universes","bossRegulator"]) layers[k] = {};
  const imp = C.importSave(JSON.stringify({ version: 8, coins: 12345, parts: 67, layers }), 1000);
  assert.equal(imp.ok, true); assert.equal(imp.state.coins, 12345);
  const s = C.defaultState(0);
  assert.equal(C.startContract(s, s.offers[0].id).ok, true);
  s.activeContract.ballsLeft = 0; s.activeContract.inFlight = 0; s.upgrades.contract = "insurance";
  const r = C.abandonContract(s);
  assert.equal(r.ok, true); assert.equal(r.abandoned, false); assert.equal(s.activeContract, null);
  const f = factoryState();
  assert.equal(C.applyFactoryChoice(f, "refuse").ok, true);
  assert.equal(C.applyFactoryChoice(f, "refuse").ok, false);
  for (let i = 0; i < 35; i++) factoryBall(f, 3, ["a", "b"]);
  assert.equal(C.applyFactoryChoice(f, "refuse").ok, true, "odmowa odnawia sie po 35 recznych kulkach bez partii");
  const g = C.defaultState(0); g.stage = 5; g.contractsDone = 5; g.coins = 1e15;
  g.generators = Object.fromEntries(Object.keys(C.GENERATORS).map((id) => [id, 100]));
  const buy = C.buyGenerator(g, "feeder");
  assert.equal(buy.ok, false); assert.match(buy.reason, /Limit idle/);
});

test("Debug28: CCD - szybka kulka nie przelatuje przez naprawiony zderzak, cooldown nie wylacza fizyki", () => {
  const mk = () => {
    const s = C.defaultState(0);
    s.placedModules = { s1: { type: "bumper", hp: 18 } };
    return { s, board: C.createBoard(s) };
  };
  const ball = (over) => ({ x: 210, y: 80, vx: 0, vy: 2400, r: 10, material: "standard",
    power: 1, valueMult: 1, bonusCoins: 0, events: [], hitCooldowns: {}, age: 0,
    captured: 0, splitDone: false, settled: false, slotIndex: null, heatAtDrop: 0, ...over });
  { // JS substeps: 80px/klatke przez zderzak s1 (210,150)
    const { s, board } = mk(); const b = ball({});
    const ev = C.stepBall(s, board, b, 1 / 30, { bubbles: {}, rng: C.mulberry32(1) });
    assert.ok(ev.includes("bumper") || b.y < 190, "CCD substeps: brak przelotu, y=" + b.y);
  }
  { // cooldown po trafieniu: fizyka nadal odbija, bez nagrody
    const { s, board } = mk(); const b = ball({ y: 140, vy: 600, age: 1, hitCooldowns: { s1: 99 } });
    const vm = b.valueMult;
    C.stepBall(s, board, b, 1 / 120, { bubbles: {}, rng: C.mulberry32(1) });
    assert.ok(b.vy < 0 || b.y <= 124, "cooldown: kulka odbita/wypchnieta, vy=" + b.vy + " y=" + b.y);
    assert.equal(b.valueMult, vm, "cooldown: bez nagrody za odbicie");
  }
  { // WASM sweep: segment przeszedl przez zderzak, koniec juz za nim
    const { s, board } = mk(); const b = ball({ y: 230, vy: 2400, _prevX: 210, _prevY: 70 });
    const ev = C.stepBall(s, board, b, 1 / 120, { bubbles: {}, rng: C.mulberry32(1) },
      { externalIntegrate: true, pegHits: 0, fieldHits: 0, fieldTimeDelta: 0 });
    assert.ok(ev.includes("bumper") && b.y < 190, "sweep CCD cofa na powierzchnie, y=" + b.y);
  }
});

test("Debug28: settleBall idempotentne, porazka bossa = retry bez softlocka", () => {
  const s = C.defaultState(0); const before = s.coins;
  const out = { ballId: "test-1", coins: 10, slotIndex: 3, events: [], material: "standard", countsForContract: false };
  C.settleBall(s, out); const after1 = s.coins;
  const dup = C.settleBall(s, out);
  assert.equal(dup.duplicate, true); assert.equal(s.coins, after1); assert.ok(after1 > before);
  s.coins = 100000; s.signals = 3; C.refreshOffers(s);
  const boss = s.offers.find((c) => c.boss); assert.ok(boss, "boss w ofertach przy 3 sygnalach");
  assert.equal(C.startContract(s, boss.id).ok, true);
  const r = C.finishContract(s, false, "test");
  assert.match(r.message, /PORAŻKA/); assert.match(r.message, /ponownie/); assert.match(r.message, /softlocka/);
  assert.equal(s.signals, 3); assert.equal(s.activeContract, null);
  assert.ok(s.offers.some((c) => c.boss), "boss dostepny ponownie po porazce");
});

test("Debug28 review: generatorIncome cap-aware, settle ids przezywaja sanitize", () => {
  const s = C.defaultState(0); s.stage = 5; s.highestStage = 5;
  for (const g of Object.values(C.GENERATORS)) s.generators[g.id] = 100;
  const rates = C.idleRates(s);
  let sum = 0; for (const g of Object.values(C.GENERATORS)) sum += C.generatorIncome(s, g.id).coinsPerSec;
  assert.ok(Math.abs(sum - rates.coinsPerSec) < 1e-6, `suma ${sum} == idle ${rates.coinsPerSec}`);
  const clean = C.sanitizeState({ _settledBallIds: ["a", "a", 5, "b"] }, 1000);
  assert.deepEqual(clean._settledBallIds, ["a", "b"]);
});

test("Debug28 audit: onboarding nie przykrywa aktywnego kontraktu", () => {
  const s = C.defaultState(0); s.coins = 10000;
  assert.equal(C.startContract(s, s.offers[0].id).ok, true);
  const g = C.currentGoal(s);
  assert.match(g.kicker, /Pierwszy kontrakt/);
  assert.doesNotMatch(g.title, /pierwszą kulkę/);
});

test("GPT audit P1: niekompletny v8 layers{} odrzucony, stary kompletny v8 przechodzi", () => {
  assert.equal(C.isCompleteSave({ version: 8, coins: 100, parts: 20, layers: {} }), false);
  const good = C.sanitizeState(C.defaultState(0), 1000); good.coins = 777;
  assert.equal(C.isCompleteSave(JSON.parse(JSON.stringify(good))), true);
  const old = JSON.parse(JSON.stringify(good));
  delete old.seenUnlocks; delete old.offlineAgeSeconds; delete old.layers.market; delete old.layers.bossRegulator;
  assert.equal(C.isCompleteSave(old), true, "stary v8 bez nowych pol/warstw kompatybilny");
  assert.equal(C.parseSave(JSON.stringify(old), null, 1000).coins, 777);
  const poisoned = C.parseSave(JSON.stringify({ version: 8, coins: 100, parts: 20, layers: {} }), null, 1000);
  assert.notEqual(poisoned.coins, 100, "niekompletny zapis nie staje sie stanem gry");
});

test("GPT audit P13: refuse zamyka handel epoki, handel kasuje refuse", () => {
  const s = marketState();
  assert.equal(C.applyMarketChoice(s, "refuse").ok, true);
  assert.equal(C.applyMarketChoice(s, "buy").ok, false);
  assert.equal(C.applyMarketChoice(s, "sell").ok, false);
  assert.equal(C.applyMarketChoice(s, "hedge").ok, false);
  assert.equal(s.layers.market.trades, 0);
  const t = marketState();
  assert.equal(C.applyMarketChoice(t, "sell").ok, true);
  assert.equal(C.applyMarketChoice(t, "refuse").ok, false);
  assert.equal(t.layers.market.refused, 0);
});

test("Debug29 offline split: cap na okres, check-in nie resetuje, zrzut tak", () => {
  const mk = (cap12) => {
    const s = C.defaultState(0);
    s.stage = 6; s.highestStage = 6; s.contractsDone = 100;
    s.generators = { feeder: 20, sorter: 10, refinery: 5 };
    if (cap12) s.trees.cores = ["deep_offline"];
    s.lastSavedAt = 0;
    return s;
  };
  const run = (cap12, steps) => {
    const s = mk(cap12);
    let t = 0, coins = 0, parts = 0, data = 0;
    for (const h of steps) {
      t += h * 3600 * 1000;
      const r = C.applyOffline(s, t);
      coins += r.coins; parts += r.parts; data += r.researchData;
    }
    return { s, coins, parts, data, repeat: C.applyOffline(s, t).coins };
  };
  for (const cap12 of [false, true]) {
    const single = run(cap12, [12]);
    for (const steps of [Array(8).fill(1.5), Array(48).fill(0.25)]) {
      const split = run(cap12, steps);
      assert.ok(Math.abs(split.coins - single.coins) <= Math.max(1, single.coins * 0.01),
        `split monety cap12=${cap12}: ${split.coins} vs ${single.coins}`);
      assert.ok(Math.abs(split.parts - single.parts) <= 1);
      assert.ok(Math.abs(split.data - single.data) <= 1);
      assert.equal(split.repeat, 0, "ponowne rozliczenie tego samego czasu = 0");
    }
    const single8 = run(cap12, [8]);
    const split8 = run(cap12, Array(48).fill(1 / 6));
    assert.ok(Math.abs(split8.coins - single8.coins) <= Math.max(1, single8.coins * 0.01),
      `48x10min vs 1x8h cap12=${cap12}: ${split8.coins} vs ${single8.coins}`);
  }
  // Luka debug28: cap per rozliczenie dawal +48,3% przy 48x15min/cap6h.
  const s = mk(false);
  assert.ok(C.applyOffline(s, 12 * 3600 * 1000).coins > 0);
  assert.equal(C.applyOffline(s, 13 * 3600 * 1000).coins, 0, "check-in bez gry: okres wyczerpany");
  s.balls = 5;
  assert.equal(C.consumeDrop(s, "standard", 0.35, false).ok, true);
  assert.equal(s.offlinePeriodSeconds, 0);
  assert.ok(C.applyOffline(s, 14 * 3600 * 1000).coins > 0, "po recznej grze nowy okres placi");
  // Sanitize okresu i licznikow zrodel.
  const clean = C.sanitizeState({ offlinePeriodSeconds: -5,
    coinSources: { idle: 100, offline: "x", evil: 999 } }, 1000);
  assert.equal(clean.offlinePeriodSeconds, 0);
  assert.equal(clean.coinSources.idle, 100);
  assert.equal(clean.coinSources.offline, 0);
  assert.equal("evil" in clean.coinSources, false);
});

test("Debug29 idle cap: min(stage,6) i 0,11 x wyplata, liczniki zrodel", () => {
  for (const [stage, legacy] of [[6, 150], [41, 150], [96, 150]]) {
    const s = C.defaultState(0);
    s.stage = stage; s.highestStage = stage;
    s.generators = Object.fromEntries(Object.keys(C.GENERATORS).map((id) => [id, 100]));
    const caps = C.idleCaps(s);
    assert.equal(caps.legacyCapCoinsPerSec, legacy, "sufit legacy min(stage,6) etap " + stage);
    assert.ok(Math.abs(caps.capCoinsPerSec - caps.activePayoutProxy * 0.11) < 1e-9);
    assert.ok(C.idleRates(s).coinsPerSec < 13, "idle etap " + stage + " daleko od dawnego capu");
  }
  const s41 = C.defaultState(0); s41.stage = 41;
  assert.ok(C.idleRates({ ...s41, generators: { aux_reactor: 100 } }).coinsPerSec < 6,
    "etap 41: bylo 850/s, jest cap zwiazany z kulka");
  // Liczniki zrodel: tick=idle, settle=ball, offline=offline, udzialy sumuja sie.
  const s = C.defaultState(0);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 50;
  s.generators = { feeder: 20, sorter: 10 };
  C.tick(s, 3600);
  assert.ok(s.coinSources.idle > 0);
  C.settleBall(s, { coins: 25, slotIndex: 3, events: [], material: "standard" });
  assert.equal(s.coinSources.ball, 25);
  s.lastSavedAt = 0;
  const report = C.applyOffline(s, 3600 * 1000);
  assert.equal(s.coinSources.offline, report.coins);
  const shares = C.coinSourceShares(s);
  assert.ok(shares.total > 0 && shares.idle > 0 && shares.offline > 0);
  assert.ok(Math.abs(shares.idle + shares.offline + shares.ball + shares.autoBall +
    shares.contract + shares.factory + shares.other - 1) < 1e-9);
  // Zakup przy pelnym capie zablokowany bez kosztu (martwy tier nie pulaapka).
  const capped = C.defaultState(0);
  capped.stage = 6; capped.highestStage = 6; capped.contractsDone = 50; capped.coins = 1000000;
  capped.generators = { feeder: 50, sorter: 50, refinery: 50 };
  const buy = C.buyGenerator(capped, "laboratory");
  assert.equal(buy.ok, false);
  assert.equal(capped.coins, 1000000);
});

test("Debug29 Marka sink: brand:rework za 5 Marki, odmowa/zlom zostaja", () => {
  const s = factoryState();
  s.layers.factory.brand = 6;
  const pv = C.previewFactory(s, { size: 50, profile: "balanced" });
  assert.match(pv.detail, /brand:rework/);
  assert.equal(C.applyFactoryChoice(s, "batch:50:balanced").ok, true);
  for (let i = 0; i < 12 && s.layers.factory.batch.phase === "testing"; i++)
    factoryBall(s, [0, 1, 2, 4, 5, 6, 3][i % 7]);
  assert.equal(s.layers.factory.batch.phase, "decision");
  s.layers.factory.batch.defect = true; // deterministyczna wadliwa partia do sinka
  const parts = s.parts, biomass = s.layers.evolution.biomass;
  const r = C.applyFactoryChoice(s, "brand:rework");
  assert.equal(r.ok, true, r.reason);
  assert.equal(s.layers.factory.brand, 1, "wydane dokladnie 5 Marki");
  assert.equal(s.layers.factory.brandSpent, 5);
  assert.equal(s.layers.factory.brandReworks, 1);
  assert.equal(s.parts, parts, "czesci nietkniete przy platnosci Marka");
  assert.equal(s.layers.evolution.biomass, biomass, "biomasa nietknieta");
  assert.equal(s.layers.factory.batch.phase, "testing");
  // Druga przerobka tej samej partii zablokowana, Marka bez zmian.
  for (let i = 0; i < 6 && s.layers.factory.batch.phase === "testing"; i++) factoryBall(s, 3);
  assert.equal(C.applyFactoryChoice(s, "brand:rework").ok, false);
  assert.equal(s.layers.factory.brand, 1);
  // Za malo Marki: odmowa bez kosztu, zlom dalej dziala.
  const poor = factoryState();
  poor.layers.factory.brand = 2;
  C.applyFactoryChoice(poor, "batch:50:balanced");
  for (let i = 0; i < 12 && poor.layers.factory.batch.phase === "testing"; i++) factoryBall(poor, 1);
  const denied = C.applyFactoryChoice(poor, "brand:rework");
  assert.equal(denied.ok, false);
  assert.match(denied.reason, /5 Marki/);
  assert.equal(poor.layers.factory.brand, 2);
  assert.equal(C.applyFactoryChoice(poor, "scrap").ok, true, "odmowa/zlom bez kary zostaje");
  // Sanitize licznikow Marki.
  const clean = C.sanitizeState({ layers: { factory: { brand: 5, brandSpent: Infinity, brandReworks: -2 } } }, 1000);
  assert.ok(Number.isFinite(clean.layers.factory.brandSpent));
  assert.equal(clean.layers.factory.brandReworks, 0);
});

test("Debug28 review Muse: generatorIncome cap-aware, suma == idleRates, sticky opis strefy", () => {
  const s = C.defaultState(0);
  s.stage = 6;
  s.generators = { feeder: 50, sorter: 30, refinery: 20 };
  const rates = C.idleRates(s);
  let sumCoins = 0, sumParts = 0;
  for (const id of Object.keys(C.GENERATORS || { feeder: 1, sorter: 1, refinery: 1 })) {
    const inc = C.generatorIncome(s, id);
    sumCoins += inc.coinsPerSec; sumParts += inc.partsPerMin;
    assert.ok(Number.isFinite(inc.perUnitCoins) && inc.perUnitCoins >= 0);
  }
  assert.ok(Math.abs(sumCoins - rates.coinsPerSec) < 1e-9, `suma ${sumCoins} == idle ${rates.coinsPerSec}`);
  assert.ok(Math.abs(sumParts - rates.partsPerMin) < 1e-9);
  assert.deepEqual(C.generatorIncome(s, "__proto__"), { coinsPerSec: 0, partsPerMin: 0, perUnitCoins: 0, perUnitParts: 0, mult: 1 });
  assert.match(C.FIELD_LAWS.sticky.desc, /lewa\/środek\/prawa/);
});

test("Debug29 fullsim: tiery generatorow kupowalne po kolei pod capem idle", () => {
  // Regresja: stare stawki wypelnialy cap 1,01/s (etap 6) jednym tierem,
  // buyGenerator blokowal kolejne typy i seen.generators>=6 w full simie
  // bylo nieosiagalne. Teraz pierwsza sztuka kazdego tieru ma dodatni
  // przyrost, a suma pierwszych sztuk jest tuz nad capem (nie 100x).
  const s = C.defaultState(0);
  s.stage = 6; s.highestStage = 6; s.contractsDone = 50; s.coins = 100000;
  s.generators = {};
  let spent = 0;
  for (const g of Object.values(C.GENERATORS)) {
    const before = C.idleRates(s);
    const r = C.buyGenerator(s, g.id);
    assert.equal(r.ok, true, `${g.id}: ${r.reason || ""}`);
    spent += r.cost;
    const after = C.idleRates(s);
    assert.ok(after.coinsPerSec > before.coinsPerSec || after.partsPerMin > before.partsPerMin,
      `${g.id} daje dodatni przyrost idle`);
  }
  assert.equal(Object.keys(s.generators).length, 6);
  assert.ok(spent <= 12000, `pierwsze sztuki wszystkich tierow osiagalne w biegu: ${spent}`);
  const bd = C.generatorBreakdown(s);
  assert.ok(bd.rawCoinsPerSec < bd.capCoinsPerSec * 1.6,
    `surowa suma pierwszych sztuk ${bd.rawCoinsPerSec.toFixed(2)} tuz nad capem ${bd.capCoinsPerSec.toFixed(2)}`);
  assert.ok(C.idleRates(s).coinsPerSec >= bd.capCoinsPerSec * 0.85,
    "idle tuz pod capem po zebraniu tierow (duplikaty/badania wypelniaja reszte)");
  // Aux kupowalny takze z pelnymi badaniami idle i goracym reaktorem:
  // pierwsze sztuki pozostalych tierow nie zapychaja obu capow naraz.
  const hot = C.defaultState(0);
  hot.stage = 6; hot.highestStage = 6; hot.contractsDone = 50; hot.coins = 100000; hot.heat = 100;
  hot.trees.research = ["fast_feeder", "ball_silo", "idle_synergy", "heat_pipes", "heat_battery", "overclock"];
  hot.generators = { feeder: 1, sorter: 1, refinery: 1, laboratory: 1, factory: 1 };
  assert.equal(C.buyGenerator(hot, "aux_reactor").ok, true, "aux kupowalny z badaniami idle");
  // Cap bez zmian: etap 41 dalej << stary cap 850/s.
  const s41 = C.defaultState(0); s41.stage = 41; s41.highestStage = 41;
  s41.generators = Object.fromEntries(Object.keys(C.GENERATORS).map((id) => [id, 100]));
  assert.ok(C.idleRates(s41).coinsPerSec < 20);
});

test("Audyt agentow: forecast cache exact heat/satiety, coin sources contract/market", () => {
  const s = factoryState();
  s.heat = 85; s.layers.liveTable.satiety = 50;
  const a = C.previewFactory(s, { size: 50, profile: "cool" }).forecast;
  s.heat = 89;
  const b = C.previewFactory(s, { size: 50, profile: "cool" }).forecast;
  assert.ok(b.qualityMean < a.qualityMean - 5, `heat 85->89 zmienia prognoze ${a.qualityMean}->${b.qualityMean}`);
  s.heat = 40; s.layers.liveTable.satiety = 30;
  const c = C.previewFactory(s, { size: 50, profile: "cool" }).forecast;
  s.layers.liveTable.satiety = 34;
  const d = C.previewFactory(s, { size: 50, profile: "cool" }).forecast;
  assert.ok(d.qualityMean > c.qualityMean + 3, "satiety 30->34 zmienia prognoze");
  const m = C.defaultState(0);
  m.prestiges = 20; m.parts = 20; m.coins = 1000;
  const sell = C.applyMarketChoice(m, "sell");
  assert.equal(sell.ok, true, sell.reason);
  assert.equal(m.coinSources.market, sell.coinsDelta);
  assert.ok(C.coinSourceShares(m).market > 0);
});

test("Offline split-invariance: 1x6h = 12x30min = 6x1h (burn/histogram/kalibracja/anomalia)", () => {
  const base = () => {
    const s = C.defaultState(0);
    s.stage = 6; s.highestStage = 6; s.contractsDone = 100; s.prestiges = 5;
    s.generators = { feeder: 20, sorter: 10, refinery: 5, laboratory: 2 };
    s.trees.cores = ["deep_offline"]; s.dutyMode = "experimental";
    s.layers.liveTable.unlockedEver = true;
    s.layers.liveTable.burn = 90; s.layers.liveTable.satiety = 90;
    s.lastSavedAt = 0; s.coins = 0; s.parts = 0; s.researchData = 0;
    return s;
  };
  const run = (chunks) => {
    const s = base(); let t = 0, samples = 0, calibrations = 0, anomalies = 0;
    for (const h of chunks) {
      t += h * 3600 * 1000;
      const r = C.applyOffline(s, t);
      samples += r.histogramSamples;
      if (r.calibrationTarget > 0) calibrations++;
      if (r.anomaly) anomalies++;
    }
    return { coins: s.coins, parts: s.parts, data: s.researchData, samples, calibrations, anomalies,
      burn: Math.round(s.layers.liveTable.burn * 100), satiety: Math.round(s.layers.liveTable.satiety * 100) };
  };
  const one = run([6]), split30 = run(Array(12).fill(0.5)), split1 = run(Array(6).fill(1));
  assert.deepEqual(split30, one, `12x30min ${JSON.stringify(split30)} vs 1x6h ${JSON.stringify(one)}`);
  assert.deepEqual(split1, one, `6x1h ${JSON.stringify(split1)} vs 1x6h ${JSON.stringify(one)}`);
  assert.equal(one.calibrations, 1, "kalibracja raz na okres, nie per rozliczenie");
});

test("P13 refuse preview: canSell/canBuy/canHedge zgodne z blokada (patch Puszka)", () => {
  const s = C.defaultState(0);
  s.prestiges = 20; s.parts = 20; s.coins = 10000;
  assert.equal(C.applyMarketChoice(s, "refuse").ok, true);
  const pv = C.previewMarket(s);
  assert.equal(pv.refused, true);
  assert.equal(pv.canSell, false); assert.equal(pv.canBuy, false); assert.equal(pv.canHedge, false);
  assert.equal(C.marketConfig(s).refusedEpoch, s.layers.market.epoch);
});

test("audyt od zera: import z prestiges-string nie daje balls=NaN", () => {
  for (const raw of [{ prestiges: "x" }, { prestiges: "x", balls: "y" }, { prestiges: {}, balls: [] }]) {
    const s = C.sanitizeState(raw, 1000);
    assert.ok(Number.isFinite(s.balls) && s.balls >= 0, `balls=${s.balls}`);
    const walk = (v) => { if (typeof v === "number") assert.ok(Number.isFinite(v)); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
    walk(s);
  }
});
