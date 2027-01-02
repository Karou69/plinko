<div align="center">

# 🎱 Plinko Imperium: Reaktor

**Zaczynasz od jednej kulki. Kończysz na hodowaniu praw wszechświata.**

Incremental/idle, w którym każda kolejna era odwraca zasady gry o 180° —
a poprzednia warstwa nie znika, tylko staje się automatyką, surowcem
albo częścią większego systemu.

</div>

<p align="center">
  <img src="docs/screenshots/start-gry.png" width="240" alt="Start gry: stół Plinko i drobne cele na początek">
  <img src="docs/screenshots/pozna-gra.png" width="240" alt="Późna gra: rozwinięty stół i warstwy imperium">
  <img src="docs/screenshots/kontrakty.png" width="240" alt="Panel kontraktów">
</p>

<p align="center"><em>Start gry · późna gra · kontrakty — prawdziwe screenshoty z harnessu (412×915, AMOLED).</em></p>

---

## O co chodzi?

Rzucasz kulki na stół Plinko, zarabiasz monety i części, budujesz stół
z modułów, bierzesz kontrakty i pilnujesz ciepła reaktora. Potem gra
zaczyna dokładać warstwy, z których każda zmienia to, **jak** się gra,
a nie tylko **ile** się zarabia:

- fizyka dostaje lokalne prawa, które sam wybierasz i przesuwasz,
- kulka może zanurkować w mini-stół wewnątrz stołu,
- stół staje się żywym organizmem z nastrojem i prośbami,
- populacja kulek ewoluuje według tego, jak grasz,
- kontrakty zamieniają się w negocjowane umowy o regułach gry,
- Twój blueprint ląduje na taśmie fabryki stołów,
- sny przygotowują decyzje na powrót, a Kompilator zamienia intencje
  w reguły, które rozumiesz i możesz wyłączyć,
- konstytucja utrwala Twoje wybory jako zasady świata,
- kolaps zmienia prawa świata, a atlas zachowuje odkrycia,
- rynek i pogoda zmieniają ceny, fizykę i ryzyko serii,
- orbity, echa i wszechświaty dają odmienne reguły — nie większe liczby,
- na końcu czeka **Regulator**: boss, którego regułę znasz przed serią.

## Zasady projektowe

Gra jest zbudowana wokół kilku twardych reguł:

- **Rozgrywka, nie czekanie.** Długa gra wynika z decyzji, eksperymentów,
  kontraktów i budowania maszyny — nie z timerów. Offline daje raport
  i hipotezy, nie ukończony postęp, a podział nieobecności na kawałki
  nie zmienia wyniku.
- **Odmowa to strategia.** Każdą warstwę można odrzucić, wyłączyć
  i wrócić do niej później. Brak warstwy czasem wygrywa z jej użyciem —
  sprawdzają to symulacje person, nie deklaracje.
- **Prognoza przed decyzją.** Koszt, skutek i rozrzut wyniku są pokazane
  przed wyborem. Żadna warstwa nie jest samym mnożnikiem ani losową karą.
- **Porażka nie kasuje buildu.** Zła seria, zły kolaps czy reklamacja
  z fabryki zostawiają drogę powrotu w następnej serii.
- **Warstwy odblokowują się stopniowo i przejrzyście.** Zawsze widać,
  co robi przycisk, zanim go klikniesz.

## Droga przez ery (P0–P14 + Boss)

| Era | Warstwa | Co zmienia |
|---|---|---|
| P0–P1 | Pola lokalne i Łańcuch Rezonansu | Wybierasz prawo fizyki (lepki ładunek, zwierciadło, studnia) i strefę stołu; ręczne serie budują łańcuch wydawany na interwencje |
| P2 | Rekurencja | Głęboki slot: wypłać albo nurkuj do fizycznego mini-stołu dziedziczącego blueprint |
| P3 | Topologia stołu | Moduły jako węzły, krawędzie, membrana jednokierunkowa, presety tras i blueprinty A/B/C |
| P4 | Skala prestiżu i polityki | Paczki cykli imperium rozwiązywane aktywną serią; cztery polityki proste zmieniają progi i bramki |
| P5 | Żywy stół | Nastrój, sytość, oparzenie i Więź; stół zgłasza jedną prośbę o znanym warunku |
| P6 | Ewolucja | Sześć cech populacji rośnie z mierzalnego zachowania stołu |
| P7 | Klauzule kontraktów | Negocjujesz maks. 3 reguły z katalogu 13; odmowa bez kary jest realną strategią |
| P8 | Frakcje i reaktory | Cztery frakcje z popytem i tabu oraz reaktory statystyczne z prognozą p10–p90 |
| P9 | Fabryka stołów | Twój blueprint na taśmie: profile linii, partie 10/50/200, wysyłka, złom albo przeróbka |
| P10 | Sny i Kompilator polityk | Offline daje hipotezy i karty propozycji; intencje stają się jawnymi regułami |
| P11 | Konstytucja i czas | Artykuły utrwalają wybory jako zasady świata; czas zmienia decyzje w serii |
| P12 | Kolaps i atlas | Świadoma zmiana praw świata; atlas zachowuje odkrycia i różnorodność buildów |
| P13 | Rynek i pogoda | Zapowiedziane ceny i pogoda zmieniają decyzje sprzedaży, aim i ryzyko |
| P14 | Orbity, echa, wszechświaty | Odmienne reguły fizyki zamiast większych liczb |
| Boss | Regulator | Reguła, cel, koszt i nagroda znane przed serią; odmowa bez kary |

