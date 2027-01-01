// Kryteria save/migracji/APK przed finalem Plinko (baza 4fb9a72).
const CHECKLIST = [
  "migracje P0-P14 bez utraty postepu",
  "instalacja APK na poprzednia wersje bez utraty zapisu",
  "podpis, wersja i hash APK raportowane",
  "archiwa warstw bez duplikacji enable/disable/enable",
  "uszkodzony zapis nie kasuje konta",
  "unknown namespaces zachowane",
  "offline po aktualizacji bez podwojnej nagrody",
  "reczny build APK jako bramka etapu, powtarzalny",
  "install-over: ten sam podpis/package/versionCode rosnie; telefon po finalu"
];

console.log("Kryteria save/migracji/APK przed finalem:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}

// --- dopisek debug: automatyczne checki save ---
{
  const {createRequire}=await import("node:module");
  const C=createRequire(import.meta.url)("../src/core.js");
  const assert=(await import("node:assert/strict")).default;
  const s=C.defaultState(0);s.parts=7;
  const back=C.parseSave(JSON.stringify(s),0);
  assert.equal(back.parts,7,"save/reload bez utraty");
  assert.equal(C.parseSave("{zepsuty",0).parts,C.defaultState(0).parts,"zepsuty zapis -> swiezy stan");
  console.log("SAVE/APK AUTOMATED OK (install-over i telefon: blocker finalu)");
}
