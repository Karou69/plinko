// Tempo etap 1: ta sama kulka ścieżką symulacji JS i telefonu WASM.
// Mierzy czas do slotu, nie tylko brak przyklejenia: kulka może formalnie
// spaść, ale tak wolno, że na telefonie wygląda jak zamrożona.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");
globalThis.window = globalThis;
eval(fs.readFileSync(new URL("../src/native-wasm.js", import.meta.url), "utf8"));
const bytes = Buffer.from(globalThis.PlinkoNativeWasmBase64, "base64");
const { instance } = await WebAssembly.instantiate(bytes, {});
const ex = instance.exports, mem = ex.memory;

function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}
function summarize(label, ages) {
  const avg = ages.reduce((a, b) => a + b, 0) / ages.length;
  console.log(`${label}: n=${ages.length} avg=${avg.toFixed(2)}s median=${quantile(ages, 0.5).toFixed(2)}s p90=${quantile(ages, 0.9).toFixed(2)}s max=${Math.max(...ages).toFixed(2)}s`);
  return { avg, median: quantile(ages, 0.5), p90: quantile(ages, 0.9), max: Math.max(...ages) };
}

function freshBall(power, x, seed) {
  const state = C.defaultState(0);
  state.stage = 1; state.highestStage = 1;
  const board = C.createBoard(state);
  const ball = C.createBall(state, {
    x, material: "standard", power, rng: C.mulberry32(seed)
  });
  return { state, board, ball, runtime: { bubbles: {}, rng: C.mulberry32(seed + 999) } };
}

function runJs(power, x, seed, dt) {
  const { state, board, ball, runtime } = freshBall(power, x, seed);
  while (!ball.settled && ball.age < 20) C.stepBall(state, board, ball, dt, runtime);
  return ball.age;
}

function runWasm(power, x, seed) {
  const dt = C.PHYSICS.timeScale / 120;
  const { state, board, ball, runtime } = freshBall(power, x, seed);
  const pegPtr = ex.plinko_pegs_ptr(), pegStride = ex.plinko_peg_stride();
  const view = new DataView(mem.buffer);
  board.pegs.slice(0, ex.plinko_max_pegs()).forEach((peg, i) => {
    const off = pegPtr + i * pegStride;
    view.setFloat32(off, peg.x, true);
    view.setFloat32(off + 4, peg.y, true);
    view.setFloat32(off + 8, peg.r, true);
  });
  while (!ball.settled && ball.age < 20) {
    if (ball.captured <= 0) {
      const stride = ex.plinko_ball_stride() >> 2, base = ex.plinko_balls_ptr() >> 2;
      const f32 = new Float32Array(mem.buffer), i32 = new Int32Array(mem.buffer);
      ball._prevX = ball.x; ball._prevY = ball.y;
      f32[base] = ball.x; f32[base + 1] = ball.y;
      f32[base + 2] = ball.vx; f32[base + 3] = ball.vy;
      f32[base + 4] = ball.r;
      f32[base + 5] = C.pegRestitution(state, ball.material, C.GALAXIES.none);
      f32[base + 6] = C.MATERIALS.standard.gravity * (ball.gravityScale || 1);
      i32[base + 7] = 1; i32[base + 8] = 0;
      i32[base + 9] = ball.fieldInside ? 1 : 0; i32[base + 10] = 0;
      f32[base + 11] = ball.fieldTime || 0; f32[base + 12] = ball.fieldCooldown || 0;
      if (stride > 13) i32[base + 13] = ball._verticalContacts || 0;
      ex.plinko_set_counts(1, Math.min(board.pegs.length, ex.plinko_max_pegs()));
      ex.plinko_set_field(0, 0, 0, 0, 0, 1, 0);
      ex.plinko_step(dt, C.PHYSICS.gravity, 0, C.BOARD.width);
      ball.x = f32[base]; ball.y = f32[base + 1];
      ball.vx = f32[base + 2]; ball.vy = f32[base + 3];
      ball._pegHits = i32[base + 8]; ball._fieldHits = i32[base + 10];
      const nft = f32[base + 11];
      ball._fieldTimeDelta = Math.max(0, nft - (ball.fieldTime || 0));
      ball.fieldTime = nft; ball.fieldInside = i32[base + 9] !== 0;
      ball.fieldCooldown = f32[base + 12];
      if (stride > 13) ball._verticalContacts = i32[base + 13];
    }
    C.stepBall(state, board, ball, dt, runtime,
      ball.captured <= 0 ? {
        externalIntegrate: true, pegHits: ball._pegHits || 0,
        fieldHits: ball._fieldHits || 0, fieldTimeDelta: ball._fieldTimeDelta || 0
      } : undefined);
    ball._pegHits = 0; ball._fieldHits = 0; ball._fieldTimeDelta = 0;
  }
  return ball.age / C.PHYSICS.timeScale;
}

const results = {};
for (const power of [0, 0.35, 0.7, 1]) {
  const js60 = [], js120 = [], wasm120 = [];
  for (let x = 48; x <= 372; x += 24) {
    for (let seed = 1; seed <= 8; seed++) {
      js60.push(runJs(power, x, seed * 1000 + x, 1 / 60));
      js120.push(runJs(power, x, seed * 1000 + x, 1 / 120));
      wasm120.push(runWasm(power, x, seed * 1000 + x));
    }
  }
  results[power] = {
    js60: summarize(`stage1 power=${power} JS dt=1/60`, js60),
    js120: summarize(`stage1 power=${power} JS dt=1/120`, js120),
    wasm120: summarize(`stage1 power=${power} WASM realtime x${C.PHYSICS.timeScale}`, wasm120)
  };
}

// Akumulator pętli gry: przy rAF 120/60/30 Hz fizyka ma iść w czasie
// rzeczywistym. Limit kroków nie może zamieniać słabszej klatki w slow-mo
// wcześniej, niż dt jest przycięte do 0,1 s.
function accumulatorSpeed(frameMs, seconds = 10) {
  let accumulator = 0, physics = 0;
  const step = 1 / 120;
  for (let t = 0; t < seconds * 1000; t += frameMs) {
    const dt = Math.min(0.1, frameMs / 1000);
    accumulator += dt;
    let steps = 0;
    while (accumulator >= step && steps < 16) {
      physics += step; accumulator -= step; steps++;
    }
    if (steps >= 16) accumulator = 0;
  }
  return physics / seconds;
}
for (const hz of [120, 60, 30, 20, 10]) {
  console.log(`accumulator rAF=${hz}Hz physics/realtime=${accumulatorSpeed(1000 / hz).toFixed(3)}`);
}

let failures = 0;
for (const power of [0, 0.35, 0.7, 1]) {
  const r = results[power].wasm120;
  if (r.median > 3.2 || r.p90 > 4.8 || r.max > 8) failures++;
}
if (accumulatorSpeed(1000 / 30) < 0.99 || accumulatorSpeed(1000 / 20) < 0.99) failures++;
console.log(`physics-tempo: ${failures ? "FAIL" : "PASS"}`);
process.exit(failures ? 1 : 0);
