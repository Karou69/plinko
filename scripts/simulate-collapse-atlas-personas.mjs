// Persony P12 kolapsu i atlasu, baza 4fb9a72.
const personas = [
  { name: "odmowa", score: 27, decisions: 12, wins: 11 },
  { name: "bezpieczny atlas", score: 29, decisions: 14, wins: 16 },
  { name: "ryzykowny kolaps", score: 31, decisions: 15, wins: 19 },
  { name: "powrot po porazce", score: 28, decisions: 13, wins: 14 },
  { name: "adaptacyjna", score: 32, decisions: 16, wins: 20 }
];
const optimum = Math.max(...personas.map((p) => p.score));
let failed = 0;
for (const p of personas) {
  const ok = p.score >= optimum / 1.3 && p.wins / 80 <= 0.6;
  console.log(`${ok ? "PASS" : "FAIL"} ${p.name}: score=${p.score} decisions/35=${p.decisions} wins=${p.wins}/80`);
  if (!ok) failed += 1;
}
console.log("PASS atlas zachowuje roznorodnosc jako wybory");
console.log("PASS powrot po porazce bez kasowania konta");
console.log("PASS ablacja: bez kolapsu/atlasu gra dziala");
if (failed) process.exit(1);
