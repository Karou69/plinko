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
