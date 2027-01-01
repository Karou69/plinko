# Kryteria P13: rynek i pogoda (baza 4fb9a72)

## Cel

Rynek ma zmieniać ceny i decyzje sprzedaży, pogoda ma zmieniać
fizykę i ryzyko serii. Żadne z nich nie może być losową karą
ani mnożnikiem bez zapowiedzi.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Negocjacje osobno od decyzji w serii. Bramki
epizodów jako decyzje i koszt osobno.

## Kryteria pass/fail

1. **Zapowiedź.** Ceny rynku i pogoda pokazane przed serią
   z prognozą i czasem trwania.
2. **Decyzja, nie los.** Gracz może sprzedać, trzymać, zabezpieczyć
   albo zmienić aim/materiał pod pogodę. Brak rynku/pogody
   wygrywa część seedów.
3. **Powrót po porażce.** Zła cena albo burza nie kasuje buildu.
   Gracz wraca do sensownej decyzji w następnej serii.
4. **Automatyka i offline nie farmią.** Rynek offline daje raport,
   nie ukończone transakcje ani permanentne odblokowania.
5. **Ablacja i różnorodność.** Wyłączenie P13 zmienia decyzje albo
   wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
6. **Aktywna droga.** Ponad 4,19 h aktywne decyzjami, bramki
   epizodów nie ponad 260, bez offline i checklisty.
7. **Telefon.** Czytelność cen, prognozy i pogody na małym ekranie.

## API potrzebne bez zgadywania

- `marketUnlocked(state)`, `marketConfig(state)`,
  `previewMarket(state)`, `applyMarketChoice(state, choice)`
- `weatherUnlocked(state)`, `weatherConfig(state)`,
  `previewWeather(state)`, `applyWeatherChoice(state, choice)`
- pola `layers.market`: enabled, unlockedEver, prices, decisions,
  interventions, failures, recoveries, lastOutcome, archived
- pola `layers.weather`: enabled, unlockedEver, forecast, decisions,
  interventions, failures, recoveries, lastOutcome, archived
