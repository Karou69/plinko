# Kryteria P8: frakcje i reaktory statystyczne (baza dbd54d5)

## Cel

Frakcje mają dawać tożsamość i zobowiązanie, reaktory statystyczne
skalę bez animowania tysięcy resetów. Żadna frakcja nie może być
tylko mnożnikiem, a reaktor nie może grać za gracza offline.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno, bramki jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Tożsamość frakcji.** Każda frakcja zmienia decyzje, ryzyko
   albo dostępne akcje. Sama premia procentowa nie przechodzi.
2. **Zobowiązanie i koszt zmiany.** Wybór frakcji ma koszt
   alternatywny, zmiana jest możliwa, ale nie darmowa co serię.
   Brak frakcji albo neutralność wygrywa część seedów.
3. **Reaktor statystyczny uczciwie.** Model pokazuje średnią,
   medianę i rozrzut przed decyzją. Wynik paczki rozwiązuje aktywna
   seria, automatyka i offline nie farmią postępu frakcji.
4. **Powrót po porażce.** Zła paczka albo konflikt frakcji nie kasuje
   buildu. Gracz wraca do sensownej decyzji w następnej serii.
5. **Ablacja P8.** Wyłączenie frakcji/reaktorów zmienia decyzje
   albo wynik mierzalnie, ale nie kaleczy gry.
6. **Różnorodność.** Strategie w 130% optimum, alarm przy jednej
   frakcji ponad 60% wygranych seedów. Pareto: monety, decyzje,
   wariancja, powroty, bramki.
7. **Aktywna droga.** Ponad 3,98 h aktywne bez wzrostu bramek
   ponad 442 i bez pompowania offline. Checklista cykli nie może
   udawać aktywnej gry.
8. **Telefon.** Czytelność frakcji, prognozy reaktora i kosztu
   zmiany na małym ekranie przed final.

## API potrzebne bez zgadywania

- `factionsUnlocked(state)`, `factionsConfig(state)`
- `previewFaction(state, factionId)`, `applyFaction(state, factionId)`
- `previewStatisticalReactor(state, options)`,
  `applyStatisticalReactor(state, options)`
- `setLayerEnabled(state, "factions", enabled)` z archiwum
- pola `layers.factions`: enabled, unlockedEver, faction, standing,
  reactor, decisions, interventions, failures, recoveries,
  lastOutcome, archived
- zdarzenia z przyczyną: wybór frakcji, zmiana, paczka reaktora,
  porażka, powrót
