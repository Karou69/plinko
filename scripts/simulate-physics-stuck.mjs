// Dokładny test fizyki anti-stuck: kulki nie mogą przyklejać się do
// kołków/modułów ani zamierać w pionowej pętli (screenshot Kamila etap 1).
// Siatka: etapy x materiały x moce x pozycje/kąty, moduły we wszystkich
// gniazdach, pola sticky/mirror/well, galaktyki i mutacje grawitacji.
// Bramka: każda kulka rozlicza się slotem (nie timeoutem 18 s) w <=12 s (lekka kulka legalnie lata dluzej),
// bez bezruchu >1,8 s poza kieszenią.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");

const DT = 1 / 120;
let cases = 0, failures = 0, escapes = 0, maxAge = 0, maxStill = 0;
const worst = [];

function run(label, setup, opts = {}) {
  cases++;
  const s = C.defaultState(0);
  if (setup) setup(s);
  const board = C.createBoard(s);
  const ball = C.createBall(s, {
    x: 210, material: "standard", power: 0, rng: () => 0.5, ...opts
  });
  for (const k of ["x", "y", "vx", "vy"]) if (opts[k] !== undefined) ball[k] = opts[k];
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  let still = 0, stillMax = 0, lastX = ball.x, lastY = ball.y, timeout = false;
  while (!ball.settled && ball.age < 20) {
    const ev = C.stepBall(s, board, ball, DT, runtime);
    if (ev.includes("timeout_slot")) timeout = true;
    if (ball.captured > 0) { still = 0; }
    else if (Math.hypot(ball.x - lastX, ball.y - lastY) < 0.02) {
      still += DT; stillMax = Math.max(stillMax, still);
    } else still = 0;
    lastX = ball.x; lastY = ball.y;
  }
  escapes += ball._stuckEscapes || 0;
  maxAge = Math.max(maxAge, ball.age);
  maxStill = Math.max(maxStill, stillMax);
  const ok = ball.settled && !timeout && ball.age <= 12 && stillMax <= 1.8 &&
    Number.isFinite(ball.x) && Number.isFinite(ball.y);
  if (!ok) {
    failures++;
    if (worst.length < 20) worst.push(
      `${label}: settled=${ball.settled} timeout=${timeout} age=${ball.age.toFixed(2)} ` +
      `still=${stillMax.toFixed(2)} x=${ball.x.toFixed(1)} y=${ball.y.toFixed(1)} ` +
      `vx=${ball.vx.toFixed(1)} vy=${ball.vy.toFixed(1)}`);
  }
  return ball;
}

// Etapy x materiały x moce x pozycje startowe (kąt z seeda), domyślny stół.
for (const stage of [1, 2, 3, 4, 5, 10]) {
  for (const material of Object.keys(C.MATERIALS)) {
    for (const power of [0, 0.35, 0.7, 1]) {
      for (let x = 36; x <= 384; x += 24) {
        run(`stage${stage} ${material} p${power} x${x}`,
          (s) => { s.stage = stage; s.highestStage = stage; },
          { material, power, x, rng: C.mulberry32(stage * 1000 + x) });
      }
    }
  }
}
// Dokładna symetria vx=0 nad każdym kołkiem pierwszego rzędu i środkiem.
for (const material of Object.keys(C.MATERIALS)) {
  for (const x of [48, 104, 160, 210, 216, 272, 328, 372]) {
    run(`symmetry stage1 ${material} x${x}`, null, { material, x, vx: 0, vy: 45 });
  }
}
// Prędkości i kąty wejścia: siatka vx/vy z góry planszy.
for (const vx of [-240, -120, -40, 0, 40, 120, 240]) {
  for (const vy of [0, 90, 240, 520]) {
    for (const x of [82, 168, 210, 252, 338]) {
      run(`angle vx${vx} vy${vy} x${x}`, null, { x, y: 70, vx, vy });
    }
  }
}
// Każdy moduł w każdym gnieździe, podejście pionowe i skośne.
for (const type of Object.keys(C.MODULES)) {
  for (const sock of C.SOCKETS) {
    for (const [vx, vy] of [[0, 60], [0, 320], [-90, 180], [90, 180]]) {
      run(`module ${type} ${sock.id} vx${vx} vy${vy}`,
        (s) => { s.placedModules = { [sock.id]: { type, hp: 99 } }; },
        { x: sock.x, y: Math.max(54, sock.y - 90), vx, vy });
    }
  }
}
// Pola sticky/mirror/well: strefy, kierunki, ciepło, materiały.
for (const law of Object.keys(C.FIELD_LAWS)) {
  for (const zone of Object.keys(C.FIELD_ZONES)) {
    for (const direction of [1, -1]) {
      for (const heat of [0, 80]) {
        for (const material of Object.keys(C.MATERIALS)) {
          const z = C.FIELD_ZONES[zone];
          run(`field ${law} ${zone} d${direction} h${heat} ${material}`,
            (s) => {
              s.heat = heat;
              s.layers.fields.enabled = true;
              s.layers.fields.law = law;
              s.layers.fields.zone = zone;
              s.layers.fields.direction = direction;
            },
            { material, x: (z.x0 + z.x1) / 2, power: 0.35, vx: 0, vy: 60 });
        }
      }
    }
  }
}
// Galaktyki i mutacje zmieniające grawitację/dryf.
for (const galaxy of Object.keys(C.GALAXIES)) {
  for (const x of [104, 210, 328]) {
    run(`galaxy ${galaxy} x${x}`, (s) => { s.galaxy = galaxy; s.stage = 5; },
      { x, vx: 0, vy: 45 });
  }
}
for (const mut of ["heavy_air_rich", "magnetic_drift", "gravity_well", "slick_pegs"]) {
  for (const x of [104, 210, 328]) {
    run(`mutation ${mut} x${x}`, (s) => { s.activeMutation = mut; },
      { x, vx: 0, vy: 45 });
  }
}

console.log(`physics-stuck: cases=${cases} failures=${failures} escapes=${escapes} ` +
  `maxAge=${maxAge.toFixed(2)}s maxStill=${maxStill.toFixed(2)}s`);
for (const w of worst) console.log("FAIL " + w);
process.exit(failures ? 1 : 0);
