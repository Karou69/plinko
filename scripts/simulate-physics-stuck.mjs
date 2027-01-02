// Stress fizyki: kulki nie mogą przyklejać się / zamierać na kołkach i modułach.
// Kryterium: każda kulka rozlicza się < 8 s i nigdy nie stoi (prędkość < 15 px/s
// poza kieszenią) dłużej niż 0,75 s. Siatka: etapy, mutacje, materiały, galaktyki,
// układy modułów (każdy typ na wszystkich gniazdach + mieszane), pozycje i moce zrzutu.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const DT = 1 / 120, MAX_T = 20, LOW = 15, LOW_MAX = 0.75, SETTLE_MAX = 8;
let total = 0, bad = 0; const worst = [];
function run(state, board, ball, label) {
  const runtime = { bubbles: {}, rng: C.mulberry32(12345) };
  let lowRun = 0, lowMax = 0, lowAt = null;
  while (!ball.settled && ball.age < MAX_T) {
    C.stepBall(state, board, ball, DT, runtime);
    const sp = Math.hypot(ball.vx, ball.vy);
    if (ball.age > 0.4 && ball.captured <= 0 && sp < LOW && ball.y < C.BOARD.settleY - 4) {
      lowRun += DT; if (lowRun > lowMax) { lowMax = lowRun; lowAt = [Math.round(ball.x), Math.round(ball.y)]; }
    } else lowRun = 0;
  }
  total++;
  const fail = !ball.settled || ball.age > SETTLE_MAX || lowMax > LOW_MAX;
  if (fail) { bad++; worst.push({ label, age: +ball.age.toFixed(2), lowMax: +lowMax.toFixed(2), lowAt, settled: ball.settled, x: Math.round(ball.x), y: Math.round(ball.y) }); }
  return { age: ball.age, lowMax };
}
function mkState({ stage = 5, mutation = null, galaxy = "none", layout = null }) {
  const s = C.defaultState(0);
  s.stage = stage; s.highestStage = Math.max(stage, 5); s.activeMutation = mutation; s.galaxy = galaxy; s.heat = 0;
  s.placedModules = {};
  if (layout) for (const sock of C.SOCKETS) {
    const type = typeof layout === "function" ? layout(sock) : layout;
    if (type) s.placedModules[sock.id] = { type, hp: 99999 };
  }
  return s;
}
const MIXED = ["bumper", "bubble", "cooler", "gate", "rotor", "pocket", "portal", "magnet", "splitter"];
const layouts = { empty: null, mixed: (s) => MIXED[C.SOCKETS.indexOf(s) % MIXED.length],
  screenshot: (s) => ({ s1: "bumper", s4: "bubble", s9: "cooler" }[s.id] || null) };
for (const t of MIXED) layouts["all-" + t] = t;

// 1) Moduły × materiały × mutacje (etap 5), siatka pozycji i mocy.
for (const [lname, layout] of Object.entries(layouts))
  for (const material of Object.keys(C.MATERIALS))
    for (const mutation of [null, ...Object.keys(C.MUTATIONS)]) {
      const s = mkState({ mutation, layout }); const board = C.createBoard(s);
      for (let x = 48; x <= 372; x += 36) for (const power of [0, 0.5, 1]) {
        const ball = C.createBall(s, { x, material, power, countsForContract: false, rng: C.mulberry32(x * 7 + power * 100) });
        run(s, board, ball, `${lname}/${material}/${mutation}/x${x}/p${power}`);
      }
    }
// 2) Etapy × galaktyki (pusta i mieszana plansza).
for (const stage of [1, 2, 3, 4, 5, 8, 12])
  for (const galaxy of Object.keys(C.GALAXIES))
    for (const lname of ["empty", "mixed", "screenshot"]) {
      const s = mkState({ stage, galaxy, layout: layouts[lname] }); const board = C.createBoard(s);
      for (let x = 40; x <= 380; x += 28) for (const power of [0, 1]) {
        const ball = C.createBall(s, { x, material: "standard", power, countsForContract: false, rng: C.mulberry32(stage * 1000 + x) });
        run(s, board, ball, `stage${stage}/${galaxy}/${lname}/x${x}/p${power}`);
      }
    }
// 3) Sondy bezpośrednie: spoczynek na wierzchu kołka/modułu, środek magnesu/chłodnicy.
{
  const s = mkState({ layout: layouts.mixed }); const board = C.createBoard(s);
  for (const peg of board.pegs) {
    const ball = C.createBall(s, { x: peg.x, countsForContract: false, rng: () => 0.5 });
    ball.x = peg.x; ball.y = peg.y - peg.r - ball.r; ball.vx = 0; ball.vy = 0;
    run(s, board, ball, `rest-peg@${peg.x},${peg.y}`);
  }
  for (const mod of board.modules) for (const [dx, dy, tag] of [[0, -1, "top"], [0, 0, "center"], [0.3, -0.95, "shoulder"]]) {
    const ball = C.createBall(s, { x: mod.x, countsForContract: false, rng: () => 0.5 });
    ball.x = mod.x + dx * (mod.r + ball.r); ball.y = mod.y + dy * (mod.r + ball.r); ball.vx = 0; ball.vy = 0;
    run(s, board, ball, `rest-${mod.type}-${tag}@${mod.socketId}`);
  }
}
worst.sort((a, b) => b.lowMax - a.lowMax || b.age - a.age);
const byCat = {}; for (const w of worst) { const k = w.label.split("/")[0]; byCat[k] = (byCat[k] || 0) + 1; }
console.log(`physics-stuck: ${total} kulek, FAIL ${bad}`, JSON.stringify(byCat));
for (const w of worst.slice(0, 25)) console.log(" ", JSON.stringify(w));
if (bad) process.exit(1);
console.log("PASS: brak przyklejeń/zamrożeń");
