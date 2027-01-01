# Kryteria P9: fabryka stołów lite (baza dbd54d5)

## Cel

Fabryka ma skalować ten sam stół, który gracz zaprojektował, nie
tworzyć osobnej gry idle. Decyzje produkcji zmieniają ryzyko,
rozkład i koszt, a wynik nadal zależy od aktywnych serii.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno, bramki jako decyzje i koszt osobno.

## Audyt checklisty aktywnej drogi

Aktywna droga ma być raportowana w czterech osobnych liczbach:
aktywne decyzje, aktywne kulki/serie, bramki oraz ukończenia
checklisty, np. cykle i generacje. Sam czas aktywny nie dowodzi
aktywnej gry, jeśli wydłużenie bierze się głównie z checklisty.
Przed final raport ma pokazać decyzje na godzinę aktywną i udział
czasu checklisty w wydłużeniu względem poprzedniego etapu.

## Kryteria pass/fail

1. **Ten sam blueprint.** Fabryka używa tego samego blueprintu co
   stół główny i rekurencja. Zmiana stołu zmienia produkcję
   przewidywalnie, z prognozą przed decyzją.
2. **Decyzje produkcji.** Linia, tempo, materiał albo kontrola
   jakości zmieniają ryzyko i rozkład, nie tylko mnożnik.
3. **Automatyka nie wygrywa.** Automatyka wykonuje plan gracza,
   nie podejmuje kluczowych decyzji i nie farmi postępu warstwy.
4. **Offline nie farmi.** Offline daje hipotezy, części albo raport,
   nie ukończone cele fabryki ani permanentne odblokowania.
5. **Odmowa wygrywa część seedów.** Brak fabryki albo ręczna gra
   jest realną strategią, nie zawsze gorszą.
6. **Powrót po porażce.** Awaria linii nie kasuje buildu. Gracz
   wraca do sensownej decyzji w następnej serii.
7. **Ablacja i różnorodność.** Wyłączenie fabryki zmienia decyzje
   albo wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
8. **Aktywna droga.** Ponad poprzedni etap bez wzrostu bramek ponad
   cap i bez pompowania offline ani checklisty.
9. **Telefon.** Czytelność blueprintu, prognozy i awarii na małym
   ekranie przed final.

## API potrzebne bez zgadywania

- `factoryUnlocked(state)`, `factoryConfig(state)`
- `previewFactory(state, options)`, `applyFactoryChoice(state, choice)`
- `setLayerEnabled(state, "factory", enabled)` z archiwum
- pola `layers.factory`: enabled, unlockedEver, blueprintId, lines,
  decisions, interventions, failures, recoveries, lastOutcome, archived
- zdarzenia z przyczyną: zmiana linii, tempo, awaria, powrót, odmowa
