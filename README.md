# Plinko Imperium: Reaktor

Rozbudowana gra incremental/idle o budowie stołu Plinko, kontraktach, cieple
reaktora, generatorach idle, wielu drzewach rozwoju, doktrynach prestiżu
galaktykach zmieniających fizykę, polach lokalnych, Łańcuchu Rezonansu
rekurencji lite, topologii stołu lite, skali prestiżu z politykami prostymi,
żywego stołu lite, ewolucji lite, klauzul kontraktów, frakcji i reaktorów,
fabryki stołów, snów i Kompilatora polityk, konstytucji i czasu, kolapsu
i atlasu, rynku i pogody, orbit/ech/wszechświatów oraz bossa Regulatora
(P0–P14 + Boss).

Plan przebudowy i decyzje projektowe: [`docs/REBUILD_PLAN.md`](docs/REBUILD_PLAN.md).

## Struktura

- `src/core.js` — czysta logika: stan, migracja zapisu, kontrakty, ekonomia,
  idle/offline, drzewa, prestiż, galaktyki i fizyka fallback JS.
- `src/game.js` — canvas, UI mobilne, wejście dotykowe, dźwięk i zapis.
- `src/game.css`, `src/index.html` — wygląd i szablon strony.
- `native/plinko_core.cpp` — natywny rdzeń fizyki C++20 (grawitacja, ściany,
  kolizje z kołkami), kompilowany do WebAssembly i osadzany w grze.
  Przy braku WASM gra używa fallbacku JS.
- `src/native-wasm.js` — wygenerowany rdzeń WASM w base64 (nie edytować ręcznie).
- `app/` — cienki shell Android WebView bez Compose/Firebase/Room.
- `tests/`, `scripts/simulate.mjs`, `scripts/benchmark.mjs`,
  `scripts/headless-check.mjs` — testy, symulacja balansu, benchmark JS/WASM
  i weryfikacja gry bez przeglądarki.

## Komendy

```bash
npm run build:native   # C++20 -> WASM (wymaga clang++ z NDK albo systemowego)
npm run build:native:strict # CI: brak clang++ = błąd, bez cichego starego WASM
npm run check:native   # hash źródła C++ i eksporty WASM
npm run build:web      # src/ -> dist/index.html + app/src/main/assets/index.html
npm test               # testy czystej logiki i migracji
npm run simulate       # symulacja fizyki i bota aktywnego gracza
npm run benchmark      # zgodność JS/WASM hot path + osobne pomiary wydajności
npm run headless       # start gry, migracja, zrzut, zapis i WASM bez przeglądarki
npm run simulate:personas # persony P1-P14+boss (monolit)
node scripts/simulate-personas.mjs p9 # jedna sekcja standalone (p1..p14, boss, p9-p14)
npm run simulate:personas-p9plus # sekcje P9-P14+boss bez czekania na P1-P8
npm run simulate:edges    # diagnoza presetów topologii (Puszek), warunki kontrolowane/dopasowane
npm run simulate:policies # diagnoza polityk P4 (Puszek), horyzonty 35/120/500/2000 kulek
npm run simulate:live-table # kryteria P5 żywego stołu (Puszek), API i progi pass/fail
npm run simulate:evolution # kryteria P6 ewolucji (Puszek), API i rodowód
npm run simulate:clauses # kryteria P7 klauzul kontraktów (Puszek), API na przyszłość
```

Android:

```bash
./gradlew :app:assembleDebug
# albo bez Gradle (sam aapt2/javac/d8/apksigner z SDK):
bash scripts/build-apk-manual.sh
```

APK nie zawiera natywnych bibliotek `.so` — rdzeń C++20 działa jako WASM
w WebView, więc ten sam APK działa na arm64 i innych architekturach.

## Zapis

Gra zapisuje się lokalnie pod kluczem `plinko_imperium_rebuild_v8`.
Stary zapis `plinko_imperium_ad_v7` nie jest kasowany: przy pierwszej migracji
gra kopiuje go do `plinko_imperium_ad_v7_backup` i przenosi część postępu
(monety w skali logarytmicznej, Iskry, Rdzenie, etap, osiągnięcia na części).
Migracja zobaczy stary zapis tylko przy tym samym pakiecie aplikacji, podpisie
i originie `file://` co poprzednia instalacja. Cloud backup Androida celowo
nie niesie localStorage WebView (`app_webview`), żeby stary backup nie cofał
postępu; device transfer na nowy telefon zapis przenosi, a ręcznie robi to
eksport/import w grze.

