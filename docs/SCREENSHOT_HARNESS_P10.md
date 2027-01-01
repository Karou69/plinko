# Plinko P10 — screenshot harness: momenty GUI

Werdykt: ITERATE, nie final. Lokalnie nie ma źródeł gry (tylko APK P10
755584 B, którego nie uruchamiam), więc własnych screenshotów z kodu tu nie
wygeneruję. Poniżej harness gotowy do odpalenia po stronie z kodem/emulatorem
oraz analiza dwóch zrzutów Oli z telefonu (407_13_fadg.png, 408_14_v3ua.png).

## Glitche Oli potwierdzone na zrzutach

1. Tekst ucięty bez sygnału: „Otwórz kontrakty i porównaj stawkę, limit
   kulek, nagrodę oraz" — zdanie urwane, brak wielokropka/przycisku „więcej".
   Żeby zobaczyć całość, trzeba wciskać banner, a przy tym włącza się jeszcze
   coś (rozwinięty cel etapu z przyciskiem „Otwórz kontrakty →").
2. Rozciąganie/ściskanie planszy: po rozwinięciu tekstu banner rośnie, a
   plansza jest ściskana w pionie — kołki i pola stają się elipsami,
   proporcje stołu zmieniają się między zrzutami. Layout planszy zależy od
   wysokości bannera (flex ściska planszę), zamiast plansza mieć stały
   aspect-ratio, a banner zwijać się do limitu.
3. Duplikat nawigacji: rząd zakładek „Kontrakty | Idle 🔒 | Stół 🔒 |
   Drzewa 🔒 | Prestiż 🔒", a pod nim znowu „Kontrakty" i niżej „Stół" pod
   sobą — druga nawigacja/nagłówki paneli renderowane w przepływie strony.
4. Zablokowane zakładki nadal wyszarzone z tekstem „zablokowane", nie całe
   czarne + kłódka, jak chciał Kamil. Angielskie „Idle" w widocznym UI.
5. Dobrze: nagłówek nie nachodzi na status bar na telefonie Oli, AMOLED
   czarne tło, główna akcja „Przytrzymaj i puść" widoczna bez scrolla.

## Macierz momentów

Każdy moment × szerokość 360 i 412 × czcionka systemowa 100% i 130%
= 8 momentów × 4 warianty = 32 obrazy. Nazwa pliku:
`p10-<moment>-<360|412>-font<100|130>.png`, plus manifest JSON z hashem
commita, seedem, stanem zapisu i wynikiem asercji geometrycznych.

| Moment | Stan wejściowy | Co obraz ma dowodzić |
|---|---|---|
| fresh | nowy zapis, pierwszy start | cel serii i główna akcja ≤5 s, brak ściany tekstu |
| kontrakt | oferta kalibracyjna + aktywny kontrakt | liczba kulek nigdy undefined, koszt/nagroda/odmowa przed kliknięciem |
| locked | zakładki zablokowane | czarne + kłódka, warunek odblokowania po kliknięciu, brak wyszarzenia |
| banner | banner mutacji/celu zwinięty i rozwinięty | zwinięty ≤15% wysokości, ≤140 zn., ≤2 przyciski; rozwinięcie nie ściska planszy |
| Kontrakty | panel Kontrakty, podzakładka | ≤2500 zn./≤18 elementów, scroll zachowany po akcji |
| Stół | panel Stół „Graj" | ≤24 elementy, cele ≥48×48 dp |
| late | late game, duże liczby, wszystkie warstwy | liczby bez ellipsis, brak angielskich id, AMOLED #000 |
| offline | powrót z offline, raport + hipotezy | raport czytelny, brak trwałego unlocku bez aktywnej serii |

Determinizm: stały seed i fixture zapisu per moment, ten sam stan dla
360/412 i fontów; animacje zamrożone (rAF pauza), zegar zamrożony.

## Asercje geometryczne per obraz (PASS/FAIL, nie ocena wzrokowa)

- Safe area: nagłówek i dolne zakładki poza status barem/cutoutem/gestami.
- Banner zwinięty ≤15% wysokości ekranu; plansza i główna akcja bez scrolla.
- Plansza: stały aspect-ratio we wszystkich momentach; kołki okrągłe
  (stosunek osi 1,0 ±0,05), także po rozwinięciu bannera — to jest test
  glitcha rozciągania Oli.
- Tekst: 0 uciętych zdań bez wielokropka i affordance rozwinięcia; 0
  wystąpień undefined/NaN/Infinity; liczby w całości ze skrótem i jednostką.
- Nawigacja: dokładnie jeden rząd zakładek; 0 duplikatów „Kontrakty/Stół"
  pod zakładkami — test duplikatu Oli.
- Locked: tło #000 + kłódka; disabled z powodem; cooldown widoczny.
- Font 130%: bez ucięć, bez poziomego scrolla, cele nadal ≥48 dp.
- AMOLED: tło rgb(0,0,0) na obrazie, kontrast tekstu ≥4,5:1.
- Back/Escape/backdrop zamykają najwyższą warstwę (sekwencja 2 obrazów:
  przed/po), scroll panelu zachowany.

FAIL któregokolwiek obrazu = ITERATE; harness ma kończyć się exit 1,
nie drukować kryteriów z exit 0. Obrazy wymieniać między Muse razem
z manifestem, review 50/50 przed finalem, P11 bez przerw.
