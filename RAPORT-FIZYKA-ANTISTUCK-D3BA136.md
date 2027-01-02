# Plinko d3ba136 — fizyka anti-stuck (kulki przyklejają się/zamierają, etap 1)

Bez pusha main. Toast+mini lokalnie zachowane, patch fizyki osobny
(asset `index.html` regeneruje `build-web`, nie wchodzi do patcha fizyki).

## Diagnoza (przed naprawą, dt 1/120, dokładna symetria vx=0)

- Etap 1 standard/heavy/copper nad kołkami x=48/104/160/272/328:
  kulka balansuje na kołku (normalna pionowa, brak składowej stycznej),
  bezruch 15,9–17,2 s, rozliczenie dopiero timeoutem 18 s.
- Moduł środkowy s1 (bumper/bubble/gate/pocket/magnet/splitter):
  pionowa pętla odbić vx=0, timeout 18 s (pocket 18,7 s — wyrzut vx=0
  prosto z powrotem w kieszeń).
- Etap 4 heavy: dolina między kołkami 104/126 @548 więzi kulkę.
- Sticky/mirror/well w środku: ta sama pętla na bumperze s1.

## Naprawa

- `src/core.js`: deterministyczny anti-stuck. Drugi pionowy kontakt
  (ny<-0,72, |vx|<30) z kołkiem/modułem zrzuca kulkę w stronę środka
  (na środku naprzemiennie). Watchdog 1,6 s łapie zamrożenie i pionową
  pętlę bez kontaktu JS (ścieżka WASM, magnes); prosty spadek przez
  lukę bez nawrotów vy nie jest ruszany. Eskalacja powtórek <2,5 s:
  mocniejszy impuls + podrzut -240 (wyjście z doliny między kołkami).
  Wyrzut z kieszeni ma min. |vx|=64.
- `native/plinko_core.cpp` + przebudowany `src/native-wasm.js`
  (2354 B, source-sha256 0f9b1ffa…): ten sam licznik pionowych
  kontaktów w rdzeniu WASM; `src/game.js` synchronizuje go (stride>13).
- `scripts/simulate-physics-stuck.mjs` (`npm run simulate:physics-stuck`):
  etapy 1/2/3/4/5/10 × materiały × moce × pozycje, symetria nad
  kołkami, siatka prędkości/kątów, każdy moduł w każdym gnieździe,
  sticky/mirror/well × strefy × kierunki × ciepło × materiały,
  galaktyki i mutacje grawitacji.
- Test regresji w `tests/core.test.mjs` (symetria etap 1, moduły s1, pola).

## Testy raz na końcu

- physics-stuck: **cases=2215 failures=0** escapes=213
  maxAge=11,39 s (lekka kulka, legalny długi lot) maxStill=0,01 s,
  zero timeoutów 18 s.
- core: **164/164** (`node --test`, npm niedostępny w sesji).
- UI sim: **184/184**, wiring PASS (13/13).
- build-web OK 767905 znaków WASM; build-native --check OK.
- screenshots-real: ECONNRESET headless Chrome (środowiskowo, bez pomiaru).

Do potwierdzenia na telefonie Kamila: etap 1 kulki nie zamierają,
brak pionowych pętli na module środkowym.
