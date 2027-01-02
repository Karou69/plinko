# Plinko d3ba136 — lekko większa plansza 170–200 + menu pod notchem F5/F5P

Osobny patch geometrii na bazie toast+mini (toast w layoucie i cap
banneru mini-stołu bez zmian), bez pusha main.

## Większa plansza (360×640 + insety: było 171×260)

- Pusty toast nie rezerwuje 18 px (`.toast-slot{height:0}`), widoczny
  nadal w layoucie max 64 px, nie overlay nad slotami.
- Heat w jednej linii: nagłówek + tor obok siebie (flex).
- Ciaśniejsze odstępy chrome (gap 2 px, resources padding 0,
  material/action gap 4 px). Cele dotykowe nadal ≥48 px.
- Szacunek z budżetu wysokości: +~24 px wysokości planszy
  => **~187×285**, w bramce 170–200. Pomiaru renderu brak:
  screenshots-real ECONNRESET headless Chrome (środowiskowo);
  do potwierdzenia harnessem/telefonem Kamila.

## Menu pod notchem

- `.panel{top:max(36px, calc(env(safe-area-inset-top,0px) + 12px))}` —
  wysuwane menu startuje poniżej notcha F5/F5P także gdy WebView nie
  raportuje env insetu (min. 36 px), dół nad gesture barem
  (`env(safe-area-inset-bottom)+8px`).

## Testy

- wiring 13/13 PASS (w tym pusty toast zwinięty, menu safe-area),
  UI sim 184/184, build-web OK.
