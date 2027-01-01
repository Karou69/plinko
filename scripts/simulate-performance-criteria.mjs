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

// --- dopisek debug: automatyczne checki wydajnosci ---
{
  const {createRequire}=await import("node:module");
  const C=createRequire(import.meta.url)("../src/core.js");
  const assert=(await import("node:assert/strict")).default;
  const s=C.defaultState(0);const t0=Date.now();
  for(let i=0;i<2000;i++)C.settleBall(s,{slot:i%7,coins:5,manual:true,edges:2,at:i*1000});
  assert.ok(Date.now()-t0<5000,"2000 kulek settleBall szybko");
  console.log("PERFORMANCE AUTOMATED OK",Date.now()-t0,"ms/2000 kulek");
}
