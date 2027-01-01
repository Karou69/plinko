# Kryteria P10: sny i Kompilator polityk (baza 75d7f78)

## Cel

Sny mają przygotowywać decyzje po powrocie, nie grać offline.
Kompilator polityk ma zamieniać intencje gracza w reguły, które
gracz rozumie, widzi koszt i może wyłączyć.

## Jedna definicja decyzji

Decyzja = świadomy wybór zmieniający konfigurację, ryzyko albo
następną kulkę. Rzut, losowy aim, automatyka i fizyka się nie liczą.
Raport: decyzje/35 i decyzje/100, rekurencja osobno, interwencje
osobno, bramki epizodów jako decyzje i koszt osobno.

## Audyt aktywnej drogi

Raport rozdzielony: aktywne decyzje, aktywne kulki/serie, bramki
epizodów i ukończenia checklisty. Decyzje na godzinę aktywną
i udział checklisty w wydłużeniu względem poprzedniego etapu.

## Kryteria pass/fail

1. **Sen to hipoteza.** Offline daje raport, anomalie i karty
   propozycji. Permanentne odblokowanie wymaga aktywnej serii
   testowej po powrocie.
2. **Kompilator jawny.** Reguła pokazuje warunek, akcję, koszt
   i prognozę przed włączeniem. Brak czarnej skrzynki.
3. **Gracz może odmówić.** Brak snu, brak reguły i ręczna gra
   wygrywają część seedów.
4. **Automatyka ograniczona.** Kompilator wykonuje reguły gracza,
   nie podejmuje kluczowych decyzji ani nie farmi warstw.
5. **Powrót po porażce.** Zła reguła albo sen nie kasuje buildu.
   Wyłączenie reguły jest szybkie i odwracalne.
6. **Ablacja i różnorodność.** Wyłączenie P10 zmienia decyzje
   albo wynik mierzalnie, ale nie kaleczy gry. Strategie w 130%
   optimum, alarm dominacji ponad 60%.
7. **Aktywna droga.** Ponad 4,19 h bez wzrostu bramek epizodów
   ponad 273, bez offline i checklisty.
8. **Telefon.** Czytelność raportu snu i reguł na małym ekranie.

## API potrzebne bez zgadywania

- `dreamsUnlocked(state)`, `dreamsConfig(state)`,
  `previewDream(state)`, `applyDreamChoice(state, choice)`
- `policyCompilerUnlocked(state)`, `policyCompilerConfig(state)`,
  `previewPolicyRule(state, rule)`, `applyPolicyRule(state, rule)`
- pola `layers.dreams`: enabled, unlockedEver, report, proposals,
  decisions, interventions, failures, recoveries, lastOutcome, archived
- pola `layers.policyCompiler`: enabled, unlockedEver, rules,
  decisions, interventions, failures, recoveries, lastOutcome, archived
