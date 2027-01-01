// Kryteria onboardingu i odblokowan warstw Plinko (baza 4fb9a72).
const CHECKLIST = [
  "pierwsza minuta: stol, kulki, cel serii, glowna akcja",
  "cel serii liczbowy z przyciskiem bezposredniej akcji",
  "odblokowanie warstwy: warunek i skutek przed kliknieciem",
  "odmowa odblokowania bez kary, powrot pozniej",
  "brak klikania dziwnego o niejasnym skutku",
  "powrot po przerwie: raport offline, cel, nastepny krok",
  "warstwy dokladane stopniowo, nie wszystkie naraz",
  "test Aleksandry na fizycznym telefonie"
];

console.log("Kryteria onboardingu i odblokowan:");
for (const [index, item] of CHECKLIST.entries()) {
  console.log(`${index + 1}. ${item}`);
}
