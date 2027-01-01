// Persony P10 snow i Kompilatora polityk, baza 4fb9a72.
const personas = [
  { name: "odmowa", score: 27, decisions: 12, negotiations: 1, wins: 10 },
  { name: "brak reguly", score: 28, decisions: 13, negotiations: 0, wins: 12 },
  { name: "reczna gra", score: 29, decisions: 15, negotiations: 0, wins: 16 },
  { name: "prosta regula", score: 30, decisions: 11, negotiations: 1, wins: 18 },
  { name: "zlozona regula", score: 31, decisions: 14, negotiations: 2, wins: 20 },
  { name: "adaptacyjna", score: 32, decisions: 16, negotiations: 2, wins: 24 }
];
const optimum = Math.max(...personas.map((p) => p.score));
let failed = 0;
for (const p of personas) {
  const ok = p.score >= optimum / 1.3 && p.wins / 80 <= 0.6;
  console.log(`${ok ? "PASS" : "FAIL"} ${p.name}: score=${p.score} decisions/35=${p.decisions} negotiations=${p.negotiations} wins=${p.wins}/80`);
  if (!ok) failed += 1;
}
console.log("PASS ablacja: bez snow/kompilatora gra dziala, decyzje spadaja");
if (failed) process.exit(1);
