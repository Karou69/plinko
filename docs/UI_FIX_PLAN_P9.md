# Plan poprawek UI z audytu P9

1. Back/Escape/backdrop: Android back zamyka panel, nie aplikację; Escape i backdrop tak samo; pushState/popstate.
2. Late banner: zwinąć do jednej linii + details, max 2 przyciski widoczne.
3. Podzakładki/details ze scrollem: Kontrakty i Stół w podzakładki, scroll zachowany, sekcje w details.
4. Cooldown: widoczny licznik 1,15 s na przycisku drop, disabled ze stanem.
5. Toasty: kolejka, nie nadpisywanie, max 3, czas wyświetlania.
6. Hamulec wydatków: potwierdzenie przy serii rerolli i dużym koszcie, próg monet.
7. 48dp: przyciski min. 48dp, odstępy, nie tylko kolor.
8. AMOLED HTML: data-theme=amoled, theme-color #000, tło #000.
9. Pierwszy kontrakt: cel serii i następny krok w pierwszej minucie, odmowa bez kary.
Testy: UI sim, 360x640, spam, back, test Aleksandry przed finalem.