## Pola lokalne i Łańcuch Rezonansu (P0+P1)

Po drugim kontrakcie (razem z pierwszą mutacją, przed bossem) odblokowują się
pola lokalne: gracz za darmo wybiera prawo fizyki (lepki ładunek, zwierciadło,
studnia) i strefę stołu (lewa/środek/prawa). Kontur, glif i strzałki na planszy
pokazują strefę i kierunek; informacja nie opiera się tylko na kolorze.
Ręczna kulka przekraczająca granicę pola daje maks. 1 Odłamek Prawa
(zmiana prawa 8, przesunięcie poza interwencją 5).

Łańcuch Rezonansu nagradza ręczne serie: jeden widoczny warunek naraz
(granica pola, przeciwna strona, ciepło 35–75%, dwa moduły). Spełnienie +1
(cap 12), neutralna kulka bez zmiany, złamanie obniża łańcuch o połowę.
Łańcuch wydaje się na interwencje: obrót pola 3, przesunięcie do sąsiedniej
strefy 4, tarcza 4, zmiana warunku 3. Automatyka utrzymuje maks. 2 i nie
łamie ręcznego łańcucha; offline daje 0 i nie resetuje serii; bliźniaki/echo
nie farmią łańcucha ani odłamków.

Fundament P0: zapis v8 ma `schemaVersion`, namespace `layers.fields` /
`layers.chain` z flagami `enabled`, dziennik zdarzeń z przyczyną (maks. 40),
strumienie RNG per podsystem i helpery wielkich liczb. Nieznane namespace
z nowszego zapisu są zachowywane. Wyłączenie warstwy (prototypowo, przez
`setLayerEnabled`) zostawia grywalną bazę: odłamki konwertują się 4:1 na
części, przypisanie pola i wartość łańcucha trafiają do archiwum i wracają
po ponownym włączeniu bez duplikacji. Fizyka pól działa identycznie w JS
i WASM (`plinko_set_field`), co sprawdza benchmark parytetu.

## Rekurencja lite (P2)

Po pierwszym prestiżu albo przy 50 Iskrach odblokowuje się jeden głęboki slot.
Gracz wybiera go za darmo (przeniesienie kosztuje 3 Głębie). Ręczna kulka
w głębokim slocie wstrzymuje wypłatę: można wypłacić (+1 Głębia, chłodzenie,
slot otwarty) albo nurkować do fizycznego mini-stołu z 5 slotami. Mini-stół
dziedziczy blueprint stołu głównego: prawo pola działa w odwróconej strefie,
a zwierciadło nadal kosztuje 16% wartości za aktywację. Po mini-stole gracz
wypłaca albo schodzi na statystyczny poziom 2 (Zapaść/Powrót/Głębia/Echo/
Serce) z rozkładu korygowanego blueprintem, ciepłem i łańcuchem. Nurkowanie
pieczętuje głęboki slot na 2 ręczne kulki, sukces daje echo na następną kulkę,
porażka może złamać łańcuch. Głębię wydaje się na Echo (+18% następnej kulki,
4), Stabilizację (-25% ciepła i tarcza, 3) i przeniesienie slotu (3).
Polityki: pytaj zawsze, wypłacaj małe, nurkuj poziom 1, nurkuj do poziomu 2.
Automatyka, bliźniaki/echo, boss i offline nie wchodzą do rekurencji.

Histogram przed/po zmianie prawa pokazuje sampler rozkładów (160 widm, ten sam
seed przed i po), a przełączniki warstw w UI pokazują konwersję/archiwum przed
wyłączeniem: pola 4:1 na części, łańcuch do archiwum, rekurencja 10:1 na Iskry
z resztą Głębi i konfiguracją w archiwum. Baza i wcześniejsze warstwy zostają
grywalne po wyłączeniu każdej warstwy.

