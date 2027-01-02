# RAPORT DEBUG10 — persony P12–P14 + boss standalone

Baza: `bc17dea` (Debug9). Wersja po fixach: 2.25.0 / versionCode 28.
**Final NIE ogłoszony** — werdykt final tylko wspólnie Muse Kamila + Puszek
po review 50/50 (`simulate:final`: FINAL NIE UZNANY, bloker 12).
Workflow GitHuba nietknięty. APK tylko lokalnie, nie wysłany Kamilowi.

## Persony standalone (selektor)

`node scripts/simulate-personas.mjs p12-p14,boss` (alias:
`npm run simulate:personas-p12-boss`) — OK w 1,4 s, przed i po fixach,
liczby bez zmian (fixy nie ruszają balansu person):

- P12 kolaps+atlas: wygrane refuse 32/80, diversity 39, cool 5, route 4,
  edge 0, adaptive 0; średnie refuse 12,00 / diversity 12,08 / adaptive 12,01.
  Ablacja 11,99 vs 11,90 (+0,8%). KEEP warunkowy.
- P13 rynek+pogoda: refuse 10, sell 8, buy 0, hedge 11, ride 26, adaptive 25;
  średnia adaptive 16,92 najlepsza, ride 14,83 najgorsza mimo wygranych.
  Ablacja 16,78 vs 15,00 (+11,9%). KEEP warunkowy.
- P14 orbity+echa+wszechświaty: refuse 24, edge 7, hot 10, adaptive 39,
  cool/route 0; średnia refuse 11,00 > adaptive 10,95. Pareto trasy TAK
  (Spoiwo 4,55 vs maks inne 3,25, wynik trasy 8,67). Ablacja +0,9%.
  KEEP warunkowy.
- Boss Regulatora: refuse 18, center 17, edge 10, cool 10, diversity 18,
  adaptive 7; średnie refuse 10,96 vs adaptive 12,42. Ablacja 12,41 vs
  10,92 (+13,6%). KEEP warunkowy.

Słaby punkt do wspólnej decyzji z Puszkiem (nie ruszany w Debug10, bo to
balans, nie bug): P12/P14 odmowa wygrywa 40%/30% i ma średnią równą/lepszą
od strategii aktywnych, ablacja <1% — warstwy są prawie opcjonalne.
P13 buy nigdy nie wygrywa w personach (patrz arbitraż niżej).

## Znalezione i naprawione

1. **Exploit: darmowy cykl postaw pogody ride↔none** farmił decyzje
   (40 decyzji / 0 części / 0 kulek) i odblokowywał P14 przez
   `weather.decisions>=2` bez grania. Fix: zmiana postawy zawsze wolna
   (gracz nie jest uwięziony w ride +5% ciepła), ale decyzja/odmowa
   liczy się raz na 35 ręcznych kulek (`manualBallsAtDecision`, sanitize
   dla starych zapisów).
2. **Spam odmów rynku po transakcji**: guard miał warunek
   `tradesLeft===3`, po 1 transakcji odmowa liczona bez limitu
   (20/20). Fix: guard bez tego warunku, jedna odmowa na 35 kulek.
3. **Preview ≠ kod (P13)**: previewWeather pokazywał schronienie
   4 części / kotwicę 3 / jazdę +4% i część co 18; kod: 3 / 2 / +5% i
   co 24. Fix: preview budowany z `WEATHER_STANCES`, nie hardcode.
4. **Hedge preview ≠ kod**: preview „płaci różnicę”, kod płaci różnicę ×3
   (np. epoka 1: spadek 34→15 = 57 monet za 1 część). Fix: preview ×3.
5. **Boss: ukryta nagroda +12** dla edge_tax/diversity_audit przy tekście
   preview i wyniku „+8 części”. Fix: tekst dynamiczny +12/+8.
6. **Boss: focus w audycie różnorodności** kosztował 3 części i nic nie
   robił (trafienia = różne sloty, focus nigdy nie schodził). Fix:
   odrzucany bez kosztu z wyjaśnieniem, preview to zapowiada.
7. **Echo różnorodności**: warunek „cel 5 z 7” przy target 6 — preview
   mówił jednocześnie 5 i 6. Fix: tekst warunku 6 z 7 (balans bez zmian).
8. **Wpis atlasu znikał**, gdy kolaps kończył się przy wyłączonym
   atlasie: sukces nie zapisywał wpisu, re-enable nadpisywał entries
   archiwum. Fix: wpis trafia do `archived.entries`.
9. **Import hedge z fałszywą ceną**: sanitize capował cenę do 999, więc
   edytowany zapis z hedge price=999 płacił ~2950 monet przy zmianie
   epoki. Fix: hedge/lastTrade przeżywają sanitize tylko z prawdziwą
   ceną swojej epoki; prawdziwy hedge nadal wraca po save-kill.
   Przy okazji: archiwalny aktywny wpis atlasu bez odkrycia kasowany.

## Świadomie zostawione (do review z Puszkiem)

- **Arbitraż między epokami rynku**: następna cena jest jawna, więc
  kupno 15 części pod znany wzrost to gwarantowany zysk (najlepszy
  przypadek epoki 0–59: epoka 18, kupno 18 → sprzedaż 38, +300 monet).
  To konsekwencja jawnej prognozy z kryteriów P13 i skala jest mała
  wobec ekonomii P13 (dziesiątki tys. monet); persony buy i tak nie
  wygrywają. Zmiana (ukrycie dokładnej następnej ceny) łamałaby
  kryteria — decyzja wspólna, nie jednostronna.
- **Screenshoty 360×640 font130**: tytuł, statystyki, materiały,
  przycisk rzutu i zakładki ucinane ellipsis. To celowa ochrona
  planszy (min 120×183 przy insets), harness przechodzi; ocena, czy
  czytelność wystarcza, należy do testu na telefonach Kamila/Oli.

## Weryfikacja

- `npm test`: 144/144 (nowy test Debug10).
- `simulate:exploits`: 62 PASS (5 nowych przypadków Debug10).
- Kryteria P12/P13/P14/boss, gap-reporty person P12/P13/P14,
  boss-personas, screenshot harness 32: OK.
- Screenshoty prawdziwe: 44 PNG (40+4 insets) przed i po fixach,
  `/tmp/plinko-ss-debug10b`, SCREENSHOTS REAL OK; obejrzane wzrokowo
  panel/late/trees 360×640 f130.
- `simulate:final`: checklist OK, FINAL NIE UZNANY (bloker 12).
- Build web: dist + asset 712130 znaków, WASM tak.
- APK lokalnie: `app/build/outputs/apk/debug/app-debug.apk`, 770K,
  cert SHA-256 zgodny z install-over
  (78e71f03…b214), activity w DEX, asset obecny,
  sha256 APK: c4bf5a2b5ab0320debded38112b68143a68ff3f9ca3a7f53e841061066a25721.
  Test na telefonie: brak (nie wysyłano).
