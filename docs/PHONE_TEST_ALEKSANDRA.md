# Test Aleksandry na telefonie (baza 4fb9a72)

Build przedfinałowy, około 10 minut. Kamil dostaje dopiero final.

## Co kliknąć

1. Start gry: czy od razu widać stół, kulki, cel serii i główną akcję.
2. Jedna seria 60-90 sekund: aim, wypuszczenie kulek, interwencja.
3. Wybór po serii: mutacja, cecha albo klauzula, odmowa też.
4. Zakładki Kontrakty i Stół: scroll, powrót, sheet/back.
5. Spam kliknięć przez 10 sekund: kupowanie, zrzut, akcje warstw.
6. Zamknięcie i ponowne otwarcie: zapis, scroll, AMOLED.
7. Telefon w ręku: nagrzewanie, bateria, płynność kulek.

## Pass

- Stół czytelny bez długiego panelu nad planszą.
- Dotyk trafia tam, gdzie Aleksandra celuje.
- Brak lagów, double spend i zawieszania interfejsu przy spamie.
- Toasty i cooldown widoczne, nie nadpisują się bez śladu.
- Zapis wraca po zamknięciu, AMOLED domyślnie.
- Aleksandra mówi wprost, czy chce grać dalej.

## Fail

- Banner albo panel zjada planszę.
- Kulki smużą, aim jest nieprecyzyjny, przyciski za małe.
- Spam wydaje walutę podwójnie albo zawiesza UI.
- Zapis znika, scroll resetuje się, back zamyka grę.
- Telefon grzeje się albo bateria spada wyraźnie w 10 minut.

## Raport

Aleksandra raportuje krótko: pass/fail, co kliknęła, gdzie lag,
co nieczytelne, czy spam zepsuł stan. Zrzut ekranu tylko jeśli
pomaga pokazać problem.
