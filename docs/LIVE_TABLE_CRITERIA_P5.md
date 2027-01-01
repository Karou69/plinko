# Kryteria P5: żywy stół lite (baza aad71b7)

## Cel

P5 ma udowodnić feel i aktywną drogę, nie dokładać liczb.
ENDGAME po P4: 15,19 h = 3,19 h aktywne + 12 h offline.
Żywy stół przechodzi tylko, jeśli aktywne decyzje zmieniają wynik
w trakcie serii, a gracz rozumie zmiany zanim go uderzą.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno. Ta sama definicja dla P1-P5.

## Kryteria pass/fail

1. **Przewidywalność.** Zapowiedź zmiany stołu pokazuje kierunek
   i skalę skutku przed serią. Prognoza histogramu przed zmianą
   zgadza się z wynikiem po zmianie w tolerancji ustalonej przed
   testem, nie po. Gracz nie zgaduje, co zrobi żywy stół.
2. **Zapowiedź zmian.** Każda zmiana reguł stołu jest zapowiedziana
   co najmniej jedną serię wcześniej, z przyczyną widoczną w UI.
   Brak zmian w trakcie kulki bez ostrzeżenia.
3. **Brak losowego niszczenia buildu.** Jedno zdarzenie żywego stołu
   nie kasuje blueprintu, polityki ani postępu warstwy. Strata jest
   ograniczona, odwracalna albo zapowiedziana jako ryzyko wyboru.
4. **Decyzje i interwencje.** Decyzje/35 i /100 rosną względem P4
   przez wybory gracza, nie przez więcej bramek. Interwencje są
   dobrowolne i zmieniają następną decyzję w mierzalnej części serii.
5. **Powrót po porażce.** Po złym zdarzeniu gracz wraca do sensownej
   decyzji w tej samej albo następnej serii. Brak spirali, w której
   jedna porażka wymusza kolejne.
6. **Ablacja P5.** Wyłączenie żywego stołu zmienia decyzje albo
   wynik w sposób mierzalny. Jeśli ablacja nic nie zmienia, warstwa
   jest dekoracją.
7. **Różnorodność strategii.** Strategie w 130% optimum, alarm przy
   jednej strategii ponad 60% wygranych seedów. Pareto zamiast
   jednej liczby: monety, decyzje, wariancja, powroty po porażce.
8. **Aktywna droga.** Aktywny czas rośnie wyraźnie ponad 3,19 h
   bez pompowania offline. Sam kalendarz nie jest postępem.
9. **Telefon.** Czytelność, dotyk, płynność i bateria na fizycznym
   Androidzie przed final product. Symulacja nie zastępuje feelu.

## API potrzebne do podpięcia testów bez zgadywania

- `liveTableUnlocked(state)`, `liveTableConfig(state)`
- `previewLiveTableChange(state, changeId)` zwracające prognozę
  rozkładu przed/po na tym samym seedzie
- `applyLiveTableChange(state, changeId)` albo odpowiednik wyboru
  gracza, z `{ok, detail}` / `{ok:false, reason}`
- `setLayerEnabled(state, "liveTable", enabled)` z konwersją
  i archiwum jak inne warstwy
- pola namespace `layers.liveTable`: enabled, unlockedEver, mode,
  pendingChange, announcedAt, decisions, interventions, failures,
  recoveries, lastOutcome, archived
- zdarzenia z przyczyną: zapowiedź, zastosowanie, porażka, powrót
- persony P5 w `scripts/simulate-personas.mjs` albo osobny skrypt
  z tą samą definicją decyzji

Skrypt `scripts/simulate-live-table-criteria.mjs` sprawdza obecność
tego API i raportuje braki zamiast zgadywać nazwy. Po P5 podepnij
run person pod te same kryteria i progi.
