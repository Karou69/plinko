# Kryteria P12: kolaps i atlas (baza 4fb9a72)

## Cel

Kolaps ma być świadomą decyzją zmieniającą prawa świata, nie
resetem dla mnożnika. Atlas ma zachowywać odkrycia i różnorodność
buildów, żeby powrót po kolapsie był decyzją, nie karą.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Negocjacje osobno od decyzji w serii. Bramki
epizodów jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Kolaps jawny.** Prognoza pokazuje, co zostaje, co znika,
   jakie prawa się zmieniają i jaki jest koszt przed decyzją.
2. **Odmowa wygrywa część seedów.** Brak kolapsu i dalsza gra
   obecnym buildem są realnymi strategiami.
3. **Atlas zachowuje różnorodność.** Odkrycia, blueprinty i cechy
   wracają jako wybory, nie jako automatyczna premia.
4. **Powrót po porażce.** Zły kolaps nie kasuje konta ani atlasu.
   Gracz wraca do sensownej decyzji w następnej serii.
5. **Automatyka i offline nie farmią.** Kolaps i odblokowania
   atlasu wymagają aktywnych serii.
6. **Ablacja i różnorodność.** Wyłączenie P12 zmienia decyzje albo
   wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
7. **Aktywna droga.** Ponad 4,19 h aktywne decyzjami, bramki
   epizodów nie ponad 260, bez offline i checklisty.
8. **Telefon.** Czytelność prognozy kolapsu i atlasu na małym
   ekranie, potwierdzenie tylko dla nieodwracalnej części.

## API potrzebne bez zgadywania

- `collapseUnlocked(state)`, `collapseConfig(state)`,
  `previewCollapse(state)`, `applyCollapse(state, choice)`
- `atlasUnlocked(state)`, `atlasConfig(state)`,
  `previewAtlasEntry(state, entryId)`, `applyAtlasEntry(state, entryId)`
- pola `layers.collapse`: enabled, unlockedEver, collapses,
  decisions, interventions, failures, recoveries, lastOutcome, archived
- pola `layers.atlas`: enabled, unlockedEver, entries, decisions,
  interventions, failures, recoveries, lastOutcome, archived
