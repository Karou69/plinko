# RAPORT DEBUG11 — balans odmowy P12/P14, audyt historii, exploity, ss

Baza: `5875b8c` (Debug10). Wersja po fixach: 2.26.0 / versionCode 29.
**Final NIE ogłoszony** — werdykt final tylko wspólnie Muse Kamila + Puszek
po review 50/50 (`simulate:final`: FINAL NIE UZNANY, bloker 12).
Workflow GitHuba nietknięty (diff `.github/` = 0). APK tylko lokalnie,
nie wysłany Kamilowi.

## Problem (z Debug10)

P12/P14 odmowa wygrywała 32/80 (40%) i 24/80 (30%), średnia odmowy
równa/lepsza od strategii aktywnych, ablacja +0,8%/+0,9% — warstwy
prawie opcjonalne. Przyczyna: koszt w Precedensie zjadał nagrodę
(kolaps 6 części + 2 Precedensy za +8 części; P14 łącznie
12 części + 4 Precedensy za +14 części).

## Zmiany balansu (odmowa bez kary, sink Precedensu zostaje)

- P12 kolaps: koszt 6/2 → **4 części / 1 Precedens**. Nagroda zależna
  od trudności prawa: chłód +10, trasy +13, krawędź +11,
  różnorodność +7 (pewny cel 7/7 płaci najmniej; bez tego diversity
  dominowała 56/80). Cele: chłód 18→16, trasy 10→8, krawędź 8→7.
  Preview i wynik budowane z `def.reward` (preview = kod).
- P12 atlas: koszt wpisu 3 → **2 części**; wpis chłodu dodatkowo
  +1 część co 14 chłodnych kulek (zwraca koszt w serii).
- P14: orbita 4/1 → **3/1**, echo 3/1 → **2/1**, wszechświat
  5/2 → **3/1**; nagrody orbity i echa +7 → **+8 części**.
- Brak zwrotu Precedensu: farma kolapsu różnorodności zjada
  1 Precedens/serię, orbita+echo 2/serię (przypadki regresji) —
  pętla w kółko bez kosztu nie istnieje.

## Wyniki person (80 = 16 seedów × 5 person, 70 kulek)

- P12: refuse **32 → 14/80**, diversity 44, cool 11, route 9, edge 2;
  średnie adaptive **12,39** (najlepsza) > diversity 12,35 > refuse 12,00.
  Ablacja **12,35 vs 11,90 (+3,8%)**, było +0,8%. 6/6 strategii
  w 130% optimum, dominacja maks. 55% (< 60%).
- P14: refuse **24 → 5/80**, adaptive 41, edge 26, hot 8;
  średnie adaptive **11,90** > refuse 11,00. Ablacja
  **11,76 vs 10,76 (+9,3%)**, było +0,9%. Trasy nadal Pareto
  (Spoiwo 4,91 vs maks. inne 3,25), 6/6 w 130% optimum.
- P13/boss bez zmian balansu: boss refuse 18/80, adaptive 12,42
  najlepsza średnia, ablacja +13,6%.
- Nowe asercje w `simulate-personas.mjs` zamykają regresję:
  refuse P12 ≤20/80 i P14 ≤16/80, adaptive > refuse,
  ablacja P12 ≥+3%, P14 ≥+5%, dominacja P12 ≤60%.

## Exploity

- **Sfałszowana aktywna seria**: import z `hits=35, progress=34`
  (kolaps/orbita/echo) płacił nagrodę po 1 kulce. Fix sanitize:
  `progress ≤ 34` (seria rozstrzyga się przy 35), `hits ≤ progress`,
  sloty ≤ progress — dla kolapsu, atlasu, orbit i ech.
- Sondy farm (izolowane od bazowego dropu): atlas różnorodności
  netto 0, kolaps/orbita+echo ograniczone sinkiem Precedensu.
  Wszechświat odwrócony przy samych krawędziach daje ok. +41 części
  /140 kulek, ale slot krawędzi to ×0,15 wobec ×2,45 środka —
  świadomy trade-off, strategia edge w personach nie dominuje.
- `simulate:exploits`: **65 PASS** (3 nowe przypadki Debug11).

## Audyt historii

- 102 commity na wszystkich refach; autorzy: Karou69 ×63,
  alsikora49-hash ×39 (cherry-picki Puszka z zachowanym autorem).
- HEAD przed pracą = `origin/main` = `5875b8c`; `git fsck` czysty.
- Workflow: ostatni dotykający `.github/` to `bacc8f7`, w Debug11
  diff workflow = 0 (nie ruszany zgodnie z poleceniem).
- W repo nie ma śledzonych APK/backupów (jedyny trafiony plik to
  `backup_rules.xml`); największy plik to asset 704K.

## Weryfikacja

- `npm test`: **145/145** (nowy test Debug11: preview=kod,
  wpis chłodu, sanitize serii, sink Precedensu).
- Kryteria P12/P13/P14/boss, persony p12–p14+boss standalone: OK.
- Screenshoty prawdziwe: 44 PNG (40+4 insets), SCREENSHOTS REAL OK;
  obejrzane wzrokowo panel 360×640 f130 i late 412×915 f100 —
  bez nowych glitchy (ellipsis przy f130 jak w Debug10).
  Kopie: `plinko-rebuild/screenshots-debug11/`.
- Build web: dist + asset 712624 znaków, WASM tak.
- APK lokalnie: `plinko-rebuild/plinko-debug11-v2.26.0.apk`, 770K,
  cert SHA-256 zgodny z install-over (78e71f03…b214),
  sha256 APK: ceab40a9308d319f4f49f69850acf38d75ac4fe5d5db55525db5579f013b4402.
  Test na telefonie: brak (nie wysyłano).
- `simulate:final`: checklist OK, FINAL NIE UZNANY (bloker 12 —
  wspólny werdykt Muse+Puszek; do tego testy na telefonach).