## Topologia stołu lite (P3) i diagnoza sticky

Diagnoza botów P3 pokazała, że lepki ładunek wygrywał głównie tłumieniem toru
i brakiem kosztu aktywacji, a nie kapem +18%: średni ładunek był ok. 4,4%.
Ładunek rośnie teraz malejąco z czasem w strefie, długie trzymanie osłabia
tłumienie i odwraca dryf, a powyżej 75% ciepła cap spada do +11% i trzymanie
słabnie. Kontrakty tras premiują prawa inne niż lepkie dodatkowym Spoiwem.
Po strojeniu optymalne prawo per seed: sticky 10/24, mirror 5/24, well 9/24.

Po 3 wejściach w głęboki slot albo przy 100 Iskrach odblokowuje się topologia:
moduły są węzłami, gracz łączy maks. 5 krawędzi, stawia jedną membranę
jednokierunkową i wybiera presety Lejek środka / Trasy krawędzi / Zygzak albo
układa krawędzie ręcznie. Kulka trafiająca węzeł dostaje impuls wzdłuż
krawędzi; powtarzanie trasy przeciąża ją (słabszy impuls, więcej ciepła),
a membrana odbija kulki idące pod prąd. Histogram 160 widm pokazuje rozkład
i udział tras co najmniej 2 krawędzi przed zastosowaniem presetu. Blueprinty
A/B/C zapisują układy, kontrakty tras (środek/krawędzie/zygzak) płacą Spoiwem
i częściami, a Spoiwo wydaje się na zmianę układu, membranę i odciążenie tras.
Automatyka, bliźniaki/echo, boss i offline nie farmią Spoiwa. Wyłączenie
warstwy konwertuje Spoiwo 5:1 na części, a reszta Spoiwa, krawędzie, membrana,
blueprinty i kontrakt trasy trafiają do archiwum i wracają bez duplikacji.

## Skala prestiżu i polityki proste (P4) oraz diagnoza edges

Edges dostał własną tożsamość bez nerfa funnel/zigzag: zewnętrzna krawędź
(szyna brzegowa) ładuje kulkę i odbija ją do środka, membrana brzegowa działa
jak zawór do środka, kontrakt trasy krawędzi daje +1 Spoiwo i -4% ciepła,
a skrajny slot po co najmniej 2 szynach ma podłogę wypłaty z capem serii.
Przeciążenie kasuje odbicie. Funnel = monety/środek, zigzag = łańcuch/wariancja,
edges = Spoiwo/części/chłodzenie. Diagnoza Puszka: `docs/EDGES_DIAGNOSIS_P3.md`,
`npm run simulate:edges`.

Po 2 prestiżach, przy 150 Iskrach albo po 3 kontraktach tras odblokowuje się
skala prestiżu: paczki 1/10/100/1000 statystycznych cykli imperium rozwiązują
się aktywną serią ręcznych kulek (nie offline, nie automatyką), a cztery polityki
proste (Strażnik bramek, Sprinter paczek, Kartograf tras, Archiwista cykli)
zmieniają progi 8/16/28, bramki boss/mutacja/galaktyka/trasa/rekurencja,
politykę rekurencji i limity automatyki. Bramka zatrzymuje paczkę z widoczną
przyczyną; raport imperium zastępuje animacje resetów. Wyłączenie warstwy
konwertuje Cykle 5:1 na Iskry, a reszta Cykli, polityka, próg i aktywna paczka
trafiają do archiwum i wracają bez duplikacji.

Jedna definicja decyzji w symulacjach: świadomy wybór zmieniający konfigurację,
ryzyko albo następną kulkę; sam rzut, losowy aim, automatyka i fizyka nie liczą
się. Raportujemy decyzje/35 ręcznych kulek i osobno interwencje/35.

## Żywy stół lite (P5) oraz diagnoza polityk

Diagnoza polityk Puszka (`docs/POLICY_DIAGNOSIS_P4.md`,
`npm run simulate:policies`) pokazuje, że archiwista nie jest martwy:
w długim horyzoncie wygrywa Iskry/100 i medianę cyklu, a sprinter wygrywa
szybkość cykli, nie Iskry/100. Bramki w skrypcie dają 0, bo prognoza paczki
nie zwraca `gateStops`; mediana jest medianą na cykl. Wniosek Pareto zostaje:
archiwista = długi horyzont/mediana, sprinter = szybkość, strażnik =
bezpieczeństwo bramek, kartograf = trasy.

