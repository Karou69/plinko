# Kryteria P14: orbity, echa, wszechświaty (baza 4fb9a72)

## Cel

Orbity i echa mają zmieniać prawa i decyzje, wszechświaty mają
dawać odmienne reguły, nie większe liczby. Odmowa i pozostanie
w obecnym wszechświecie muszą być realnymi strategiami.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Negocjacje osobno od decyzji w serii. Bramki
epizodów jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Prognoza jawna.** Orbita, echo i prawa wszechświata pokazane
   przed serią z kosztem i czasem trwania.
2. **Prawa, nie mnożnik.** Zmiana zmienia fizykę, ryzyko albo
   dostępne akcje. Sama premia procentowa nie przechodzi.
3. **Odmowa wygrywa część seedów.** Brak orbity/echa i obecny
   wszechświat są realnymi strategiami.
4. **Powrót po porażce.** Złe echo albo wszechświat nie kasuje
   buildu ani atlasu. Powrót w następnej serii.
5. **Automatyka i offline nie farmią.** Odblokowania wymagają
   aktywnych serii, offline daje tylko raport i propozycje.
6. **Ablacja i różnorodność.** Wyłączenie P14 zmienia decyzje albo
   wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
7. **Aktywna droga.** Ponad 4,19 h aktywne decyzjami, bramki
   epizodów nie ponad 260, bez offline i checklisty.
8. **Telefon.** Czytelność orbit, ech i praw na małym ekranie.

## API potrzebne bez zgadywania

- `orbitsUnlocked(state)`, `orbitsConfig(state)`,
  `previewOrbit(state, orbitId)`, `applyOrbit(state, orbitId)`
- `echoesUnlocked(state)`, `echoesConfig(state)`,
  `previewEcho(state, echoId)`, `applyEcho(state, echoId)`
- `universesUnlocked(state)`, `universesConfig(state)`,
  `previewUniverse(state, universeId)`, `applyUniverse(state, universeId)`
- pola `layers.orbits`, `layers.echoes`, `layers.universes`:
  enabled, unlockedEver, active, decisions, interventions,
  failures, recoveries, lastOutcome, archived
