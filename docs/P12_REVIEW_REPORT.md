# Plinko P12 — kolaps i atlas: kryteria review, persony, exploity, pass/fail

Baza kryteriów: `4fb9a72`. Stan odniesienia po P9: main `b7350a1`,
v2.12.0, aktywna droga 6,46 h, bramki 223 (limit 260).
Test Aleksandry na telefonie nie jest bramką przed final product
(potwierdzone przez nią); obowiązuje UI sim 360x640, a testy
i debugowanie lecą dalej po finalu.

## Zasada warstwy

Kolaps to świadoma decyzja zmieniająca prawa świata, nie reset
dla mnożnika. Atlas zachowuje odkrycia i różnorodność buildów
jako wybory przy powrocie, nie automatyczną premię. Decyzja =
świadomy wybór zmieniający konfigurację, ryzyko albo następną
kulkę; negocjacje, interwencje i bramki liczone osobno.

## Kryteria review — pass/fail

| # | Kryterium | Pass | Fail |
|---|---|---|---|
| 1 | Kolaps jawny | `previewCollapse` pokazuje przed decyzją: co zostaje, co znika, zmienione prawa, koszt; wynik `applyCollapse` zgodny z prognozą | prognoza kłamie, ukryty koszt/utrata, reroll praw przez ponowny preview |
| 2 | Odmowa realna | brak kolapsu wygrywa część seedów, odmowa bez kary i bez spam-nagrody | kolaps zawsze lepszy albo odmowa karana |
| 3 | Atlas = wybory | wpisy wracają jako wybory z warunkiem i skutkiem przed kliknięciem, różnorodność buildów rośnie | automatyczny stack premii, jeden wpis dominuje |
| 4 | Powrót po porażce | zły kolaps nie kasuje konta ani atlasu; sensowna decyzja już w następnej serii | soft-lock, utrata atlasu, powrót tylko przez grind/checklistę |
| 5 | Offline/automatyka | kolaps i odblokowania atlasu tylko aktywnymi seriami; offline daje co najwyżej hipotezy/dowody | offline/automatyzacja farmi kolapsy, wpisy lub trwałe odblokowania |
| 6 | Ablacja | wyłączenie P12 mierzalnie zmienia decyzje albo wynik, gra dalej działa | brak efektu (warstwa martwa) albo wyłączenie kaleczy grę |
| 7 | Strategie | wszystkie persony w 130% optimum, maks. strategia ≤60% wygranych | strategia poza 130% bez tożsamości Pareto albo dominacja >60% |
| 8 | Aktywna droga | przyrost względem P9 decyzjami w serii, bramki ≤260, udział checklisty policzony tą samą metodą co czas całkowity | przyrost głównie checklistą/offline, bramki >260, udział checklisty 0% przy mierzalnym czasie checklisty |
| 9 | API/save | `layers.collapse`, `layers.atlas` z polami enabled/unlockedEver/decisions/interventions/failures/recoveries/lastOutcome/archived (+collapses/entries); enable/disable/enable bez duplikacji; archiwum wraca raz | brak pól, duplikacja archiwum/wpisów, nieznana warstwa kasowana przy zapisie |
| 10 | UI 360x640 | prognoza kolapsu i atlas czytelne, potwierdzenie tylko dla nieodwracalnej części, cele ≥48 dp, back zamyka panel | nieczytelna prognoza, potwierdzenie na wszystko, back zamyka aplikację |
| 11 | APK | build manualny przechodzi, rozmiar i SHA-256 w raporcie, instalacja na poprzednią wersję bez utraty zapisu | APK się nie buduje, traci zapis, brak SHA-256 |

## Persony (80 seedów, jak wcześniejsze etapy)

- **Odmowa / bez kolapsu** — gra obecnym buildem do końca.
- **Wczesny kolaps** — kolaps przy pierwszej okazji.
- **Późny kolaps** — kolaps po wyczerpaniu buildu.
- **Atlas-kolekcjoner** — maksymalizuje różnorodność wpisów.
- **Atlas-specjalista** — jeden build, wpisy pod jedną strategię.
- **Adaptacyjny** — kolaps i wpisy zależnie od stanu/seedów.
- **Powrót po złym kolapsie** — wymuszony zły kolaps, mierzy
  czas/decyzje do odzyskania sensownego wyniku.

Raport person: wygrane/80, średnia, stosunek do optimum,
decyzje/35 osobno od negocjacji, ablacja wynik+decyzje.
Pass: odmowa >0 wygranych, maks. ≤60%, strategie w 130%
optimum albo uzasadniona metryka Pareto (np. różnorodność
kolekcjonera, szybkość powrotu).

## Exploity — każdy osobny test pass/fail przeciw prawdziwej ekonomii

1. **Darmowy/powtarzalny kolaps** — cykl kolapsów bez aktywnych
   serii: bilans netto walut/wpisów ≤0 po kosztach, także 100 cykli.
2. **Duplikacja atlasu** — enable/disable/enable, apply tego
   samego wpisu wielokrotnie: wpis i premia dokładnie raz.
3. **Save/reload wokół kolapsu** — zapis przed, kolaps, reload,
   powtórka: nagroda/archiwum raz, brak cofnięcia kosztu.
4. **Kill przed zapisem** — kill w trakcie kolapsu/odbioru:
   po restarcie stan spójny, nagroda raz, koszt raz.
5. **Spam `applyCollapse`/`applyAtlasEntry`** — 10 s spamu:
   jedna decyzja, jeden koszt, brak laga i podwójnej wydatki.
6. **Preview reroll** — wielokrotny preview/odmowa nie zmienia
   praw ani nie poprawia oferty kolapsu za darmo.
7. **Spam odmów** — odmowy nie nabijają waluty, checklisty ani
   odblokowań atlasu.
8. **Konwersja przy kolapsie w kółko** — waluty/archiwa po
   cyklu kolapsów bez zysku, reszta konwersji jawna.
9. **Offline/automatyka** — długi offline i bot automatyzacji
   nie odblokowują kolapsu/atlasu ani nie wygrywają gry.
10. **Uszkodzony zapis P12** — śmieci w namespace collapse/atlas:
    fallback bez cichej nowej gry i bez utraty reszty postępu.

Dowolny FAIL exploita blokuje KEEP etapu.

## Komendy i raport etapu

- testy jednostkowe i UI sim — liczby pass/total;
- `node scripts/simulate-collapse-atlas-criteria.mjs`;
- `node scripts/simulate-collapse-atlas-personas.mjs`;
- regresja exploitów przeciw prawdziwej ekonomii, każdy case
  osobno z exit code i metryką exploita vs uczciwej ścieżki;
- `bash scripts/build-apk-manual.sh ~/workspace/plinko-rebuild/apk-p12`
  + rozmiar i SHA-256 APK;
- aktywna droga, bramki, udział checklisty, ablacja.

## Werdykt

- **KEEP** — wszystkie kryteria 1–11 pass, exploity pass,
  persony w progach.
- **Iterate** — warstwa działa, ale liczby poza progiem
  (dominacja, checklistowy przyrost, słaba odmowa, UI/save
  blokery) z konkretną poprawką przed finalem.
- **Kill** — kolaps jest tylko resetem dla mnożnika, atlas
  automatyczną premią, odmowa nigdy nie wygrywa, albo exploit
  daje nieskończony bilans dodatni bez aktywnej gry.
