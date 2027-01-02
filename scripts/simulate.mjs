import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");

function physicsSample() {
  const rows = [];
  for (const material of ["standard", "heavy", "light", "copper"]) {
    for (const aimX of [80, 140, 210, 280, 340]) {
      const s = C.defaultState(0);
      s.contractSeed = 1234;
      s.heat = 30;
      const board = C.createBoard(s);
      const rng = C.mulberry32(99);
      const runtime = { bubbles: {}, rng };
      let total = 0, center = 0, edge = 0;
      const n = 240;
      for (let i = 0; i < n; i++) {
        s.heat = 30;
        const ball = C.createBall(s, { x: aimX, material, power: 0.35, rng });
        let steps = 0;
        while (!ball.settled && steps++ < 3000) C.stepBall(s, board, ball, 1 / 120, runtime);
        total += C.payoutForBall(s, ball);
        if (ball.slotIndex === 3) center++;
        if (ball.slotIndex === 0 || ball.slotIndex === 6) edge++;
      }
      rows.push({ material, aimX, avg: total / n, center: center / n, edge: edge / n });
    }
  }
  return rows;
}

function simulateBot(seed, maxMinutes) {
  const s = C.defaultState(0);
  s.contractSeed = seed;
  C.refreshOffers(s);
  const rng = C.mulberry32(seed * 31 + 7);
  const runtime = { bubbles: {}, rng };
  let seconds = 0;
  let board = C.createBoard(s);
  const milestones = {};
  const mark = (name) => { if (!(name in milestones)) milestones[name] = Math.round(seconds / 60 * 10) / 10; };

  function spend() {
    // Bot: najpierw tani generator, potem badania, build, moduły i naprawy.
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 30) {
      changed = false;
      for (const g of Object.values(C.GENERATORS)) {
        if (s.highestStage >= g.unlockStage && s.coins > C.generatorCost(s, g.id) * 1.6) {
          if (C.buyGenerator(s, g.id).ok) { changed = true; mark("pierwszy generator"); }
        }
      }
      for (const node of C.TREES.research.nodes) {
        if (!C.hasNode(s, "research", node.id) && s.coins > node.cost * 1.8) {
          if (C.buyTreeNode(s, "research", node.id).ok) changed = true;
        }
      }
      for (const pair of C.UPGRADE_PAIRS) {
        if (!s.upgrades[pair.id]) {
          const option = pair.options[0];
          if (s.coins > option.cost * 1.7 && C.chooseUpgrade(s, pair.id, option.id).ok) {
            changed = true; mark("pierwszy wybór buildu");
          }
        }
      }
      for (const m of Object.values(C.MODULES)) {
        if (s.highestStage >= m.unlockStage && s.parts >= C.moduleCostParts(s, m.id) + 2) {
          if (C.buyModule(s, m.id).ok) changed = true;
        }
      }
      for (const socket of C.SOCKETS) {
        if (!s.placedModules[socket.id]) {
          const type = Object.keys(C.MODULES).find((t) => C.availableModuleCount(s, t) > 0);
          if (type && C.placeModule(s, socket.id, type).ok) { changed = true; board = C.createBoard(s); }
        }
      }
      for (const socket of C.SOCKETS) {
        const placed = s.placedModules[socket.id];
        if (placed && placed.hp < C.moduleMaxHp(s, placed.type) * 0.35 && s.coins > 60) {
          if (C.repairModule(s, socket.id).ok) changed = true;
        }
      }
      if (s.parts >= 5 && (s.materials.light || 0) < 6) {
        if (C.craftMaterial(s, "light").ok) changed = true;
      }
      if (s.parts >= 5 && (s.materials.heavy || 0) < 6) {
        if (C.craftMaterial(s, "heavy").ok) changed = true;
      }
    }
  }

  function pickContract() {
    const offers = [...s.offers].sort((a, b) => {
      const score = (c) => (c.boss ? -100 : 0) + (c.type === "earn" ? 0 : c.type === "material" ? 2 : c.type === "precision" ? 4 : c.type === "heat" ? 6 : 8) + c.stake / 20;
      return score(a) - score(b);
    });
    const offer = offers.find((o) => s.coins >= o.stake);
    if (offer) C.startContract(s, offer.id);
  }

  let drops = 0;
  const contractStats = {};
  while (seconds < maxMinutes * 60 && drops < 6000) {
    spend();
    if (!s.activeContract) pickContract();
    if (s.balls <= 0) {
      const wait = Math.max(1, C.regenSeconds(s) - s.regenTimer);
      seconds += wait;
      C.tick(s, wait);
      continue;
    }
    if (s.heat > 82) {
      const wait = 14;
      seconds += wait;
      C.tick(s, wait);
      continue;
    }
    const contract = s.activeContract;
    let material = "standard";
    if (contract && contract.type === "material" && (s.materials[contract.material] || 0) > 0) material = contract.material;
    else if ((s.materials.light || 0) > 2 && rng() < 0.22) material = "light";
    const power = contract && contract.type === "heat" ? 0.75 : 0.32;
    const drop = C.consumeDrop(s, material, power, false);
    if (!drop.ok) {
      seconds += 5; C.tick(s, 5); continue;
    }
    drops++;
    const ball = C.createBall(s, { x: 86 + rng() * 55, material, power, rng });
    ball.overheated = drop.overheated; ball.reserved = !!drop.reserved;
    if (drop.overheated) C.triggerOverheat(s);
    let steps = 0;
    while (!ball.settled && steps++ < 3000) C.stepBall(s, board, ball, 1 / 120, runtime);
    const flight = Math.max(2.4, steps / 120);
    seconds += flight;
    C.tick(s, flight);
    const coins = C.payoutForBall(s, ball);
    const result = C.settleBall(s, {
      coins, slotIndex: ball.slotIndex, events: ball.events, material,
      heatAtSettle: s.heat, overheated: !!ball.overheated,
      contractId: ball.contractId, countsForContract: ball.countsForContract !== false, reserved: !!ball.reserved
    });
    if (s.contractsDone >= 1) mark("pierwszy kontrakt");
    if (Object.keys(s.placedModules).length >= 4) mark("czwarty moduł na stole");
    if (s.stage >= 2) mark("etap 2");
    if (s.stage >= 3) mark("etap 3");
    if (s.stage >= 4) mark("etap 4 / prestiż dostępny");
    if (result.contractResult) {
      const key = result.contractResult.contract.type + (result.contractResult.contract.boss ? ":boss" : "");
      contractStats[key] = contractStats[key] || { done: 0, failed: 0 };
      contractStats[key][result.contractResult.success ? "done" : "failed"]++;
    }
    if (result.contractResult && result.contractResult.stageAdvanced) board = C.createBoard(s);
    if (C.prestigeGain(s) > 0) { mark("prestiż dostępny"); break; }
  }
  return {
    seed, minutes: Math.round(seconds / 60 * 10) / 10, drops,
    stage: s.stage, coins: s.coins, parts: s.parts,
    contractsDone: s.contractsDone, contractsFailed: s.contractsFailed,
    bossesDone: s.bossesDone, overheats: s.overheats,
    generators: s.generators, idle: C.idleRates(s),
    prestigeGain: C.prestigeGain(s), contractStats, milestones
  };
}

const physics = physicsSample();
console.log("=== Fizyka: średnia wypłata / środek / krawędź (ciepło 30%) ===");
for (const row of physics) {
  console.log(`${row.material.padEnd(9)} cel ${String(row.aimX).padStart(3)}  avg ${row.avg.toFixed(2)}  środek ${Math.round(row.center * 100)}%  krawędź ${Math.round(row.edge * 100)}%`);
}
const bestStandard = physics.filter((r) => r.material === "standard").sort((a, b) => b.avg - a.avg)[0];
console.log(`Najlepszy cel standardowy: ${bestStandard.aimX}, avg ${bestStandard.avg.toFixed(2)} monet/kulkę`);

console.log("\n=== Bot aktywnego gracza (kontrakty + idle + zakupy) ===");
for (const seed of [11, 42, 777]) {
  const r = simulateBot(seed, 300);
  console.log(JSON.stringify(r, null, 2));
}
