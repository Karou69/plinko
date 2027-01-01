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
  "test instalacji na telefonie Aleksandry"
];

console.log("Kryteria save/migracji/APK przed finalem:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}
