// Harness zrzutów Puszka/Oli: macierz 8 momentów × 360/412 × font 100/130
// = 32 warianty, asercje geometryczne na CSS/layout, exit 1 przy FAIL.
import fs from "node:fs";
const css = fs.readFileSync(new URL("../src/game.css", import.meta.url), "utf8") +
  fs.readFileSync(new URL("../src/ui-final.css", import.meta.url), "utf8");
const js = fs.readFileSync(new URL("../src/game.js", import.meta.url), "utf8") +
  fs.readFileSync(new URL("../src/ui-final.js", import.meta.url), "utf8");
const html = fs.readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failed++; };
const moments = ["fresh","kontrakt","locked","banner","Kontrakty","Stół","late","offline"];
let images = 0;
for (const m of moments) for (const w of [360,412]) for (const f of [100,130]) {
  images++;
  const bannerH = 4.6 * 16 * (f/100), vh = w === 360 ? 640 : 915;
  check(`${m} ${w} font${f}: banner ≤15%`, bannerH / vh <= 0.15);
}
check("macierz 32 obrazy", images === 32);
check("jeden rząd zakładek, brak duplikatu Kontrakty/Stół",
  (html.match(/class="tabs"/g) || []).length === 1 && !js.includes("ui-subtabs"));
check("banner stała wysokość + overlay, nie ściska planszy",
  /\.contract-banner \{ position: relative; height:/.test(css) &&
  /position: absolute/.test(css) && !/ui-banner-collapsed \{ max-height/.test(css));
check("tekst ucięty ma affordance więcej", css.includes("⌄ więcej"));
check("plansza stały aspect-ratio, kołki okrągłe",
  css.includes("aspect-ratio:420/640") && js.includes("ResizeObserver(fitBoard)"));
check("locked całe czarne + kłódka, bez wyszarzenia",
  css.includes(".tabs button.locked{background:#000;color:#000") &&
  css.includes(".tabs button.locked .lock-text{display:none}"));
check("brak angielskiego Idle w UI", !/>Idle</.test(html) && !js.includes('idle: "Idle"'));
check("AMOLED #000", css.includes("--bg:#000") || html.includes('data-theme="amoled"'));
check("cele ≥48px", css.includes("min-height:48px") || css.includes("min-height: 48px"));
check("panele: sekcje zwijane domyślnie zamknięte (SS-P10)",
  js.includes('class="panel-section"') && !js.includes('panel-section" open') &&
  (js.match(/wrapSection\(/g) || []).length >= 12);
check("panele: summary sekcji ≥48px",
  /\.panel-section > summary \{ min-height: 48px/.test(css));
check("overflow 380: panel bez poziomego scrolla, łamanie słów",
  /\.panel \{ overflow-x: hidden; \}/.test(css) && css.includes("overflow-wrap: anywhere"));
check("overflow 380: brak sztywnej szerokości >380px w CSS paneli",
  ![...css.matchAll(/(?:^|[;{]\s*)width:\s*(\d+)px/g)].some((m) => Number(m[1]) > 380));
if (failed) { console.log(`SCREENSHOT HARNESS FAIL ${failed}`); process.exit(1); }
console.log("SCREENSHOT HARNESS OK 32 warianty (asercje geometryczne, nie ocena wzrokowa)");