Szczegóły każdej ery, kryteria i persony: [`docs/`](docs/)
(m.in. [`docs/REBUILD_PLAN.md`](docs/REBUILD_PLAN.md)).

## Jak grać

1. **Rzucaj ręcznie.** Przesuń kulkę u góry stołu, przytrzymaj przycisk
   zrzutu, żeby naładować moc, i puść. Ręczne kulki napędzają prawie
   wszystkie warstwy — automatyka i offline ich nie farmią.
2. **Buduj stół.** Kupuj moduły i stawiaj je w 12 gniazdach; inventory
   pokazuje, ile masz, ile stoi i ile jest wolnych.
3. **Bierz kontrakty.** Normalne kontrakty to główna droga; anomalie są
   trudniejsze i lepiej płatne, ale nieobowiązkowe. Za trudny kontrakt
   lepiej odpuścić niż palić monety. Przegrany boss nie blokuje gry —
   build odblokowuje się i możesz podejść jeszcze raz.
4. **Pilnuj ciepła.** Reaktor grzeje się od gry; pasmo ciepła wpływa
   na wypłaty, pola, łańcuch i żywy stół.
5. **Odkrywaj warstwy.** Drobne cele na starcie prowadzą do pierwszej
   mutacji, pól lokalnych i dalej — każda era tłumaczy się sama,
   zanim zacznie wymagać decyzji.

Interfejs jest mobilny, minimalistyczny i domyślnie w trybie **AMOLED**
(czysta czerń). Status bar znika w trybie immersive, a bateria pokazuje
się w nagłówku gry.

## Technologia

- **Czysta logika** w `src/core.js` — stan, migracja zapisu, kontrakty,
  ekonomia, idle/offline, drzewa, prestiż, galaktyki i fizyka fallback JS.
- **Fizyka C++20 → WebAssembly** (`native/plinko_core.cpp`) — grawitacja,
  ściany, kolizje z kołkami, pola lokalne; przy braku WASM gra używa
  fallbacku JS o identycznym zachowaniu (parytet sprawdza benchmark).
- **UI mobilne** w `src/game.js` + `src/game.css` — canvas, wejście
  dotykowe, dźwięk, zapis; `src/ui-final.js` dokłada warstwę finalnego UI.
- **Cienki shell Android WebView** w `app/` — bez Compose/Firebase/Room.
  APK nie zawiera natywnych `.so`, więc ten sam pakiet działa na arm64
  i innych architekturach. `minSdk 24`, `targetSdk 36`.

## Uruchomienie i build

```bash
npm run build:web     # src/ -> dist/index.html + app/src/main/assets/index.html
npm test              # testy czystej logiki i migracji zapisu
npm run simulate:ui   # symulacja UI (mock DOM/history/localStorage)
```

Android:

```bash
./gradlew :app:assembleDebug
# albo bez Gradle (sam aapt2/javac/d8/apksigner z SDK):
bash scripts/build-apk-manual.sh
```

Natywny rdzeń (opcjonalnie, wymaga clang++ z NDK albo systemowego):

```bash
npm run build:native          # C++20 -> WASM
npm run build:native:strict   # CI: brak clang++ = błąd
npm run check:native          # hash źródła C++ i eksporty WASM
```

## Testy i symulacje balansu

Balans nie jest zgadywany — każda warstwa ma persony, ablacje
i kryteria pass/fail w `docs/`, a symulacje w `scripts/`:

```bash
npm run simulate                 # fizyka i bot aktywnego gracza
npm run simulate:full            # pełna droga do endgame
npm run simulate:personas        # persony P1–P14 + boss
node scripts/simulate-personas.mjs p9   # jedna sekcja standalone
npm run simulate:debug29-economy # ekonomia: idle, offline, Marka
npm run simulate:exploits        # regresje exploitów
npm run benchmark                # parytet JS/WASM + wydajność
npm run headless                 # start, migracja, zrzut i zapis bez przeglądarki
```

Persony sprawdzają m.in., czy odmowa warstwy czasem wygrywa, czy żadna
strategia nie przekracza progu dominacji i czy strategie mieszczą się
w 130% optimum. Ablacja wykrywa warstwy-dekoracje: jeśli wyłączenie
warstwy nic nie zmienia, warstwa nie przechodzi.

## Zapis

Gra zapisuje się lokalnie (klucz `plinko_imperium_rebuild_v8`)
z kopią zapasową A/B: uszkodzony lub niekompletny zapis nie nadpisuje
dobrego backupu, a import jest sanityzowany i odporny na śmieci
(w tym `NaN`, duplikaty i nieznane namespace'y z nowszych wersji,
które są zachowywane). Eksport/import w grze przenosi postęp ręcznie,
np. na nowy telefon. Stary zapis v7 jest migrowany przy pierwszej
okazji i nie jest kasowany.

## Struktura repo

```text
src/       core.js (logika), game.js (UI), game.css, index.html,
           ui-final.js/css, native-wasm.js (generowany — nie edytować)
native/    plinko_core.cpp — fizyka C++20 kompilowana do WASM
app/       shell Android WebView
tests/     testy logiki i migracji
scripts/   build, symulacje balansu, persony, benchmarki, harnessy
docs/      plany, kryteria, persony i audyty każdej ery
```

---

<div align="center">

*Plinko Imperium: Reaktor — od kulki do praw wszechświata.*

</div>
