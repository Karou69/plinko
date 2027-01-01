# Audyt migracji zapisu P0–P14

Save v8 namespaces to dobra baza. Każda warstwa P0–P14: własny namespace,
enable/disable/enable bez duplikacji, archiwum wraca raz, konwersja z resztą jawnie.

Testy przed finalem:
- stary zapis / nowy build,
- nowy zapis / stary build,
- uszkodzony zapis bez crasha,
- unknown namespace zachowany,
- nieznana warstwa nie kasuje konta,
- instalacja APK na poprzednią bez utraty zapisu, ten sam podpis,
- save/reload bez exploita i duplikacji archiwów.

Luki: P9–P14 namespace do potwierdzenia w implementacji, test na telefonie Aleksandry.
