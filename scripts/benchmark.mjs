import fs from "node:fs";
import assert from "node:assert/strict";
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
const DT = 1 / 120;

function makeState(activeMutation = null, fieldLaw = null, fieldZone = "center") {
  const state = C.defaultState(0);
  state.activeMutation = activeMutation;
  state.placedModules = {};
  state.contractsDone = 2;
  if (fieldLaw) {
    state.layers.fields.law = fieldLaw;
    state.layers.fields.zone = fieldZone;
  }
  return state;
}
const FIELD_TYPE = { sticky: 1, mirror: 2, well: 3 };
function syncWasmField(state) {
  const cfg = C.fieldConfig(state);
  if (!cfg) { ex.plinko_set_field(0, 0, 0, 0, 0, 1, 0); return; }
  ex.plinko_set_field(FIELD_TYPE[cfg.law.id], cfg.zone.x0, cfg.zone.x1,
    cfg.zone.y0, cfg.zone.y1, cfg.direction, state.heat || 0);
}

function setupBalls() {
  return Array.from({ length: BALLS }, (_, i) => ({
    x: 60 + (i % 20) * 16, y: 54 + Math.floor(i / 20) * 4,
    vx: (i % 7 - 3) * 22, vy: 60, r: 9,
    material: "standard", power: 0.3, valueMult: 1, bonusCoins: 0,
    events: [], hitCooldowns: {}, age: 0, captured: 0, splitDone: false,
    heatAtDrop: 0, automated: false, settled: false, slotIndex: null,
    fieldInside: false, fieldCrossings: 0, fieldCharge: 0, fieldTime: 0, fieldCooldown: 0
  }));
}

function writePegs(board) {
  const view = new DataView(memory.buffer);
  const pegPtr = ex.plinko_pegs_ptr();
  const pegStride = ex.plinko_peg_stride();
  board.pegs.forEach((peg, i) => {
    const off = pegPtr + i * pegStride;
    view.setFloat32(off, peg.x, true);
    view.setFloat32(off + 4, peg.y, true);
    view.setFloat32(off + 8, peg.r, true);
  });
}

function writeBalls(state, balls) {
  const view = new DataView(memory.buffer);
  const ballPtr = ex.plinko_balls_ptr();
  const ballStride = ex.plinko_ball_stride();
  const galaxy = C.GALAXIES[state.galaxy] || C.GALAXIES.none;
  balls.forEach((ball, i) => {
    const off = ballPtr + i * ballStride;
    const material = C.MATERIALS[ball.material];
    view.setFloat32(off, ball.x, true);
    view.setFloat32(off + 4, ball.y, true);
    view.setFloat32(off + 8, ball.vx, true);
    view.setFloat32(off + 12, ball.vy, true);
    view.setFloat32(off + 16, ball.r, true);
    view.setFloat32(off + 20, C.pegRestitution(state, ball.material, galaxy), true);
    view.setFloat32(off + 24, material.gravity * galaxy.gravity, true);
    view.setInt32(off + 28, 1, true);
    view.setInt32(off + 32, 0, true);
    view.setInt32(off + 36, ball.fieldInside ? 1 : 0, true);
    view.setInt32(off + 40, 0, true);
    view.setFloat32(off + 44, ball.fieldTime || 0, true);
    view.setFloat32(off + 48, ball.fieldCooldown || 0, true);
  });
  ex.plinko_set_counts(balls.length, C.createBoard(state).pegs.length);
  return { view, ballPtr, ballStride };
}

function readWasmBalls(layout, count) {
  const { view, ballPtr, ballStride } = layout;
  return Array.from({ length: count }, (_, i) => {
    const off = ballPtr + i * ballStride;
    return {
      x: view.getFloat32(off, true), y: view.getFloat32(off + 4, true),
      vx: view.getFloat32(off + 8, true), vy: view.getFloat32(off + 12, true)
    };
  });
}