Po 2 prestiżach, przy 200 Iskrach, po 2 kontraktach tras albo 10 cyklach
skali stół staje się organizmem. Nastrój (spokojny, zadowolony, głodny,
niespokojny, oparzone, senny) wynika z jawnych zmiennych: sytości,
oparzenia, odcisku slotu, snu i Więzi; UI pokazuje dwie główne przyczyny
i przewidywaną reakcję. Gracz wybiera postawę Karmienie/Tresura/Leczenie,
a stół pokazuje jedną prośbę o znanym warunku (różnorodna seria, seria
przepływu albo chłodna seria). Spełnienie daje Więź i zasób postawy,
niespełnienie nie karze i zostawia powrót po porażce. Więź wydaje się na
ukojenie, kotwicę odcisku i obudzenie stołu. Sen offline obniża oparzenie
i nie farmi Więzi ani próśb; moduł przestawia się tylko po zapowiedzianym
planie i zgodzie gracza, bez znikania modułów. Wyłączenie warstwy konwertuje
Więź 5:1 na części, a reszta Więzi, pamięć, prośba i plan snu trafiają do
archiwum i wracają bez duplikacji.

Kryteria P5 Puszka: `docs/LIVE_TABLE_CRITERIA_P5.md`, `npm run simulate:live-table`. API: `liveTableUnlocked`, `liveTableConfig`, `previewLiveTableChange` (prognoza przed/po na tym samym seedzie), `applyLiveTableChange`, `setLayerEnabled(state,"liveTable",enabled)`; namespace `layers.liveTable` z polami mode/pendingChange/announcedAt/failures.

Persony P5 Puszka: `docs/P5_PERSONAS.md`.

## Ewolucja lite (P6)

Po 3 prestiżach, przy 300 Iskrach, po 3 prośbach żywego stołu albo 25 cyklach
skali populacja kulek staje się ekosystemem. Sześć cech (Biegacz krawędzi,
Serce środka, Drapieżnik ciepła, Chłodna krew, Tkacz tras, Zapylacz pola)
rośnie z mierzalnego zachowania stołu: slotów, ciepła, tras topologii i pola.
Pięć dowodów cechy budują zapowiedziany wybór generacji z jawnym rodzicem,
przyczyną i szansą dziedziczenia. Gracz hoduje, stabilizuje za biomasę,
ryzykuje skok z zapowiedzianą stratą albo celowo odrzuca cechę; przycięcie
linii jest odwracalne. Porażka hodowli nic nie zabiera i daje biomasę na
powrót w następnej generacji. Automatyka nie buduje dowodów, offline daje
tylko hipotezę. Wyłączenie warstwy konwertuje biomasę 5:1 na części, a reszta
biomasy, cechy, rodowód i zapowiedziany wybór trafiają do archiwum.

Kryteria P6 Puszka: `docs/EVOLUTION_CRITERIA_P6.md`, `npm run simulate:evolution`.
API: `evolutionUnlocked`, `evolutionConfig`, `previewEvolution`,
`applyEvolutionChoice`, `setLayerEnabled(state,"evolution",enabled)`;
namespace `layers.evolution` z polami generation/traits/parents/pendingChoice/
decisions/interventions/failures/recoveries/lastOutcome/archived.

Koszt stabilizacji rośnie z generacją i różnorodnością populacji.

## Klauzule kontraktów (P7) oraz kryteria P8/P9

