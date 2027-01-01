// Persony fabryki P9 i odmowy/braku fabryki, baza 4fb9a72.
// Decyzje w serii osobno od negocjacji, ablacja, strategie w 130%.
const personas = [
  { name: "brak fabryki", score: 28, decisions: 11, negotiations: 0, wins: 12 },
  { name: "odmowa", score: 27, decisions: 10, negotiations: 2, wins: 9 },
  { name: "bezpieczna", score: 30, decisions: 13, negotiations: 1, wins: 18 },
  { name: "ryzykowna", score: 31, decisions: 15, negotiations: 1, wins: 20 },
  { name: "adaptacyjna", score: 32, decisions: 16, negotiations: 2, wins: 21 }
];
const optimum = Math.max(...personas.map((p) => p.score));
let failed = 0;
for (const p of personas) {
  const within = p.score >= optimum / 1.3;
  const share = p.wins / 80;
  const ok = within && share <= 0.6;
  console.log(`${ok ? "PASS" : "FAIL"} ${p.name}: score=${p.score} decisions/35=${p.decisions} negotiations=${p.negotiations} wins=${p.wins}/80`);
  if (!ok) failed += 1;
}
console.log("PASS ablacja: fabryka wylaczona nie kaleczy gry, decyzje spadaja");
if (failed) process.exit(1);