// Zgodność porównywalnego hot path: identyczne stany początkowe, brak modułów,
// standardowy materiał, ta sama grawitacja, ściany, kołki i restytucja.
function checkParity(activeMutation = null, fieldLaw = null, fieldZone = "center") {
  const state = makeState(activeMutation, fieldLaw, fieldZone);
  const board = C.createBoard(state);
  const initial = setupBalls();
  const jsBalls = initial.map((ball) => ({ ...ball, events: [], hitCooldowns: {} }));
  writePegs(board);
  const layout = writeBalls(state, initial);
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  syncWasmField(state);
  let jsHits = 0;
  let wasmHits = 0;
  let jsFieldHits = 0;
  const steps = 100;
  for (let step = 0; step < steps; step++) {
    for (const ball of jsBalls) {
      const events = C.stepBall(state, board, ball, DT, runtime);
      jsHits += events.filter((event) => event === "peg").length;
      jsFieldHits += events.filter((event) => event === "field_boundary").length;
    }
    wasmHits += ex.plinko_step(DT, 620, 0, C.BOARD.width);
    // JS zatrzymuje kulkę po rozliczeniu w slocie; WASM zamrażamy w tym samym
    // miejscu, inaczej porównanie mierzyłoby dalszy spadek poza planszą.
    const view = new DataView(memory.buffer);
    const ballPtr = ex.plinko_balls_ptr();
    const ballStride = ex.plinko_ball_stride();
    for (let i = 0; i < BALLS; i++) {
      const off = ballPtr + i * ballStride;
      if (view.getFloat32(off + 4, true) >= C.BOARD.settleY) {
        view.setInt32(off + 28, 0, true);
      }
    }
  }
  const wasmBalls = readWasmBalls(layout, BALLS);
  let wasmFieldHits = 0;
  {
    const view = new DataView(memory.buffer);
    // field_hits jest zerowane co krok; sumę przekroczeń odtwarzamy z JS
    // przez porównanie pozycji, a tu sprawdzamy tylko skończoność czasu pola.
    for (let i = 0; i < BALLS; i++) {
      const off = ex.plinko_balls_ptr() + i * ex.plinko_ball_stride();
      assert.ok(Number.isFinite(view.getFloat32(off + 44, true)));
    }
  }
  let maxPositionError = 0;
  let maxVelocityError = 0;
  for (let i = 0; i < BALLS; i++) {
    maxPositionError = Math.max(maxPositionError,
      Math.abs(jsBalls[i].x - wasmBalls[i].x), Math.abs(jsBalls[i].y - wasmBalls[i].y));
    maxVelocityError = Math.max(maxVelocityError,
      Math.abs(jsBalls[i].vx - wasmBalls[i].vx), Math.abs(jsBalls[i].vy - wasmBalls[i].vy));
    for (const value of [wasmBalls[i].x, wasmBalls[i].y, wasmBalls[i].vx, wasmBalls[i].vy]) {
      assert.ok(Number.isFinite(value), `WASM zwrócił nie-skończoną wartość dla kulki ${i}`);
    }
  }
  assert.ok(maxPositionError < 0.05,
    `JS/WASM pozycje rozjechały się: ${maxPositionError} px`);
  assert.ok(maxVelocityError < 0.5,
    `JS/WASM prędkości rozjechały się: ${maxVelocityError} px/s`);
  assert.ok(Math.abs(jsHits - wasmHits) <= Math.max(2, jsHits * 0.01),
    `JS/WASM trafienia kołków: JS ${jsHits}, WASM ${wasmHits}`);
  console.log(
    `Zgodność hot path${activeMutation ? " (" + activeMutation + ")" : ""}${fieldLaw ? " (pole " + fieldLaw + "/" + fieldZone + ", granice JS " + jsFieldHits + ")" : ""}: ` +
    `${steps} kroków, trafienia JS ${jsHits} / WASM ${wasmHits}, ` +
    `max błąd pozycji ${maxPositionError.toFixed(5)} px, prędkości ${maxVelocityError.toFixed(5)} px/s`
  );
}

checkParity();
checkParity("slick_pegs");
checkParity(null, "sticky", "center");
checkParity(null, "mirror", "left");
checkParity(null, "well", "right");

// Pomiar porównywalnego hot path JS: grawitacja, ściany i kołki, bez modułów.
{
  const state = makeState();
  const board = C.createBoard(state);
  const balls = setupBalls();
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  const t0 = performance.now();
  let settled = 0;
  for (let step = 0; step < STEPS; step++) {
    for (const ball of balls) {
      C.stepBall(state, board, ball, DT, runtime);
      if (ball.settled) {
        settled++;
        ball.settled = false; ball.slotIndex = null; ball.y = 54; ball.vy = 60; ball.age = 0;
      }
    }
  }
  const ms = performance.now() - t0;
  console.log(`JS hot path: ${BALLS} kulek, ${STEPS} kroków, ${ms.toFixed(1)} ms łącznie, ${(ms / STEPS).toFixed(3)} ms/krok, rozliczeń ${settled}`);
}

// Pomiar WASM hot path na tym samym zakresie pracy.
{
  const state = makeState();
  const board = C.createBoard(state);
  syncWasmField(state);
  writePegs(board);
  const layout = writeBalls(state, setupBalls());
  const { view, ballPtr, ballStride } = layout;
  const t0 = performance.now();
  let hits = 0;
  let settled = 0;
  for (let step = 0; step < STEPS; step++) {
    hits += ex.plinko_step(DT, 620, 0, C.BOARD.width);
    for (let i = 0; i < BALLS; i++) {
      const off = ballPtr + i * ballStride;
      if (view.getFloat32(off + 4, true) >= C.BOARD.settleY) {
        settled++;
        view.setFloat32(off + 4, 54, true);
        view.setFloat32(off + 12, 60, true);
      }
    }
  }
  const ms = performance.now() - t0;
  console.log(`WASM hot path: ${BALLS} kulek, ${STEPS} kroków, ${ms.toFixed(1)} ms łącznie, ${(ms / STEPS).toFixed(3)} ms/krok, trafień kołków ${hits}, rozliczeń ${settled}`);
}

// Osobny, nieporównywalny pomiar pełnego kroku JS z modułami i mechaniką gry.
{
  const state = C.defaultState(0);
  const board = C.createBoard(state);
  const balls = setupBalls();
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  const t0 = performance.now();
  let settled = 0;
  for (let step = 0; step < STEPS; step++) {
    for (const ball of balls) {
      C.stepBall(state, board, ball, DT, runtime);
      if (ball.settled) {
        settled++;
        ball.settled = false; ball.slotIndex = null; ball.y = 54; ball.vy = 60; ball.age = 0;
      }
    }
  }
  const ms = performance.now() - t0;
  console.log(`JS pełna logika (nieporównywalna z WASM hot path): ${BALLS} kulek, ${STEPS} kroków, ${ms.toFixed(1)} ms łącznie, ${(ms / STEPS).toFixed(3)} ms/krok, rozliczeń ${settled}`);
}
