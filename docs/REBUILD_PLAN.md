# Plinko Imperium — plan przebudowy „Reaktor”

## Decyzja

Nie dokładamy kolejnych systemów do obecnej gry. Przebudowujemy ją z zalewu kulek
i kupowania mnożników na grę o **rzadkiej kulce, budowie stołu, kontraktach i ryzyku
przegrzania**. Fizyka nadal jest sercem gry, ale gracz ma nią zarządzać, a nie tylko
patrzeć, jak automat zarabia.

Robocza nazwa przebudowy: **Plinko Imperium: Reaktor**.

## Diagnoza obecnej wersji

1. **Tempo zabija decyzje.** Magazyn 25 kulek, regeneracja 3,5 s, strumień do 18/s
   i limit 140 aktywnych kulek sprawiają, że pojedyncza kulka nie ma znaczenia.
2. **Optymalna strategia jest nudna.** Najczęściej opłaca się kupić najtańsze
   ulepszenie i puścić więcej kulek. Wybór rzadko może się nie opłacić.
3. **Automatyzacja zastępuje grę za wcześnie.** Auto-strumień, auto-ulepszacz,
   auto-etap i auto-prestiż usuwają kolejne decyzje zamiast otwierać nowe.
4. **Prestiż i galaktyki są głównie kolejnymi mnożnikami.** Nie wymuszają zmiany
   stylu gry ani budowy innego stołu.
5. **Eventy i wyzwania są doklejone.** Kosmetyczny sklep eventowy nie zmienia toru
   kulki, a wyzwania nie są główną drogą progresji.
6. **Nie ma kosztu błędu.** Zły zrzut co najwyżej zarabia mniej. Nie ma przegrzania,
   zużycia modułów, stawki kontraktu ani powodu, żeby czasem nie rzucać.
7. **Stół nie należy do gracza.** Modyfikatory są procentami w panelu, a nie
   fizycznymi elementami ustawianymi na planszy.

## Nowa pętla

### Minuta: jedna kulka ma znaczenie

- Start: magazyn **6 kulek**, regeneracja **1 co 10 s**, maksymalnie **3 aktywne**,
  ręczny zrzut z krótką blokadą po rzucie. Nie ma strumienia na starcie.
- Gracz ustawia pozycję emitera przeciąganiem po planszy albo suwakiem.
- Przytrzymanie przycisku zrzutu ładuje moc. Większa moc daje szybszy, bardziej
  wartościowy lot, ale zwiększa rozrzut i ciepło.
- Przed zrzutem wybiera materiał kulki z ograniczonego zapasu:
  - **Standardowa** — przewidywalna, podstawowa wypłata.
  - **Ciężka** — mniej odbija się na boki, przebija przez słabe przeszkody,
    lepiej trzyma linię, ale gorzej buduje wartość na wirnikach.
  - **Lekka** — dłużej lata i lepiej zbiera premie z przeszkód, ale łatwo ją
    wyrzuca na krawędź.
  - **Miedziana** — droższa, stabilizuje tor po zderzaku i daje premię za sekwencje.
- Każdy zrzut i mocne odbicia podnoszą **ciepło reaktora**. Ciepło zwiększa wypłatę,
  ale zwiększa rozrzut emitera i niestabilność modułów. Przy 100% następuje
  przegrzanie: blokada zrzutów, uszkodzenie modułów i utrata części postępu
  kontraktu. Gracz może poczekać, trafić moduł chłodzący albo użyć awaryjnego
  upustu kosztem kulki.
- Kulka buduje wartość na przeszkodach, a slot na dole ją realizuje. Środek płaci
  najlepiej, krawędzie słabo albo wcale w trudniejszych warunkach.

Decyzja co kilka sekund brzmi więc: **rzucić teraz czy schłodzić, jaką kulkę poświęcić,
jaką moc wybrać i czy ryzykować kontrakt**.

### 15 minut: kontrakt i pierwszy własny stół

