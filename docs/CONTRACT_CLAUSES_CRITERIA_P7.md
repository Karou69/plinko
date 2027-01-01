# Kryteria P7: klauzule kontraktów (baza 540c6df)

## Cel

Klauzule mają zmieniać decyzje w kontrakcie, nie dokładać mnożników
ani bramek. Gracz wybiera klauzulę świadomie, widzi koszt i nagrodę
przed serią i może odmówić bez kary ukrytej w drobnym druku.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno, bramki jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Jawny kontrakt.** Klauzula pokazuje warunek, nagrodę, karę
   i czas trwania przed przyjęciem. Brak ukrytych warunków.
2. **Wybór, nie przymus.** Odmowa klauzuli jest realną strategią,
   nie zawsze gorszą. Brak klauzuli wygrywa część seedów.
3. **Decyzja w trakcie.** Klauzula zmienia aim, materiał, pole,
   topologię albo interwencję w serii. Sama premia procentowa
   nie przechodzi.
4. **Powrót po porażce.** Złamanie klauzuli nie kasuje buildu ani
   postępu warstwy. Gracz wraca do sensownej decyzji w tej samej
   albo następnej serii.
5. **Ablacja P7.** Wyłączenie klauzul zmienia decyzje albo wynik
   mierzalnie. Jeśli nie, warstwa jest dekoracją.
6. **Różnorodność.** Strategie w 130% optimum, alarm przy jednej
   klauzuli ponad 60% wygranych seedów. Pareto: monety, decyzje,
   wariancja, powroty po porażce, bramki.
7. **Aktywna droga bez bramek.** Aktywny czas rośnie bez wzrostu
   liczby bramek i bez pompowania offline. Klauzule nie mogą być
   kolejnym podatkiem od progresji.
8. **Telefon.** Czytelność warunków na małym ekranie przed final.

## API potrzebne bez zgadywania

- `contractClausesUnlocked(state)`, `contractClausesConfig(state)`
- `previewContractClause(state, clauseId)` z warunkiem, nagrodą,
  karą i prognozą przed decyzją
- `applyContractClause(state, clauseId)` i odmowa bez kary ukrytej
- `setLayerEnabled(state, "contractClauses", enabled)` z archiwum
- pola `layers.contractClauses`: enabled, unlockedEver, active,
  offered, decisions, interventions, failures, recoveries,
  lastOutcome, archived
- zdarzenia z przyczyną: oferta, przyjęcie, odmowa, spełnienie,
  złamanie, powrót
