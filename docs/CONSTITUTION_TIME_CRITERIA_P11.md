# Kryteria P11: konstytucja i czas lite (baza 4fb9a72)

## Cel

Konstytucja ma utrwalać wybory gracza jako zasady świata, czas
ma zmieniać decyzje w serii. Żadna zasada nie może być tylko
mnożnikiem ani karą za nieobecność.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Negocjacje raportowane osobno od decyzji w serii.
Bramki epizodów jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Zasada jawna.** Artykuł konstytucji pokazuje warunek, skutek,
   koszt zmiany i prognozę przed przyjęciem.
2. **Zobowiązanie odwracalne.** Zmiana zasady jest możliwa za koszt,
   brak zasady i odmowa wygrywają część seedów.
3. **Czas zmienia decyzje.** Przyspieszenie, spowolnienie albo
   cofnięcie serii zmienia aim, ryzyko albo interwencję, nie tylko
   tempo animacji.
4. **Brak kary za nieobecność.** Offline nie łamie konstytucji
   i nie farmi postępu. Powrót daje raport i propozycje.
5. **Powrót po porażce.** Złamanie zasady nie kasuje buildu.
   Gracz wraca do sensownej decyzji w następnej serii.
6. **Ablacja i różnorodność.** Wyłączenie P11 zmienia decyzje albo
   wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
7. **Aktywna droga.** Ponad 4,19 h aktywne bez wzrostu bramek
   epizodów ponad 273, bez offline i checklisty. P8 miało 4,04 h,
   więc P11 musi odzyskać aktywną drogę decyzjami.
8. **Telefon.** Czytelność zasad i czasu na małym ekranie.

## API potrzebne bez zgadywania

- `constitutionUnlocked(state)`, `constitutionConfig(state)`,
  `previewConstitutionRule(state, ruleId)`,
  `applyConstitutionRule(state, ruleId)`
- `timeUnlocked(state)`, `timeConfig(state)`,
  `previewTimeChange(state, change)`, `applyTimeChange(state, change)`
- pola `layers.constitution`: enabled, unlockedEver, rules,
  decisions, interventions, failures, recoveries, lastOutcome, archived
- pola `layers.time`: enabled, unlockedEver, mode, decisions,
  interventions, failures, recoveries, lastOutcome, archived