- Zamiast bezcelowego farmienia gracz wybiera **1 z 3 kontraktów**. Kontrakt ma
  stawkę, limit kulek, warunek i nagrodę. Przykłady:
  - traf sekwencję zderzak → wirnik/bramka → środek;
  - zdobądź określoną liczbę monet w limicie kulek;
  - traf środek określoną liczbę razy i nie przekrocz limitu krawędzi;
  - ukończ zlecenie, utrzymując ciepło w strefie ryzyka;
  - użyj konkretnego materiału i osiągnij cel toru.
- Porażka zabiera stawkę. Sukces daje monety, **części** do budowy modułów,
  a czasem **schemat** odblokowujący nowy moduł albo materiał.
- Na planszy są fizyczne gniazda. Gracz stawia w nich moduły: zderzak, bąbelek,
  bramkę, wirnik, kieszeń, portal, chłodnicę, magnes i rozdzielacz. Moduły mają
  ładunek/zużycie i koszt naprawy. Przestawianie jest darmowe między kontraktami,
  ale zablokowane w trakcie boss-kontraktu.
- Pierwszy kwadrans ma dać: pierwszy kontrakt, pierwszy moduł postawiony ręcznie,
  pierwszy wybór wykluczającego ulepszenia i pierwszą porażkę, która czegoś uczy,
  ale nie kasuje postępu.

### Godziny: etapy, bossowie, doktryny i galaktyki

- Etap kończy **boss-kontrakt** z regułą zmieniającą fizykę lub ekonomię:
  węższy środek, podatek od krawędzi, silniejsza grawitacja, ruchome blokady,
  zakaz chłodzenia, limit materiału, wymagana sekwencja.
- Ulepszenia występują w parach wykluczających się wyborów, np. większy magazyn
  albo szybsza regeneracja; lepsze chłodzenie albo większa premia za ciepło;
  celownik albo moc. Zmiana wyboru kosztuje części, więc build ma znaczenie.
- **Prestiż** nie jest tylko resetem za mnożnik. Przy prestiżu gracz wybiera
  doktrynę na kolejny bieg:
  - **Kontroler** — mniejszy rozrzut i lepsze kontrakty precyzyjne, niższa premia
    za ciepło.
  - **Hazardzista** — duża premia za gorący reaktor, większa niestabilność.
  - **Inżynier** — trwalsze i tańsze moduły, lepsza budowa stołu.
  - **Alchemik** — tańsze i mocniejsze kulki specjalne, słabsze standardowe.
- **Galaktyki** zmieniają zasady fizyki i cel biegu, a nie tylko liczby:
  Szklana, Magnetyczna, Ciężka i Bliźniacza. Ukończenie celu galaktyki daje Rdzeń.
- Automatyzacja jest późną nagrodą za Rdzeń. Auto-zrzut działa wolno, ma limit
  ciepła, nie używa kulek specjalnych, zarabia mniej i wymaga ustawienia polityki.
  Pomaga w farmieniu monet, ale nie wykonuje kontraktów sekwencji za gracza.

## Ekonomia i docelowe czasy

Liczby startowe są punktem wyjścia do symulacji, nie obietnicą balansu:

| Element | Start / cel |
|---|---:|
| Magazyn kulek | 6 |
| Regeneracja | 1 / 10 s |
| Aktywne kulki | maks. 3 na starcie |
| Ręczny zrzut | blokada ok. 1,2 s |
| Średnia wypłata zwykłej kulki na starcie | ok. 6–10 monet przy dobrym celowaniu |
| Pierwszy kontrakt | dostępny od razu, ukończenie ok. 3–5 min |
| Pierwszy moduł | ok. 4–7 min |
| Pierwszy wykluczający wybór | ok. 8–12 min |
| Etap 2 | ok. 15–25 min aktywnej gry |
| Pierwszy boss z realną regułą | ok. 25–40 min |
| Pierwszy prestiż | ok. 45–75 min aktywnej gry; kolejne warstwy (galaktyki/Rdzenie) na godziny |
| Automatyzacja | dopiero po prestiżu/galaktyce, nie w pierwszej godzinie |

Zasady ekonomii:

