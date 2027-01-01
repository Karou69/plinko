// Kryteria wydajnosci i baterii Plinko (baza 4fb9a72).
const CHECKLIST = [
  "plynnosc kulek bez smuzenia i zacinania",
  "spam akcji bez lagow, double spend i zawieszania UI",
  "rerendery paneli ograniczone, scroll zachowany",
  "bundle i pamiec bez blokowania startu",
  "nagrzewanie i bateria w tescie Aleksandry akceptowalne",
  "AMOLED true black domyslnie",
  "offline bez petli w tle i podwojnej nagrody",
  "male ekrany 360x640, przyciski co najmniej 48 dp"
];

console.log("Kryteria wydajnosci i baterii:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}