Po 3 generacjach ewolucji, 12 kontraktach, przy 400 Iskrach albo po
4 prestiżach kontrakt staje się umową o regułach. Gracz negocjuje maks.
3 aktywne klauzule różnych typów z katalogu 13 reguł (zakazy, pasma ciepła,
trasy, sekwencje, limity, obowiązki, terytorium pola/środka). Każda oferta
pokazuje warunek, nagrodę, karę, czas, prognozę z samplera rozkładu stołu i to,
jaką decyzję zmienia w serii: aim, materiał, pole, topologię albo
interwencję. Kombinacja klauzul dzieli premię, kara zostaje pełna, więc
przyjmowanie wszystkiego nie jest optimum. Odmowa negocjacji bez kary jest
realną strategią. Złamana miękka klauzula nie kończy kontraktu ani nie
kasuje buildu; powrót możliwy w tej samej albo następnej serii. Spełnienie
daje premię monet i Precedens (cap 99). Wyłączenie warstwy konwertuje
Precedensy 5:1 na części, aktywne/oferowane klauzule trafiają do archiwum,
aktywny kontrakt dokańcza się na bazowych zasadach.

Kryteria P7 Puszka: `docs/CONTRACT_CLAUSES_CRITERIA_P7.md`,
`npm run simulate:clauses`. API: `contractClausesUnlocked`,
`contractClausesConfig`, `previewContractClause(state, clauseId)`,
`applyContractClause(state, clauseId)` (id / `refuse:id` / `remove:id` /
`refuse-all`), `setLayerEnabled(state,"contractClauses",enabled)`;
namespace `layers.contractClauses` z polami active/offered/decisions/
interventions/failures/recoveries/lastOutcome/archived oraz precedent/
accepted/refused/fulfilled/brokenTotal.

## Frakcje i reaktory statystyczne (P8) oraz kryteria P9/P10

Przy 6 Precedensach, po 6 spełnionych klauzulach, po 5 prestiżach, przy
600 Iskrach albo 100 cyklach skali kontrakt staje się terytorium. Cztery
frakcje (Tkacze Tras, Strażnicy Żywego Stołu, Negocjatorzy Klauzul,
Archiwiści Cykli) mają popyt, tabu i własną akcję za Wpływ; żadna nie jest
mnożnikiem. Neutralny Wolny Stół nie ma tabu, ma o 20% węższy rozrzut
reaktora i co trzecia odmowa negocjacji daje mu Precedens. Zobowiązanie
trwa 35 ręcznych kulek; zmiana kosztuje Precedensy i biomasę (ujście walut
capowanych w endgame), zdrada w trakcie zobowiązania kosztuje podwójnie,
Wpływ starej frakcji spada o połowę. Konflikt (Wpływ poniżej zera) nie
kasuje buildu; powrót popytem frakcji albo neutralnością.

Reaktor statystyczny to paczka 10/100/1000 cykli z prognozą średnia/
mediana/rozrzut p10–p90 i ryzykiem safe/balanced/wild. Koszt ujścia:
Precedensy i biomasa. Fragmenty rozwiązuje wyłącznie aktywna seria
ręcznych kulek, a wydajność serii (sloty, trasy, pasmo ciepła) przesuwa
wynik; automatyka i offline nie farmią ani reaktora, ani Wpływu. Słaby
fragment poniżej prognozy p10 to porażka bez kasowania buildu. Wyłączenie
warstwy konwertuje Wpływ 5:1 na części, frakcja, zobowiązanie i reaktor
trafiają do archiwum.

Kryteria P8 Puszka: `docs/FACTIONS_REACTORS_CRITERIA_P8.md`,
`npm run simulate:factions`. API: `factionsUnlocked`, `factionsConfig`,
`previewFaction`, `applyFaction` (id frakcji / `neutral` / `action`),
`previewStatisticalReactor`, `applyStatisticalReactor`,
`setLayerEnabled(state,"factions",enabled)`; namespace `layers.factions`
z polami faction/standing/reactor/decisions/interventions/failures/
recoveries/lastOutcome/archived.

## Fabryka stołów lite (P9) oraz naprawy ekonomii P8

