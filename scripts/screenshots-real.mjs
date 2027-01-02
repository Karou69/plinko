// Prawdziwe screenshoty Plinko przez headless Chrome CDP (bez zaleznosci).
// Uzycie: node scripts/screenshots-real.mjs [outDir]  (domyslnie /tmp/plinko-ss)
// Macierz 40+4: 10 momentow (fresh/kontrakt/locked/late/offline/panele/banner)
// x 360x640/412x915 x font 100/130% + 4 insets (360, font100/130, fresh/kontrakt).
// Font130 uczciwie przez CSSOM: kazdy font-size/line-height px x1.3 (model
// Android textZoom: tekst rosnie, boxy px nie), do tego html rem 20.8px.
// Asercje na DOM:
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
function contractState() {
  const s = C.defaultState(Date.now());
  s.coins = 10000;
  const r = C.startContract(s, s.offers[0].id);
  if (!r.ok) throw new Error("startContract seed FAIL");
  return C.sanitizeState(s, Date.now());
}
const moments = [
  { id: "fresh", seed: null },
  { id: "kontrakt", seed: () => contractState() },
  { id: "locked", seed: null, action: `document.querySelector('[data-tab="table"]')?.click()` },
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
  const jobs = [];
  for (const [w, h] of sizes) for (const font of fonts) for (const m of moments) jobs.push({ w, h, font, m });
  for (const font of fonts) for (const id of ["fresh", "kontrakt"])
    jobs.push({ w: 360, h: 640, font, m: { ...moments.find((x) => x.id === id), id: id + "-insets", insets: true } });
  for (const { w, h, font, m } of jobs) {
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
    if (font !== 100) await evalJs(`(() => {
      document.documentElement.style.fontSize = "${font / 100 * 16}px";
      const scale = ${font / 100}; let css = "";
      const walk = (rules, media) => { for (const r of rules) {
        if (!r.selectorText && r.cssRules) { walk(r.cssRules, r.conditionText || media); continue; } // CSSStyleRule tez ma cssRules (nesting)
        if (!r.selectorText || !r.style) continue;
        let decl = "";
        for (const prop of ["font-size", "line-height"]) {
          const v = r.style.getPropertyValue(prop);
          const m = v && v.match(/^([\\d.]+)px$/);
          if (m) decl += prop + ":" + (parseFloat(m[1]) * scale) + "px!important;";
        }
        if (decl) css += (media ? "@media " + media + "{" : "") + r.selectorText + "{" + decl + "}" + (media ? "}" : "");
      } };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules, null); } catch (_) {} }
      const el = document.createElement("style"); el.id = "font130-cssom"; el.textContent = css;
      document.head.appendChild(el); return css.length; })()`);
    if (m.insets) await evalJs(`(() => { const el = document.createElement("style");
      el.textContent = "#app{padding-top:calc(4px + 28px)!important;padding-bottom:calc(4px + 20px)!important}";
      document.head.appendChild(el); })()`);
    await sleep(120);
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
        coins: document.body.innerText.slice(0, 200), small, overflowX: document.documentElement.scrollWidth - innerWidth,
        overflowEls: [...document.querySelectorAll('#app *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1;}).slice(0,6).map(e=>(e.className||e.tagName)+':'+Math.round(e.getBoundingClientRect().right)),
        lockedTabs: [...document.querySelectorAll('.tabs button.locked')].map(e => ({
          bg: getComputedStyle(e).backgroundColor, lock: /🔒/.test(e.textContent),
          w: Math.round(e.getBoundingClientRect().width) })),
        panelOpen: document.getElementById('panel').classList.contains('open'),
        panelText: document.getElementById('panel').innerText.slice(0, 300),
        bannerText: banner.textContent.replace(/\s+/g,' ').slice(0, 600),
        navBottom: Math.round(document.querySelector('nav.tabs').getBoundingClientRect().bottom),
        titleTop: Math.round(document.querySelector('.topbar').getBoundingClientRect().top),
        chrome: Object.fromEntries(['.topbar','.resources','.heat-card','#contractBanner','.controls','nav.tabs','.board-wrap'].map(sel=>[sel,Math.round(document.querySelector(sel).getBoundingClientRect().height)])),
        tabFont: parseFloat(getComputedStyle(document.querySelector('.tabs button')).fontSize),
        bannerFont: parseFloat(getComputedStyle(banner.querySelector('p') || banner).fontSize) };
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
    check(`${file} brak overflowX`, meas.overflowX <= 1, meas.overflowX + " " + (meas.overflowEls||[]).join(","));
    if (m.id !== "banner") check(`${file} banner<=15%vh`, meas.bannerH <= h * 0.15, meas.bannerH + "/" + h);
    // Decyzja Kamila 2.01.2027: bramka geometrii 170-200 px (insety >=170,
    // bez insetow 195-200), final po tescie na telefonie; nie 255/300.
    check(`${file} plansza min`, meas.board[0] >= (m.insets ? 170 : font === 130 && w === 360 ? 195 : ["fresh","late","offline","kontrakt","locked"].includes(m.id) ? 200 : 195), meas.board.join("x"));
    if (m.id !== "banner") check(`${file} banner wiecej widoczne`,
      meas.collapsed && /więcej/.test(meas.afterContent), meas.afterContent + " bottom=" + meas.afterBottom);
    if (m.id === "banner") check(`${file} banner rozwiniety`, !meas.collapsed);
    if (font === 130) check(`${file} font130 CSSOM dowod`, meas.tabFont >= 13 && meas.bannerFont >= 15,
      `tab=${meas.tabFont} banner=${meas.bannerFont}`);
    if (m.id === "kontrakt") check(`${file} kontrakt aktywny w bannerze`,
      /aktywny kontrakt/i.test(meas.bannerText) && /stawka \d+ monet/i.test(meas.bannerText) && /kulki \d+\/\d+/i.test(meas.bannerText),
      meas.bannerText.replace(/\n/g, " | ").slice(0, 120));
    if (m.id === "locked") check(`${file} locked: 4 czarne taby z klodka + panel warunku`,
      meas.lockedTabs.length === 4 && meas.lockedTabs.every((t) => t.bg === "rgb(0, 0, 0)" && t.lock && t.w >= 48)
      && meas.panelOpen && /🔒/.test(meas.panelText),
      JSON.stringify(meas.lockedTabs) + " panel=" + meas.panelOpen);
    if (m.id === "fresh") check(`${file} fresh 4 locked`, meas.lockedTabs.length === 4, String(meas.lockedTabs.length));
    if (m.insets) check(`${file} insets: nav w viewporcie, tytul pod insetem`,
      meas.navBottom <= h + 1 && meas.titleTop >= 28, `navBottom=${meas.navBottom}/${h} titleTop=${meas.titleTop}`);
  }
  check("macierz 44 PNG (40+4 insets)", manifest.length === 44, String(manifest.length));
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
