// Telefon: WASM externalIntegrate + JS stepBall, jak src/game.js nativeStep.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const C = require("../src/core.js");
globalThis.window = globalThis;
eval(fs.readFileSync(new URL("../src/native-wasm.js", import.meta.url), "utf8"));
const bytes = Buffer.from(globalThis.PlinkoNativeWasmBase64, "base64");
const { instance } = await WebAssembly.instantiate(bytes, {});
const ex = instance.exports, mem = ex.memory;
console.log("wasm bytes", bytes.length, "ballStride", ex.plinko_ball_stride(), "pegStride", ex.plinko_peg_stride());
const DT = C.PHYSICS.timeScale / 120;
let cases = 0, failures = 0, escapes = 0, maxAge = 0, maxStill = 0;
const worst = [];
function run(label, setup, opts = {}) {
  cases++;
  const s = C.defaultState(0); if (setup) setup(s);
  const board = C.createBoard(s);
  const ball = C.createBall(s, { x: 210, material: "standard", power: 0, rng: () => 0.5, ...opts });
  for (const k of ["x","y","vx","vy"]) if (opts[k] !== undefined) ball[k] = opts[k];
  // sync pegs
  const pegPtr = ex.plinko_pegs_ptr(), pstride = ex.plinko_peg_stride();
  const view = new DataView(mem.buffer);
  board.pegs.slice(0, ex.plinko_max_pegs()).forEach((peg, i) => {
    const off = pegPtr + i * pstride;
    view.setFloat32(off, peg.x, true); view.setFloat32(off + 4, peg.y, true); view.setFloat32(off + 8, peg.r, true);
  });
  const runtime = { bubbles: {}, rng: C.mulberry32(1) };
  let still = 0, stillMax = 0, lastX = ball.x, lastY = ball.y, timeout = false;
  while (!ball.settled && ball.age < 20) {
    // nativeStep(dt) 1 kulka
    if (!(ball.settled || ball.captured > 0)) {
      const stride = ex.plinko_ball_stride() >> 2, base = ex.plinko_balls_ptr() >> 2;
      const f32 = new Float32Array(mem.buffer), i32 = new Int32Array(mem.buffer);
      const galaxy = C.GALAXIES[s.galaxy] || C.GALAXIES.none;
      const mat = C.MATERIALS[ball.material];
      ball._prevX = ball.x; ball._prevY = ball.y;
      f32[base] = ball.x; f32[base+1] = ball.y; f32[base+2] = ball.vx; f32[base+3] = ball.vy;
      f32[base+4] = ball.r;
      f32[base+5] = C.pegRestitution(s, ball.material, galaxy);
      f32[base+6] = mat.gravity * galaxy.gravity * (ball.gravityScale || 1);
      i32[base+7] = 1; i32[base+8] = 0; i32[base+9] = ball.fieldInside ? 1 : 0; i32[base+10] = 0;
      f32[base+11] = ball.fieldTime || 0; f32[base+12] = ball.fieldCooldown || 0;
      if (stride > 13) i32[base+13] = ball._verticalContacts || 0;
      ex.plinko_set_counts(1, Math.min(board.pegs.length, ex.plinko_max_pegs()));
      const cfg = C.fieldConfig(s);
      const type = !cfg ? 0 : cfg.law.id === "sticky" ? 1 : cfg.law.id === "mirror" ? 2 : 3;
      ex.plinko_set_field(type, cfg ? cfg.zone.x0 : 0, cfg ? cfg.zone.x1 : 0, cfg ? cfg.zone.y0 : 0, cfg ? cfg.zone.y1 : 0, cfg ? cfg.direction : 1, s.heat || 0);
      ex.plinko_step(DT, C.PHYSICS.gravity, 0, C.BOARD.width);
      ball.x = f32[base]; ball.y = f32[base+1]; ball.vx = f32[base+2]; ball.vy = f32[base+3];
      ball._pegHits = i32[base+8]; ball._fieldHits = i32[base+10];
      const nft = f32[base+11];
      ball._fieldTimeDelta = Math.max(0, nft - (ball.fieldTime || 0));
      ball.fieldTime = nft; ball.fieldInside = i32[base+9] !== 0; ball.fieldCooldown = f32[base+12];
      if (stride > 13) ball._verticalContacts = i32[base+13];
    }
    const ev = C.stepBall(s, board, ball, DT, runtime,
      ball.captured <= 0 ? { externalIntegrate: true, pegHits: ball._pegHits || 0, fieldHits: ball._fieldHits || 0, fieldTimeDelta: ball._fieldTimeDelta || 0 } : undefined);
    ball._pegHits = 0; ball._fieldHits = 0; ball._fieldTimeDelta = 0;
    if (ev.includes("timeout_slot")) timeout = true;
    if (ball.captured > 0) still = 0;
    else if (Math.hypot(ball.x - lastX, ball.y - lastY) < 0.02) { still += DT; stillMax = Math.max(stillMax, still); }
    else still = 0;
    lastX = ball.x; lastY = ball.y;
  }
  escapes += ball._stuckEscapes || 0;
  maxAge = Math.max(maxAge, ball.age); maxStill = Math.max(maxStill, stillMax);
  const ok = ball.settled && !timeout && ball.age <= 12 * C.PHYSICS.timeScale && stillMax <= 1.8;
  if (!ok) { failures++; if (worst.length < 30) worst.push(`${label}: settled=${ball.settled} timeout=${timeout} age=${ball.age.toFixed(2)} still=${stillMax.toFixed(2)} x=${ball.x.toFixed(1)} y=${ball.y.toFixed(1)} vx=${ball.vx.toFixed(1)} vy=${ball.vy.toFixed(1)} cap=${ball.captured}`); }
}
for (const stage of [1,2,3,4,5,10]) for (const material of Object.keys(C.MATERIALS))
  for (const power of [0,0.35,0.7,1]) for (let x = 36; x <= 384; x += 24)
    run(`stage${stage} ${material} p${power} x${x}`, s => { s.stage = stage; s.highestStage = stage; }, { material, power, x, rng: C.mulberry32(stage*1000+x) });
for (const material of Object.keys(C.MATERIALS)) for (const x of [48,104,160,210,216,272,328,372])
  run(`symmetry ${material} x${x}`, null, { material, x, vx: 0, vy: 45 });
for (const type of Object.keys(C.MODULES)) for (const sock of C.SOCKETS)
  for (const [vx,vy] of [[0,60],[0,320],[-90,180],[90,180]])
    run(`module ${type} ${sock.id} vx${vx} vy${vy}`, s => { s.placedModules = { [sock.id]: { type, hp: 99 } }; }, { x: sock.x, y: Math.max(54, sock.y-90), vx, vy });
for (const law of Object.keys(C.FIELD_LAWS)) for (const zone of Object.keys(C.FIELD_ZONES))
  for (const direction of [1,-1]) for (const material of Object.keys(C.MATERIALS)) {
    const z = C.FIELD_ZONES[zone];
    run(`field ${law} ${zone} d${direction} ${material}`, s => { s.layers.fields.enabled = true; s.layers.fields.law = law; s.layers.fields.zone = zone; s.layers.fields.direction = direction; }, { material, x: (z.x0+z.x1)/2, power: 0.35, vx: 0, vy: 60 });
  }
console.log(`physics-phone: cases=${cases} failures=${failures} escapes=${escapes} maxAge=${maxAge.toFixed(2)} maxStill=${maxStill.toFixed(2)}`);
for (const w of worst) console.log("FAIL " + w);
process.exit(failures ? 1 : 0);
