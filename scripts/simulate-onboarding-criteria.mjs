// Kryteria onboardingu i odblokowan warstw Plinko (baza 4fb9a72).
const CHECKLIST = [
  "pierwsza minuta: stol, kulki, cel serii, glowna akcja",
  "cel serii liczbowy z przyciskiem bezposredniej akcji",
  "odblokowanie warstwy: warunek i skutek przed kliknieciem",
  "odmowa odblokowania bez kary, powrot pozniej",
  "brak klikania dziwnego o niejasnym skutku",
  "powrot po przerwie: raport offline, cel, nastepny krok",
  "warstwy dokladane stopniowo, nie wszystkie naraz",
  "test Aleksandry na fizycznym telefonie"
];

console.log("Kryteria onboardingu i odblokowan:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}

// --- dopisek debug: automatyczne checki onboardingu ---
{
  const {createRequire}=await import("node:module");
  const C=createRequire(import.meta.url)("../src/core.js");
  const assert=(await import("node:assert/strict")).default;
  const s=C.defaultState(0);
  assert.ok(C.currentGoal(s).title||C.currentGoal(s).text,"cel na start");
  assert.ok(C.layerUnlocks(s).some(l=>!l.unlocked),"warstwy stopniowo, nie wszystkie naraz");
  console.log("ONBOARDING AUTOMATED OK (telefon Aleksandry: blocker finalu)");
}
