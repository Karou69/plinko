// Prawdziwe screenshoty Plinko przez headless Chrome CDP (bez zaleznosci).
// Uzycie: node scripts/screenshots-real.mjs [outDir]  (domyslnie /tmp/plinko-ss)
// Macierz 32: 8 momentow x 360x640/412x915 x font 100/130%. Asercje na DOM:
// jeden nav, AMOLED, brak undefined/NaN, plansza aspect, cele >=48, banner
// "wiecej" widoczny, late/offline rozne od fresh (hash). Exit 1 przy FAIL.
import { spawn, execSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../src/core.js");
const outDir = process.argv[2] || "/tmp/plinko-ss";
mkdirSync(outDir, { recursive: true });
const chrome = process.env.CHROME || "/opt/hatch/bin/hatch-chromium-sandbox";
mkdirSync("/tmp/plinko-ss-profile-" + process.pid, { recursive: true });
const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
  "--remote-debugging-pipe", "--user-data-dir=/tmp/plinko-ss-profile-" + process.pid, "about:blank"],
  { stdio: ["ignore", "pipe", "pipe", "pipe", "pipe"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seq = 0, sessionId = null; const pending = new Map(); let buf = "";
proc.stdio[4].on("data", (d) => { buf += d.toString();
  let i; while ((i = buf.indexOf("\0")) >= 0) { const msg = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!msg) continue; const j = JSON.parse(msg);
    if (j.id && pending.has(j.id)) { pending.get(j.id)(j); pending.delete(j.id); } } });
const sendRaw = (method, params = {}, sess) => new Promise((res) => {
  const id = ++seq; pending.set(id, res);
  proc.stdio[3].write(JSON.stringify({ id, method, params, ...(sess ? { sessionId: sess } : {}) }) + "\0");
});
const send = (method, params = {}) => sendRaw(method, params, sessionId);
async function connect() {
  const t = await sendRaw("Target.getTargets");
  const page = t.result.targetInfos.find((x) => x.type === "page");
  const a = await sendRaw("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  sessionId = a.result.sessionId;
}
const evalJs = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result?.result?.value;
};
function lateState() {
  const s = C.defaultState(Date.now());
  s.coins = 123456; s.parts = 321; s.contractsDone = 60; s.prestiges = 8;
  s.sparks = 6000; s.stage = 6; s.highestStage = 9; s.drops = 4000;
  s.layers.universes.changes = 1; s.layers.orbits.completed = 1;
  s.generators = { auto_dropper: 3 };
  s.seenUnlocks = C.layerUnlocks(s).map((l) => l.id);
  return C.sanitizeState(s, Date.now());
}
const moments = [
  { id: "fresh", seed: null },
  { id: "late", seed: () => lateState() },
  { id: "offline", seed: () => { const s = lateState(); s.lastSavedAt = Date.now() - 6 * 3600 * 1000; return s; } },
  { id: "panel", seed: () => lateState(), action: `document.querySelector('[data-tab="contracts"]')?.click()` },
  { id: "table", seed: () => lateState(), action: `document.querySelector('[data-tab="table"]')?.click()` },
  { id: "prestige", seed: () => lateState(), action: `document.querySelector('[data-tab="prestige"]')?.click()` },
  { id: "trees", seed: () => lateState(), action: `document.querySelector('[data-tab="trees"]')?.click()` },
  { id: "banner", seed: () => lateState(), action: `document.getElementById('contractBanner')?.click()` },
];
const fonts = [100, 130];
const sizes = [[360, 640], [412, 915]];
const manifest = []; let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
try {
  await connect();
  await send("Page.enable"); await send("Runtime.enable");
  const html = readFileSync(process.cwd() + "/app/src/main/assets/index.html", "utf8");
  const asset = "data:text/html;base64," + Buffer.from(html).toString("base64");
  for (const [w, h] of sizes) for (const font of fonts) for (const m of moments) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    const seedText = m.seed ? JSON.stringify(m.seed()) : null;
    const shim = `(() => { const store = {}; ${seedText ? `store[${JSON.stringify(C.SAVE_KEY)}] = ${JSON.stringify(seedText)};` : ""}
      Object.defineProperty(window, "localStorage", { value: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; } } }); })();`;
    const added = await send("Page.addScriptToEvaluateOnNewDocument", { source: shim });
    await send("Page.navigate", { url: asset });
    await sleep(1100);
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: added.result.identifier });
    if (font !== 100) await evalJs(`document.documentElement.style.fontSize = "${font / 100 * 16}px"`);
    if (m.action) { await evalJs(m.action); await sleep(500); }
    const meas = await evalJs(`(() => {
      const b = document.getElementById('board').getBoundingClientRect();
      const banner = document.getElementById('contractBanner');
      const inner = banner.querySelector('.banner-inner') || banner;
      const after = getComputedStyle(inner, '::after');
      const btns = [...document.querySelectorAll('button')].filter(e => {
        const r = e.getBoundingClientRect(); const st = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden'
          && r.bottom > 0 && r.top < innerHeight; });
      const small = btns.filter(e => e.getBoundingClientRect().height < 47.5)
        .map(e => (e.className || e.id) + ':' + Math.round(e.getBoundingClientRect().height));
      return { iw: innerWidth, ih: innerHeight, board: [Math.round(b.width), Math.round(b.height)],
        bannerH: Math.round(banner.getBoundingClientRect().height),
        collapsed: banner.classList.contains('ui-banner-collapsed'),
        afterContent: after.content, afterBottom: after.bottom,
        navs: document.querySelectorAll('nav.tabs').length,
        undef: /undefined|NaN|Infinity/.test(document.body.innerText),
        bg: getComputedStyle(document.body).backgroundColor,
        coins: document.body.innerText.slice(0, 200), small, overflowX: document.documentElement.scrollWidth - innerWidth };
    })()`);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    const buf = Buffer.from(shot.result.data, "base64");
    const file = `${m.id}-${w}x${h}-f${font}.png`;
    writeFileSync(`${outDir}/${file}`, buf);
    const hash = createHash("sha256").update(buf).digest("hex");
    manifest.push({ file, moment: m.id, w, h, font, hash, ...meas });
    check(`${file} nav=1 amoled brak-undefined`, meas.navs === 1 && meas.bg === "rgb(0, 0, 0)" && !meas.undef);
    check(`${file} plansza aspect`, Math.abs(meas.board[0] / meas.board[1] - 420 / 640) < 0.03, meas.board.join("x"));
    check(`${file} cele>=48`, meas.small.length === 0, meas.small.join(","));
    check(`${file} brak overflowX`, meas.overflowX <= 1, String(meas.overflowX));
    if (m.id !== "banner") check(`${file} banner<=15%vh`, meas.bannerH <= h * 0.15, meas.bannerH + "/" + h);
    check(`${file} plansza min`, meas.board[0] >= (["fresh","late","offline"].includes(m.id) ? 160 : 150), meas.board.join("x"));
    if (m.id !== "banner") check(`${file} banner wiecej widoczne`,
      meas.collapsed && /więcej/.test(meas.afterContent), meas.afterContent + " bottom=" + meas.afterBottom);
    if (m.id === "banner") check(`${file} banner rozwiniety`, !meas.collapsed);
  }
  check("macierz 32 PNG", manifest.length === 32, String(manifest.length));
  for (const [w, h] of sizes) for (const font of fonts) {
    const get = (id) => manifest.find((x) => x.moment === id && x.w === w && x.font === font).hash;
    check(`hash late!=fresh ${w}x${h} f${font}`, get("late") !== get("fresh"));
    check(`hash offline!=fresh ${w}x${h} f${font}`, get("offline") !== get("fresh"));
    check(`hash panel!=late ${w}x${h} f${font}`, get("panel") !== get("late"));
  }
  let commit = "unknown"; try { commit = execSync("git rev-parse HEAD").toString().trim(); } catch (_) {}
  writeFileSync(`${outDir}/manifest.json`, JSON.stringify({ commit, at: new Date().toISOString(), shots: manifest }, null, 1));
  console.log(`SCREENSHOTS REAL ${manifest.length} PNG -> ${outDir} commit=${commit.slice(0, 7)}`);
} finally { proc.kill("SIGKILL"); }
if (failed) { console.log(`SCREENSHOTS FAIL ${failed}`); process.exit(1); }
console.log("SCREENSHOTS REAL OK");