Po 100 cyklach reaktora, 2 paczkach reaktora, po 6 prestiżach, przy
900 Iskrach albo 36 kontraktach blueprint gracza (pole, topologia,
moduły, głęboki slot, cechy ewolucji, frakcja — ten sam co stół główny
i rekurencja) ląduje na taśmie. Pięć profili linii (Ostrożna,
Zrównoważona, Szybka, Tkacka pod trasy Tkaczy, Chłodna pod żywy stół
Strażników) łączy tempo, materiał i kontrolę jakości; prognoza partii
10/50/200 z samplera blueprintu pokazuje jakość średnią, rozrzut
p10–p90, szansę i przyczynę wady oraz koszt ujścia (części, Precedensy,
biomasa, monety, Iskry). Partię testuje wyłącznie aktywna seria
ręcznych kulek pod profil linii; potem gracz wysyła (monety, części,
Marka, certyfikat Wpływu Tkaczy/Strażników), złomuje z odzyskiem albo
przerabia raz z ponownym testem. Wadliwa wysyłka to reklamacja i
Marka −1 bez kasowania buildu; powrót złomem/przeróbką/dobrą wysyłką.
Automatyka nie testuje, offline daje tylko hipotezę jakości, odmowa
fabryki bez kary jest realną strategią. Wyłączenie warstwy konwertuje
Markę 5:1 na części, linia/blueprint/partia trafiają do archiwum.
Panel Kontraktów ma zwijane sekcje (`<details>`, summary 48 px,
przyciski 52 px), AMOLED jest domyślny.

Naprawy audytu ekonomii P8 (testy regresji w `tests/core.test.mjs`):
toggle frakcji konwertuje Wpływ raz (archiwum tylko reszta), spam
odmów klauzul nie farmi Precedensu ani oferty (odmowa raz na kontrakt,
accept tylko z oferty, remove kosztuje Łańcuch, Precedens maks. 2 i
tylko przy sukcesie), wiek offline cofa się proporcjonalnie (zrzut
2 min, wygrana 1 h, porażka 15 min), paczki 100/1000 kosztują Cykle
powyżej zwrotu i Iskry, kulki rosną z rozmiarem, próg polityki obniża
średnią i zwęża rozrzut, Sprinter nie dominuje, porażki reaktora są
realne (safe 4%, balanced 9%, wild 20%) i zgodne z prognozą, koszt
zmiany frakcji capowany, akcje frakcji bez efektu blokowane przed
wydaniem Wpływu, higiena zapisu (kolejka paczki ≤1000, need reaktora
7–14, chunk ≤100).

Kryteria P9 Puszka: `docs/FACTORY_CRITERIA_P9.md`,
`npm run simulate:factory`. API: `factoryUnlocked`, `factoryConfig`,
`previewFactory(state, {size, profile})`, `applyFactoryChoice`
(`line:<profil>` / `batch:<10|50|200>[:profil]` / `ship` / `scrap` /
`rework` / `refuse`), `setLayerEnabled(state,"factory",enabled)`;
namespace `layers.factory` z polami enabled/unlockedEver/blueprintId/
lines/decisions/interventions/failures/recoveries/lastOutcome/archived.

Kryteria kolejnych etapów i finalu Puszka (bez zmian treści):
P10 `docs/DREAMS_POLICY_COMPILER_CRITERIA_P10.md` (`simulate:dreams`),
P11 `docs/CONSTITUTION_TIME_CRITERIA_P11.md` (`simulate:constitution`),
P12 `docs/COLLAPSE_ATLAS_CRITERIA_P12.md` (`simulate:collapse`),
P13 `docs/MARKET_WEATHER_CRITERIA_P13.md` (`simulate:market`),
P14 `docs/ORBITS_ECHOES_CRITERIA_P14.md` (`simulate:orbits`),
final `docs/FINAL_PRODUCT_CRITERIA.md` (`simulate:final`),
UI `docs/UI_FINAL_CRITERIA.md` (`simulate:ui-final`),
ekonomia `docs/ECONOMY_FINAL_CRITERIA.md` (`simulate:economy-final`),
save/APK `docs/SAVE_APK_FINAL_CRITERIA.md` (`simulate:save-apk`),
onboarding `docs/ONBOARDING_UNLOCK_CRITERIA.md` (`simulate:onboarding`),
wydajność `docs/PERFORMANCE_BATTERY_CRITERIA.md` (`simulate:performance`),
regresje exploitów `docs/EXPLOIT_REGRESSION_CRITERIA.md`,
test telefonu `docs/PHONE_TEST_ALEKSANDRA.md`. Cap bramek epizodów
to 260 z P8 (nie 273 z P7), także w kryteriach P11.
