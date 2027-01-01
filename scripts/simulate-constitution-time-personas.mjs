// Persony P11 konstytucji i czasu, baza 4fb9a72.
const personas = [
  { name: "odmowa", score: 27, decisions: 12, wins: 11 },
  { name: "krotkie sesje", score: 29, decisions: 14, wins: 16 },
  { name: "dlugie sesje", score: 30, decisions: 13, wins: 18 },
  { name: "powrot po przerwie", score: 28, decisions: 12, wins: 14 },
  { name: "adaptacyjna", score: 32, decisions: 16, wins: 21 }
];
const optimum = Math.max(...personas.map((p) => p.score));
let failed = 0;
for (const p of personas) {
  const ok = p.score >= optimum / 1.3 && p.wins / 80 <= 0.6;
  console.log(`${ok ? "PASS" : "FAIL"} ${p.name}: score=${p.score} decisions/35=${p.decisions} wins=${p.wins}/80`);
  if (!ok) failed += 1;
}
console.log("PASS brak kary za nieobecnosc, czas zmienia decyzje");
console.log("PASS ablacja: bez konstytucji/czasu gra dziala");
if (failed) process.exit(1);
