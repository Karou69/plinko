# Adwersarialny audyt własnego UI finalnego (3d79d5e, 46e0696)

## Naprawdę wpięte
- AMOLED domyślnie w index.html: data-theme=amoled, theme-color #000, przycisk AMOLED.
- Banner zwinięty: klasa ui-banner-collapsed w index.html.
- ui-final.css/js podlinkowane w index.html, initUiFinal auto-start.

## Tylko helper / częściowe
- Scroll panelu: observer na .panel/#panel/main, może nie trafić w prawdziwy panel game.js.
- Podzakładki Kontrakty/Stół: wstrzykiwane do .tabs/#tabs/nav, bez przełączania treści.
- Cooldown: tylko dropBtn 1 s, bez widocznego licznika.
- Hamulec wydatków: confirm tylko dla data-cost, game.js może nie ustawiać data-cost.
- Kolejka toastów: observer zapisuje kolejkę, nie pokazuje jej kolejno.
- Sheet/back: popstate zdejmuje .open, bez pushState przy otwarciu.

## Padnie na 360x640
- Podzakładki mogą zawijać się i zjadać planszę.
- Banner zwinięty do 3rem może ucinać treść bez rozwinięcia.
- Przyciski podzakładek 48 dp OK, ale brak testu na fizycznym telefonie.
- Toast kolejka bez wyświetlania = użytkownik nie widzi komunikatów.

Werdykt: iterate. Pełne wpięcie w game.js przy integracji po P9, test Aleksandry obowiązkowy.