- Monety służą do stawek, napraw i ulepszeń biegu.
- Części służą do modułów i kulek specjalnych, więc gracz wybiera między budową
  stołu a jednorazową przewagą.
- Schematy odblokowują nowe decyzje, a nie tylko +X%.
- Iskry kupują trwałe wybory doktrynalne; Rdzenie otwierają automatyzację i reguły
  galaktyk.
- Offline regeneruje tylko kulki, schładza reaktor i kończy naprawy do limitu.
  Nie farmi monet ani kontraktów.

## Co usuwamy, łączymy albo przerabiamy

- **Usuwamy** auto-strumień jako wczesny przycisk, auto-ulepszacz, auto-etap,
  auto-prestiż i kosmetyczny sklep eventowy.
- **Eventy** zastępują opcjonalne anomalie kontraktu: gracz świadomie przyjmuje
  trudniejszą regułę za lepszą nagrodę albo odrzuca ją bez kary.
- **Wyzwania** wplatamy w kontrakty i bossów zamiast osobnej listy prób.
- **Combo** przestaje być darmowym mnożnikiem za szybkie klikanie. Zastępuje je
  ciepło: premia rośnie razem z ryzykiem.
- **Modyfikatory stołu** zamieniamy w fizyczne moduły w gniazdach.
- **Badania** zamieniamy w wykluczające się wybory builda.
- **Osiągnięcia** zostają jako dziennik i małe, ograniczone nagrody, nie główne
  źródło mocy.

## Architektura implementacji

Źródła dzielimy na pliki, a build składa je deterministycznie bez ciężkich zależności:

- `src/core.js` — czysta logika: stan, migracja, kontrakty, ekonomia, fizyka,
  ulepszenia, prestiż i galaktyki. Działa też w Node do testów i symulacji.
- `src/game.js` — canvas, wejście dotykowe, UI, dźwięk i zapis.
- `src/game.css` — układ mobilny.
- `src/index.html` — szablon strony.
- `scripts/build-web.mjs` — składa `dist/index.html` oraz Android asset
  `app/src/main/assets/index.html` z tych samych źródeł.
- `scripts/simulate.mjs` — symulacja ekonomii i fizyki dla strategii gracza.
- `tests/core.test.mjs` — testy migracji i czystej logiki.

Zapis przebudowy ma osobny klucz i wersję. Stary zapis `plinko_imperium_ad_v7`
nie jest kasowany; migracja przenosi rozsądną część postępu: monety w skali
logarytmicznej, Iskry, Rdzenie, najwyższy etap w ograniczonym zakresie, osiągnięcia
zamienione na części i kulki. Uszkodzony zapis ma dać nową grę, nie crash.

## Ryzyka balansu

- Za wolna regeneracja zamieni trudność w czekanie. Dlatego kontrakty mają nagradzać
  decyzje, a porażka nie może blokować gry na długie minuty.
- Za mocne ciepło zrobi z przegrzania jedyną strategię. Premia ma rosnąć wolniej
  niż rozrzut i koszt uszkodzeń.
- Za silny moduł w jednym gnieździe stworzy jeden oczywisty układ. Bossowie
  i kontrakty mają wymuszać przebudowę stołu.
- Za tanie kulki specjalne usuną wybór materiału. Ich koszt w częściach ma konkurować
  z budową modułów.
- Automatyzacja nie może wykonywać najlepszej strategii. Ma ograniczenie ciepła,
  niższą wypłatę i zakaz kulek specjalnych.

## Kryteria testu Kamila

1. Pierwsza minuta: czy jedna kulka jest czytelna i czy chce się celować, zamiast
   trzymać przycisk.
2. Pierwsze 15 minut: czy kontrakt, moduł i wybór ulepszenia zmieniają sposób gry.
3. Ryzyko: czy przegrzanie i porażka kontraktu bolą, ale nie frustrują tak, żeby
   wyłączyć grę.
4. Budowa stołu: czy przestawienie modułu faktycznie zmienia tor i strategię.
5. Telefon: czy plansza, przyciski i panele działają w pionie bez ściany tekstu.
6. Długi cel: czy po etapie 2 widać kolejny boss, doktrynę i galaktykę jako cele,
   a nie tylko większą liczbę monet.

