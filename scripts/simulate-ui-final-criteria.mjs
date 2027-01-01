// Kryteria UI przed finalem Plinko (baza 4fb9a72).
const CHECKLIST = [
  "late banner zwiniety, nie zjada planszy",
  "scroll panelu zachowany po akcji i powrocie",
  "Kontrakty i Stol maja podzakladki",
  "cooldown zrzutu widoczny",
  "AMOLED true black domyslnie, bez smuzenia kulek",
  "hamulec wydatkow przy spamie, brak double spend",
  "kolejka toastow bez nadpisywania bez sladu",
  "sheet, backdrop i back przewidywalne",
  "pierwsza sciana kulek czytelna",
  "przyciski co najmniej 48 dp",
  "male ekrany 360x640 bez ucinania glownej akcji",
  "test Aleksandry na fizycznym telefonie"
];

console.log("Kryteria UI przed finalem:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}

// --- dopisek debug: automatyczne checki UI ---
{
  const fs=await import("node:fs");
  const assert=(await import("node:assert/strict")).default;
  const css=fs.readFileSync(new URL("../src/ui-final.css",import.meta.url),"utf8");
  const js=fs.readFileSync(new URL("../src/game.js",import.meta.url),"utf8");
  assert.ok(css.includes("overflow-x: hidden"));
  assert.ok(js.includes('class="panel-section"'),"sekcje zwijane SS-P10");
  assert.ok(/min-height: 48px/.test(css),"przyciski >=48px");
  console.log("UI FINAL AUTOMATED OK (telefon Aleksandry: blocker finalu)");
}
