# UI finalne, patch implementacyjny (baza 4fb9a72)

Zakres do integracji po P9, bez maina:
- late banner zwinięty do jednej linii z rozwinięciem,
- scroll panelu zachowany po rerenderze,
- podzakładki Kontrakty i Stół,
- cooldown widoczny na przycisku,
- AMOLED true black domyślnie,
- hamulec wydatków przed drogą akcją,
- kolejka toastów zamiast nadpisywania,
- sheet i przycisk back zamykają panel bez utraty stanu.

Kryteria: docs/UI_FINAL_CRITERIA.md, scripts/simulate-ui-final-criteria.mjs.
Testy: spam akcji, małe ekrany, test Aleksandry.