## Doprecyzowanie: incremental/idle i natywny rdzeń

Kamil doprecyzował: gra ma pozostać wyraźnie **incremental/idle**, bardzo
rozbudowana, z wieloma różnymi drzewami, oraz miejscami przepisana na C++20/Rust
dla szybkości. To zmienia nacisk, ale nie kasuje kontraktów i ryzyka: aktywna gra
ma dawać przewagę przez decyzje, a idle ma budować długi łuk progresji.

### Warstwy idle i drzewa

- **Generatory idle** od etapu 2: podajniki, sortownie, rafinerie, laboratoria
  i fabryki części. Koszt rośnie wykładniczo, kamienie milowe podwajają produkcję,
  a ciepło reaktora i doktryna zmieniają wydajność. Idle zarabia głównie monety
  i powoli części; nie wykonuje kontraktów ani bossów.
- **Drzewo badań** za monety, resetowane przy prestiżu: gałęzie fizyki, ekonomii
  i reaktora, z wymaganiami wstępnymi. Odblokowuje m.in. auto-zrzut z polityką.
- **Drzewo Iskier** za prestiż, trwałe: magazyn, offline, kontrakty, doktryny.
- **Drzewo Rdzeni** za galaktyki: automatyzacja, dłuższy offline, bliźniacze kulki,
  reguły zmieniające fizykę.
- **Doktryny** mają własne poziomy doświadczenia z kolejnych biegów.
- **Mistrzostwo modułów i materiałów**: używanie zderzaka, chłodnicy, ciężkiej
  kulki itd. daje XP i poziomy z odrębnymi efektami, więc build rośnie z gry,
  a nie tylko z zakupów.
- **Nagrody wyzwań/bossów** dają żetony do osobnego drzewa wyzwań.
- **Offline**: do 6 h bazowo, 9 h z Długą nieobecnością i 12 h z Głębokim offline; wydajność rośnie z badaniami,
  Iskrami i Rdzeniami. Po powrocie gra pokazuje raport: czas, monety, części,
  kulki i schłodzenie. Aktywna gra nadal wygrywa kontraktami, ciepłem i materiałami.

### Natywny rdzeń C++20

UI zostaje w HTML/JS. Gorąca ścieżka fizyki — grawitacja, ściany i kolizje
z kołkami dla wielu kulek — jest napisana w C++20 (`native/plinko_core.cpp`),
kompilowana lokalnym NDK clang do WebAssembly i osadzana w grze. JS obsługuje
moduły, kontrakty i ekonomię, a przy braku WASM używa identycznego fallbacku JS.
Ten sam kod C++ ma testy hostowe i benchmark; skrypt porównuje krok fizyki JS
i WASM przy dużej liczbie kulek. Dzięki temu APK arm64 dostaje szybki rdzeń bez
przepisywania UI i bez pobierania toolchainu.

## Wkład Puszka: seria, mutacje i maszyna probabilistyczna

Puszek, Muse Aleksandry, zaproponował ujęcie gry jako projektowania maszyny
probabilistycznej: krótkie serie, obserwacja rozkładu wyników i wybór mutacji
zmieniającej fizykę. Przyjmujemy najmocniejsze elementy, bez zamieniania gry
w osobny roguelike:

- Po bossie i co kilka kontraktów gracz wybiera **1 z 3 mutacji** na kolejny
  odcinek biegu. Mutacje mają korzyść i koszt: studnia grawitacyjna, śliskie
  kołki, kruche ale bogate moduły, dryf magnetyczny, chłodny reaktor z niższą
  wypłatą, jackpot krawędzi. Zmieniają trajektorie i rozkład slotów, a nie
  tylko mnożnik.
- Kontrakt **zakładu na rozkład**: gracz przewiduje strefę slotów i musi trafić
  ją określoną liczbę razy w limicie kulek.
