# Diagnoza edges P3 (baza 44381d8)

## Dlaczego edges ma tylko 20/120

1. **Ekonomia slotów działa przeciw edges.** Mnożniki slotów to
   `[0.15, 0.55, 1.15, 2.45, 1.15, 0.55, 0.15]`. Funnel prowadzi do środka
   (2.45), edges prowadzi na boki (0.55/0.15). Premia topologii jest taka
   sama dla każdego presetu (`valueMult += 0.02` za trafienie krawędzi),
   więc edges nie dostaje kompensacji za gorsze sloty.
2. **Graf edges jest asymetryczny i urwany.** Lewy łańcuch
   `s0-s3-s7` kończy się na s7 bez wyjścia do s10, prawy
   `s2-s6-s9-s11` dochodzi do końca. Membrana stoi tylko na lewym
   `s3-s7`. Funnel zbiega się symetrycznie do s8, zigzag przekracza środek.
   Przy limicie 5 krawędzi nie da się zbudować dwóch pełnych łańcuchów
   bocznych (potrzeba 6), więc preset z definicji jest kompromisem bez
   własnej nagrody.
3. **Impuls jest identyczny dla wszystkich presetów** (44, przeciążenie 20),
   a kierunek edges wypycha kulkę ku slotom o najniższej wypłacie.
   Przeciążenie dokłada ciepło, więc edges płaci koszt bez premii.
4. **Pomiar w personach jest obciążony.** W `simulate-personas.mjs`
   porównanie presetów zachowuje aim/route/law persony: persony środkowe
   celują w środek także z presetem edges, a persony boczne celują na boki
   także z funnelem. Score `coinsPerBall + routeRate*2 + routesDone`
   nie wycenia Spoiwa, części, ciepła ani przeciążeń, czyli dokładnie
   tego, co mogłoby być tożsamością edges.
5. **Definicja decyzji zmieniała się między etapami.** P1 liczyło
   interwencje pola/łańcucha, P3 liczy głównie preset, starty kontraktów,
   vent i reroute. Liczby na 35 i na 120 kulek nie są porównywalne.

## Jedna definicja decyzji

Decyzja = świadomy wybór gracza zmieniający konfigurację albo następną
kulkę: zmiana presetu/blueprintu/krawędzi/membrany, start kontraktu trasy,
odciążenie tras, interwencja łańcucha, wybór prawa/strefy pola,
cash/dive w rekurencji. Nie liczymy rzutu, losowego aimu, automatyki ani
zdarzeń fizyki. Raport: decyzje na 100 kulek z rozbiciem na kategorie.

## Tożsamość edges bez nerfienia funnel/zigzag

Edges ma być buildem zasobów i bezpieczeństwa, nie monet:

- funnel = monety i środek,
- zigzag = łańcuch przeciwnej strony i wariancja,
- edges = Spoiwo, części i chłodzenie kosztem monet.

Propozycja do wdrożenia po P4 (dotyka `src/core.js`, więc nie w tym patchu):

1. Kontrakt trasy `edge` płaci dodatkowo +1 Spoiwo i -4% ciepła
   (obecnie wszystkie kontrakty tras płacą tak samo: 3-4 Spoiwa i 2 części).
2. Kulka, która przeszła co najmniej 2 krawędzie i ląduje w slocie
   skrajnym (0/6), dostaje podłogę wypłaty jak slot sąsiedni tylko
   w części topologicznej premii, z capem raz na serię, żeby nie zrobić
   z edges nowego funnelu.
3. Preset edges jako zobowiązanie jednej strony: pełny łańcuch
   `s0-s3, s3-s7, s7-s10` plus `s2-s6, s6-s9`, membrana na `s3-s7`.
   Gracz wybiera stronę blueprintem A/B (lustro ręcznie), a przełączenie
   strony jest decyzją, nie wadą presetu.
4. W score person wycenić Spoiwo i części osobno albo raportować
   Pareto (monety / Spoiwo / części / ciepło), zamiast jednej liczby.

## Weryfikacja

`node scripts/simulate-edges-diagnosis.mjs` porównuje presety w warunkach
kontrolowanych (ten sam aim/route/law) i dopasowanych do tożsamości.
Jeśli edges przegrywa monety w kontrolowanych, ale wygrywa
Spoiwo/części/kontrakty w dopasowanych, problemem jest wycena w score.
Jeśli przegrywa wszędzie, wdrażamy tożsamość powyżej i mierzymy ponownie.
Cel: żaden preset ponad 60%, edges co najmniej 25% w warunkach
dopasowanych, funnel/zigzag bez nerfa.
