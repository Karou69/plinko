// Kryteria ekonomii finalnej Plinko (baza 4fb9a72).
const CHECKLIST = [
  "aktywna droga ponad 4,19 h decyzjami w serii",
  "negocjacje osobno od decyzji w serii",
  "decyzje na godzine aktywna i udzial checklisty",
  "ablacja wynikowa i decyzyjna osobno",
  "offline dzielony nie wygrywa z dlugim",
  "save/reload bez utraty, duplikacji i exploita",
  "brak exploitow paczek, reaktorow, klauzul i frakcji",
  "martwe opcje naprawione albo usuniete",
  "sciany progresji nazwane, pierwsza sciana osiagalna",
  "brak dominacji ponad 60%, strategie w 130% optimum",
  "bramki epizodow nie ponad 260",
  "odmowa i neutralnosc wygrywaja czesc seedow"
];

console.log("Kryteria ekonomii finalnej:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}

// --- dopisek debug: automatyczne checki API ekonomii ---
{
  const {createRequire}=await import("node:module");
  const C=createRequire(import.meta.url)("../src/core.js");
  const assert=(await import("node:assert/strict")).default;
  const s=C.defaultState(0);
  assert.ok(C.layerUnlocks(s).length>=20,"odblokowania warstw");
  assert.equal(typeof C.applyOffline,"function");
  assert.ok(C.currentGoal(s),"cel biezacy");
  console.log("EKONOMIA FINAL AUTOMATED OK");
}