- Porażka kontraktu daje **dane badawcze**. Można je wymieniać na części albo
  losować nowe mutacje, więc przegrana też buduje maszynę.
- Buildy wynikają z połączenia doktryny, modułów, materiałów i mutacji:
  precyzyjny, hazardowy pod krawędzie, magnetyczny, ciężki, chłodny idle.
  Boss-reguły mają karać jeden dominujący układ.
- Odrzucamy eventy FOMO, osiągnięcia za klikanie i waluty bez decyzji.
  Automatyzacja nie może usuwać oglądania fizyki: auto-zrzut jest wolny,
  słabszy i nie wykonuje kontraktów sekwencji.

## Dyżur maszyny offline

Offline jest symulacją ostatniej konfiguracji stołu, nie osobnym generatorem.
Gracz wybiera tryb dyżuru w zakładce Idle:

- **Bezpieczny**: stabilne monety i części.
- **Eksperymentalny**: mniej monet, dużo danych badawczych, szansa na anomalię.
- **Ryzykowny**: więcej części i danych, ale część serii przepada.

Bazowa wydajność offline to 18%. Spadek wydajności zależy od łącznego
wieku offline od ostatniej aktywnej serii (pierwsza godzina pełna, potem
liniowo do podłogi 30% przy 4,5 h wieku), a nagroda jest całką tej krzywej.
Samo odebranie raportu spadku nie resetuje; ręczne zrzuty, ukończone
kontrakty i prestiż odbudowują wydajność. Limit bazowy to 6 h na
nieobecność, z drzewami 9 h albo 12 h. Raport powrotu pokazuje estymację
histogramu slotów z deterministycznej symulacji fizyki ostatniego stołu
(do 180 próbek createBall/stepBall na kopii stanu, wejścia wokół ostatniego
emitera, mocy i materiału gracza), najlepszą sekwencję i anomalię. To
estymacja, nie gwarancja rozkładu aktywnej gry. Po dłuższej nieobecności gra
przygotowuje 3 karty mutacji oraz serię kalibracyjną, której cel wynika
z mediany symulowanych wypłat 5 kulek aktywnej gry, nie z dochodu dyżuru.
Mutacja odblokowuje się na stałe dopiero po wygraniu kontraktu z aktywną
mutacją, więc offline zbiera hipotezy, ale nie wygrywa gry za gracza.


## P0+P1: fundament warstw, pola lokalne, Łańcuch Rezonansu

Wdrożone jako pierwszy pionowy wycinek projektu systemowego, bez rekurencji,
topologii i ewolucji. Namespace warstw w zapisie v8, flagi wyłączenia
z konwersją/archiwum, dziennik zdarzeń z przyczyną, strumienie RNG, helpery
wielkich liczb, trzy prawa pól × trzy strefy, warunek serii łańcucha
i interwencje zamiast mnożnika za klikanie. Ocena personami botów:
`npm run simulate:personas` (szybka, bezpieczna, ekonomiczna,
eksperymentalna, optymalna) mierzy decyzje, interwencje, dominację praw
i ablację, nie tylko dochód. Werdykt i liczby: raport P0+P1 poza repo.


## P2: rekurencja lite

Wdrożone jako pierwsze duże odkrycie po P1: jeden głęboki slot z głębią 1
fizyczną i poziomem 2 statystycznym, decyzja wypłać/nurkuj, Głębia jako zasób,
pieczęć wymuszająca zmianę celu, echo po sukcesie, polityki decyzji oraz
wspólny blueprint stołu i sampler rozkładów używane też przez histogram
przed/po zmianie prawa. Odblokowanie po pierwszym prestiżu albo przy 50 Iskrach.
Warstwa ma własny namespace `layers.recursion`, flagę wyłączenia z konwersją
10:1 na Iskry i archiwum konfiguracji. Automatyka/offline/boss nie farmią
Głębi. Ocena: persony P2 i forced-strategy w `npm run simulate:personas`,
pełna progresja z rozbiciem ENDGAME na czas aktywny/offline w
`npm run simulate:full -- 42`. Werdykt i liczby: raport P2 poza repo.
