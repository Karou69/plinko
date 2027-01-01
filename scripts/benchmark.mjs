import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");

// Ładuj WASM z wygenerowanego pliku base64 (ten sam, który trafia do gry).
const nativeJs = fs.readFileSync(new URL("../src/native-wasm.js", import.meta.url), "utf8");
const b64 = nativeJs.match(/"([A-Za-z0-9+/=]+)"/)[1];
const bytes = Buffer.from(b64, "base64");
const { instance } = await WebAssembly.instantiate(bytes, {});
const ex = instance.exports;
const memory = ex.memory;

const BALLS = 200;
const STEPS = 120 * 20;
const s = C.defaultState(0);
const board = C.createBoard(s);

function setupBalls() {
  return Array.from({ length: BALLS }, (_, i) => ({
    x: 60 + (i % 20) * 16, y: 54 + Math.floor(i / 20) * 4,
    vx: (i % 7 - 3) * 22, vy: 60, r: 9,
    material: "standard", power: 0.3, valueMult: 1, bonusCoins: 0,
    events: [], hitCooldowns: {}, age: 0, captured: 0, splitDone: false,
    heatAtDrop: 0, automated: false, settled: false, slotIndex: null
  }));
}

// JS fallback: pełny krok core (grawitacja + kołki + moduły).
{
  const balls = setupBalls();
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  const t0 = performance.now();
  let settled = 0;
  for (let step = 0; step < STEPS; step++) {
    for (const ball of balls) {
      C.stepBall(s, board, ball, 1 / 120, runtime);
      if (ball.settled) { settled++; ball.settled = false; ball.y = 54; ball.vy = 60; ball.age = 0; }
    }
  }
  const ms = performance.now() - t0;
  console.log(`JS core:   ${BALLS} kulek, ${STEPS} kroków, ${ms.toFixed(1)} ms łącznie, ${(ms / STEPS).toFixed(3)} ms/krok, rozliczeń ${settled}`);
}

// WASM C++20: grawitacja + ściany + kołki (gorąca ścieżka).
{
  const view = new DataView(memory.buffer);
  const pegPtr = ex.plinko_pegs_ptr();
  const pegStride = ex.plinko_peg_stride();
  board.pegs.forEach((peg, i) => {
    const off = pegPtr + i * pegStride;
    view.setFloat32(off, peg.x, true);
    view.setFloat32(off + 4, peg.y, true);
    view.setFloat32(off + 8, peg.r, true);
  });
  const ballPtr = ex.plinko_balls_ptr();
  const ballStride = ex.plinko_ball_stride();
  const balls = setupBalls();
  balls.forEach((ball, i) => {
    const off = ballPtr + i * ballStride;
    view.setFloat32(off, ball.x, true);
    view.setFloat32(off + 4, ball.y, true);
    view.setFloat32(off + 8, ball.vx, true);
    view.setFloat32(off + 12, ball.vy, true);
    view.setFloat32(off + 16, ball.r, true);
    view.setFloat32(off + 20, 0.72, true);
    view.setFloat32(off + 24, 1, true);
    view.setInt32(off + 28, 1, true);
    view.setInt32(off + 32, 0, true);
  });
  ex.plinko_set_counts(BALLS, board.pegs.length);
  const t0 = performance.now();
  let hits = 0;
  for (let step = 0; step < STEPS; step++) {
    hits += ex.plinko_step(1 / 120, 620, 0, 420);
    for (let i = 0; i < BALLS; i++) {
      const off = ballPtr + i * ballStride;
      if (view.getFloat32(off + 4, true) > 612) {
        view.setFloat32(off + 4, 54, true);
        view.setFloat32(off + 12, 60, true);
      }
    }
  }
  const ms = performance.now() - t0;
  console.log(`WASM C++:  ${BALLS} kulek, ${STEPS} kroków, ${ms.toFixed(1)} ms łącznie, ${(ms / STEPS).toFixed(3)} ms/krok, trafień kołków ${hits}`);
}
