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
  // Eksport/import z checksuma + odrzucenie podmienionego/oversize.
  const exp=C.exportSave(s,1000);
  const imp=C.importSave(exp,2000);
  assert.equal(imp.ok,true,"import eksportu ok"); assert.equal(imp.state.parts,7,"import bez utraty");
  const tampered=exp.replace("7","9");
  assert.equal(C.importSave(tampered,2000).ok,false,"podmieniony zapis odrzucony checksuma");
  assert.equal(C.importSave("x".repeat(2000001),2000).ok,false,"oversize odrzucony");
  assert.equal(C.importSave("{zepsuty",2000).ok,false,"zepsuty JSON odrzucony");
  assert.equal(C.importSave(JSON.stringify({parts:5,coins:10}),2000).state.parts,5,"surowy stan tez importowalny po sanityzacji");
  // Offline idempotentne po zapisie: drugie rozliczenie w tym samym czasie = 0.
  const off=C.defaultState(0); off.lastSavedAt=0;
  const r1=C.applyOffline(off,3600*1000); const coins1=off.coins;
  const r2=C.applyOffline(off,3600*1000);
  assert.equal(off.coins,coins1,"offline po zapisie nie dubluje"); assert.equal(r2.coins,0,"drugie offline 0 monet");
  console.log("SAVE/APK AUTOMATED OK eksport/import/checksuma/offline-idempotent (install-over i telefon: blocker finalu)");
}
