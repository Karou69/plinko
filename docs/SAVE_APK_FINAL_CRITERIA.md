# Kryteria save, migracji i APK przed finalem (baza 4fb9a72)

## Pass/fail

1. Migracje P0-P14 bez utraty postępu.
2. Instalacja APK na poprzednią wersję bez utraty zapisu.
3. Podpis, wersja i hash APK raportowane.
4. Archiwa warstw bez duplikacji przy enable/disable/enable.
5. Uszkodzony zapis nie kasuje konta, gra wraca do bezpiecznego stanu.
6. Unknown namespaces zachowane.
7. Offline po aktualizacji daje raport, nie podwójną nagrodę.
8. Ręczny build APK jako bramka etapu, powtarzalny.
9. Test instalacji na telefonie Aleksandry przy buildzie przedfinałowym.
