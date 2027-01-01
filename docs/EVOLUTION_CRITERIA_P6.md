# Kryteria P6: ewolucja lite (baza aad71b7)

## Cel

Ewolucja kulek jako ekosystem, nie kasyno cech. Gracz ma rozumieć,
dlaczego cecha powstała, co dziedziczy następna generacja i jaką
decyzją może na to wpłynąć. Losowość bez przyczyny jest porażką
projektu, nawet jeśli symulacja przechodzi.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno. Ta sama definicja dla P1-P6.

## Kryteria pass/fail

1. **Jawne dziedziczenie.** Każda cecha pokazuje rodzica, przyczynę
   i szansę dziedziczenia przed serią. Brak ukrytych mutacji.
2. **Przyczyny cech.** Cecha wynika z mierzalnego zachowania stołu:
   trasa, ciepło, pole, slot, materiał. Gracz może celowo hodować
   cechę i celowo jej unikać.
3. **Brak kasyna ewolucji.** Jedna losowa mutacja nie niszczy buildu
   ani nie daje dominującej przewagi. Strata ograniczona, odwracalna
   albo zapowiedziana jako ryzyko wyboru.
4. **Decyzje i interwencje.** Wybór hodowli, odrzucenia cechy,
   stabilizacji albo ryzyka zmienia następną serię. Interwencje są
   dobrowolne i raportowane osobno.
5. **Powrót po porażce.** Po złej generacji gracz wraca do sensownej
   decyzji w tej samej albo następnej serii. Brak spirali wymierania.
6. **Ablacja P6.** Wyłączenie ewolucji zmienia decyzje albo wynik
   mierzalnie. Jeśli nie, warstwa jest dekoracją.
7. **Różnorodność strategii.** Strategie w 130% optimum, alarm przy
   jednej strategii ponad 60% wygranych seedów. Pareto: monety,
   decyzje, wariancja, powroty po porażce, różnorodność cech.
8. **Aktywna droga.** Aktywny czas rośnie bez pompowania offline.
   Ewolucja offline co najwyżej przygotowuje hipotezy, nie wygrywa.
9. **Telefon.** Czytelność rodowodu i przyczyn na małym ekranie,
   dotyk, płynność i bateria przed final product.

## API potrzebne bez zgadywania

- `evolutionUnlocked(state)`, `evolutionConfig(state)`
- `previewEvolution(state, choiceId)` z prognozą cech i szans
  dziedziczenia przed decyzją
- `applyEvolutionChoice(state, choiceId)` z `{ok, detail}` /
  `{ok:false, reason}`
- `setLayerEnabled(state, "evolution", enabled)` z konwersją
  i archiwum jak inne warstwy
- pola `layers.evolution`: enabled, unlockedEver, generation,
  traits, parents, pendingChoice, decisions, interventions,
  failures, recoveries, lastOutcome, archived
- zdarzenia z przyczyną: cecha nabyta, odziedziczona, odrzucona,
  porażka generacji, powrót

Skrypt `scripts/simulate-evolution-criteria.mjs` sprawdza obecność
API i raportuje braki zamiast zgadywać nazwy.
