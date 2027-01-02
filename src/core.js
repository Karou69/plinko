"use strict";
/*
 * Plinko Imperium: Reaktor — czysta logika gry.
 * Ten plik działa w przeglądarce (globalThis.PlinkoCore) i w Node (testy/symulacja).
 * Nie używa DOM, localStorage ani canvas.
 */
(function attachPlinkoCore(global) {
  const SAVE_VERSION = 8;
  const SAVE_KEY = "plinko_imperium_rebuild_v8";
  const LEGACY_KEYS = [
    "plinko_imperium_ad_v7",
    "plinko_imperium_opt_v6",
    "plinko_imperium_prog_v5",
    "plinko_imperium_20layers_v4",
    "plinko_imperium_prestige_v3",
    "plinko_imperium_minimal_v2",
    "plinko_imperium_prestige_v2"
  ];

  const BOARD = Object.freeze({
    width: 420,
    height: 640,
    emitterY: 54,
    slotTop: 586,
    settleY: 612,
    slotMultipliers: Object.freeze([0.15, 0.55, 1.15, 2.45, 1.15, 0.55, 0.15])
  });

  // Tempo fizyki na telefonie: tory i rozklady zostaja te same, ale czas
  // fizyki plynie 1,35x szybciej niz czas rzeczywisty (mediana etapu 1
  // ok. 2,7 s wygladala jak slow-mo). Akumulator nadal kroczy co 1/120 s
  // czasu rzeczywistego; krok fizyki to 1,35/120 = ok. 1/89 s.
  const PHYSICS = Object.freeze({ gravity: 620, timeScale: 1.35 });

  const SOCKETS = Object.freeze([
    { id: "s0", x: 82, y: 168 }, { id: "s1", x: 210, y: 150 }, { id: "s2", x: 338, y: 168 },
    { id: "s3", x: 62, y: 282 }, { id: "s4", x: 168, y: 268 }, { id: "s5", x: 252, y: 268 }, { id: "s6", x: 358, y: 282 },
    { id: "s7", x: 92, y: 402 }, { id: "s8", x: 210, y: 390 }, { id: "s9", x: 328, y: 402 },
    { id: "s10", x: 140, y: 512 }, { id: "s11", x: 280, y: 512 }
  ]);

  const MATERIALS = Object.freeze({
    standard: {
      id: "standard", name: "Standardowa", icon: "⚪", color: "#e2e8f0", radius: 9,
      gravity: 1, restitution: 0.72, value: 1, craftParts: 0,
      desc: "Przewidywalna. Dobra do kontraktów precyzyjnych."
    },
    heavy: {
      id: "heavy", name: "Ciężka", icon: "⚫", color: "#94a3b8", radius: 11,
      gravity: 1.28, restitution: 0.48, value: 0.92, craftParts: 1,
      desc: "Trzyma linię i mniej odbija na boki, ale słabiej zbiera premie."
    },
    light: {
      id: "light", name: "Lekka", icon: "🫧", color: "#7dd3fc", radius: 8,
      gravity: 0.78, restitution: 0.88, value: 1.18, craftParts: 1,
      desc: "Długo lata i zbiera premie, ale łatwo ląduje na krawędzi."
    },
    copper: {
      id: "copper", name: "Miedziana", icon: "🟠", color: "#f59e0b", radius: 9,
      gravity: 1.05, restitution: 0.66, value: 1.35, craftParts: 2,
      desc: "Stabilizuje tor po zderzaku i wzmacnia sekwencje."
    }
  });

  const MODULES = Object.freeze({
    bumper: { id: "bumper", name: "Zderzak", icon: "🔴", color: "#fb7185", radius: 17, costParts: 3, hp: 18, unlockStage: 1, desc: "Mocno odbija i podnosi wartość kulki. Ryzyko wyrzutu na bok." },
    bubble: { id: "bubble", name: "Bąbelek", icon: "🫧", color: "#38bdf8", radius: 16, costParts: 3, hp: 12, unlockStage: 1, desc: "Pęka za monety i chłodzi reaktor, potem potrzebuje czasu." },
    cooler: { id: "cooler", name: "Chłodnica", icon: "❄️", color: "#67e8f9", radius: 18, costParts: 4, hp: 16, unlockStage: 1, desc: "Kulka w pobliżu oddaje ciepło. Bezpieczeństwo zamiast premii." },
    gate: { id: "gate", name: "Bramka", icon: "⛩️", color: "#facc15", radius: 17, costParts: 4, hp: 16, unlockStage: 2, desc: "Przepuszcza kulkę lecącą pionowo, boczną odrzuca." },
    rotor: { id: "rotor", name: "Wirnik", icon: "🌀", color: "#a78bfa", radius: 19, costParts: 5, hp: 15, unlockStage: 2, desc: "Zakręca tor i mnoży wartość przy muśnięciu." },
    pocket: { id: "pocket", name: "Kieszeń", icon: "📥", color: "#34d399", radius: 19, costParts: 5, hp: 14, unlockStage: 3, desc: "Zatrzymuje kulkę i wyrzuca ją bliżej środka z premią." },
    portal: { id: "portal", name: "Portal", icon: "🌀", color: "#c084fc", radius: 18, costParts: 7, hp: 12, unlockStage: 3, desc: "Przenosi kulkę do drugiego portalu albo wyżej. Chaotyczny." },
    magnet: { id: "magnet", name: "Magnes", icon: "🧲", color: "#f472b6", radius: 18, costParts: 7, hp: 14, unlockStage: 4, desc: "Przyciąga kulki. Pomaga albo więzi tor w złym miejscu." },
    splitter: { id: "splitter", name: "Rozdzielacz", icon: "🌿", color: "#4ade80", radius: 18, costParts: 9, hp: 10, unlockStage: 5, desc: "Raz dzieli kulkę na dwie słabsze. Duży potencjał, duże ciepło." }
  });

  const DOCTRINES = Object.freeze({
    controller: { id: "controller", name: "Kontroler", icon: "🎯", desc: "Rozrzut -55%, kontrakty precyzyjne płacą +25%. Premia za ciepło słabsza." },
    gambler: { id: "gambler", name: "Hazardzista", icon: "🔥", desc: "Premia za ciepło prawie podwójna, ale rozrzut i uszkodzenia rosną." },
    engineer: { id: "engineer", name: "Inżynier", icon: "🛠️", desc: "Moduły trwalsze o 60%, naprawy i budowa tańsze." },
    alchemist: { id: "alchemist", name: "Alchemik", icon: "🧪", desc: "Kulki specjalne mocniejsze i tańsze, standardowe słabsze." }
  });

  const GALAXIES = Object.freeze({
    none: { id: "none", name: "Domowa orbita", icon: "🏠", gravity: 1, restitution: 1, desc: "Normalna fizyka. Cel: poznaj reaktor." },
    glass: { id: "glass", name: "Szklana", icon: "🔮", gravity: 0.94, restitution: 1.22, desc: "Mocniejsze odbicia, moduły zużywają się szybciej. Cel: boss etapu 5." },
    magnetic: { id: "magnetic", name: "Magnetyczna", icon: "🧲", gravity: 1.02, restitution: 1, desc: "Stały dryf boczny zmienia się co etap. Cel: boss etapu 5." },
    heavy: { id: "heavy", name: "Ciężka", icon: "🕳️", gravity: 1.38, restitution: 0.9, desc: "Silna grawitacja. Ciężkie kulki zyskują, lekkie cierpią. Cel: boss etapu 5." },
    twin: { id: "twin", name: "Bliźniacza", icon: "♊", gravity: 1, restitution: 1.04, desc: "Co trzecia kulka dostaje lustrzanego bliźniaka, ale ciepło rośnie szybciej. Cel: boss etapu 5." }
  });

  const UPGRADE_PAIRS = Object.freeze([
    {
      id: "supply", title: "Zaopatrzenie", options: [
        { id: "magazine", name: "Większy magazyn", icon: "📦", cost: 120, desc: "+3 do magazynu kulek." },
        { id: "regen", name: "Szybki podajnik", icon: "⏳", cost: 120, desc: "Regeneracja kulki 10 s → 7 s." }
      ]
    },
    {
      id: "heat", title: "Reaktor", options: [
        { id: "cooling", name: "Wydajne chłodzenie", icon: "❄️", cost: 185, desc: "Chłodzenie +70%, przegrzanie mniej boli." },
        { id: "radiator", name: "Radiator premii", icon: "🌡️", cost: 185, desc: "Premia za ciepło +60%, chłodzenie wolniejsze." }
      ]
    },
    {
      id: "aim", title: "Emiter", options: [
        { id: "sight", name: "Celownik", icon: "🎯", cost: 245, desc: "Rozrzut -50%, łatwiejsze sekwencje." },
        { id: "power", name: "Mocny wyrzut", icon: "💨", cost: 245, desc: "Moc daje większą wartość, ale więcej ciepła." }
      ]
    },
    {
      id: "workshop", title: "Warsztat", options: [
        { id: "durability", name: "Wzmocnione moduły", icon: "🧱", cost: 330, desc: "Moduły mają +70% wytrzymałości." },
        { id: "recycling", name: "Recykling", icon: "♻️", cost: 330, desc: "Rozbiórka zwraca więcej części, naprawy tańsze." }
      ]
    },
    {
      id: "contract", title: "Kontrakty", options: [
        { id: "negotiator", name: "Negocjator", icon: "🤝", cost: 460, desc: "Nagrody kontraktów +25%, stawki bez zmian." },
        { id: "insurance", name: "Ubezpieczenie", icon: "🛡️", cost: 460, desc: "Porażka zwraca połowę stawki i nie uszkadza modułów." }
      ]
    }
  ]);

  const BOSS_RULES = Object.freeze([
    { id: "narrow_center", name: "Wąski środek", desc: "Środek płaci więcej, sąsiednie sloty mniej." },
    { id: "edge_tax", name: "Podatek od krawędzi", desc: "Krawędź zabiera monety i postęp kontraktu." },
    { id: "heavy_air", name: "Ciężkie powietrze", desc: "Grawitacja +30% przez cały boss-kontrakt." },
    { id: "hot_start", name: "Gorący start", desc: "Boss zaczyna przy 55% ciepła." },
    { id: "no_cooler", name: "Awaria chłodzenia", desc: "Chłodnice nie działają w tym kontrakcie." },
    { id: "sequence", name: "Próba sekwencji", desc: "Wymagana sekwencja przeszkód i środek." }
  ]);

  const FIELD_LAWS = Object.freeze({
    sticky: { id: "sticky", name: "Lepki ładunek", icon: "◉", glyph: "◉", desc: "W prostokątnej strefie kulka zwalnia i ładuje wartość: krótki postój płaci najlepiej, długi słabnie. Ustaw strefę lewa/środek/prawa w Kontraktach; przy cieple powyżej 75% efekt słabnie." },
    mirror: { id: "mirror", name: "Zwierciadło", icon: "⇋", glyph: "⇋", desc: "Wejście do strefy odwraca prędkość poziomą, ale kosztuje 16% wartości kulki. Buduje trasy lewa–prawa i ratuje zły kąt za cenę." },
    well: { id: "well", name: "Studnia", icon: "◎", glyph: "◎", desc: "Strefa przyciąga kulkę do swojego środka. Obrót pola zamienia przyciąganie w odpychanie." }
  });
  const FIELD_ZONES = Object.freeze({
    left: { id: "left", name: "lewa", x0: 8, x1: 140, y0: 132, y1: 574 },
    center: { id: "center", name: "środek", x0: 140, x1: 280, y0: 132, y1: 574 },
    right: { id: "right", name: "prawa", x0: 280, x1: 412, y0: 132, y1: 574 }
  });
  const CHAIN_CONDITIONS = Object.freeze({
    boundary: { id: "boundary", name: "Przekrocz granicę pola", desc: "Ręczna kulka ma wejść do aktywnej strefy pola." },
    opposite: { id: "opposite", name: "Przeciwna strona", desc: "Wyląduj po przeciwnej stronie niż poprzednia ręczna kulka." },
    heat: { id: "heat", name: "Ciepło w paśmie", desc: "Skończ kulkę przy cieple 35–75%. Powyżej 85% łańcuch pęka." },
    modules: { id: "modules", name: "Dwa moduły", desc: "Traf co najmniej dwa różne moduły jedną kulką." }
  });
  const CHAIN_INTERVENTIONS = Object.freeze({
    rotate: { id: "rotate", name: "Obróć pole", cost: 3, desc: "Odwraca kierunek działania pola." },
    move: { id: "move", name: "Przesuń pole", cost: 4, desc: "Przenosi pole do sąsiedniej strefy w trakcie serii." },
    shield: { id: "shield", name: "Tarcza łańcucha", cost: 4, desc: "Chroni przed jednym złamaniem warunku." },
    condition: { id: "condition", name: "Zmień warunek", cost: 3, desc: "Losuje następny warunek serii bez utraty łańcucha." },
    reroute: { id: "reroute", name: "Odwróć membranę", cost: 4, desc: "Zmienia kierunek membrany topologii w trakcie serii." }
  });
  // P3 topologia lite: moduły są węzłami, krawędzie prowadzą przepływ,
  // jedna membrana jest jednokierunkowa, trasy mają obciążenie.
  const TOPOLOGY_EDGES = Object.freeze([
    ["s0","s3"],["s0","s4"],["s1","s4"],["s1","s5"],["s2","s5"],["s2","s6"],
    ["s3","s7"],["s4","s7"],["s4","s8"],["s5","s8"],["s5","s9"],["s6","s9"],
    ["s7","s10"],["s8","s10"],["s8","s11"],["s9","s11"],
    ["s3","s4"],["s5","s6"],["s7","s8"],["s8","s9"]
  ].map(([from,to]) => Object.freeze({ id: from+"-"+to, from, to })));
  const TOPOLOGY_EDGE_BY_ID = Object.freeze(Object.fromEntries(TOPOLOGY_EDGES.map(e=>[e.id,e])));
  const TOPOLOGY_PRESETS = Object.freeze({
    funnel: { id:"funnel", name:"Lejek środka", glyph:"▽", desc:"Prowadzi przepływ do środka i głębokiego slotu centralnego. Ryzyko: przeciążenie tras i słabsze kontrakty krawędzi.",
      edges:["s0-s4","s2-s5","s4-s8","s5-s8","s7-s8"], membrane:"s5-s8", membraneDir:1 },
    edges: { id:"edges", name:"Trasy krawędzi", glyph:"⇤⇥", desc:"Szyna brzegowa: zewnętrzne krawędzie ładują kulkę i odbijają ją do środka. Dobra do kontraktów krawędzi i omijania pieczęci środka, słabsza bez kontroli przeciążenia.",
      edges:["s0-s3","s2-s6","s3-s7","s6-s9","s9-s11"], membrane:"s3-s7", membraneDir:1 },
    zigzag: { id:"zigzag", name:"Zygzak", glyph:"⌁", desc:"Przerzuca kulkę między stronami. Buduje łańcuch przeciwnej strony i trasy mieszane, ale rozrzut rośnie.",
      edges:["s0-s4","s4-s7","s5-s9","s8-s11","s7-s8"], membrane:"s7-s8", membraneDir:1 }
  });
  const TOPOLOGY_ROUTES = Object.freeze({
    center: { id:"center", name:"Kontrakt trasy: środek", glyph:"◎", desc:"W 7 ręcznych kulkach 3 razy przejdź co najmniej 2 krawędzie i wyląduj w slotach 2–6, nie na skraju.", target:3, balls:7 },
    edge: { id:"edge", name:"Kontrakt trasy: krawędzie", glyph:"⇤⇥", desc:"W 7 ręcznych kulkach 3 razy przejdź krawędź i wyląduj poza środkiem (sloty 1–2 albo 6–7).", target:3, balls:7 },
    zigzag: { id:"zigzag", name:"Kontrakt trasy: zygzak", glyph:"⌁", desc:"W 7 ręcznych kulkach 3 razy połącz węzły lewej i prawej strony jedną trasą.", target:3, balls:7 }
  });
  // P2 rekurencja lite: jeden głęboki slot, poziom 1 fizyczny,
  // poziom 2 statystyczny z rozkładu samplera/blueprintu.
  const RECURSION_INNER_SLOTS = Object.freeze([
    { id: "heart", name: "Serce", glyph: "◆", mult: 1.85, depth: 1, desc: "Rzadkie serce stołu: duża wypłata i 1 Głębia." },
    { id: "return", name: "Zwrot", glyph: "↩", mult: 0.65, depth: 0, desc: "Wracasz z większością wypłaty." },
    { id: "void", name: "Pustka", glyph: "○", mult: 0.1, depth: 0, desc: "Większość wypłaty przepada, łańcuch może pęknąć." },
    { id: "depth", name: "Głębia", glyph: "▼", mult: 1.12, depth: 0, desc: "Wypłata rośnie bez darmowej Głębi; Głębię daje głównie wypłata." },
    { id: "echo", name: "Echo", glyph: "◐", mult: 1.38, depth: 0, desc: "Wypłata rośnie, następna kulka ma echo." }
  ]);
  const RECURSION_LEVEL2_SLOTS = Object.freeze([
    { id: "collapse", name: "Zapaść", glyph: "○", mult: 0, depth: 0 },
    { id: "return", name: "Powrót", glyph: "↩", mult: 0.7, depth: 0 },
    { id: "depth", name: "Głębia", glyph: "▼", mult: 1.45, depth: 1 },
    { id: "echo", name: "Echo", glyph: "◐", mult: 2.4, depth: 1 },
    { id: "heart", name: "Serce", glyph: "◆", mult: 3.8, depth: 1 }
  ]);
  const RECURSION_POLICIES = Object.freeze({
    ask: { id: "ask", name: "Pytaj zawsze", desc: "Każde wejście w głęboki slot zatrzymuje wypłatę do twojej decyzji." },
    cash_small: { id: "cash_small", name: "Wypłacaj małe", desc: "Małe wypłaty wypłacają się same; duże nadal pytają." },
    dive1: { id: "dive1", name: "Nurkuj poziom 1", desc: "Automatycznie wchodzisz do mini-stołu, ale celujesz i decydujesz o poziomie 2." },
    dive2: { id: "dive2", name: "Nurkuj do poziomu 2", desc: "Po mini-stole poziom 2 rozlicza się statystycznie bez pytania." }
  });

  // P4 skala prestiżu + polityki proste: paczki cykli statystycznych
  // rozwiązywane aktywną serią, bramki zatrzymują automat z przyczyną.
  const SCALE_POLICIES = Object.freeze({
    guardian: { id:"guardian", name:"Strażnik bramek", glyph:"⛨", threshold:16, progressNeed:7, batch:1,
      sparkFactor:1.04, variance:0.12, cycleEvery:25, recursionPolicy:"ask", heatCap:45, reserve:2,
      gates:["boss","mutation","galaxy","route","recursion"],
      desc:"Zatrzymuje paczkę przed bossem, mutacją, galaktyką, kontraktem trasy i decyzją głębi. Rekurencja pyta zawsze. Wolniej, ale żadna bramka nie ginie w statystyce." },
    sprinter: { id:"sprinter", name:"Sprinter paczek", glyph:"»", threshold:8, progressNeed:6, batch:1,
      sparkFactor:0.82, variance:0.22, cycleEvery:30, recursionPolicy:"cash_small", heatCap:65, reserve:1,
      gates:["boss"],
      desc:"Niski próg i szybsze cykle, zatrzymuje się tylko na bossie. Małe wypłaty głębi wypłacają się same, automatyka trzyma wyższe ciepło. Mniej Iskier z cyklu." },
    cartographer: { id:"cartographer", name:"Kartograf tras", glyph:"⌁", threshold:16, progressNeed:7, batch:1,
      sparkFactor:0.94, variance:0.16, cycleEvery:20, recursionPolicy:"dive1", heatCap:55, reserve:2,
      gates:["boss","mutation","recursion"],
      desc:"Paczka żyje z topologii: polityka sama zaczyna kontrakty tras krawędzi/zygzaka, a rekurencja nurkuje poziom 1. Bez krawędzi cykl jest słabszy." },
    archivist: { id:"archivist", name:"Archiwista cykli", glyph:"▦", threshold:28, progressNeed:9, batch:1,
      sparkFactor:1.58, variance:0.3, cycleEvery:15, recursionPolicy:"dive2", heatCap:50, reserve:3,
      gates:["boss","mutation","galaxy"],
      desc:"Wysoki próg: czeka na mocne cykle, daje więcej Iskier i Cykli, ale paczka stoi, gdy model jest za słaby. Rekurencja nurkuje do poziomu 2." }
  });
  const SCALE_PACKS = Object.freeze([1,10,100,1000]);
  // P5 żywy stół lite: nastrój jest funkcją jawnych zmiennych, prośba ma
  // znany warunek, a sen offline przestawia moduł tylko po zapowiedzi.
  const LIVING_STANCES = Object.freeze({
    feed:{id:"feed",name:"Karmienie",glyph:"◍",request:"Różnorodna seria",desc:"Stół prosi o różne sloty/materiały. Nagroda: Więź i części.",target:3,balls:7},
    train:{id:"train",name:"Tresura",glyph:"⌁",request:"Seria przepływu",desc:"Stół prosi o trasy topologii, granice pola albo sukces łańcucha. Nagroda: Więź i Spoiwo.",target:3,balls:7},
    heal:{id:"heal",name:"Leczenie",glyph:"✚",request:"Chłodna seria",desc:"Stół prosi o ciepło 20–80% i maks. 1 przeciążenie. Nagroda: więcej Więzi, chłodzenie, naprawa organu i tarcza łańcucha.",target:3,balls:7}
  });
  const LIVING_MOODS = Object.freeze({
    calm:{id:"calm",name:"spokojny",glyph:"○"}, content:{id:"content",name:"zadowolony",glyph:"●"},
    hungry:{id:"hungry",name:"głodny",glyph:"◍"}, restless:{id:"restless",name:"niespokojny",glyph:"◐"},
    burned:{id:"burned",name:"oparzone",glyph:"▲"}, sleepy:{id:"sleepy",name:"senny",glyph:"☾"}
  });
  // P6 ewolucja lite: maks. 6 cech, każda z mierzalnej przyczyny.
  // Dziedziczenie jest jawne: rodzic, przyczyna i szansa przed wyborem.
  const EVOLUTION_TRAITS = Object.freeze({
    edge:{id:"edge",name:"Biegacz krawędzi",glyph:"⇤⇥",bonus:10,cause:"lądowania w slotach 1–2 albo 6–7",
      desc:"Krawędź przestaje być karą: +10% monet za poziom, gdy kulka ląduje poza środkiem."},
    center:{id:"center",name:"Serce środka",glyph:"◆",bonus:3,cause:"lądowania w slocie środkowym",
      desc:"+3% monet za poziom przy trafieniu w środek. Środek już płaci mnożnikiem; monokultura przegrywa z kontraktem krawędzi."},
    heat:{id:"heat",name:"Drapieżnik ciepła",glyph:"▲",bonus:3,cause:"rozliczenia przy cieple 55–85%",
      desc:"+3% monet za poziom w gorącej serii. Ciepło już płaci premią; oparzenie stołu nadal rośnie."},
    cool:{id:"cool",name:"Chłodna krew",glyph:"❄",bonus:8,cause:"rozliczenia przy cieple poniżej 35% bez przeciążeń tras",
      desc:"+8% monet za poziom w chłodnej serii; od poziomu 2 dodatkowo -1% ciepła. Bezpieczeństwo płaci."},
    route:{id:"route",name:"Tkacz tras",glyph:"⌁",bonus:8,cause:"przejścia co najmniej 2 krawędzi topologii jedną kulką",
      desc:"+8% monet za poziom przy trasie; od poziomu 2 co 6 trafień +1 Spoiwo."},
    field:{id:"field",name:"Zapylacz pola",glyph:"◉",bonus:6,cause:"przekroczenia granicy aktywnego pola",
      desc:"+6% monet za poziom przy przekroczeniu pola; od poziomu 2 co 6 trafień +1 Odłamek Prawa."}
  });
  const EVOLUTION_TRAIT_IDS = Object.freeze(Object.keys(EVOLUTION_TRAITS));
  // P7 klauzule kontraktów: algebra reguł, maks. 3 aktywne, jeden typ raz.
  // Każda zmienia decyzję w serii; nagroda/kara jawne przed przyjęciem.
  const CONTRACT_CLAUSES = Object.freeze({
    no_heavy:{id:"no_heavy",type:"ban",name:"Bez ciężkiej",glyph:"⊘",target:3,rewardPct:9,penaltyPct:8,
      condition:"Żadna ciężka kulka w kontrakcie (min. 3 kulki serii).",decision:"materiał: wybierasz standardową, lekką albo miedzianą zamiast ciężkiej kontroli toru"},
    no_copper:{id:"no_copper",type:"ban",name:"Bez miedzi",glyph:"⊘",target:3,rewardPct:8,penaltyPct:7,
      condition:"Żadna miedziana kulka w kontrakcie (min. 3 kulki serii).",decision:"materiał: rezygnujesz z przewodzenia miedzi na rzecz innego składu"},
    heat_band:{id:"heat_band",type:"band",name:"Pasmo ciepła",glyph:"▲",target:4,rewardPct:13,penaltyPct:11,
      condition:"4 kulki rozliczone przy cieple 40–70%.",decision:"ryzyko serii: trzymasz ciepło w paśmie zamiast chłodzić do zera albo grzać pod premię"},
    cool_head:{id:"cool_head",type:"band",name:"Chłodna głowa",glyph:"❄",target:3,rewardPct:10,penaltyPct:9,
      condition:"Żadna kulka powyżej 70% ciepła (min. 3 kulki serii).",decision:"ryzyko serii: chłodzisz i celujesz bezpieczniej, rezygnując z gorącej premii"},
    route_flow:{id:"route_flow",type:"route",name:"Przepływ tras",glyph:"⌁",target:3,rewardPct:14,penaltyPct:12,
      condition:"3 kulki przechodzące co najmniej 2 krawędzie topologii.",decision:"topologia: preset i celowanie pod trasy, nie pod sam slot"},
    module_organs:{id:"module_organs",type:"sequence",name:"Cztery organy",glyph:"✦",target:4,rewardPct:12,penaltyPct:10,
      condition:"Traf 4 różne typy modułów w kontrakcie.",decision:"plan serii: zmieniasz aim, żeby kulka odwiedzała różne organy stołu"},
    slot_diversity:{id:"slot_diversity",type:"sequence",name:"Pięć slotów",glyph:"▦",target:5,rewardPct:13,penaltyPct:11,
      condition:"Wyląduj w 5 różnych slotach w kontrakcie.",decision:"aim: celowo rozrzucasz serię zamiast farmić jeden slot"},
    swift_series:{id:"swift_series",type:"limit",name:"Szybka seria",glyph:"»",target:5,rewardPct:10,penaltyPct:9,
      condition:"Ukończ kontrakt w maks. 5 kulkach.",decision:"tempo: agresywniejszy aim i materiał pod szybki cel, bez bezpiecznego dociskania"},
    chain_keep:{id:"chain_keep",type:"limit",name:"Łańcuch bez złamania",glyph:"⛓",target:4,rewardPct:14,penaltyPct:12,
      condition:"Zbuduj Łańcuch Rezonansu do 4 i nie złam go w kontrakcie.",decision:"interwencja: wydajesz albo trzymasz łańcuch świadomie, aim pod warunek serii"},
    edge_duty:{id:"edge_duty",type:"duty",name:"Obowiązek krawędzi",glyph:"⇤⇥",target:2,rewardPct:10,penaltyPct:9,
      condition:"Co najmniej 2 kulki w slotach krawędziowych.",decision:"aim: celujesz w krawędź, którą normalnie omijasz"},
    light_series:{id:"light_series",type:"duty",name:"Lekka seria",glyph:"○",target:4,rewardPct:11,penaltyPct:10,
      condition:"4 lekkie kulki w kontrakcie.",decision:"materiał: lekka kulka zmienia tor i ciepło całej serii"},
    center_rival:{id:"center_rival",type:"territory",name:"Środek rywala",glyph:"◆",target:3,rewardPct:12,penaltyPct:11,
      condition:"Żadna kulka w slocie środkowym (min. 3 kulki serii); środek należy do rywala.",decision:"mapa stołu: omijasz najlepszy slot i budujesz wynik na bokach"},
    field_borders:{id:"field_borders",type:"territory",name:"Granice pola",glyph:"◉",target:3,rewardPct:13,penaltyPct:11,
      condition:"3 przekroczenia granicy aktywnego pola.",decision:"pole: prawo/strefa i aim pod kontrolowane przekroczenia"}
  });
  const CONTRACT_CLAUSE_IDS = Object.freeze(Object.keys(CONTRACT_CLAUSES));
  // P8 frakcje lite + reaktory statystyczne: frakcja jest zobowiązaniem
  // z popytem, tabu i własną akcją, nie mnożnikiem. Neutralność też gra:
  // węższy rozrzut reaktora i brak tabu. Reaktor rozwiązuje aktywna seria.
  const FACTIONS = Object.freeze({
    neutral:{id:"neutral",name:"Wolny Stół",glyph:"○",territory:"brak terytorium",
      demand:"Brak popytu frakcji: grasz bazowe kontrakty i klauzule bez tabu.",
      taboo:"Brak tabu. Neutralność wygrywa, gdy serie nie pasują do żadnej frakcji.",
      action:"Reaktor Wolnego Stołu ma o 20% węższy rozrzut; co trzecia odmowa negocjacji daje +1 Precedens.",
      desc:"Brak zobowiązania, brak kosztu serii pod cudzy popyt, spokojniejszy reaktor."},
    weavers:{id:"weavers",name:"Tkacze Tras",glyph:"⌁",territory:"krawędzie i trasy topologii",
      demand:"Kulka przechodząca co najmniej 2 krawędzie topologii: +1 Wpływu Tkaczy.",
      taboo:"Lądowanie w slocie środkowym: -2 Wpływu. Środek jest terytorium rywala.",
      action:"Przeplot (3 Wpływu): odwróć membranę albo zacznij kontrakt trasy bez Spoiwa.",
      desc:"Frakcja przepływu: aim i blueprint pod trasy, środek boli."},
    guardians:{id:"guardians",name:"Strażnicy Żywego Stołu",glyph:"✚",territory:"chłodne serie i prośby stołu",
      demand:"Chłodna kulka (ciepło <45%) albo spełniona prośba żywego stołu: +1 Wpływu Strażników.",
      taboo:"Kulka powyżej 85% ciepła albo przegrzanie: -2 Wpływu.",
      action:"Ukojenie frakcyjne (3 Wpływu): sytość +15%, oparzenie -15%.",
      desc:"Frakcja opieki: tempo i ciepło serii są decyzją polityczną."},
    negotiators:{id:"negotiators",name:"Negocjatorzy Klauzul",glyph:"§",territory:"umowy i Precedensy",
      demand:"Spełniona klauzula kontraktu: +2 Wpływu Negocjatorów.",
      taboo:"Złamana klauzula: -2 Wpływu. Umowa jest zobowiązaniem, nie dekoracją.",
      action:"Renegocjacja (3 Wpływu + 2 Precedensy): losuj ofertę klauzul od nowa.",
      desc:"Frakcja gramatyki kontraktów: negocjacje mają stronę i koszt."},
    archivists:{id:"archivists",name:"Archiwiści Cykli",glyph:"▦",territory:"paczki, reaktory i długi horyzont",
      demand:"Rozwiązany fragment reaktora albo paczki skali: +1 Wpływu Archiwistów.",
      taboo:"Porzucenie kontraktu: -3 Wpływu. Archiwum nie lubi niedokończonych biegów.",
      action:"Obejście bramki (3 Wpływu): następny fragment reaktora ignoruje bramkę bossa/mutacji/głębi.",
      desc:"Frakcja skali: statystyka imperium ma właściciela i dług."}
  });
  const FACTION_IDS = Object.freeze(Object.keys(FACTIONS));
  const REACTOR_SIZES = Object.freeze([10,100,1000]);
  const REACTOR_RISKS = Object.freeze({
    safe:{id:"safe",name:"Bezpieczny",meanFactor:0.38,failChance:0.04,variance:0.10,desc:"Najniższa średnia, wąski rozrzut, porażka fragmentu rzadka. Reaktor płaci mniej niż paczka skali: to ujście i Wpływ, nie farma Iskier."},
    balanced:{id:"balanced",name:"Zrównoważony",meanFactor:0.45,failChance:0.09,variance:0.20,desc:"45% średniej modelu, umiarkowany rozrzut."},
    wild:{id:"wild",name:"Dziki",meanFactor:0.52,failChance:0.20,variance:0.38,desc:"52% średniej modelu, szeroki rozrzut i realne porażki fragmentów (ok. 20%)."}
  });
  // P9 fabryka stołów lite: ten sam blueprint co stół główny/rekurencja
  // ląduje na taśmie. Profil linii = tempo+materiał+kontrola jakości;
  // partię testuje aktywna seria, potem gracz wysyła, złomuje albo przerabia.
  const FACTORY_PROFILES = Object.freeze({
    careful:{id:"careful",name:"Ostrożna",glyph:"◎",tempo:"wolne",material:"heavy",qc:"ścisła",
      need:10,volume:0.88,defect:0.07,quality:11,costMult:1.05,spread:7,
      desc:"Wolna taśma, ciężki materiał, ścisła kontrola: mniej stołów, mało wad, długa seria testowa."},
    balanced:{id:"balanced",name:"Zrównoważona",glyph:"▦",tempo:"stałe",material:"standard",qc:"standardowa",
      need:7,volume:1,defect:0.15,quality:4,costMult:1,spread:11,
      desc:"Stałe tempo i standardowa kontrola: punkt odniesienia fabryki."},
    fast:{id:"fast",name:"Szybka",glyph:"»",tempo:"szybkie",material:"light",qc:"luźna",
      need:5,volume:1.30,defect:0.22,quality:0,costMult:0.9,spread:16,
      desc:"Szybka taśma, lekki materiał, luźna kontrola: dużo stołów, realne wady i reklamacje."},
    route:{id:"route",name:"Tkacka",glyph:"⌁",tempo:"trasowe",material:"copper",qc:"trasowa",
      need:7,volume:1.08,defect:0.19,quality:2,costMult:1.02,spread:12,
      desc:"Linia pod blueprint tras: jakość rośnie z trasami ≥2 krawędzi, środek psuje partię. Tożsamość Tkaczy."},
    cool:{id:"cool",name:"Chłodna",glyph:"✚",tempo:"chłodne",material:"heavy",qc:"temperaturowa",
      need:8,volume:0.96,defect:0.13,quality:3,costMult:1.12,spread:9,
      desc:"Chłodna taśma pod żywy stół: jakość rośnie przy cieple <45% i sytości, przegrzanie psuje partię. Tożsamość Strażników."}
  });
  const FACTORY_PROFILE_IDS = Object.freeze(Object.keys(FACTORY_PROFILES));
  const FACTORY_BATCH_SIZES = Object.freeze([10,50,200]);
  // P10 sny: offline daje hipotezy o blueprintcie, nigdy nagrody. Trwaly
  // wglad odblokowuje dopiero aktywny test reczna seria po powrocie.
  const DREAM_KINDS = Object.freeze({
    route:{id:"route",name:"Sen tras",glyph:"⌁",need:7,target:3,
      condition:"kulka przechodzi co najmniej 2 krawędzie topologii",
      desc:"Hipoteza: twój blueprint naprawdę prowadzi przepływ, nie tylko wygląda na trasowy."},
    cool:{id:"cool",name:"Sen chłodu",glyph:"✚",need:7,target:4,
      condition:"kulka ląduje w slotach 2–6 przy cieple poniżej 45%",
      desc:"Hipoteza: chłodna seria jest twoją stabilną tożsamością, nie przypadkiem."},
    diversity:{id:"diversity",name:"Sen różnorodności",glyph:"✦",need:7,target:5,
      condition:"różne sloty w serii testowej (cel: 5 z 7)",
      desc:"Hipoteza: stół nie jest monokulturą środka ani krawędzi."},
    center:{id:"center",name:"Sen środka",glyph:"◎",need:7,target:4,
      condition:"kulka ląduje w slotach 3–5",
      desc:"Hipoteza: środek stołu jest przewidywalny przy twoim celowaniu."},
    edge:{id:"edge",name:"Sen krawędzi",glyph:"◐",need:7,target:3,
      condition:"kulka ląduje w skrajnych slotach 1 albo 7",
      desc:"Hipoteza: krawędzie są narzędziem, a nie tylko podatkiem."},
    field:{id:"field",name:"Sen pola",glyph:"◈",need:7,target:3,
      condition:"kulka kontrolowanie przekracza granicę pola",
      desc:"Hipoteza: prawo pola zmienia tor w sposób, który umiesz powtórzyć."}
  });
  const DREAM_KIND_IDS = Object.freeze(Object.keys(DREAM_KINDS));
  // P10 Kompilator polityk: reguly gracza z ladunkami na jedna serie
  // 35 recznych kulek. Warunek, akcja, koszt i prognoza jawne przed
  // wlaczeniem; automatyka i offline nigdy nie wyzwalaja regul.
  const POLICY_RULES = Object.freeze({
    cool_guard:{id:"cool_guard",name:"Strażnik chłodu",glyph:"✚",
      condition:"ręczna kulka rozlicza się przy cieple co najmniej 75%",
      action:"reaktor oddaje 8% ciepła (ładunek znika)",
      desc:"Bezpieczeństwo serii kosztem części i Precedensu. Nie celuje i nie rzuca za gracza."},
    edge_guard:{id:"edge_guard",name:"Strażnik krawędzi",glyph:"◐",
      condition:"ręczna kulka ląduje w skrajnym slocie",
      action:"-4% ciepła i +1 Odłamek Prawa, jeśli pola są włączone",
      desc:"Krawędź jako informacja o polu, nie darmowa farma odłamków: ładunki są limitowane."},
    route_memory:{id:"route_memory",name:"Pamięć tras",glyph:"⌁",
      condition:"ręczna kulka przechodzi co najmniej 2 krawędzie topologii",
      action:"+2 do kamienia milowego przepływu Spoiwa",
      desc:"Reguła dla blueprintów trasowych; bez krawędzi prognoza uczciwie pokazuje zero."},
    chain_saver:{id:"chain_saver",name:"Ratownik łańcucha",glyph:"⛓",
      condition:"warunek serii łamie Łańcuch Rezonansu",
      action:"łańcuch odzyskuje 1 punkt (maks. 12)",
      desc:"Miękki powrót po porażce serii, nie tarcza na stałe."},
    factory_qc:{id:"factory_qc",name:"Kontrola fabryki",glyph:"▦",
      condition:"test partii fabryki i ręczna kulka przy cieple co najmniej 70%",
      action:"kulka testowa liczona jak o 12% chłodniejsza, reaktor -4% ciepła",
      desc:"Reguła łączy Kompilator z fabryką; bez partii na taśmie nie robi nic."}
  });
  const POLICY_RULE_IDS = Object.freeze(Object.keys(POLICY_RULES));
  // P11 konstytucja: artykul to zobowiazanie na serie 35 recznych kulek.
  // Warunek, naruszenie, koszt i nagroda jawne; zlamanie nie kasuje buildu.
  const CONSTITUTION_RULES = Object.freeze({
    cool_head:{id:"cool_head",name:"Artykuł chłodu",glyph:"✚",target:18,maxBreaches:3,
      condition:"kulka rozlicza się przy cieple poniżej 60%",breach:"ciepło co najmniej 85%",
      desc:"Świat nagradza chłodną serię; gorące kulki są naruszeniem, nie karą za offline."},
    open_routes:{id:"open_routes",name:"Artykuł tras",glyph:"⌁",target:6,maxBreaches:3,
      condition:"kulka przechodzi co najmniej 2 krawędzie",breach:"gorący środek bez trasy (ciepło co najmniej 75%)",
      desc:"Konstytucja przepływu: blueprint ma prowadzić kulki, nie dekorować stół."},
    no_monoculture:{id:"no_monoculture",name:"Artykuł różnorodności",glyph:"✦",target:6,maxBreaches:3,
      condition:"różne sloty w serii (cel 5 z 7)",breach:"ten sam slot 4 razy z rzędu",
      desc:"Zakaz monokultury: seria ma odwiedzać stół, nie jeden slot."},
    edge_rights:{id:"edge_rights",name:"Artykuł krawędzi",glyph:"◐",target:8,maxBreaches:3,
      condition:"kulka ląduje w skrajnym slocie",breach:"środek przy cieple co najmniej 75%",
      desc:"Krawędzie mają prawa obywatelskie; środek w gorącej serii je łamie."},
    chain_oath:{id:"chain_oath",name:"Artykuł łańcucha",glyph:"⛓",target:6,maxBreaches:3,
      condition:"kulka spełnia warunek Łańcucha Rezonansu",breach:"złamanie zbudowanego łańcucha (wartość co najmniej 4)",
      desc:"Przysięga serii: rezonans jest zasadą świata, porażka miękka."}
  });
  const CONSTITUTION_RULE_IDS = Object.freeze(Object.keys(CONSTITUTION_RULES));
  // P11 czas lite: tryb na 35 recznych kulek zmienia ryzyko nastepnej
  // kulki i interakcje z konstytucja, nie tylko animacje.
  const TIME_MODES = Object.freeze({
    normal:{id:"normal",name:"Czas zwykły",glyph:"○",desc:"Bez kosztu i bez efektu. Punkt odniesienia.",
      effect:"brak efektu"},
    slow:{id:"slow",name:"Spowolnienie",glyph:"◔",desc:"Każda ręczna kulka chłodzi reaktor o 2% i chroni artykuł chłodu.",
      effect:"-2% ciepła / ręczną kulkę"},
    fast:{id:"fast",name:"Przyspieszenie",glyph:"»",desc:"Gorętsza seria: +2% ciepła, ale co 7 ręcznych kulek +1 część z tempa.",
      effect:"+2% ciepła, +1 część co 7 kulek"},
    rewind:{id:"rewind",name:"Cofnięcie",glyph:"↩",desc:"Raz w serii kasuje naruszenie konstytucji i przywraca 2 punkty łańcucha.",
      effect:"1 cofnięcie naruszenia / serię"}
  });
  const TIME_MODE_IDS = Object.freeze(Object.keys(TIME_MODES));
  // P12 kolaps: swiadoma zmiana praw swiata na serie 35 recznych kulek.
  // Prognoza jawnie pokazuje co zostaje, co znika i jakie prawo wchodzi;
  // porazka nie kasuje buildu ani atlasu, odmowa jest strategia.
  const COLLAPSE_LAWS = Object.freeze({
    cool_collapse:{id:"cool_collapse",name:"Kolaps chłodu",glyph:"✚",target:16,reward:10,entry:"atlas_cool",
      condition:"kulka rozlicza się przy cieple poniżej 60%",
      law:"prawo chłodu: gorąca seria traci sens, chłodna buduje atlas",
      desc:"Świat po kolapsie nagradza chłodną serię; ciepło startuje z 35%."},
    route_collapse:{id:"route_collapse",name:"Kolaps tras",glyph:"⌁",target:8,reward:13,entry:"atlas_route",
      condition:"kulka przechodzi co najmniej 2 krawędzie topologii",
      law:"prawo przepływu: blueprint prowadzi kulki, środek bez trasy nie liczy się",
      desc:"Kolaps pod trasy: bez krawędzi prognoza uczciwie pokazuje zero."},
    edge_collapse:{id:"edge_collapse",name:"Kolaps krawędzi",glyph:"◐",target:7,reward:11,entry:"atlas_edge",
      condition:"kulka ląduje w skrajnym slocie",
      law:"prawo krawędzi: skrajne sloty są centrum nowego świata",
      desc:"Krawędzie przestają być podatkiem i stają się celem serii."},
    diversity_collapse:{id:"diversity_collapse",name:"Kolaps różnorodności",glyph:"✦",target:7,reward:7,entry:"atlas_diversity",
      condition:"różne sloty w serii (cel 7 z 7)",
      law:"prawo różnorodności: monokultura jednego slotu nie buduje świata",
      desc:"Nowy świat wymaga odwiedzin całego stołu, nie jednego slotu."}
  });
  const COLLAPSE_LAW_IDS = Object.freeze(Object.keys(COLLAPSE_LAWS));
  // Atlas: odkrycia z kolapsow wracaja jako wybory na serie, nie premia
  // automatyczna. Wpis trzeba swiadomie wlaczyc i zaplacic koszt.
  const ATLAS_ENTRIES = Object.freeze({
    atlas_cool:{id:"atlas_cool",name:"Wpis chłodu",glyph:"✚",from:"cool_collapse",
      effect:"-1% ciepła / ręczną kulkę, +1 część co 14 chłodnych kulek",desc:"Odkrycie chłodnego świata: seria oddaje ciepło."},
    atlas_route:{id:"atlas_route",name:"Wpis tras",glyph:"⌁",from:"route_collapse",
      effect:"+1 Spoiwo co 5 kulek z trasą (min. 2 krawędzie)",desc:"Odkrycie przepływu: trasy karmią topologię."},
    atlas_edge:{id:"atlas_edge",name:"Wpis krawędzi",glyph:"◐",from:"edge_collapse",
      effect:"+1 Odłamek Prawa co 3 krawędziowe kulki",desc:"Odkrycie krawędzi: skrajne sloty dają odłamki."},
    atlas_diversity:{id:"atlas_diversity",name:"Wpis różnorodności",glyph:"✦",from:"diversity_collapse",
      effect:"+1 część za co 2 nowe sloty w serii (maks. 3)",desc:"Odkrycie różnorodności: nowe sloty płacą częściami."}
  });
  const ATLAS_ENTRY_IDS = Object.freeze(Object.keys(ATLAS_ENTRIES));
  // P13 rynek: ceny epoki 35 recznych kulek zapowiedziane przed seria,
  // spread kupna/sprzedazy i limit transakcji blokuja arbitraz bez kosztu.
  // Pogoda: prognoza epoki i nastepnej, postawa gracza zmienia ryzyko.
  const WEATHER_KINDS = Object.freeze({
    calm:{id:"calm",name:"Spokój",glyph:"○",desc:"Normalna fizyka serii.",risk:"brak dodatkowego ryzyka"},
    heatwave:{id:"heatwave",name:"Fala ciepła",glyph:"♨",desc:"Seria grzeje reaktor szybciej.",risk:"+ciepło w serii, jazda na fali płaci częściami"},
    storm:{id:"storm",name:"Burza",glyph:"ϟ",desc:"Tor jest nerwowy, krawędzie częściej.",risk:"+ciepło i krawędzie, jazda na burzy płaci częściami"},
    frost:{id:"frost",name:"Mróz",glyph:"❄",desc:"Reaktor stygnie, premia za ciepło słabsza.",risk:"chłodna seria bez premii"},
    aurora:{id:"aurora",name:"Zorza",glyph:"✦",desc:"Pole świeci: przekroczenia granicy cenniejsze.",risk:"zorza nagradza ruch przez pole"}
  });
  const WEATHER_KIND_IDS = Object.freeze(Object.keys(WEATHER_KINDS));
  const WEATHER_STANCES = Object.freeze({
    none:{id:"none",name:"Bez postawy",glyph:"○",cost:{parts:0},effect:"pogoda działa bez osłony i bez premii"},
    shelter:{id:"shelter",name:"Schronienie",glyph:"⌂",cost:{parts:4},effect:"-2% ciepła / kulkę i +1 część co 10 kulek bezpiecznej pracy"},
    ride:{id:"ride",name:"Jazda na pogodzie",glyph:"»",cost:{parts:0},effect:"+6% ciepła / kulkę; w burzy/fali +1 część co 24 kulki, przegrzanie od 90%"},
    anchor:{id:"anchor",name:"Kotwica",glyph:"⚓",cost:{parts:2},effect:"-1% ciepła / kulkę i +1 Odłamek Prawa co 7 kulek"}
  });
  const WEATHER_STANCE_IDS = Object.freeze(Object.keys(WEATHER_STANCES));
  // P14 orbity/echa/wszechswiaty: prawa zmieniaja fizyke, ryzyko albo
  // dostepne akcje serii, nie sam mnoznik. Odmowa = obecny wszechswiat.
  const ORBITS = Object.freeze({
    low_orbit:{id:"low_orbit",name:"Niska orbita",glyph:"◔",target:14,
      condition:"kulka ląduje w slotach 3–5 przy cieple poniżej 70%",
      effect:"-1% ciepła / kulkę",desc:"Orbita blisko stołu: chłodna precyzja środka."},
    edge_orbit:{id:"edge_orbit",name:"Orbita krawędzi",glyph:"◐",target:8,
      condition:"kulka ląduje w skrajnym slocie",
      effect:"+1% ciepła / kulkę, +1 Odłamek co 3 krawędzie",desc:"Orbita skrajna: krawędzie karmią pole, seria grzeje."},
    route_orbit:{id:"route_orbit",name:"Orbita tras",glyph:"⌁",target:8,
      condition:"kulka przechodzi co najmniej 2 krawędzie",
      effect:"+1 Spoiwo co 5 kulek z trasą, trasa odciąża obciążenia krawędzi",desc:"Orbita przepływu: blueprint prowadzi serię, jedyna oś Spoiwa i odciążenia (Pareto, nie mnożnik)."},
    hot_orbit:{id:"hot_orbit",name:"Gorąca orbita",glyph:"♨",target:12,
      condition:"kulka rozlicza się przy cieple co najmniej 55%",
      effect:"+2% ciepła / kulkę, +1 część co 10 kulek",desc:"Orbita blisko reaktora: tempo za ryzyko przegrzania."}
  });
  const ORBIT_IDS = Object.freeze(Object.keys(ORBITS));
  const ECHOES = Object.freeze({
    repeat_echo:{id:"repeat_echo",name:"Echo powtórzenia",glyph:"↺",target:8,
      condition:"kulka ląduje w tym samym slocie co poprzednia",
      desc:"Echo pamięta poprzedni slot: powtarzalność jest celem."},
    diversity_echo:{id:"diversity_echo",name:"Echo różnorodności",glyph:"✦",target:6,
      condition:"różne sloty w serii (cel 6 z 7)",
      desc:"Echo odwiedza cały stół, monokultura nie wraca."},
    chain_echo:{id:"chain_echo",name:"Echo łańcucha",glyph:"⛓",target:5,
      condition:"kulka spełnia warunek Łańcucha Rezonansu",
      desc:"Echo rezonansu: seria trzyma warunek łańcucha."},
    cool_echo:{id:"cool_echo",name:"Echo chłodu",glyph:"✚",target:18,
      condition:"kulka rozlicza się przy cieple poniżej 60%",
      desc:"Echo chłodnego świata: spokój wraca jako zasada."}
  });
  const ECHO_IDS = Object.freeze(Object.keys(ECHOES));
  const UNIVERSES = Object.freeze({
    home:{id:"home",name:"Wszechświat domowy",glyph:"○",
      law:"obecne prawa bez zmian",effect:"brak efektu",desc:"Punkt odniesienia i realna strategia odmowy."},
    inverted:{id:"inverted",name:"Wszechświat odwrócony",glyph:"⇋",
      law:"krawędź jest centrum, środek grzeje",
      effect:"krawędź +1 część co 3, środek +2% ciepła",
      desc:"Prawa odwrócone: celuj w krawędzie, środek jest podatkiem."},
    cold:{id:"cold",name:"Wszechświat zimny",glyph:"❄",
      law:"reaktor oddaje ciepło każdej kulce",
      effect:"-2% ciepła / kulkę, +1 część co 14 chłodnych kulek",
      desc:"Zimne prawa: bezpieczeństwo kosztem premii za ciepło."},
    route:{id:"route",name:"Wszechświat tras",glyph:"⌁",
      law:"przepływ przez krawędzie buduje stół",
      effect:"+1 Spoiwo co 4 kulki z trasą i +1 część co 10, trasa odciąża krawędzie, środek bez trasy +1% ciepła",
      desc:"Prawa przepływu: blueprint jest fizyką świata."},
    fragile:{id:"fragile",name:"Wszechświat kruchy",glyph:"◇",
      law:"tempo płaci częściami, ciepło rośnie szybciej",
      effect:"+2% ciepła / kulkę, +1 część co 12 kulek",
      desc:"Kruche prawa: części z tempa, ryzyko przegrzania."}
  });
  const UNIVERSE_IDS = Object.freeze(Object.keys(UNIVERSES));
  // Boss Regulatora po P14: zapowiedz regula/cel/koszt/nagroda, decyzje
  // w serii (interwencje) zmieniaja wynik, odmowa bez kary, porazka
  // bez kasowania buildu i z informacja (cel -2 przy powrocie).
  const REGULATOR_RULES = Object.freeze({
    narrow_center:{id:"narrow_center",name:"Wąski środek Regulatora",glyph:"◎",target:12,
      condition:"kulka ląduje w środkowym slocie",
      desc:"Regulator zwęża świat do środka: sąsiednie sloty nie liczą się i płacą 2 monety podatku."},
    edge_tax:{id:"edge_tax",name:"Podatek krawędzi Regulatora",glyph:"◐",target:24,
      condition:"kulka ląduje poza skrajnymi slotami",
      desc:"Regulator opodatkowuje krawędzie 3 monetami: seria ma trzymać się stołu."},
    cool_cap:{id:"cool_cap",name:"Limit ciepła Regulatora",glyph:"✚",target:18,
      condition:"kulka rozlicza się przy cieple poniżej 65%",
      desc:"Regulator stawia limit ciepła: gorąca kulka płaci 2 monety i nie liczy się."},
    diversity_audit:{id:"diversity_audit",name:"Audyt różnorodności Regulatora",glyph:"✦",target:5,
      condition:"różne sloty w serii (cel 5 z 7)",
      desc:"Regulator audytuje monokulturę: stół ma być odwiedzony cały."}
  });
  const REGULATOR_RULE_IDS = Object.freeze(Object.keys(REGULATOR_RULES));
  const SCALE_THRESHOLDS = Object.freeze([8,16,28]);
  const DECISION_DEFINITION = "Decyzja znacząca: świadomy wybór zmieniający konfigurację, ryzyko albo następną kulkę (prawo/strefa, preset/trasa, kontrakt/mutacja, rekurencja, polityka/próg/paczka, wydanie zasobu). Sam rzut, losowy aim, automatyka i fizyka nie liczą się. Raportujemy decyzje/35 ręcznych kulek; interwencje (wydanie zasobu w serii) osobno/35.";
  function decisionRate(decisions, balls) { return balls > 0 ? decisions * 35 / balls : 0; }

  function clamp(v, min, max) { v = Number(v); if (Number.isNaN(v)) v = min; if (!Number.isFinite(max)) max = min; return Math.max(min, Math.min(max, v)); } // audyt od zera: NaN max (np. prestiges:"x" -> maxBalls) dawal balls=NaN po imporcie
  function round1(v) { return Math.round(v * 10) / 10; }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  const own=(o,k)=>typeof k==="string"&&Object.hasOwn(o,k);
  function num(v, fallback) { return Number.isFinite(Number(v)) ? Number(v) : fallback; }
  function int(v, fallback) { return Math.floor(num(v, fallback)); }

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function rng() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function defaultLayers() {
    return {
      fields: { enabled: true, law: null, zone: "center", direction: 1, shards: 0,
        archived: null, crossings: 0, interventions: 0 },
      chain: { enabled: true, value: 0, peak: 0, condition: "opposite", series: 0,
        seriesBalls: 0, lastSlot: null, shield: false, gained: 0, broken: 0,
        spent: 0, interventions: 0, lastReason: "Łańcuch odblokuje się po drugim kontrakcie.",
        archivedValue: 0 },
      recursion: { enabled: true, unlockedEver: false, deepSlot: 3, slotChosen: false,
        depth: 0, archivedDepth: 0, archived: null, policy: "ask", pending: null,
        seal: 0, echo: 0, entries: 0, cashes: 0, dives: 0, deepDives: 0,
        returns: 0, failures: 0, recoveries: 0, awaitingRecovery: false,
        bestMult: 1, lastOutcome: "Slot otworzy się po pierwszym prestiżu albo przy 50 Iskrach." },
      topology: { enabled: true, unlockedEver: false, binder: 0, archivedBinder: 0,
        edges: [], membrane: null, membraneDir: 1, loads: {}, blueprints: [null,null,null],
        route: null, archived: null, traversals: 0, overloads: 0, routesDone: 0, routesFailed: 0, edgeFloorStreak: 0,
        decisions: 0, lastOutcome: "Topologia otworzy się po poznaniu rekurencji: 3 wejścia w głęboki slot albo 100 Iskier." },
      scale: { enabled:true, unlockedEver:false, cycles:0, archivedCycles:0, policy:"guardian",
        threshold:16, packSize:10, queueRemaining:0, queueTotal:0, progress:0,
        packsDone:0, cyclesDone:0, prestigesFromPacks:0, sparksFromPacks:0,
        gateStops:0, decisions:0, policyChanges:0, lastGate:null, lastGateId:null, lastReport:null, archived:null,
        lastOutcome:"Skala prestiżu otworzy się po 2 prestiżach, przy 150 Iskrach albo po 3 kontraktach tras." },
      liveTable:{enabled:true,unlockedEver:false,bond:0,archivedBond:0,satiety:50,burn:0,
        imprintSlot:null,imprintCount:0,lastSlot:null,lastMaterial:null,stance:"feed",request:null,restBalls:0,
        anchorSlot:null,anchorBalls:0,anchorHits:0,dreamPlan:null,sleepDebt:0,manualBalls:0,
        mode:"feed",pendingChange:null,announcedAt:0,failures:0,decisions:0,interventions:0,requestsDone:0,requestsFailed:0,recoveries:0,awaitingRecovery:false,
        sleepReports:0,dreamShifts:0,lastMood:"calm",lastCauses:[],archived:null,
        lastOutcome:"Żywy stół obudzi się po 2 prestiżach, przy 200 Iskrach, po 2 kontraktach tras albo 10 cyklach skali."},
      evolution:{enabled:true,unlockedEver:false,generation:0,traits:{},parents:[],pendingChoice:null,
        decisions:0,interventions:0,failures:0,recoveries:0,lastOutcome:"Ewolucja obudzi się po 3 prestiżach, przy 300 Iskrach, po 3 prośbach żywego stołu albo 25 cyklach skali.",
        archived:null,biomass:0,evidence:{},suppressed:{},triggerCounts:{},awaitingRecovery:false,hypothesis:null,manualBalls:0},
      contractClauses:{enabled:true,unlockedEver:false,active:[],offered:[],decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Klauzule otworzą się po 3 generacjach ewolucji, 12 kontraktach, przy 400 Iskrach albo po 4 prestiżach.",
        archived:null,precedent:0,accepted:0,refused:0,fulfilled:0,brokenTotal:0,awaitingRecovery:false,
        refusedForContract:null,boundContractId:null,offerSeed:0,offerClosed:false},
      factions:{enabled:true,unlockedEver:false,faction:"neutral",
        standing:{weavers:0,guardians:0,negotiators:0,archivists:0},reactor:null,
        decisions:0,interventions:0,failures:0,recoveries:0,
        lastOutcome:"Frakcje otworzą się przy 6 Precedensach, po 6 spełnionych klauzulach, po 5 prestiżach, przy 600 Iskrach albo 100 cyklach skali.",
        archived:null,switches:0,commitmentBalls:0,manualBalls:0,packsDone:0,cyclesDone:0,
        sparksFromReactor:0,precedentSpent:0,biomassSpent:0,awaitingRecovery:false,gateBypass:false,neutralRefusals:0,lastConversionManualBalls:-999},
      factory:{enabled:true,unlockedEver:false,blueprintId:null,
        lines:[{id:"main",profile:"balanced",tempo:"stałe",material:"standard",qc:"standardowa"}],
        batch:null,brand:0,decisions:0,interventions:0,failures:0,recoveries:0,
        lastOutcome:"Fabryka otworzy się po 100 cyklach reaktora, 2 paczkach reaktora, po 6 prestiżach, przy 900 Iskrach albo 36 kontraktach.",
        archived:null,refused:0,batchesDone:0,shipped:0,scrapped:0,reworked:0,tablesShipped:0,
        coinsFromFactory:0,partsSpent:0,precedentSpent:0,biomassSpent:0,brandSpent:0,brandReworks:0,awaitingRecovery:false,
        hypothesis:null,offlineReports:0,manualBalls:0,manualBallsAtRefuse:-999},
      dreams:{enabled:true,unlockedEver:false,report:null,proposals:[],test:null,
        insights:{},lucidity:0,decisions:0,interventions:0,failures:0,recoveries:0,
        lastOutcome:"Sny otworzą się po pierwszej partii fabryki, przy 2 Marki, po 7 prestiżach, przy 1200 Iskrach albo 42 kontraktach. Offline da hipotezę, aktywna seria ją potwierdzi.",
        archived:null,reports:0,confirmed:0,refused:0,abandoned:0,reinterpreted:0,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      policyCompiler:{enabled:true,unlockedEver:false,rules:[],decisions:0,interventions:0,
        failures:0,recoveries:0,
        lastOutcome:"Kompilator otworzy się po pierwszym potwierdzonym śnie, 3 wysyłkach fabryki, po 8 prestiżach albo przy 1500 Iskrach. Reguły piszesz ty, automatyka ich nie wymyśla.",
        archived:null,activated:0,removed:0,refused:0,triggers:0,expired:0,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      constitution:{enabled:true,unlockedEver:false,rules:[],legitimacy:0,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Konstytucja otworzy się po potwierdzonym śnie, regule Kompilatora, po 9 prestiżach albo przy 2000 Iskrach. Artykuł to zobowiązanie na serię, odmowa bez kary.",
        archived:null,adopted:0,fulfilled:0,broken:0,refused:0,amended:0,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false,lastSlotStreak:0,lastSlot:null},
      time:{enabled:true,unlockedEver:false,mode:"normal",ballsLeft:0,rewindLeft:0,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Czas otworzy się z konstytucją: spowolnienie, przyspieszenie albo cofnięcie zmieniają ryzyko serii, nie tylko animację.",
        archived:null,changes:0,refused:0,rewinds:0,partsFromFast:0,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      collapse:{enabled:true,unlockedEver:false,collapses:0,active:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Kolaps otworzy się po spełnionym artykule, przy 3 Legitymacji, po 10 prestiżach albo przy 2600 Iskrach. To świadoma zmiana praw świata, nie reset dla mnożnika.",
        archived:null,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      atlas:{enabled:true,unlockedEver:false,entries:[],active:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Atlas otworzy się z kolapsem: odkrycia wrócą jako wybory na serię, nie automatyczna premia.",
        archived:null,applied:0,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      market:{enabled:true,unlockedEver:false,prices:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Rynek otworzy się po kolapsie, wpisie atlasu, po 11 prestiżach albo przy 3200 Iskrach. Ceny epoki zobaczysz przed serią; offline daje raport, nie transakcje.",
        archived:null,epoch:0,ballsLeft:35,tradesLeft:3,trades:0,hedge:null,refused:0,refusedEpoch:-1,tradedEpoch:-1,impact:0,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false,lastTrade:null},
      weather:{enabled:true,unlockedEver:false,forecast:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Pogoda otworzy się z rynkiem: prognoza epoki i następnej przed serią, postawa zmienia ryzyko, odmowa bez kary.",
        archived:null,epoch:0,ballsLeft:35,stance:"none",refused:0,epochFailed:false,manualBallsAtDecision:-999,
        manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      orbits:{enabled:true,unlockedEver:false,active:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Orbity otworzą się po transakcji rynku, 2 decyzjach pogody, po 12 prestiżach albo przy 4000 Iskrach. Orbita zmienia ryzyko serii na 35 ręcznych kulek.",
        archived:null,completed:0,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false},
      echoes:{enabled:true,unlockedEver:false,active:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Echa otworzą się z orbitami: echo pamięta serię i nagradza powtarzalność albo różnorodność, odmowa bez kary.",
        archived:null,completed:0,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false,lastSlot:null},
      universes:{enabled:true,unlockedEver:false,active:"home",decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Wszechświaty otworzą się z orbitami: prawa świata zmieniają fizykę i ryzyko, obecny wszechświat jest strategią.",
        archived:null,changes:0,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false,lastChangeManualBalls:-999},
      bossRegulator:{enabled:true,unlockedEver:false,active:null,decisions:0,interventions:0,
        failures:0,recoveries:0,lastOutcome:"Regulator otworzy się po zmianie wszechświata, ukończonej orbicie, po 13 prestiżach albo przy 5000 Iskrach. Reguła, cel, koszt i nagroda będą jawne przed serią; odmowa bez kary.",
        archived:null,wins:0,refused:0,manualBalls:0,manualBallsAtRefuse:-999,awaitingRecovery:false,targetRelief:0}
    };
  }
  function sanitizeRecursionPending(raw) {
    if (!isObj(raw)) return null;
    const phases = ["choice1", "innerReady", "choice2"];
    // innerFlying jest stanem runtime: po przeładowaniu wracamy do celowania
    // w mini-stole bez utraty wstrzymanej wypłaty.
    const innerAttempts = clamp(int(raw.innerAttempts, 0), 0, 9);
    // Drugi kill mini-stolu rozlicza Pustke: retry nie jest darmowy.
    const phase = raw.phase === "innerFlying" ? (innerAttempts >= 2 ? "choice2" : "innerReady") : phases.includes(raw.phase) ? raw.phase : null;
    if (!phase) return null;
    const outcome = isObj(raw.outcome) ? raw.outcome : {};
    return {
      phase,
      slotIndex: clamp(int(raw.slotIndex, 3), 0, 6),
      baseCoins: clamp(int(raw.baseCoins, 0), 0, 1000000000000),
      heldCoins: raw.phase === "innerFlying" && innerAttempts >= 2 ? Math.min(clamp(int(raw.heldCoins, raw.baseCoins || 0), 0, 1000000000000), Math.floor(clamp(int(raw.baseCoins, 0), 0, 1000000000000) * 0.1)) : clamp(int(raw.heldCoins, raw.baseCoins || 0), 0, 1000000000000), // Debug12: Pustka rozlicza heldCoins, nie tylko innerMult
      dived: !!raw.dived,
      innerAttempts,
      innerSlotIndex: raw.phase === "innerFlying" && innerAttempts >= 2 ? 2 : Number.isFinite(Number(raw.innerSlotIndex)) && raw.innerSlotIndex !== null
        ? clamp(int(raw.innerSlotIndex, 0), 0, 4) : null,
      innerMult: raw.phase === "innerFlying" && innerAttempts >= 2 ? 0.1 : clamp(num(raw.innerMult, 1), 0, 10),
      depthGain: clamp(int(raw.depthGain, 0), 0, 10),
      aimX: clamp(num(raw.aimX, 210), 36, 384),
      outcome: {
        slotIndex: clamp(int(outcome.slotIndex, raw.slotIndex || 3), 0, 6),
        events: Array.isArray(outcome.events) ? outcome.events.slice(0, 40).map((e) => String(e).slice(0, 32)) : [],
        material: own(MATERIALS,outcome.material) ? outcome.material : "standard",
        heatAtSettle: clamp(num(outcome.heatAtSettle, 0), 0, 100),
        overheated: !!outcome.overheated,
        contractId: outcome.contractId == null ? null : String(outcome.contractId).slice(0, 80),
        countsForContract: outcome.countsForContract !== false,
        automated: false, reserved: !!outcome.reserved,
        fieldCrossings: clamp(int(outcome.fieldCrossings, 0), 0, 100),
        topologyEdges: Array.isArray(outcome.topologyEdges) ? outcome.topologyEdges.slice(0, 24).map((e) => String(e).slice(0, 32)) : [],
        topologyNodes: Array.isArray(outcome.topologyNodes) ? outcome.topologyNodes.slice(0, 24).map((e) => String(e).slice(0, 32)) : [],
        topologyHits: clamp(int(outcome.topologyHits, 0), 0, 100),
        topologyOverloads: clamp(int(outcome.topologyOverloads, 0), 0, 100)
      }
    };
  }
  function sanitizeLayers(raw) {
    const base = defaultLayers();
    const out = {};
    // Nieznane namespace z nowszego zapisu zachowujemy bez interpretacji,
    // żeby cofnięcie wersji gry nie kasowało postępu przyszłych warstw.
    if (isObj(raw)) {
      for (const [id, value] of Object.entries(raw).slice(0, 32)) {
        if (id !== "__proto__" && id !== "constructor" && id !== "prototype" && id !== "fields" && id !== "chain" && id !== "recursion" && id !== "topology" && id !== "scale" && id !== "liveTable" && id !== "evolution" && id !== "contractClauses" && id !== "factions" && id !== "factory" && id !== "dreams" && id !== "policyCompiler" && id !== "constitution" && id !== "time" && id !== "collapse" && id !== "atlas" && id !== "market" && id !== "weather" && id !== "orbits" && id !== "echoes" && id !== "universes" && id !== "bossRegulator" && isObj(value)) {
          try { const t=JSON.stringify(value); if(t.length<=16384) out[id]=JSON.parse(t); } catch (_) { /* pomiń uszkodzony/za duzy namespace */ }
        }
      }
    }
    const f = isObj(raw && raw.fields) ? raw.fields : {};
    out.fields = { ...base.fields, ...f };
    out.fields.enabled = f.enabled !== false;
    out.fields.law = (own(FIELD_LAWS,f.law)?FIELD_LAWS[f.law]:undefined) ? f.law : null;
    out.fields.zone = (own(FIELD_ZONES,f.zone)?FIELD_ZONES[f.zone]:undefined) ? f.zone : "center";
    out.fields.direction = f.direction === -1 ? -1 : 1;
    out.fields.shards = clamp(int(f.shards, 0), 0, 999);
    out.fields.crossings = clamp(int(f.crossings, 0), 0, 1000000000);
    out.fields.interventions = clamp(int(f.interventions, 0), 0, 1000000000);
    out.fields.archived = isObj(f.archived) ? {
      law: (own(FIELD_LAWS,f.archived.law)?FIELD_LAWS[f.archived.law]:undefined) ? f.archived.law : null,
      zone: (own(FIELD_ZONES,f.archived.zone)?FIELD_ZONES[f.archived.zone]:undefined) ? f.archived.zone : "center",
      direction: f.archived.direction === -1 ? -1 : 1
    } : null;
    const c = isObj(raw && raw.chain) ? raw.chain : {};
    out.chain = { ...base.chain, ...c };
    out.chain.enabled = c.enabled !== false;
    out.chain.value = clamp(int(c.value, 0), 0, 12);
    out.chain.peak = clamp(Math.max(out.chain.value, int(c.peak, 0)), 0, 12);
    out.chain.condition = (own(CHAIN_CONDITIONS,c.condition)?CHAIN_CONDITIONS[c.condition]:undefined) ? c.condition : "opposite";
    out.chain.series = clamp(int(c.series, 0), 0, 1000000000);
    out.chain.seriesBalls = clamp(int(c.seriesBalls, 0), 0, 6);
    out.chain.lastSlot = Number.isFinite(Number(c.lastSlot)) && c.lastSlot !== null
      ? clamp(int(c.lastSlot, 0), 0, 6) : null;
    out.chain.shield = !!c.shield;
    out.chain.gained = clamp(int(c.gained, 0), 0, 1000000000);
    out.chain.broken = clamp(int(c.broken, 0), 0, 1000000000);
    out.chain.spent = clamp(int(c.spent, 0), 0, 1000000000);
    out.chain.interventions = clamp(int(c.interventions, 0), 0, 1000000000);
    out.chain.archivedValue = clamp(int(c.archivedValue, 0), 0, 12);
    out.chain.lastReason = typeof c.lastReason === "string" ? c.lastReason.slice(0, 180) : base.chain.lastReason;
    const r = isObj(raw && raw.recursion) ? raw.recursion : {};
    out.recursion = { ...base.recursion, ...r };
    out.recursion.enabled = r.enabled !== false;
    out.recursion.unlockedEver = !!r.unlockedEver;
    out.recursion.deepSlot = clamp(int(r.deepSlot, 3), 0, 6);
    out.recursion.slotChosen = !!r.slotChosen;
    out.recursion.depth = clamp(int(r.depth, 0), 0, 999);
    out.recursion.archivedDepth = clamp(int(r.archivedDepth, 0), 0, 9);
    out.recursion.policy = (own(RECURSION_POLICIES,r.policy)?RECURSION_POLICIES[r.policy]:undefined) ? r.policy : "ask";
    out.recursion.pending = out.recursion.enabled ? sanitizeRecursionPending(r.pending) : null;
    out.recursion.seal = clamp(int(r.seal, 0), 0, 9);
    out.recursion.echo = clamp(int(r.echo, 0), 0, 3);
    for (const k of ["entries", "cashes", "dives", "deepDives", "returns", "failures", "recoveries"]) {
      out.recursion[k] = clamp(int(r[k], 0), 0, 1000000000);
    }
    out.recursion.awaitingRecovery = !!r.awaitingRecovery;
    out.recursion.bestMult = clamp(num(r.bestMult, 1), 0, 100);
    out.recursion.lastOutcome = typeof r.lastOutcome === "string"
      ? r.lastOutcome.slice(0, 180) : base.recursion.lastOutcome;
    out.recursion.archived = isObj(r.archived) ? {
      deepSlot: clamp(int(r.archived.deepSlot, out.recursion.deepSlot), 0, 6),
      slotChosen: !!r.archived.slotChosen,
      policy: (own(RECURSION_POLICIES,r.archived.policy)?RECURSION_POLICIES[r.archived.policy]:undefined) ? r.archived.policy : "ask",
      seal: clamp(int(r.archived.seal, 0), 0, 9),
      echo: clamp(int(r.archived.echo, 0), 0, 3)
    } : null;
    const t = isObj(raw && raw.topology) ? raw.topology : {};
    const cleanEdges = (arr) => [...new Set((Array.isArray(arr) ? arr : []).filter((id) => (own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined)))].slice(0, 5);
    const cleanBlueprint = (bp) => isObj(bp) ? { edges: cleanEdges(bp.edges),
      membrane: (own(TOPOLOGY_EDGE_BY_ID,bp.membrane)?TOPOLOGY_EDGE_BY_ID[bp.membrane]:undefined) && cleanEdges(bp.edges).includes(bp.membrane) ? bp.membrane : null,
      membraneDir: bp.membraneDir === -1 ? -1 : 1 } : null;
    out.topology = { ...base.topology, ...t };
    out.topology.enabled = t.enabled !== false;
    out.topology.unlockedEver = !!t.unlockedEver;
    out.topology.binder = clamp(int(t.binder, 0), 0, 999);
    out.topology.archivedBinder = clamp(int(t.archivedBinder, 0), 0, 9);
    out.topology.edges = cleanEdges(t.edges);
    out.topology.membrane = (own(TOPOLOGY_EDGE_BY_ID,t.membrane)?TOPOLOGY_EDGE_BY_ID[t.membrane]:undefined) && out.topology.edges.includes(t.membrane) ? t.membrane : null;
    out.topology.membraneDir = t.membraneDir === -1 ? -1 : 1;
    out.topology.loads = {};
    if (isObj(t.loads)) for (const id of out.topology.edges) out.topology.loads[id] = clamp(num(t.loads[id], 0), 0, 20);
    out.topology.blueprints = [0,1,2].map((i) => cleanBlueprint(Array.isArray(t.blueprints) ? t.blueprints[i] : null));
    out.topology.route = isObj(t.route) && (own(TOPOLOGY_ROUTES,t.route.id)?TOPOLOGY_ROUTES[t.route.id]:undefined) ? {
      id: t.route.id, progress: clamp(int(t.route.progress, 0), 0, (own(TOPOLOGY_ROUTES,t.route.id)?TOPOLOGY_ROUTES[t.route.id]:undefined).target),
      ballsLeft: clamp(int(t.route.ballsLeft, (own(TOPOLOGY_ROUTES,t.route.id)?TOPOLOGY_ROUTES[t.route.id]:undefined).balls), 0, (own(TOPOLOGY_ROUTES,t.route.id)?TOPOLOGY_ROUTES[t.route.id]:undefined).balls)
    } : null;
    if (out.topology.route && out.topology.route.ballsLeft <= 0) out.topology.route = null;
    out.topology.archived = isObj(t.archived) ? { edges: cleanEdges(t.archived.edges),
      membrane: (own(TOPOLOGY_EDGE_BY_ID,t.archived.membrane)?TOPOLOGY_EDGE_BY_ID[t.archived.membrane]:undefined) && cleanEdges(t.archived.edges).includes(t.archived.membrane) ? t.archived.membrane : null,
      membraneDir: t.archived.membraneDir === -1 ? -1 : 1,
      blueprints: [0,1,2].map((i) => cleanBlueprint(Array.isArray(t.archived.blueprints) ? t.archived.blueprints[i] : null)),
      route: isObj(t.archived.route) && (own(TOPOLOGY_ROUTES,t.archived.route.id)?TOPOLOGY_ROUTES[t.archived.route.id]:undefined) ? {
        id: t.archived.route.id, progress: clamp(int(t.archived.route.progress, 0), 0, 9),
        ballsLeft: clamp(int(t.archived.route.ballsLeft, 0), 0, 9) } : null } : null;
    for (const k of ["traversals","overloads","routesDone","routesFailed","decisions","edgeFloorStreak"])
      out.topology[k] = clamp(int(t[k], 0), 0, 1000000000);
    out.topology.lastOutcome = typeof t.lastOutcome === "string" ? t.lastOutcome.slice(0, 220) : base.topology.lastOutcome;
    const sc = isObj(raw && raw.scale) ? raw.scale : {};
    out.scale = { ...base.scale, ...sc };
    out.scale.enabled = sc.enabled !== false;
    out.scale.unlockedEver = !!sc.unlockedEver;
    out.scale.cycles = clamp(int(sc.cycles,0),0,1000000000);
    out.scale.archivedCycles = clamp(int(sc.archivedCycles,0),0,4);
    out.scale.policy = (own(SCALE_POLICIES,sc.policy)?SCALE_POLICIES[sc.policy]:undefined) ? sc.policy : "guardian";
    out.scale.threshold = SCALE_THRESHOLDS.includes(int(sc.threshold,16)) ? int(sc.threshold,16) : (own(SCALE_POLICIES,out.scale.policy)?SCALE_POLICIES[out.scale.policy]:undefined).threshold;
    out.scale.packSize = SCALE_PACKS.includes(int(sc.packSize,10)) ? int(sc.packSize,10) : 10;
    out.scale.queueRemaining = clamp(int(sc.queueRemaining,0),0,out.scale.packSize); // Debug12: kolejka tylko z oplaconej paczki
    out.scale.queueTotal = out.scale.queueRemaining>0?out.scale.packSize:clamp(int(sc.queueTotal,0),0,1000);
    out.scale.progress = clamp(num(sc.progress,0),0,19); // Debug13: import nie domyka chunka bez kulki
    for (const k of ["packsDone","cyclesDone","prestigesFromPacks","sparksFromPacks","gateStops","decisions","policyChanges"])
      out.scale[k]=clamp(int(sc[k],0),0,1000000000000);
    out.scale.lastGate = typeof sc.lastGate==="string" ? sc.lastGate.slice(0,180) : null;
    out.scale.lastReport = isObj(sc.lastReport) ? {
      packSize:clamp(int(sc.lastReport.packSize,0),0,1000000000),
      cycles:clamp(int(sc.lastReport.cycles,0),0,1000000000),
      sparks:clamp(int(sc.lastReport.sparks,0),0,1000000000000),
      cyclesCurrency:clamp(int(sc.lastReport.cyclesCurrency,0),0,1000000),
      meanSparks:clamp(num(sc.lastReport.meanSparks,0),0,1000),
      medianSparks:clamp(num(sc.lastReport.medianSparks,0),0,1000),
      gateStops:clamp(int(sc.lastReport.gateStops,0),0,1000000),
      policy:(own(SCALE_POLICIES,sc.lastReport.policy)?SCALE_POLICIES[sc.lastReport.policy]:undefined)?sc.lastReport.policy:out.scale.policy,
      threshold:clamp(int(sc.lastReport.threshold,out.scale.threshold),0,100)
    } : null;
    out.scale.archived = isObj(sc.archived) ? {
      policy:(own(SCALE_POLICIES,sc.archived.policy)?SCALE_POLICIES[sc.archived.policy]:undefined)?sc.archived.policy:"guardian",
      threshold:SCALE_THRESHOLDS.includes(int(sc.archived.threshold,16))?int(sc.archived.threshold,16):16,
      packSize:SCALE_PACKS.includes(int(sc.archived.packSize,10))?int(sc.archived.packSize,10):10,
      queueRemaining:clamp(int(sc.archived.queueRemaining,0),0,1000),
      queueTotal:clamp(int(sc.archived.queueTotal,0),0,1000),
      progress:clamp(num(sc.archived.progress,0),0,20)
    } : null;
    out.scale.lastOutcome = typeof sc.lastOutcome==="string" ? sc.lastOutcome.slice(0,220) : base.scale.lastOutcome;
    const lv=isObj(raw&&raw.liveTable)?raw.liveTable:{};
    const cleanDream=d=>isObj(d)&&SOCKETS.some(x=>x.id===d.from)&&SOCKETS.some(x=>x.id===d.to)&&d.from!==d.to?{
      from:d.from,to:d.to,moduleType:own(MODULES,d.moduleType)?d.moduleType:null,allowed:!!d.allowed,
      reason:typeof d.reason==="string"?d.reason.slice(0,180):"Zapowiedziane przestawienie po śnie."}:null;
    const cleanRequest=r=>{if(!isObj(r)||!(own(LIVING_STANCES,r.stance)?LIVING_STANCES[r.stance]:undefined))return null;
      const target=clamp(int(r.target,3),1,9);
      return{stance:r.stance,target,progress:clamp(int(r.progress,0),0,Math.max(0,target-1)),
      ballsLeft:clamp(int(r.ballsLeft,7),0,20)};};
    out.liveTable={...base.liveTable,...lv};
    out.liveTable.enabled=lv.enabled!==false; out.liveTable.unlockedEver=!!lv.unlockedEver;
    out.liveTable.bond=clamp(int(lv.bond,0),0,12); out.liveTable.archivedBond=clamp(int(lv.archivedBond,0),0,4);
    out.liveTable.satiety=clamp(num(lv.satiety,50),0,100); out.liveTable.burn=clamp(num(lv.burn,0),0,100);
    out.liveTable.imprintSlot=Number.isFinite(Number(lv.imprintSlot))&&lv.imprintSlot!==null?clamp(int(lv.imprintSlot,0),0,6):null;
    out.liveTable.imprintCount=clamp(int(lv.imprintCount,0),0,99);
    out.liveTable.lastSlot=Number.isFinite(Number(lv.lastSlot))&&lv.lastSlot!==null?clamp(int(lv.lastSlot,0),0,6):null;
    out.liveTable.lastMaterial=own(MATERIALS,lv.lastMaterial)?lv.lastMaterial:null;
    out.liveTable.stance=(own(LIVING_STANCES,lv.stance)?LIVING_STANCES[lv.stance]:undefined)?lv.stance:"feed";
    out.liveTable.request=out.liveTable.enabled?cleanRequest(lv.request):null;
    if(out.liveTable.request&&out.liveTable.request.ballsLeft<=0)out.liveTable.request=null;
    out.liveTable.restBalls=clamp(int(lv.restBalls,0),0,30);
    out.liveTable.anchorSlot=Number.isFinite(Number(lv.anchorSlot))&&lv.anchorSlot!==null?clamp(int(lv.anchorSlot,0),0,6):null;
    out.liveTable.anchorBalls=clamp(int(lv.anchorBalls,0),0,30); out.liveTable.anchorHits=clamp(int(lv.anchorHits,0),0,99);
    out.liveTable.dreamPlan=cleanDream(lv.dreamPlan); out.liveTable.sleepDebt=clamp(int(lv.sleepDebt,0),0,3);
    for(const k of ["manualBalls","decisions","interventions","requestsDone","requestsFailed","recoveries","sleepReports","dreamShifts"])
      out.liveTable[k]=clamp(int(lv[k],0),0,1000000000);
    out.liveTable.awaitingRecovery=!!lv.awaitingRecovery;
    out.liveTable.lastMood=(own(LIVING_MOODS,lv.lastMood)?LIVING_MOODS[lv.lastMood]:undefined)?lv.lastMood:"calm";
    out.liveTable.lastCauses=Array.isArray(lv.lastCauses)?lv.lastCauses.slice(0,3).map(x=>String(x).slice(0,80)):[];
    out.liveTable.archived=isObj(lv.archived)?{stance:(own(LIVING_STANCES,lv.archived.stance)?LIVING_STANCES[lv.archived.stance]:undefined)?lv.archived.stance:"feed",
      satiety:clamp(num(lv.archived.satiety,50),0,100),burn:clamp(num(lv.archived.burn,0),0,100),
      imprintSlot:Number.isFinite(Number(lv.archived.imprintSlot))&&lv.archived.imprintSlot!==null?clamp(int(lv.archived.imprintSlot,0),0,6):null,
      imprintCount:clamp(int(lv.archived.imprintCount,0),0,99),request:cleanRequest(lv.archived.request),
      dreamPlan:cleanDream(lv.archived.dreamPlan)}:null;
    out.liveTable.lastOutcome=typeof lv.lastOutcome==="string"?lv.lastOutcome.slice(0,240):base.liveTable.lastOutcome;
    out.liveTable.mode=(own(LIVING_STANCES,lv.mode)?LIVING_STANCES[lv.mode]:undefined)?lv.mode:out.liveTable.stance;
    out.liveTable.pendingChange=isObj(lv.pendingChange)?JSON.parse(JSON.stringify(lv.pendingChange)):null;
    out.liveTable.announcedAt=clamp(int(lv.announcedAt,0),0,1000000000);
    out.liveTable.failures=clamp(int(lv.failures,out.liveTable.requestsFailed),0,1000000000);
    const ev=isObj(raw&&raw.evolution)?raw.evolution:{};
    const cleanTraits=src=>{const o={};if(isObj(src))for(const id of EVOLUTION_TRAIT_IDS){
      const t=isObj(src[id])?src[id]:null;if(t&&int(t.level,0)>0)o[id]={level:clamp(int(t.level,0),0,3),
        parent:typeof t.parent==="string"?t.parent.slice(0,120):"dzika linia stołu",
        cause:typeof t.cause==="string"?t.cause.slice(0,160):(own(EVOLUTION_TRAITS,id)?EVOLUTION_TRAITS[id]:undefined).cause,
        chance:clamp(num(t.chance,0),0,100),generation:clamp(int(t.generation,0),0,1000000000)};}return o;};
    const cleanCounts=(src,max)=>{const o={};if(isObj(src))for(const id of EVOLUTION_TRAIT_IDS)
      if(int(src[id],0)>0)o[id]=clamp(int(src[id],0),0,max);return o;};
    const cleanPending=p=>isObj(p)&&(own(EVOLUTION_TRAITS,p.trait)?EVOLUTION_TRAITS[p.trait]:undefined)?{trait:p.trait,
      parent:typeof p.parent==="string"?p.parent.slice(0,120):"dzika linia stołu",
      cause:typeof p.cause==="string"?p.cause.slice(0,200):(own(EVOLUTION_TRAITS,p.trait)?EVOLUTION_TRAITS[p.trait]:undefined).cause,
      chance:clamp(num(p.chance,60),5,95),evidence:clamp(int(p.evidence,3),0,5),
      generation:clamp(int(p.generation,1),0,1000000000),announcedAt:clamp(int(p.announcedAt,0),0,1000000000)}:null;
    out.evolution={...base.evolution,...ev};
    out.evolution.enabled=ev.enabled!==false;out.evolution.unlockedEver=!!ev.unlockedEver;
    out.evolution.generation=clamp(int(ev.generation,0),0,1000000000);
    out.evolution.traits=cleanTraits(ev.traits);
    out.evolution.parents=Array.isArray(ev.parents)?ev.parents.slice(-12).filter(isObj).map(p=>({
      generation:clamp(int(p.generation,0),0,1000000000),trait:(own(EVOLUTION_TRAITS,p.trait)?EVOLUTION_TRAITS[p.trait]:undefined)?p.trait:null,
      action:typeof p.action==="string"?p.action.slice(0,24):"breed",
      parent:typeof p.parent==="string"?p.parent.slice(0,120):"",cause:typeof p.cause==="string"?p.cause.slice(0,200):"",
      chance:clamp(num(p.chance,0),0,100),result:typeof p.result==="string"?p.result.slice(0,120):""})):[];
    out.evolution.pendingChoice=out.evolution.enabled?cleanPending(ev.pendingChoice):null;
    for(const k of ["decisions","interventions","failures","recoveries","manualBalls"])
      out.evolution[k]=clamp(int(ev[k],0),0,1000000000);
    out.evolution.biomass=clamp(int(ev.biomass,0),0,60);
    out.evolution.evidence=cleanCounts(ev.evidence,5);
    out.evolution.suppressed=cleanCounts(ev.suppressed,1000000000);
    out.evolution.triggerCounts=cleanCounts(ev.triggerCounts,1000000000);
    out.evolution.awaitingRecovery=!!ev.awaitingRecovery;
    out.evolution.hypothesis=typeof ev.hypothesis==="string"?ev.hypothesis.slice(0,220):null;
    out.evolution.archived=isObj(ev.archived)?{generation:clamp(int(ev.archived.generation,0),0,1000000000),
      traits:cleanTraits(ev.archived.traits),parents:Array.isArray(ev.archived.parents)?ev.archived.parents.slice(-12):[],
      pendingChoice:cleanPending(ev.archived.pendingChoice),evidence:cleanCounts(ev.archived.evidence,99),
      suppressed:cleanCounts(ev.archived.suppressed,1000000000)}:null;
    out.evolution.lastOutcome=typeof ev.lastOutcome==="string"?ev.lastOutcome.slice(0,260):base.evolution.lastOutcome;
    const cc=isObj(raw&&raw.contractClauses)?raw.contractClauses:{};
    const cleanClauseEntry=e=>isObj(e)&&(own(CONTRACT_CLAUSES,e.id)?CONTRACT_CLAUSES[e.id]:undefined)?{id:e.id,
      progress:clamp(int(e.progress,0),0,99),broken:!!e.broken,repaired:!!e.repaired,
      ballsSeen:clamp(int(e.ballsSeen,0),0,99),
      slots:Array.isArray(e.slots)?[...new Set(e.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,7):[],
      modules:Array.isArray(e.modules)?[...new Set(e.modules.filter(x=>own(MODULES,x)))].slice(0,12):[]}:null;
    const cleanClauseList=(list,max)=>{const seen=new Set(),types=new Set(),o=[];
      if(Array.isArray(list))for(const e of list){const c=cleanClauseEntry(e);
        if(c&&!seen.has(c.id)&&!types.has((own(CONTRACT_CLAUSES,c.id)?CONTRACT_CLAUSES[c.id]:undefined).type)){seen.add(c.id);types.add((own(CONTRACT_CLAUSES,c.id)?CONTRACT_CLAUSES[c.id]:undefined).type);o.push(c);if(o.length>=max)break;}}return o;};
    out.contractClauses={...base.contractClauses,...cc};
    out.contractClauses.enabled=cc.enabled!==false;
    out.contractClauses.unlockedEver=!!cc.unlockedEver;
    out.contractClauses.active=out.contractClauses.enabled?cleanClauseList(cc.active,3):[];
    out.contractClauses.offered=Array.isArray(cc.offered)?[...new Set(cc.offered.filter(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined)))].slice(0,3):[];
    for(const k of ["decisions","interventions","failures","recoveries","accepted","refused","fulfilled","brokenTotal","offerSeed"])
      out.contractClauses[k]=clamp(int(cc[k],0),0,1000000000);
    out.contractClauses.precedent=clamp(int(cc.precedent,0),0,99);
    out.contractClauses.awaitingRecovery=!!cc.awaitingRecovery;out.contractClauses.offerClosed=!!cc.offerClosed;
    out.contractClauses.refusedForContract=typeof cc.refusedForContract==="string"?cc.refusedForContract.slice(0,80):null;
    out.contractClauses.boundContractId=typeof cc.boundContractId==="string"?cc.boundContractId.slice(0,80):null;
    out.contractClauses.archived=isObj(cc.archived)?{active:cleanClauseList(cc.archived.active,3),
      offered:Array.isArray(cc.archived.offered)?cc.archived.offered.filter(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined)).slice(0,3):[],
      archivedPrecedent:clamp(int(cc.archived.archivedPrecedent,0),0,4)}:null;
    out.contractClauses.lastOutcome=typeof cc.lastOutcome==="string"?cc.lastOutcome.slice(0,300):base.contractClauses.lastOutcome;
    const fa=isObj(raw&&raw.factions)?raw.factions:{};
    const cleanStanding=src=>{const o={weavers:0,guardians:0,negotiators:0,archivists:0};
      if(isObj(src))for(const id of Object.keys(o))o[id]=clamp(int(src[id],0),-10,30);return o;};
    const cleanReactor=r=>isObj(r)&&REACTOR_SIZES.includes(int(r.size,0))?{
      size:int(r.size,10),risk:(own(REACTOR_RISKS,r.risk)?REACTOR_RISKS[r.risk]:undefined)?r.risk:"balanced",
      remaining:clamp(int(r.remaining,0),0,int(r.size,10)),total:int(r.size,10),
      progress:clamp(int(r.progress,0),0,13),need:int(r.size,10)>=1000?14:int(r.size,10)>=100?10:7,
      chunk:Math.ceil(int(r.size,10)/(int(r.size,10)>=1000?10:int(r.size,10)>=100?5:1)),perf:clamp(num(r.perf,0),0,20),perfBalls:clamp(int(r.perfBalls,0),0,20),
      sparks:clamp(int(r.sparks,0),0,1000000000),chunksDone:clamp(int(r.chunksDone,0),0,20)}:null;
    out.factions={...base.factions,...fa};
    out.factions.enabled=fa.enabled!==false;out.factions.unlockedEver=!!fa.unlockedEver;
    out.factions.faction=(own(FACTIONS,fa.faction)?FACTIONS[fa.faction]:undefined)?fa.faction:"neutral";
    out.factions.standing=cleanStanding(fa.standing);
    out.factions.reactor=out.factions.enabled?cleanReactor(fa.reactor):null;
    if(out.factions.reactor&&out.factions.reactor.remaining<=0)out.factions.reactor=null;
    for(const k of ["decisions","interventions","failures","recoveries","switches","manualBalls","packsDone","cyclesDone","sparksFromReactor","precedentSpent","biomassSpent","neutralRefusals"])
      out.factions[k]=clamp(int(fa[k],0),0,1000000000);
    out.factions.commitmentBalls=clamp(int(fa.commitmentBalls,0),0,99);
    out.factions.awaitingRecovery=!!fa.awaitingRecovery;out.factions.gateBypass=!!fa.gateBypass;
    out.factions.archived=isObj(fa.archived)?{faction:(own(FACTIONS,fa.archived.faction)?FACTIONS[fa.archived.faction]:undefined)?fa.archived.faction:"neutral",
      standing:cleanStanding(fa.archived.standing),reactor:cleanReactor(fa.archived.reactor),
      commitmentBalls:clamp(int(fa.archived.commitmentBalls,0),0,99),
      archivedStanding:clamp(int(fa.archived.archivedStanding,0),0,4)}:null;
    out.factions.lastOutcome=typeof fa.lastOutcome==="string"?fa.lastOutcome.slice(0,300):base.factions.lastOutcome;
    out.factions.lastConversionManualBalls=clamp(int(fa.lastConversionManualBalls,-999),-999,1000000000);
    const fc=isObj(raw&&raw.factory)?raw.factory:{};
    const cleanLine=l=>{const prof=(own(FACTORY_PROFILES,isObj(l)?l.profile:"balanced")?FACTORY_PROFILES[isObj(l)?l.profile:"balanced"]:undefined)||FACTORY_PROFILES.balanced;
      return{id:"main",profile:prof.id,tempo:prof.tempo,material:prof.material,qc:prof.qc};};
    const cleanBatch=b=>isObj(b)&&FACTORY_BATCH_SIZES.includes(int(b.size,0))?{
      size:int(b.size,10),profile:own(FACTORY_PROFILES,b.profile)?b.profile:"balanced",
      blueprintId:typeof b.blueprintId==="string"?b.blueprintId.slice(0,160):null,
      phase:b.phase==="decision"&&int(b.perfSamples,0)>=(b.reworked?3:((own(FACTORY_PROFILES,b.profile)?FACTORY_PROFILES[b.profile].need:7)+(int(b.size,50)>=200?7:int(b.size,50)<=10?-2:0)))?"decision":"testing",
      progress:clamp(int(b.progress,0),0,20),need:b.reworked?3:((own(FACTORY_PROFILES,b.profile)?FACTORY_PROFILES[b.profile].need:7)+(int(b.size,50)>=200?7:int(b.size,50)<=10?-2:0)),
      perf:clamp(num(b.perf,0),0,40),perfBalls:clamp(int(b.perfBalls,0),0,20),perfSamples:clamp(int(b.perfSamples,0),0,20),
      routeBalls:clamp(int(b.routeBalls,0),0,20),coolBalls:clamp(int(b.coolBalls,0),0,20),
      hotBalls:clamp(int(b.hotBalls,0),0,20),centerBalls:clamp(int(b.centerBalls,0),0,20),
      edgeBalls:clamp(int(b.edgeBalls,0),0,20),
      slots:Array.isArray(b.slots)?[...new Set(b.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,7):[],
      quality:b.quality==null?null:clamp(num(b.quality,0),0,100),
      defect:!!b.defect,defectCause:typeof b.defectCause==="string"?b.defectCause.slice(0,220):null,
      reworked:!!b.reworked,
      cost:isObj(b.cost)?{parts:clamp(int(b.cost.parts,0),0,999),precedent:clamp(int(b.cost.precedent,0),0,99),
        biomass:clamp(int(b.cost.biomass,0),0,99),coins:clamp(int(b.cost.coins,0),0,1000000000),sparks:clamp(int(b.cost.sparks,0),0,1000000)}:{parts:0,precedent:0,biomass:0,coins:0,sparks:0},
      snapshot:isObj(b.snapshot)&&isObj(b.snapshot.forecast)?{blueprintId:typeof b.snapshot.blueprintId==="string"?b.snapshot.blueprintId.slice(0,160):null,
        forecast:{qualityMean:clamp(num(b.snapshot.forecast.qualityMean,50),40,95),
          shipCoins:clamp(int(b.snapshot.forecast.shipCoins,0),0,int(b.size,10)*20), // Debug13: legit preview ~5/stol
          shipParts:clamp(int(b.snapshot.forecast.shipParts,0),0,Math.max(1,Math.round(int(b.size,10)/14))+2),
          brandGain:clamp(int(b.snapshot.forecast.brandGain,1),0,2),
          tables:clamp(int(b.snapshot.forecast.tables,0),0,int(b.size,10))}}:null}:null;
    out.factory={...base.factory,...fc};
    out.factory.enabled=fc.enabled!==false;out.factory.unlockedEver=!!fc.unlockedEver;
    out.factory.blueprintId=typeof fc.blueprintId==="string"?fc.blueprintId.slice(0,160):null;
    out.factory.lines=[cleanLine(Array.isArray(fc.lines)?fc.lines[0]:null)];
    out.factory.batch=out.factory.enabled?cleanBatch(fc.batch):null;
    out.factory.brand=clamp(int(fc.brand,0),0,99);
    for(const k of ["decisions","interventions","failures","recoveries","refused","batchesDone","shipped",
      "scrapped","reworked","tablesShipped","coinsFromFactory","partsSpent","precedentSpent","biomassSpent","brandSpent","brandReworks",
      "offlineReports","manualBalls"])
      out.factory[k]=clamp(int(fc[k],0),0,1000000000);
    out.factory.manualBallsAtRefuse=clamp(int(fc.manualBallsAtRefuse,-999),-999,1000000000);
    out.factory.awaitingRecovery=!!fc.awaitingRecovery;
    out.factory.hypothesis=typeof fc.hypothesis==="string"?fc.hypothesis.slice(0,240):null;
    out.factory.archived=isObj(fc.archived)?{blueprintId:typeof fc.archived.blueprintId==="string"?fc.archived.blueprintId.slice(0,160):null,
      lines:[cleanLine(Array.isArray(fc.archived.lines)?fc.archived.lines[0]:null)],
      batch:cleanBatch(fc.archived.batch),archivedBrand:clamp(int(fc.archived.archivedBrand,0),0,4)}:null;
    out.factory.lastOutcome=typeof fc.lastOutcome==="string"?fc.lastOutcome.slice(0,320):base.factory.lastOutcome;
    const dr=isObj(raw&&raw.dreams)?raw.dreams:{};
    const cleanProposal=pr=>isObj(pr)&&own(DREAM_KINDS,pr.kind)?{kind:pr.kind,
      need:clamp(int(pr.need,(own(DREAM_KINDS,pr.kind)?DREAM_KINDS[pr.kind]:undefined).need),3,14),
      target:clamp(int(pr.target,(own(DREAM_KINDS,pr.kind)?DREAM_KINDS[pr.kind]:undefined).target),1,7),
      forecast:clamp(num(pr.forecast,50),0,100),
      cause:typeof pr.cause==="string"?pr.cause.slice(0,200):(own(DREAM_KINDS,pr.kind)?DREAM_KINDS[pr.kind]:undefined).desc}:null;
    const cleanTest=t=>{const pr=cleanProposal(t);if(!pr)return null;
      const def=DREAM_KINDS[pr.kind],progress=clamp(int(t.progress,0),0,def.need);
      return{...pr,need:def.need,target:def.target,
      phase:t.phase==="decision"&&progress>=def.need?"decision":"testing",
      progress,hits:clamp(int(t.hits,0),0,Math.min(progress,def.target)),
      slots:Array.isArray(t.slots)?[...new Set(t.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[],
      reinterpreted:!!t.reinterpreted};};
    const cleanInsights=src=>{const o={};if(isObj(src))for(const id of DREAM_KIND_IDS)
      if(src[id])o[id]=clamp(int(src[id],1),1,99);return o;};
    out.dreams={...base.dreams,...dr};
    out.dreams.enabled=dr.enabled!==false;out.dreams.unlockedEver=!!dr.unlockedEver;
    out.dreams.report=isObj(dr.report)?{hours:clamp(num(dr.report.hours,0),0,10000),
      anomaly:typeof dr.report.anomaly==="string"?dr.report.anomaly.slice(0,240):"",
      blueprintId:typeof dr.report.blueprintId==="string"?dr.report.blueprintId.slice(0,160):null}:null;
    out.dreams.proposals=out.dreams.enabled&&Array.isArray(dr.proposals)?
      dr.proposals.map(cleanProposal).filter(Boolean).slice(0,3):[];
    out.dreams.test=out.dreams.enabled?cleanTest(dr.test):null;
    out.dreams.insights=cleanInsights(dr.insights);
    out.dreams.lucidity=clamp(int(dr.lucidity,0),0,12);
    for(const k of ["decisions","interventions","failures","recoveries","reports","confirmed","refused","abandoned","reinterpreted","manualBalls"])
      out.dreams[k]=clamp(int(dr[k],0),0,1000000000);
    out.dreams.manualBallsAtRefuse=clamp(int(dr.manualBallsAtRefuse,-999),-999,1000000000);
    out.dreams.awaitingRecovery=!!dr.awaitingRecovery;
    out.dreams.archived=isObj(dr.archived)?{report:out.dreams.report,
      proposals:Array.isArray(dr.archived.proposals)?dr.archived.proposals.map(cleanProposal).filter(Boolean).slice(0,3):[],
      test:cleanTest(dr.archived.test),archivedLucidity:clamp(int(dr.archived.archivedLucidity,0),0,4)}:null;
    out.dreams.lastOutcome=typeof dr.lastOutcome==="string"?dr.lastOutcome.slice(0,340):base.dreams.lastOutcome;
    const pc=isObj(raw&&raw.policyCompiler)?raw.policyCompiler:{};
    const cleanRule=r=>isObj(r)&&own(POLICY_RULES,r.id)?{id:r.id,
      charges:clamp(int(r.charges,1),0,3),chargesTotal:clamp(int(r.chargesTotal,r.charges||1),1,3),
      ballsLeft:clamp(int(r.ballsLeft,35),0,35),triggers:clamp(int(r.triggers,0),0,99)}:null;
    const cleanRules=list=>{const seen=new Set(),o=[];if(Array.isArray(list))for(const r of list){
      const c=cleanRule(r);if(c&&!seen.has(c.id)&&c.charges>0&&c.ballsLeft>0){seen.add(c.id);o.push(c);if(o.length>=5)break;}}return o;};
    out.policyCompiler={...base.policyCompiler,...pc};
    out.policyCompiler.enabled=pc.enabled!==false;out.policyCompiler.unlockedEver=!!pc.unlockedEver;
    out.policyCompiler.rules=out.policyCompiler.enabled?cleanRules(pc.rules):[];
    for(const k of ["decisions","interventions","failures","recoveries","activated","removed","refused","triggers","expired","manualBalls"])
      out.policyCompiler[k]=clamp(int(pc[k],0),0,1000000000);
    out.policyCompiler.manualBallsAtRefuse=clamp(int(pc.manualBallsAtRefuse,-999),-999,1000000000);
    out.policyCompiler.awaitingRecovery=!!pc.awaitingRecovery;
    out.policyCompiler.archived=isObj(pc.archived)?{rules:cleanRules(pc.archived.rules)}:null;
    out.policyCompiler.lastOutcome=typeof pc.lastOutcome==="string"?pc.lastOutcome.slice(0,340):base.policyCompiler.lastOutcome;
    const cn=isObj(raw&&raw.constitution)?raw.constitution:{};
    const cleanArticle=r=>{if(!isObj(r)||!own(CONSTITUTION_RULES,r.id))return null;
      const progress=clamp(int(r.progress,0),0,99);
      return{id:r.id,progress,hits:clamp(int(r.hits,0),0,progress),
      breaches:clamp(int(r.breaches,0),0,9),slots:Array.isArray(r.slots)?[...new Set(r.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[],
      forecast:clamp(num(r.forecast,50),0,100)};};
    const cleanArticles=list=>{const seen=new Set(),o=[];if(Array.isArray(list))for(const r of list){
      const c=cleanArticle(r);if(c&&!seen.has(c.id)){seen.add(c.id);o.push(c);if(o.length>=2)break;}}return o;};
    out.constitution={...base.constitution,...cn};
    out.constitution.enabled=cn.enabled!==false;out.constitution.unlockedEver=!!cn.unlockedEver;
    out.constitution.rules=out.constitution.enabled?cleanArticles(cn.rules):[];
    out.constitution.legitimacy=clamp(int(cn.legitimacy,0),0,99);
    for(const k of ["decisions","interventions","failures","recoveries","adopted","fulfilled","broken","refused","amended","manualBalls"])
      out.constitution[k]=clamp(int(cn[k],0),0,1000000000);
    out.constitution.manualBallsAtRefuse=clamp(int(cn.manualBallsAtRefuse,-999),-999,1000000000);
    out.constitution.awaitingRecovery=!!cn.awaitingRecovery;
    out.constitution.lastSlot=cn.lastSlot==null?null:clamp(int(cn.lastSlot,3),0,6);
    out.constitution.lastSlotStreak=clamp(int(cn.lastSlotStreak,0),0,99);
    out.constitution.archived=isObj(cn.archived)?{rules:cleanArticles(cn.archived.rules),
      archivedLegitimacy:clamp(int(cn.archived.archivedLegitimacy,0),0,4)}:null;
    out.constitution.lastOutcome=typeof cn.lastOutcome==="string"?cn.lastOutcome.slice(0,340):base.constitution.lastOutcome;
    const tm=isObj(raw&&raw.time)?raw.time:{};
    out.time={...base.time,...tm};
    out.time.enabled=tm.enabled!==false;out.time.unlockedEver=!!tm.unlockedEver;
    out.time.mode=out.time.enabled&&own(TIME_MODES,tm.mode)?tm.mode:"normal";
    out.time.ballsLeft=out.time.mode==="normal"?0:clamp(int(tm.ballsLeft,0),0,35);
    if(out.time.ballsLeft<=0)out.time.mode="normal";
    out.time.rewindLeft=clamp(int(tm.rewindLeft,0),0,1);
    for(const k of ["decisions","interventions","failures","recoveries","changes","refused","rewinds","partsFromFast","manualBalls"])
      out.time[k]=clamp(int(tm[k],0),0,1000000000);
    out.time.manualBallsAtRefuse=clamp(int(tm.manualBallsAtRefuse,-999),-999,1000000000);
    out.time.awaitingRecovery=!!tm.awaitingRecovery;
    out.time.archived=isObj(tm.archived)?{mode:own(TIME_MODES,tm.archived.mode)?tm.archived.mode:"normal",
      ballsLeft:clamp(int(tm.archived.ballsLeft,0),0,35),rewindLeft:clamp(int(tm.archived.rewindLeft,0),0,1)}:null;
    out.time.lastOutcome=typeof tm.lastOutcome==="string"?tm.lastOutcome.slice(0,340):base.time.lastOutcome;
    const cl=isObj(raw&&raw.collapse)?raw.collapse:{};
    const cleanCollapse=a=>{if(!isObj(a)||!own(COLLAPSE_LAWS,a.id))return null;
      const progress=clamp(int(a.progress,0),0,99);
      return{id:a.id,progress,hits:clamp(int(a.hits,0),0,progress),
      slots:Array.isArray(a.slots)?[...new Set(a.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[],
      forecast:clamp(num(a.forecast,50),0,100)};};
    out.collapse={...base.collapse,...cl};
    out.collapse.enabled=cl.enabled!==false;out.collapse.unlockedEver=!!cl.unlockedEver;
    out.collapse.active=out.collapse.enabled?cleanCollapse(cl.active):null;
    for(const k of ["collapses","decisions","interventions","failures","recoveries","refused","manualBalls"])
      out.collapse[k]=clamp(int(cl[k],0),0,1000000000);
    out.collapse.manualBallsAtRefuse=clamp(int(cl.manualBallsAtRefuse,-999),-999,1000000000);
    out.collapse.awaitingRecovery=!!cl.awaitingRecovery;
    out.collapse.archived=isObj(cl.archived)?{active:cleanCollapse(cl.archived.active)}:null;
    out.collapse.lastOutcome=typeof cl.lastOutcome==="string"?cl.lastOutcome.slice(0,340):base.collapse.lastOutcome;
    const at=isObj(raw&&raw.atlas)?raw.atlas:{};
    const cleanEntries=list=>Array.isArray(list)?[...new Set(list.filter(id=>own(ATLAS_ENTRIES,id)))].slice(0,8):[];
    const cleanAtlasActive=a=>{if(!isObj(a)||!own(ATLAS_ENTRIES,a.id))return null;
      const progress=clamp(int(a.progress,0),0,99);
      return{id:a.id,progress,hits:clamp(int(a.hits,0),0,progress),
      slots:Array.isArray(a.slots)?[...new Set(a.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[]};};
    out.atlas={...base.atlas,...at};
    out.atlas.enabled=at.enabled!==false;out.atlas.unlockedEver=!!at.unlockedEver;
    out.atlas.entries=cleanEntries(at.entries);
    out.atlas.active=out.atlas.enabled?cleanAtlasActive(at.active):null;
    if(out.atlas.active&&!out.atlas.entries.includes(out.atlas.active.id))out.atlas.active=null;
    for(const k of ["decisions","interventions","failures","recoveries","applied","refused","manualBalls"])
      out.atlas[k]=clamp(int(at[k],0),0,1000000000);
    out.atlas.manualBallsAtRefuse=clamp(int(at.manualBallsAtRefuse,-999),-999,1000000000);
    out.atlas.awaitingRecovery=!!at.awaitingRecovery;
    out.atlas.archived=isObj(at.archived)?{entries:cleanEntries(at.archived.entries),
      active:cleanAtlasActive(at.archived.active)}:null;
    if(out.atlas.archived&&out.atlas.archived.active&&
      !out.atlas.archived.entries.includes(out.atlas.archived.active.id))
      out.atlas.archived.active=null;
    out.atlas.lastOutcome=typeof at.lastOutcome==="string"?at.lastOutcome.slice(0,340):base.atlas.lastOutcome;
    const mk=isObj(raw&&raw.market)?raw.market:{};
    out.market={...base.market,...mk};
    out.market.enabled=mk.enabled!==false;out.market.unlockedEver=!!mk.unlockedEver;
    out.market.prices=null;
    for(const k of ["decisions","interventions","failures","recoveries","epoch","trades","refused","manualBalls"])
      out.market[k]=clamp(int(mk[k],0),0,1000000000);
    out.market.ballsLeft=clamp(int(mk.ballsLeft,35),0,35);
    out.market.tradesLeft=clamp(int(mk.tradesLeft,3),0,3);
    out.market.impact=clamp(int(mk.impact,0),-6,6);
    // Debug10: hedge/lastTrade tylko z prawdziwa cena swojej epoki;
    // importowana cena 999 placila ~3k monet za darmo przy zmianie epoki.
    const cleanHedge=(h,epoch)=>isObj(h)&&int(h.epoch,-1)===epoch&&
      int(h.price,-1)>=marketPriceAt(epoch).sell-6&&int(h.price,-1)<=marketPriceAt(epoch).sell+4?{price:int(h.price,0),epoch}:null;
    out.market.hedge=cleanHedge(mk.hedge,out.market.epoch);
    out.market.lastTrade=isObj(mk.lastTrade)&&["sell","buy"].includes(mk.lastTrade.kind)&&
      int(mk.lastTrade.epoch,-1)>=0&&int(mk.lastTrade.epoch,-1)<=out.market.epoch&&
      Math.abs(int(mk.lastTrade.price,-1)-marketPriceAt(int(mk.lastTrade.epoch,0))[mk.lastTrade.kind])<=6?
      {kind:mk.lastTrade.kind,price:int(mk.lastTrade.price,0),
       epoch:int(mk.lastTrade.epoch,0)}:null;
    out.market.manualBallsAtRefuse=clamp(int(mk.manualBallsAtRefuse,-999),-999,1000000000);
    out.market.refusedEpoch=clamp(int(mk.refusedEpoch,-1),-1,out.market.epoch);
    out.market.tradedEpoch=clamp(int(mk.tradedEpoch,-1),-1,out.market.epoch);
    if(out.market.refusedEpoch===out.market.tradedEpoch)out.market.refusedEpoch=-1;
    out.market.awaitingRecovery=!!mk.awaitingRecovery;
    out.market.archived=isObj(mk.archived)?{epoch:clamp(int(mk.archived.epoch,0),0,1000000000),
      ballsLeft:clamp(int(mk.archived.ballsLeft,35),1,35),
      tradesLeft:clamp(int(mk.archived.tradesLeft,3),0,3),
      hedge:cleanHedge(mk.archived.hedge,clamp(int(mk.archived.epoch,0),0,1000000000))}:null;
    out.market.lastOutcome=typeof mk.lastOutcome==="string"?mk.lastOutcome.slice(0,340):base.market.lastOutcome;
    const wt=isObj(raw&&raw.weather)?raw.weather:{};
    out.weather={...base.weather,...wt};
    out.weather.enabled=wt.enabled!==false;out.weather.unlockedEver=!!wt.unlockedEver;
    out.weather.forecast=null;
    for(const k of ["decisions","interventions","failures","recoveries","epoch","refused","manualBalls"])
      out.weather[k]=clamp(int(wt[k],0),0,1000000000);
    out.weather.ballsLeft=clamp(int(wt.ballsLeft,35),0,35);
    out.weather.stance=out.weather.enabled&&own(WEATHER_STANCES,wt.stance)?wt.stance:"none";
    out.weather.epochFailed=!!wt.epochFailed;
    out.weather.manualBallsAtRefuse=clamp(int(wt.manualBallsAtRefuse,-999),-999,1000000000);
    out.weather.manualBallsAtDecision=clamp(int(wt.manualBallsAtDecision,-999),-999,1000000000);
    out.weather.awaitingRecovery=!!wt.awaitingRecovery;
    out.weather.archived=isObj(wt.archived)?{epoch:clamp(int(wt.archived.epoch,0),0,1000000000),
      ballsLeft:clamp(int(wt.archived.ballsLeft,35),1,35),
      stance:own(WEATHER_STANCES,wt.archived.stance)?wt.archived.stance:"none"}:null;
    out.weather.lastOutcome=typeof wt.lastOutcome==="string"?wt.lastOutcome.slice(0,340):base.weather.lastOutcome;
    const cleanSeries=(catalog)=>a=>{if(!isObj(a)||!own(catalog,a.id))return null;
      const progress=clamp(int(a.progress,0),0,99);
      return{id:a.id,progress,hits:clamp(int(a.hits,0),0,progress),
      slots:Array.isArray(a.slots)?[...new Set(a.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[],
      forecast:clamp(num(a.forecast,50),0,100)};};
    const cleanOrbit=cleanSeries(ORBITS),cleanEcho=cleanSeries(ECHOES);
    for(const [key,clean] of [["orbits",cleanOrbit],["echoes",cleanEcho]]){
      const rawL=isObj(raw&&raw[key])?raw[key]:{};
      out[key]={...base[key],...rawL};
      out[key].enabled=rawL.enabled!==false;out[key].unlockedEver=!!rawL.unlockedEver;
      out[key].active=out[key].enabled?clean(rawL.active):null;
      for(const k of ["decisions","interventions","failures","recoveries","completed","refused","manualBalls"])
        out[key][k]=clamp(int(rawL[k],0),0,1000000000);
      out[key].manualBallsAtRefuse=clamp(int(rawL.manualBallsAtRefuse,-999),-999,1000000000);
      out[key].awaitingRecovery=!!rawL.awaitingRecovery;
      out[key].archived=isObj(rawL.archived)?{active:clean(rawL.archived.active)}:null;
      out[key].lastOutcome=typeof rawL.lastOutcome==="string"?rawL.lastOutcome.slice(0,340):base[key].lastOutcome;
    }
    out.echoes.lastSlot=isObj(raw&&raw.echoes)&&raw.echoes.lastSlot!=null?
      clamp(int(raw.echoes.lastSlot,3),0,6):null;
    const un=isObj(raw&&raw.universes)?raw.universes:{};
    out.universes={...base.universes,...un};
    out.universes.enabled=un.enabled!==false;out.universes.unlockedEver=!!un.unlockedEver;
    out.universes.active=out.universes.enabled&&own(UNIVERSES,un.active)?un.active:"home";
    for(const k of ["decisions","interventions","failures","recoveries","changes","refused","manualBalls"])
      out.universes[k]=clamp(int(un[k],0),0,1000000000);
    out.universes.manualBallsAtRefuse=clamp(int(un.manualBallsAtRefuse,-999),-999,1000000000);
    out.universes.lastChangeManualBalls=clamp(int(un.lastChangeManualBalls,-999),-999,out.universes.manualBalls);
    out.universes.awaitingRecovery=!!un.awaitingRecovery;
    out.universes.archived=isObj(un.archived)?{active:own(UNIVERSES,un.archived.active)?un.archived.active:"home",
      lastChangeManualBalls:clamp(int(un.archived.lastChangeManualBalls,-999),-999,1000000000)}:null;
    out.universes.lastOutcome=typeof un.lastOutcome==="string"?un.lastOutcome.slice(0,340):base.universes.lastOutcome;
    const br=isObj(raw&&raw.bossRegulator)?raw.bossRegulator:{};
    const cleanBoss=a=>{if(!isObj(a)||!own(REGULATOR_RULES,a.id))return null;
      const progress=clamp(int(a.progress,0),0,99);
      return{id:a.id,progress,hits:clamp(int(a.hits,0),0,progress+(a.anchored?2:0)+1),
      slots:Array.isArray(a.slots)?[...new Set(a.slots.map(x=>clamp(int(x,0),0,6)))].slice(0,Math.min(7,progress)):[],
      forecast:clamp(num(a.forecast,50),0,100),
      target:clamp(int(a.target,REGULATOR_RULES[a.id].target),Math.max(1,REGULATOR_RULES[a.id].target-4),REGULATOR_RULES[a.id].target),
      vents:clamp(int(a.vents,0),0,3),anchored:!!a.anchored,focus:clamp(int(a.focus,0),0,1)};};
    out.bossRegulator={...base.bossRegulator,...br};
    out.bossRegulator.enabled=br.enabled!==false;out.bossRegulator.unlockedEver=!!br.unlockedEver;
    out.bossRegulator.active=out.bossRegulator.enabled?cleanBoss(br.active):null;
    for(const k of ["decisions","interventions","failures","recoveries","wins","refused","manualBalls"])
      out.bossRegulator[k]=clamp(int(br[k],0),0,1000000000);
    out.bossRegulator.targetRelief=clamp(int(br.targetRelief,0),0,4);
    out.bossRegulator.manualBallsAtRefuse=clamp(int(br.manualBallsAtRefuse,-999),-999,1000000000);
    out.bossRegulator.awaitingRecovery=!!br.awaitingRecovery;
    out.bossRegulator.archived=isObj(br.archived)?{active:cleanBoss(br.archived.active),
      targetRelief:clamp(int(br.archived.targetRelief,0),0,4)}:null;
    out.bossRegulator.lastOutcome=typeof br.lastOutcome==="string"?br.lastOutcome.slice(0,340):base.bossRegulator.lastOutcome;
    return out;
  }
  function ensureLayers(state) {
    if (!state.layers || !state.layers.fields || !state.layers.chain || !state.layers.recursion || !state.layers.topology || !state.layers.scale || !state.layers.liveTable || !state.layers.evolution || !state.layers.contractClauses || !state.layers.factions || !state.layers.factory || !state.layers.dreams || !state.layers.policyCompiler || !state.layers.constitution || !state.layers.time || !state.layers.collapse || !state.layers.atlas || !state.layers.market || !state.layers.weather || !state.layers.orbits || !state.layers.echoes || !state.layers.universes || !state.layers.bossRegulator) {
      state.layers = sanitizeLayers(state.layers);
    }
    if (!Array.isArray(state.eventLog)) state.eventLog = [];
    if (!isObj(state.rngStreams)) state.rngStreams = { contracts: state.contractSeed || 1, fields: 17, chain: 29, recursion: 41, topology: 53, scale: 67, liveTable: 79, evolution: 97, contractClauses: 109, factions: 127, factory: 139, dreams: 151, policyCompiler: 163, constitution: 179, time: 191, collapse: 199, atlas: 211, market: 223, weather: 227, orbits: 229, echoes: 233, universes: 239, bossRegulator: 241 };
    if (!Number.isFinite(Number(state.rngStreams.recursion))) state.rngStreams.recursion = 41;
    if (!Number.isFinite(Number(state.rngStreams.topology))) state.rngStreams.topology = 53;
    if (!Number.isFinite(Number(state.rngStreams.scale))) state.rngStreams.scale = 67;
    if (!Number.isFinite(Number(state.rngStreams.liveTable))) state.rngStreams.liveTable = 79;
    if (!Number.isFinite(Number(state.rngStreams.evolution))) state.rngStreams.evolution = 97;
    if (!Number.isFinite(Number(state.rngStreams.contractClauses))) state.rngStreams.contractClauses = 109;
    if (!Number.isFinite(Number(state.rngStreams.factions))) state.rngStreams.factions = 127;
    if (!Number.isFinite(Number(state.rngStreams.factory))) state.rngStreams.factory = 139;
    if (!Number.isFinite(Number(state.rngStreams.dreams))) state.rngStreams.dreams = 151;
    if (!Number.isFinite(Number(state.rngStreams.policyCompiler))) state.rngStreams.policyCompiler = 163;
    if (!Number.isFinite(Number(state.rngStreams.constitution))) state.rngStreams.constitution = 179;
    if (!Number.isFinite(Number(state.rngStreams.time))) state.rngStreams.time = 191;
    if (!Number.isFinite(Number(state.rngStreams.collapse))) state.rngStreams.collapse = 199;
    if (!Number.isFinite(Number(state.rngStreams.atlas))) state.rngStreams.atlas = 211;
    if (!Number.isFinite(Number(state.rngStreams.market))) state.rngStreams.market = 223;
    if (!Number.isFinite(Number(state.rngStreams.weather))) state.rngStreams.weather = 227;
    if (!Number.isFinite(Number(state.rngStreams.orbits))) state.rngStreams.orbits = 229;
    if (!Number.isFinite(Number(state.rngStreams.echoes))) state.rngStreams.echoes = 233;
    if (!Number.isFinite(Number(state.rngStreams.universes))) state.rngStreams.universes = 239;
    if (!Number.isFinite(Number(state.rngStreams.bossRegulator))) state.rngStreams.bossRegulator = 241;
    return state.layers;
  }
  function emitEvent(state, type, cause, detail) {
    ensureLayers(state);
    const event = { type, cause: cause || "system", detail: String(detail || "").slice(0, 180),
      drop: state.drops || 0 };
    state.eventLog.push(event);
    if (state.eventLog.length > 40) state.eventLog.splice(0, state.eventLog.length - 40);
    return event;
  }
  // Przygotowanie pod wielkie liczby P4+: mantysa/wykładnik bez zmiany
  // obecnych walut. Fizyka i prawdopodobieństwa zostają zwykłymi liczbami.
  function bigParts(value) {
    const v = Number(value);
    if (!Number.isFinite(v) || v === 0) return { mantissa: 0, exponent: 0 };
    const exponent = Math.floor(Math.log10(Math.abs(v)));
    return { mantissa: v / Math.pow(10, exponent), exponent };
  }
  function formatBigNumber(value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return "0";
    if (Math.abs(v) < 10000) return String(Math.floor(v));
    const units = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp"];
    const parts = bigParts(v);
    const unitIndex = Math.floor(parts.exponent / 3);
    if (unitIndex < units.length) {
      const scaled = v / Math.pow(10, unitIndex * 3);
      return scaled.toFixed(scaled >= 100 ? 0 : 1) + units[unitIndex];
    }
    return parts.mantissa.toFixed(2) + "e" + parts.exponent;
  }
  function fieldsUnlocked(state) {
    const done = (state.contractsDone || 0) + (state.contractsFailed || 0);
    return done >= 2 || (state.prestiges || 0) > 0 || !!(state.layers && state.layers.fields && state.layers.fields.law);
  }
  function fieldConfig(state) {
    const layers = ensureLayers(state);
    if (!layers.fields.enabled || !layers.fields.law) return null;
    return { law: (own(FIELD_LAWS,layers.fields.law)?FIELD_LAWS[layers.fields.law]:undefined), zone: (own(FIELD_ZONES,layers.fields.zone)?FIELD_ZONES[layers.fields.zone]:undefined),
      direction: layers.fields.direction === -1 ? -1 : 1, shards: layers.fields.shards };
  }
  function nextChainCondition(state) {
    const layers = ensureLayers(state);
    const ids = layers.fields.enabled && layers.fields.law
      ? ["boundary", "opposite", "heat", "modules"]
      : ["opposite", "heat", "modules"];
    const current = ids.indexOf(layers.chain.condition);
    layers.chain.condition = ids[(current + 1 + ids.length) % ids.length];
    layers.chain.seriesBalls = 0;
    return (own(CHAIN_CONDITIONS,layers.chain.condition)?CHAIN_CONDITIONS[layers.chain.condition]:undefined);
  }
  function recursionUnlocked(state) {
    const layers = ensureLayers(state);
    return (state.prestiges || 0) >= 1 || (state.sparks || 0) >= 50 ||
      layers.recursion.unlockedEver || layers.recursion.entries > 0;
  }
  function recursionConfig(state) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    return {
      enabled: r.enabled, unlocked: recursionUnlocked(state),
      deepSlot: r.deepSlot, slotChosen: r.slotChosen, depth: r.depth,
      policy: (own(RECURSION_POLICIES,r.policy)?RECURSION_POLICIES[r.policy]:undefined) || RECURSION_POLICIES.ask,
      pending: r.pending, seal: r.seal, echo: r.echo,
      entries: r.entries, cashes: r.cashes, dives: r.dives,
      deepDives: r.deepDives, returns: r.returns, failures: r.failures,
      recoveries: r.recoveries, bestMult: r.bestMult, lastOutcome: r.lastOutcome
    };
  }
  function topologyUnlocked(state) {
    const layers = ensureLayers(state);
    return layers.topology.unlockedEver || (Array.isArray(layers.topology.edges) && layers.topology.edges.length > 0) ||
      layers.recursion.entries >= 3 || (state.sparks || 0) >= 100 ||
      ((state.prestiges || 0) >= 2 && layers.recursion.slotChosen);
  }
  function topologyConfig(state) {
    const layers = ensureLayers(state), t = layers.topology;
    return { enabled:t.enabled, unlocked:topologyUnlocked(state), binder:t.binder,
      edges:[...t.edges], membrane:t.membrane, membraneDir:t.membraneDir,
      loads:{...t.loads}, blueprints:t.blueprints.map(b=>b?{...b,edges:[...b.edges]}:null),
      route:t.route?{...t.route,def:(own(TOPOLOGY_ROUTES,t.route.id)?TOPOLOGY_ROUTES[t.route.id]:undefined)}:null,
      traversals:t.traversals, overloads:t.overloads, routesDone:t.routesDone,
      routesFailed:t.routesFailed, decisions:t.decisions, lastOutcome:t.lastOutcome,
      maxEdges:5, freeEdges:3 };
  }
  function topologyEdgesFromConfig(cfg) {
    if (!cfg || cfg.enabled === false) return [];
    const ids = [...new Set((cfg.edges||[]).filter(id=>(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined)))].slice(0,5);
    return ids.map(id=>({ ...TOPOLOGY_EDGE_BY_ID[id],
      membrane: cfg.membrane === id, membraneDir: cfg.membraneDir === -1 ? -1 : 1,
      load: clamp(num(cfg.loads && cfg.loads[id],0),0,20) }));
  }
  function applyTopologyConfig(state, cfg, cost, label) {
    const t = ensureLayers(state).topology;
    const edges = [...new Set((cfg.edges||[]).filter(id=>(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined)))].slice(0,5);
    if (t.binder < cost) return { ok:false, reason:`Brakuje Spoiwa: potrzeba ${cost}, masz ${t.binder}. Zdobywaj je trasami co najmniej 2 krawędzi i kontraktami tras.` };
    t.binder -= cost; t.edges = edges;
    t.membrane = edges.includes(cfg.membrane) ? cfg.membrane : null;
    t.membraneDir = cfg.membraneDir === -1 ? -1 : 1;
    for (const id of Object.keys(t.loads)) if (!edges.includes(id)) delete t.loads[id];
    for (const id of edges) if (!Number.isFinite(t.loads[id])) t.loads[id]=0;
    t.unlockedEver = true; t.decisions += 1;
    t.lastOutcome = label;
    emitEvent(state,"topology.changed","player",label);
    return { ok:true, cost, binder:t.binder, edges:[...edges], membrane:t.membrane, membraneDir:t.membraneDir, detail:label };
  }
  function setTopologyPreset(state, presetId) {
    const t=ensureLayers(state).topology, preset=(own(TOPOLOGY_PRESETS,presetId)?TOPOLOGY_PRESETS[presetId]:undefined);
    if (!t.enabled) return {ok:false,reason:"Warstwa topologii jest wyłączona w prototypie."};
    if (!topologyUnlocked(state)) return {ok:false,reason:"Topologia odblokuje się po 3 wejściach w głęboki slot albo przy 100 Iskrach."};
    if (!preset) return {ok:false,reason:"Nieznany blueprint topologii."};
    const same = t.edges.join(",")===preset.edges.join(",") && t.membrane===preset.membrane;
    if (same) return {ok:false,reason:"Ten układ tras jest już aktywny."};
    const cost = t.edges.length ? 1 : 0;
    return applyTopologyConfig(state,preset,cost,`Topologia: ${preset.glyph} ${preset.name}. Krawędzie prowadzą przepływ między modułami, membrana ${preset.membrane} działa tylko w dół trasy.`);
  }
  function toggleTopologyEdge(state, edgeId) {
    const t=ensureLayers(state).topology;
    if (!t.enabled) return {ok:false,reason:"Warstwa topologii jest wyłączona w prototypie."};
    if (!topologyUnlocked(state)) return {ok:false,reason:"Topologia odblokuje się po 3 wejściach w głęboki slot albo przy 100 Iskrach."};
    if (!(own(TOPOLOGY_EDGE_BY_ID,edgeId)?TOPOLOGY_EDGE_BY_ID[edgeId]:undefined)) return {ok:false,reason:"Nieznana krawędź topologii."};
    const has=t.edges.includes(edgeId);
    if (!has && t.edges.length>=5) return {ok:false,reason:"Maksymalnie 5 krawędzi. Zdejmij jedną, żeby projektować inną trasę."};
    const edges=has?t.edges.filter(id=>id!==edgeId):[...t.edges,edgeId];
    const cost=!has && edges.length>3 ? 2 : 0;
    return applyTopologyConfig(state,{edges,membrane:edges.includes(t.membrane)?t.membrane:null,membraneDir:t.membraneDir},
      cost, has?`Zdjęto krawędź ${edgeId}. Przepływ wraca do zwykłych odbić modułów.`:`Dodano krawędź ${edgeId}. Kulka trafiająca węzeł dostanie impuls wzdłuż trasy; powtarzanie przeciąża krawędź.`);
  }
  function setTopologyMembrane(state, edgeId, flip) {
    const t=ensureLayers(state).topology;
    if (!t.enabled || !topologyUnlocked(state)) return {ok:false,reason:"Topologia nie jest aktywna."};
    if (!t.edges.includes(edgeId)) return {ok:false,reason:"Membranę postawisz tylko na aktywnej krawędzi."};
    const cost=t.membrane===edgeId && !flip ? 0 : 1;
    return applyTopologyConfig(state,{edges:t.edges,membrane:edgeId,
      membraneDir:flip?-t.membraneDir:(t.membrane===edgeId?t.membraneDir:1)},cost,
      `Membrana na ${edgeId}: przepływ tylko ${flip||t.membraneDir<0?"pod prąd układu":"w dół układu"}. Odwrotne wejście jest odbijane.`);
  }
  function saveTopologyBlueprint(state, slot) {
    const t=ensureLayers(state).topology, i=clamp(int(slot,0),0,2);
    if (!t.enabled || !topologyUnlocked(state)) return {ok:false,reason:"Topologia nie jest aktywna."};
    if (!t.edges.length) return {ok:false,reason:"Najpierw ułóż co najmniej jedną krawędź."};
    t.blueprints[i]={edges:[...t.edges],membrane:t.membrane,membraneDir:t.membraneDir}; t.decisions+=1;
    t.lastOutcome=`Zapisano blueprint topologii ${"ABC"[i]}: ${t.edges.join(", ")}.`;
    emitEvent(state,"topology.blueprint_saved","player",t.lastOutcome);
    return {ok:true,slot:i,blueprint:t.blueprints[i],detail:t.lastOutcome};
  }
  function applyTopologyBlueprint(state, slot) {
    const t=ensureLayers(state).topology, i=clamp(int(slot,0),0,2), bp=t.blueprints[i];
    if (!t.enabled || !topologyUnlocked(state)) return {ok:false,reason:"Topologia nie jest aktywna."};
    if (!bp) return {ok:false,reason:"Ten slot blueprintu jest pusty."};
    const same=t.edges.join(",")===bp.edges.join(",")&&t.membrane===bp.membrane&&t.membraneDir===bp.membraneDir;
    if (same) return {ok:false,reason:"Ten blueprint jest już aktywny."};
    return applyTopologyConfig(state,bp,1,`Zastosowano blueprint topologii ${"ABC"[i]} za 1 Spoiwo.`);
  }
  function startTopologyRoute(state, routeId) {
    const t=ensureLayers(state).topology, def=(own(TOPOLOGY_ROUTES,routeId)?TOPOLOGY_ROUTES[routeId]:undefined);
    if (!t.enabled || !topologyUnlocked(state)) return {ok:false,reason:"Topologia nie jest aktywna."};
    if (!def) return {ok:false,reason:"Nieznany kontrakt trasy."};
    if (t.route) return {ok:false,reason:"Masz już aktywny kontrakt trasy."};
    if (!t.edges.length) return {ok:false,reason:"Najpierw ułóż krawędzie topologii."};
    t.route={id:routeId,progress:0,ballsLeft:def.balls}; t.decisions+=1;
    t.lastOutcome=`${def.name}: ${def.desc} Nagroda 3 Spoiwa i 2 części; prawo inne niż lepkie daje +1 Spoiwo.`;
    emitEvent(state,"topology.route_started","player",t.lastOutcome);
    return {ok:true,route:{...t.route,def},detail:t.lastOutcome};
  }
  function abandonTopologyRoute(state) {
    const t=ensureLayers(state).topology;
    if (!t.route) return {ok:false,reason:"Brak aktywnego kontraktu trasy."};
    t.route=null; t.routesFailed+=1; t.lastOutcome="Porzucono kontrakt trasy bez kary. Krawędzie zostają.";
    return {ok:true,detail:t.lastOutcome};
  }
  function spendBinder(state, actionId) {
    const t=ensureLayers(state).topology;
    if (!t.enabled || !topologyUnlocked(state)) return {ok:false,reason:"Topologia nie jest aktywna."};
    if (actionId==="vent") {
      if (t.binder<1) return {ok:false,reason:`Odciążenie tras kosztuje 1 Spoiwo, masz ${t.binder}.`};
      t.binder-=1; for (const id of Object.keys(t.loads)) t.loads[id]=0; t.decisions+=1;
      t.lastOutcome="Odciążono wszystkie trasy: obciążenie 0, impulsy znów pełne.";
      emitEvent(state,"topology.vented","player",t.lastOutcome);
      return {ok:true,action:"vent",cost:1,binder:t.binder,detail:t.lastOutcome};
    }
    if (actionId==="flip") {
      if (!t.membrane) return {ok:false,reason:"Nie masz membrany do odwrócenia."};
      return setTopologyMembrane(state,t.membrane,true);
    }
    return {ok:false,reason:"Nieznane wydanie Spoiwa."};
  }


  // P5: żywy stół. Poprzednie warstwy stają się ciałem organizmu:
  // topologia/pola karmią, ciepło/przeciążenia oparzają, polityki zmieniają
  // charakter serii, a gracz wybiera postawę i wydaje Więź na interwencje.
  function livingUnlocked(state){
    const layers=ensureLayers(state);
    return layers.liveTable.unlockedEver||(state.prestiges||0)>=2||(state.sparks||0)>=200||
      layers.topology.routesDone>=2||layers.scale.cyclesDone>=10;
  }
  function livingMood(state){
    const lv=ensureLayers(state).liveTable, causes=[];
    if(lv.burn>=40)causes.push([`oparzenie ${Math.round(lv.burn)}%`,lv.burn]);
    if(lv.satiety<=35)causes.push([`głód: sytość ${Math.round(lv.satiety)}%`,70-lv.satiety]);
    if(lv.imprintCount>=4&&lv.imprintSlot!=null)causes.push([`odcisk slotu ${lv.imprintSlot+1} ×${lv.imprintCount}`,45+lv.imprintCount*3]);
    if(lv.sleepDebt>0)causes.push(["sen offline bez aktywnej serii",42]);
    if(lv.satiety>=60&&lv.burn<=25)causes.push([`sytość ${Math.round(lv.satiety)}% i niskie oparzenie`,55]);
    if(lv.bond>=6)causes.push([`Więź ${lv.bond}`,40+lv.bond]);
    if(!causes.length)causes.push([`sytość ${Math.round(lv.satiety)}%, oparzenie ${Math.round(lv.burn)}%`,10]);
    causes.sort((a,b)=>b[1]-a[1]);
    const id=lv.burn>=65?"burned":lv.satiety<=30?"hungry":lv.sleepDebt>0&&lv.manualBalls<3?"sleepy":
      (lv.burn>=40||lv.imprintCount>=5)?"restless":(lv.satiety>=60&&lv.burn<=25)?"content":"calm";
    return {mood:(own(LIVING_MOODS,id)?LIVING_MOODS[id]:undefined),causes:causes.slice(0,2).map(x=>x[0]),
      prediction:id==="burned"?"Prośba leczenia albo ukojenie za Więź; bez kary za ignorowanie.":
        id==="hungry"?"Różnorodne sloty i materiały szybko podniosą sytość.":
        id==="restless"?"Zmień slot/trasę albo lecz; powtarzanie wzmacnia odcisk.":
        id==="content"?"Spełniona prośba daje +1 dodatkowej Więzi.":
        id==="sleepy"?"Pierwsza aktywna seria budzi stół; offline nie farmi Więzi.":
        "Reakcja zależy od wybranej postawy i charakteru serii."};
  }
  function ensureLivingRequest(state){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled||!livingUnlocked(state)||lv.request||lv.restBalls>0)return lv.request;
    const def=(own(LIVING_STANCES,lv.stance)?LIVING_STANCES[lv.stance]:undefined);
    lv.request={stance:lv.stance,target:def.target,progress:0,ballsLeft:def.balls};lv.announcedAt=state.drops||0;syncLiveTableFields(state);
    lv.lastOutcome=`Stół prosi: ${def.request} (${def.target} sukcesy w ${def.balls} ręcznych kulkach). Ignorowanie nie karze.`;
    emitEvent(state,"table.request","table",lv.lastOutcome);
    return lv.request;
  }
  function syncLiveTableFields(state){
    const lv=ensureLayers(state).liveTable;
    lv.mode=lv.stance;lv.failures=lv.requestsFailed;
    lv.pendingChange=lv.dreamPlan&&lv.dreamPlan.allowed?{id:"dream",from:lv.dreamPlan.from,to:lv.dreamPlan.to,reason:lv.dreamPlan.reason}:
      lv.request?{id:lv.request.stance,progress:lv.request.progress,target:lv.request.target,ballsLeft:lv.request.ballsLeft}:null;
    return lv;
  }
  function livingConfig(state){
    const layers=ensureLayers(state),lv=syncLiveTableFields(state),m=livingMood(state);
    if(lv.enabled&&livingUnlocked(state)){lv.unlockedEver=true;ensureLivingRequest(state);}
    return {enabled:lv.enabled,unlocked:livingUnlocked(state),mode:lv.mode,pendingChange:lv.pendingChange,
      announcedAt:lv.announcedAt,failures:lv.failures,bond:lv.bond,satiety:Math.round(lv.satiety),
      burn:Math.round(lv.burn),imprintSlot:lv.imprintSlot,imprintCount:lv.imprintCount,stance:(own(LIVING_STANCES,lv.stance)?LIVING_STANCES[lv.stance]:undefined),
      stances:Object.values(LIVING_STANCES),request:lv.request?{...lv.request,def:(own(LIVING_STANCES,lv.request.stance)?LIVING_STANCES[lv.request.stance]:undefined)}:null,
      restBalls:lv.restBalls,anchorSlot:lv.anchorSlot,anchorBalls:lv.anchorBalls,dreamPlan:lv.dreamPlan,
      mood:m.mood,causes:m.causes,prediction:m.prediction,decisions:lv.decisions,interventions:lv.interventions,
      requestsDone:lv.requestsDone,requestsFailed:lv.requestsFailed,recoveries:lv.recoveries,
      dreamShifts:lv.dreamShifts,lastOutcome:lv.lastOutcome};
  }
  function chooseLivingStance(state,stanceId){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled)return{ok:false,reason:"Warstwa żywego stołu jest wyłączona w prototypie."};
    if(!livingUnlocked(state))return{ok:false,reason:"Żywy stół obudzi się po 2 prestiżach, przy 200 Iskrach, po 2 kontraktach tras albo 10 cyklach skali."};
    if(!(own(LIVING_STANCES,stanceId)?LIVING_STANCES[stanceId]:undefined))return{ok:false,reason:"Nieznana postawa wobec stołu."};
    if(lv.stance===stanceId&&lv.request)return{ok:true,stance:(own(LIVING_STANCES,stanceId)?LIVING_STANCES[stanceId]:undefined),detail:lv.lastOutcome};
    lv.stance=stanceId;lv.request=null;lv.restBalls=0;lv.decisions++;lv.unlockedEver=true;
    ensureLivingRequest(state);
    emitEvent(state,"table.stance","player",`Postawa: ${(own(LIVING_STANCES,stanceId)?LIVING_STANCES[stanceId]:undefined).name}. ${lv.lastOutcome}`);
    return{ok:true,stance:(own(LIVING_STANCES,stanceId)?LIVING_STANCES[stanceId]:undefined),detail:lv.lastOutcome};
  }
  function computeLivingDreamPlan(state){
    const lv=ensureLayers(state).liveTable, placed=SOCKETS.filter(x=>state.placedModules&&state.placedModules[x.id]);
    if(!placed.length)return null;
    const ratio=x=>{const m=state.placedModules[x.id];return m.hp/Math.max(1,moduleMaxHp(state,m.type));};
    const from=[...placed].sort((a,b)=>ratio(a)-ratio(b))[0];
    const targetX=lv.imprintSlot==null?210:45+lv.imprintSlot*55;
    const empty=SOCKETS.filter(x=>!(state.placedModules&&state.placedModules[x.id]));
    let to=empty.sort((a,b)=>Math.abs(a.x-targetX)-Math.abs(b.x-targetX))[0];
    if(!to)to=[...placed].filter(x=>x.id!==from.id).sort((a,b)=>
      ((state.placedModules[b.id].type==="cooler")-(state.placedModules[a.id].type==="cooler"))||ratio(b)-ratio(a))[0];
    if(!to||to.id===from.id)return null;
    return {from:from.id,to:to.id,moduleType:state.placedModules[from.id].type,allowed:false,
      reason:`Po śnie co najmniej 30 min najbardziej uszkodzony moduł ${MODULES[state.placedModules[from.id].type].name} może przejść z ${from.id} do ${to.id}. Bez zgody nic się nie ruszy.`};
  }
  function setLivingDreamAllowed(state,allowed){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled||!livingUnlocked(state))return{ok:false,reason:"Żywy stół nie jest aktywny."};
    if(!lv.dreamPlan)lv.dreamPlan=computeLivingDreamPlan(state);
    if(!lv.dreamPlan)return{ok:false,reason:"Brak modułu, który stół mógłby przestawić po śnie."};
    lv.dreamPlan.allowed=!!allowed;lv.decisions++;lv.announcedAt=state.drops||0;syncLiveTableFields(state);
    lv.lastOutcome=allowed?`Sen zapowiedziany i dozwolony: ${lv.dreamPlan.reason}`:
      `Sen bez przestawienia: ${lv.dreamPlan.reason}`;
    emitEvent(state,allowed?"table.dream_allowed":"table.dream_denied","player",lv.lastOutcome);
    return{ok:true,plan:lv.dreamPlan,detail:lv.lastOutcome};
  }
  function spendBond(state,action,slot){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled||!livingUnlocked(state))return{ok:false,reason:"Żywy stół nie jest aktywny."};
    const costs={soothe:2,anchor:3,wake:1};
    if(!costs[action])return{ok:false,reason:"Nieznana interwencja Więzi."};
    if(lv.bond<costs[action])return{ok:false,reason:`Interwencja kosztuje ${costs[action]} Więzi, masz ${lv.bond}. Spełniaj prośby stołu.`};
    if(action==="anchor"&&!(Number.isFinite(Number(slot))&&slot!==null))return{ok:false,reason:"Wybierz slot kotwicy odcisku."};
    lv.bond-=costs[action];lv.decisions++;lv.interventions++;
    let detail="";
    if(action==="soothe"){const b=lv.burn;lv.burn=clamp(lv.burn-35,0,100);state.heat=clamp(state.heat-12,0,100);
      detail=`Ukojenie: oparzenie ${Math.round(b)}% → ${Math.round(lv.burn)}%, ciepło -12%.`;}
    else if(action==="anchor"){lv.anchorSlot=clamp(int(slot,3),0,6);lv.anchorBalls=12;lv.anchorHits=0;
      detail=`Kotwica odcisku na slocie ${lv.anchorSlot+1} przez 12 ręcznych kulek: sąsiedni slot daje premię monet, co 3 trafienia +1 Więź.`;}
    else{lv.sleepDebt=0;lv.restBalls=0;ensureLivingRequest(state);detail="Stół obudzony aktywną decyzją; prośba jest jawna i bez kary za ignorowanie.";}
    lv.lastOutcome=detail;emitEvent(state,"table.bond_spent","player",detail);
    return{ok:true,action,cost:costs[action],bond:lv.bond,detail};
  }
  function updateLivingTable(state,outcome,context){
    const layers=ensureLayers(state),lv=layers.liveTable;
    if(!lv.enabled||!livingUnlocked(state)||outcome.automated||outcome.countsForContract===false)return null;
    lv.unlockedEver=true;ensureLivingRequest(state);
    const prevSlot=lv.lastSlot,prevMaterial=lv.lastMaterial,slot=clamp(int(outcome.slotIndex,3),0,6);
    const heat=num(outcome.heatAtSettle,state.heat||0),edges=(outcome.topologyEdges||[]).length;
    const varied=prevSlot==null||slot!==prevSlot||outcome.material!==prevMaterial;
    lv.manualBalls++;if(lv.sleepDebt>0&&lv.manualBalls>=3)lv.sleepDebt=0;
    // P6 strojenie P5: sytość ma koszt utrzymania, nie siedzi na 98-100%.
    lv.satiety=clamp(lv.satiety-4+(varied?2:-4)+(outcome.material!=="standard"?1:0)+
      Math.min(1,edges)+Math.min(1,outcome.fieldCrossings||0),0,100);
    let burnDelta=heat>75?8:heat>60?4:heat>=35&&heat<=65?-3:0;
    burnDelta+=(outcome.topologyOverloads||0)*6+(outcome.overheated?18:0);
    if(layers.scale.policy==="sprinter"&&heat>60)burnDelta+=1;
    if(layers.scale.policy==="guardian")burnDelta-=1;
    if(context&&context.routeId==="edge"&&context.routeDone)burnDelta-=4;
    lv.burn=clamp(lv.burn+burnDelta,0,100);
    if(lv.imprintSlot===slot)lv.imprintCount++;else{lv.imprintSlot=slot;lv.imprintCount=1;}
    lv.lastSlot=slot;lv.lastMaterial=outcome.material||"standard";
    let bonusCoins=0,bondGained=0;
    if(lv.anchorBalls>0){
      lv.anchorBalls--;
      if(Math.abs(slot-lv.anchorSlot)===1){lv.anchorHits++;bonusCoins=Math.max(2,Math.round((context&&context.coins||0)*0.08));
        state.coins+=bonusCoins;state.runCoins+=bonusCoins;state.lifetimeCoins+=bonusCoins;
        if(lv.anchorHits===3&&lv.bond<12){lv.bond++;bondGained++;}}
      if(lv.anchorBalls<=0)lv.anchorSlot=null;
    }
    let requestResult=null;
    if(lv.request){
      const req=lv.request;
      const success=req.stance==="feed"?varied:
        req.stance==="train"?(edges>=2||(outcome.fieldCrossings||0)>0||(context&&context.chainSuccess)):
        (heat>=15&&heat<=85&&(outcome.topologyOverloads||0)<=1&&!outcome.overheated);
      if(success)req.progress++;
      if(!outcome.reserved)req.ballsLeft--;
      if(req.progress>=req.target){
        const moodBefore=livingMood(state).mood.id;
        // Heal = tożsamość powrotu: więcej Więzi i naprawa, nie monety.
        let reward=2+(moodBefore==="content"?1:0)+(req.stance==="heal"?2:0)+(req.stance==="heal"&&lv.awaitingRecovery?1:0);
        lv.bond=clamp(lv.bond+reward,0,12);bondGained+=reward;lv.requestsDone++;
        if(lv.awaitingRecovery){lv.recoveries++;lv.awaitingRecovery=false;}
        let extra="";
        if(req.stance==="feed"){state.parts+=1;lv.satiety=clamp(lv.satiety+6,0,100);extra="+1 część, sytość +6%";}
        else if(req.stance==="train"){lv.burn=clamp(lv.burn+6,0,100);lv.satiety=clamp(lv.satiety-6,0,100);
          if(layers.topology.enabled)layers.topology.binder=clamp(layers.topology.binder+1,0,999);extra="+1 Spoiwo, wysiłek: oparzenie +6%, sytość -6%";}
        else if(req.stance==="heal"){state.heat=clamp(state.heat-12,0,100);lv.burn=clamp(lv.burn-25,0,100);
          let repaired=null;for(const sock of SOCKETS){const m=state.placedModules&&state.placedModules[sock.id];
            if(m&&(!repaired||m.hp/moduleMaxHp(state,m.type)<repaired.ratio))repaired={sock,m,ratio:m.hp/moduleMaxHp(state,m.type)};}
          if(repaired&&repaired.ratio<1){const max=moduleMaxHp(state,repaired.m.type);repaired.m.hp=clamp(repaired.m.hp+max*0.5,0,max);
            extra=`ciepło -12%, oparzenie -25%, organ ${(own(MODULES,repaired.m.type)?MODULES[repaired.m.type]:undefined).name} naprawiony`;}
          else extra="ciepło -12%, oparzenie -25%";
          if(layers.chain.enabled&&fieldsUnlocked(state)&&!layers.chain.shield){layers.chain.shield=true;extra+=", tarcza łańcucha";}}
        if(layers.scale.policy==="archivist"&&layers.scale.enabled){layers.scale.cycles=clamp(layers.scale.cycles+1,0,200);extra+=(extra?", ":"")+"+1 Cykl archiwisty";}
        lv.lastOutcome=`Prośba stołu spełniona (${(own(LIVING_STANCES,req.stance)?LIVING_STANCES[req.stance]:undefined).request}): +${reward} Więzi${extra?", "+extra:""}.`;
        requestResult={done:true,stance:req.stance,reward,extra};lv.request=null;lv.restBalls=10;
        emitEvent(state,"table.request_done","player",lv.lastOutcome);
      }else if(req.ballsLeft<=0){
        lv.requestsFailed++;lv.awaitingRecovery=true;lv.restBalls=3;
        lv.lastOutcome=`Prośba stołu niespełniona (${req.progress}/${req.target}). Bez kary: zmień postawę, celowanie albo lecz oparzenie i spróbuj ponownie.`;
        requestResult={done:false,failed:true,stance:req.stance,progress:req.progress,target:req.target};lv.request=null;
        emitEvent(state,"table.request_failed","table",lv.lastOutcome);
      }else{
        lv.lastOutcome=`Prośba stołu: ${req.progress}/${req.target}, zostało ${req.ballsLeft} ręcznych kulek. ${success?"Ta kulka spełniła warunek.":"Ta kulka nie spełniła warunku, bez kary."}`;
        requestResult={done:false,stance:req.stance,progress:req.progress,target:req.target,ballsLeft:req.ballsLeft,success};
      }
    }else if(lv.restBalls>0){lv.restBalls--;if(lv.restBalls===0)ensureLivingRequest(state);}
    const m=livingMood(state);
    if(m.mood.id!==lv.lastMood)emitEvent(state,"table.mood_changed","table",
      `Nastrój stołu: ${m.mood.name}. Przyczyny: ${m.causes.join("; ")}. ${m.prediction}`);
    lv.lastMood=m.mood.id;lv.lastCauses=m.causes;
    return {mood:m.mood,causes:m.causes,prediction:m.prediction,satiety:Math.round(lv.satiety),burn:Math.round(lv.burn),
      bond:lv.bond,bondGained,bonusCoins,request:requestResult,detail:lv.lastOutcome};
  }
  function applyLivingSleep(state,elapsed,period){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled||!livingUnlocked(state)||elapsed<=5)return null;
    lv.unlockedEver=true;lv.sleepReports++;
    // Split-invariance: burn/satiety liczone od lacznego okresu, nie rozliczenia
    // (cap 35 per rozliczenie dawal 12x30min > 1x6h).
    const before=period?period.before:0, cum=period?period.cumulative:elapsed;
    const burnTotal=Math.min(35,cum/3600*8), burnBefore=Math.min(35,before/3600*8);
    lv.burn=clamp(lv.burn-(burnTotal-burnBefore),0,100);
    const fCum=Math.min(0.5,cum/3600*0.08), fBefore=Math.min(0.5,before/3600*0.08);
    if(fCum>fBefore)lv.satiety=clamp(lv.satiety+(50-lv.satiety)*((fCum-fBefore)/(1-fBefore)),0,100);
    if(cum>=1800){lv.sleepDebt=1;lv.manualBalls=0;}
    let shifted=null;
    const plan=lv.dreamPlan;
    if(cum>=1800&&plan&&plan.allowed&&!(state.activeContract&&state.activeContract.boss)){
      const fromMod=state.placedModules&&state.placedModules[plan.from];
      if(fromMod&&(!plan.moduleType||fromMod.type===plan.moduleType)){
        const toMod=state.placedModules[plan.to]||null;
        state.placedModules[plan.to]=fromMod;
        if(toMod)state.placedModules[plan.from]=toMod;else delete state.placedModules[plan.from];
        shifted={from:plan.from,to:plan.to,moduleType:fromMod.type,swapped:!!toMod};
        lv.dreamShifts++;lv.dreamPlan=null;
        lv.lastOutcome=`Sen stołu: zapowiedziany moduł ${(own(MODULES,fromMod.type)?MODULES[fromMod.type]:undefined).name} przeszedł z ${plan.from} do ${plan.to}${toMod?" (zamiana, nic nie zniknęło)":""}.`;
        emitEvent(state,"table.moved_module","table",lv.lastOutcome);
      }
    }
    if(!shifted)lv.lastOutcome=`Sen stołu: oparzenie spadło do ${Math.round(lv.burn)}%, sytość ${Math.round(lv.satiety)}%. Offline nie dał Więzi ani nie spełnił prośby.`;
    const m=livingMood(state);lv.lastMood=m.mood.id;lv.lastCauses=m.causes;
    return {mood:m.mood,causes:m.causes,satiety:Math.round(lv.satiety),burn:Math.round(lv.burn),
      shifted,detail:lv.lastOutcome};
  }


  function liveTableUnlocked(state){return livingUnlocked(state);}
  function liveTableConfig(state){return livingConfig(state);}
  function previewLiveTableChange(state,changeId){
    const lv=ensureLayers(state).liveTable;
    if(!lv.enabled||!livingUnlocked(state))return{ok:false,reason:"Żywy stół nie jest aktywny."};
    const id=String(changeId||"");
    const clone=JSON.parse(JSON.stringify(state));ensureLayers(clone);
    let applied=null;
    if((own(LIVING_STANCES,id)?LIVING_STANCES[id]:undefined))applied=chooseLivingStance(clone,id);
    else if(id==="soothe"||id==="wake")applied=spendBond(clone,id);
    else if(id.startsWith("anchor:"))applied=spendBond(clone,"anchor",Number(id.split(":")[1]));
    else if(id==="dream")applied=setLivingDreamAllowed(clone,true);
    else return{ok:false,reason:"Nieznana zmiana żywego stołu."};
    if(!applied.ok)return applied;
    const seed=(state.rngStreams&&state.rngStreams.liveTable)||79;
    const before=sampleDistribution(state,{samples:160,seed});
    let afterState=clone;
    if(id==="dream"&&clone.layers.liveTable.dreamPlan){
      const plan=clone.layers.liveTable.dreamPlan,fromMod=clone.placedModules[plan.from],toMod=clone.placedModules[plan.to]||null;
      if(fromMod){clone.placedModules[plan.to]=fromMod;if(toMod)clone.placedModules[plan.from]=toMod;else delete clone.placedModules[plan.from];}
    }
    const after=sampleDistribution(afterState,{samples:160,seed});
    return {ok:true,changeId:id,seed,announcedAt:state.drops||0,pendingChange:syncLiveTableFields(clone).pendingChange,
      detail:applied.detail||clone.layers.liveTable.lastOutcome,before,after,
      delta:{meanPayout:after.meanPayout-before.meanPayout,centerRate:after.centerRate-before.centerRate,
        edgeRate:after.edgeRate-before.edgeRate,routeRate:after.routeRate-before.routeRate}};
  }
  function applyLiveTableChange(state,changeId){
    const id=String(changeId||"");
    if((own(LIVING_STANCES,id)?LIVING_STANCES[id]:undefined))return chooseLivingStance(state,id);
    if(id==="soothe"||id==="wake")return spendBond(state,id);
    if(id.startsWith("anchor:"))return spendBond(state,"anchor",Number(id.split(":")[1]));
    if(id==="dream")return setLivingDreamAllowed(state,true);
    if(id==="dream-off")return setLivingDreamAllowed(state,false);
    return{ok:false,reason:"Nieznana zmiana żywego stołu."};
  }

  // P6: ewolucja lite. Populacja czyta zachowanie stołu: dowody z ręcznych
  // kulek budują jawny wybór hodowli. Brak ukrytych mutacji i kasyna:
  // rodzic, przyczyna i szansa są znane przed decyzją, strata ograniczona.
  function evolutionUnlocked(state){
    const layers=ensureLayers(state);
    return layers.evolution.unlockedEver||(state.prestiges||0)>=3||(state.sparks||0)>=300||
      layers.liveTable.requestsDone>=3||layers.scale.cyclesDone>=25;
  }
  function evolutionTraitLevel(ev,id){return own(ev.traits,id)&&Number.isFinite(ev.traits[id].level)?ev.traits[id].level:0;}
  function evolutionDiversity(ev){return EVOLUTION_TRAIT_IDS.filter(id=>evolutionTraitLevel(ev,id)>0).length;}
  function evolutionHits(state,outcome){
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    const edges=(outcome.topologyEdges||[]).length;
    return {edge:slot<=1||slot>=5,center:slot===3,heat:heat>=55&&heat<=85,
      cool:heat<35&&(outcome.topologyOverloads||0)===0,route:edges>=2,
      field:(outcome.fieldCrossings||0)>0};
  }
  function evolutionStabilizeCost(ev){
    // Koszt rośnie z generacją i różnorodnością: w endgame stabilizacja
    // nie może być darmową pewnością przy biomasie liczonej w dziesiątkach.
    return 2+Math.floor((ev.generation||0)/12)+Math.max(0,evolutionDiversity(ev)-3);
  }
  function evolutionChance(ev,id,evidence){
    return clamp(Math.round(35+evidence*9-evolutionTraitLevel(ev,id)*8),45,92);
  }
  function ensureEvolutionChoice(state){
    const ev=ensureLayers(state).evolution;
    if(!ev.enabled||!evolutionUnlocked(state)||ev.pendingChoice)return ev.pendingChoice;
    let best=null;
    const breedable=EVOLUTION_TRAIT_IDS.filter(id=>evolutionTraitLevel(ev,id)<3);
    for(const id of EVOLUTION_TRAIT_IDS){
      const e=ev.evidence[id]||0;
      // Odrzucenie nie może zakleszczyć ekosystemu: ostatnia hodowalna
      // cecha wraca mimo przerwy, inaczej generacje stanęłyby na zawsze.
      const suppressed=(ev.suppressed[id]||0)>ev.manualBalls&&breedable.length>1;
      if(e>=5&&evolutionTraitLevel(ev,id)<3&&!suppressed&&(!best||e>best.evidence))
        best={trait:id,evidence:e};
    }
    if(!best)return null;
    const def=(own(EVOLUTION_TRAITS,best.trait)?EVOLUTION_TRAITS[best.trait]:undefined),lvl=evolutionTraitLevel(ev,best.trait);
    ev.pendingChoice={trait:best.trait,
      parent:lvl>0?`linia ${def.name} poz. ${lvl} (gen. ${ev.traits[best.trait].generation})`:"dzika linia stołu",
      cause:`${best.evidence} dowodów: ${def.cause}`,chance:evolutionChance(ev,best.trait,best.evidence),
      evidence:best.evidence,generation:ev.generation+1,announcedAt:state.drops||0};
    ev.lastOutcome=`Generacja ${ev.generation+1}: ${def.name} może się utrwalić. Rodzic: ${ev.pendingChoice.parent}. Przyczyna: ${ev.pendingChoice.cause}. Szansa hodowli ${ev.pendingChoice.chance}%. Wybierz hodowlę, stabilizację, ryzyko albo odrzucenie.`;
    emitEvent(state,"evolution.choice_offered","table",ev.lastOutcome);
    return ev.pendingChoice;
  }
  function evolutionConfig(state){
    const ev=ensureLayers(state).evolution;
    if(ev.enabled&&evolutionUnlocked(state)){ev.unlockedEver=true;ensureEvolutionChoice(state);}
    return {enabled:ev.enabled,unlocked:evolutionUnlocked(state),generation:ev.generation,
      traits:EVOLUTION_TRAIT_IDS.map(id=>({def:(own(EVOLUTION_TRAITS,id)?EVOLUTION_TRAITS[id]:undefined),level:evolutionTraitLevel(ev,id),
        evidence:ev.evidence[id]||0,parent:ev.traits[id]?ev.traits[id].parent:null,
        cause:ev.traits[id]?ev.traits[id].cause:(own(EVOLUTION_TRAITS,id)?EVOLUTION_TRAITS[id]:undefined).cause,
        chance:ev.pendingChoice&&ev.pendingChoice.trait===id?ev.pendingChoice.chance:evolutionChance(ev,id,ev.evidence[id]||0),
        suppressedUntil:ev.suppressed[id]||0})),
      parents:ev.parents.slice(),pendingChoice:ev.pendingChoice?{...ev.pendingChoice,def:(own(EVOLUTION_TRAITS,ev.pendingChoice.trait)?EVOLUTION_TRAITS[ev.pendingChoice.trait]:undefined)}:null,
      biomass:ev.biomass,stabilizeCost:evolutionStabilizeCost(ev),diversity:evolutionDiversity(ev),decisions:ev.decisions,
      interventions:ev.interventions,failures:ev.failures,recoveries:ev.recoveries,
      awaitingRecovery:ev.awaitingRecovery,hypothesis:ev.hypothesis,lastOutcome:ev.lastOutcome};
  }
  function parseEvolutionChoice(choiceId){
    const parts=String(choiceId||"").split(":");
    return {action:parts[0],trait:parts[1]};
  }
  function previewEvolution(state,choiceId){
    const ev=ensureLayers(state).evolution;
    if(!ev.enabled)return{ok:false,reason:"Warstwa ewolucji jest wyłączona w prototypie."};
    if(!evolutionUnlocked(state))return{ok:false,reason:"Ewolucja obudzi się po 3 prestiżach, przy 300 Iskrach, po 3 prośbach żywego stołu albo 25 cyklach skali."};
    ensureEvolutionChoice(state);
    const {action,trait}=parseEvolutionChoice(choiceId);
    if(!(own(EVOLUTION_TRAITS,trait)?EVOLUTION_TRAITS[trait]:undefined))return{ok:false,reason:"Nieznana cecha ewolucji."};
    const def=(own(EVOLUTION_TRAITS,trait)?EVOLUTION_TRAITS[trait]:undefined),lvl=evolutionTraitLevel(ev,trait);
    if(action==="cull"){
      if(lvl<=0)return{ok:false,reason:"Ta cecha nie jest utrwalona, nie ma czego przycinać."};
      if(ev.biomass<1)return{ok:false,reason:"Przycięcie kosztuje 1 biomasę. Zdobywaj ją wyborami generacji."};
      return {ok:true,choiceId,action,trait,def,parent:ev.traits[trait].parent,cause:ev.traits[trait].cause,
        chance:100,cost:1,levelBefore:lvl,levelAfterSuccess:lvl-1,levelAfterFail:lvl-1,
        detail:`Przytnij ${def.name} ${lvl} → ${lvl-1} za 1 biomasę. Odwracalne ponowną hodowlą.`};
    }
    if(!ev.pendingChoice||ev.pendingChoice.trait!==trait)
      return{ok:false,reason:`Brak zapowiedzianego wyboru dla cechy ${def.name}. Najpierw zbuduj 5 dowodów: ${def.cause}.`};
    const p=ev.pendingChoice;
    if(action==="breed")return{ok:true,choiceId,action,trait,def,parent:p.parent,cause:p.cause,chance:p.chance,cost:0,
      levelBefore:lvl,levelAfterSuccess:Math.min(3,lvl+1),levelAfterFail:lvl,
      expectedBonusPct:Math.min(3,lvl+1)*def.bonus,
      detail:`Hodowla: ${p.chance}% na ${def.name} poz. ${Math.min(3,lvl+1)}. Porażka nic nie zabiera, daje biomasę i powrót w następnej generacji.`};
    if(action==="stabilize"){
      const cost=evolutionStabilizeCost(ev);
      if(ev.biomass<cost)return{ok:false,reason:`Stabilizacja kosztuje ${cost} biomasy (rośnie z generacją i różnorodnością). Hodowla i odrzucenie dają biomasę.`};
      return{ok:true,choiceId,action,trait,def,parent:p.parent,cause:p.cause,chance:100,cost,
        levelBefore:lvl,levelAfterSuccess:Math.min(3,lvl+1),levelAfterFail:Math.min(3,lvl+1),
        expectedBonusPct:Math.min(3,lvl+1)*def.bonus,
        detail:`Stabilizacja za ${cost} biomasy: ${def.name} poz. ${Math.min(3,lvl+1)} na pewno, bez losowania.`};
    }
    if(action==="risk"){
      const chance=clamp(p.chance-15,30,85);
      return{ok:true,choiceId,action,trait,def,parent:p.parent,cause:p.cause,chance,cost:0,
        levelBefore:lvl,levelAfterSuccess:Math.min(3,lvl+2),levelAfterFail:Math.max(0,lvl-1),
        expectedBonusPct:Math.min(3,lvl+2)*def.bonus,
        detail:`Ryzyko zapowiedziane: ${chance}% na skok ${def.name} do poz. ${Math.min(3,lvl+2)}, porażka cofa cechę o 1 poziom (min. 0).`};
    }
    if(action==="reject")return{ok:true,choiceId,action,trait,def,parent:p.parent,cause:p.cause,chance:100,cost:0,
      levelBefore:lvl,levelAfterSuccess:lvl,levelAfterFail:lvl,
      detail:`Odrzuć ${def.name}: +2 biomasy, cecha nie będzie oferowana przez 70 ręcznych kulek. Celowe unikanie jest decyzją, nie farmą.`};
    return{ok:false,reason:"Nieznany wybór ewolucji. Użyj breed/stabilize/risk/reject/cull z cechą."};
  }
  function applyEvolutionChoice(state,choiceId){
    const preview=previewEvolution(state,choiceId);
    if(!preview.ok)return preview;
    const ev=ensureLayers(state).evolution,{action,trait}=preview,def=preview.def;
    ev.unlockedEver=true;ev.decisions++;
    if(action==="cull"){
      ev.biomass-=1;ev.interventions++;
      const lvl=evolutionTraitLevel(ev,trait)-1;
      if(lvl<=0)delete ev.traits[trait];else ev.traits[trait].level=lvl;
      ev.lastOutcome=`Przycięto ${def.name} do poziomu ${lvl} za 1 biomasę. Rodowód zostaje w archiwum linii.`;
      emitEvent(state,"evolution.culled","player",ev.lastOutcome);
      return{ok:true,action,trait,level:lvl,biomass:ev.biomass,detail:ev.lastOutcome};
    }
    const p=ev.pendingChoice,wasAwaiting=ev.awaitingRecovery;
    ev.generation++;ev.evidence[trait]=0;ev.pendingChoice=null;ev.hypothesis=null; // dowody innych cech zostają: wolne linie nie głodują
    let result="",success=true;
    if(action==="reject"){
      ev.biomass=clamp(ev.biomass+2,0,60);ev.suppressed[trait]=ev.manualBalls+70;
      result=`odrzucona celowo, +2 biomasy, przerwa 70 ręcznych kulek`;
      emitEvent(state,"evolution.rejected","player",`${def.name}: ${result}. Przyczyna była jawna: ${p.cause}.`);
    }else{
      if(action==="stabilize"){ev.biomass-=preview.cost;ev.interventions++;}
      let roll=null;
      if(action!=="stabilize"){
        const seed=(state.rngStreams.evolution=(state.rngStreams.evolution*1664525+1013904223)>>>0);
        roll=mulberry32(seed)()*100;success=roll<preview.chance;
      }
      if(success){
        const lvl=preview.levelAfterSuccess;
        ev.traits[trait]={level:lvl,parent:p.parent,cause:p.cause,chance:preview.chance,generation:ev.generation};
        ev.biomass=clamp(ev.biomass+1,0,60);
        result=`odziedziczona poz. ${lvl}${roll==null?" (stabilizacja)":` (rzut ${Math.round(roll)} < ${preview.chance}%)`}, +1 biomasa`;
        emitEvent(state,"evolution.inherited","player",`${def.name}: ${result}. Rodzic: ${p.parent}. Przyczyna: ${p.cause}.`);
      }else{
        ev.failures++;ev.awaitingRecovery=true;ev.biomass=clamp(ev.biomass+1,0,60);
        if(action==="risk"){
          const lvl=preview.levelAfterFail;
          if(lvl<=0)delete ev.traits[trait];else ev.traits[trait].level=lvl;
          result=`ryzyko nie wyszło (rzut ${Math.round(roll)} ≥ ${preview.chance}%), cecha cofa się do poz. ${lvl}, +1 biomasa na powrót`;
        }else result=`nie odziedziczona (rzut ${Math.round(roll)} ≥ ${preview.chance}%), build bez strat, +1 biomasa na powrót`;
        emitEvent(state,"evolution.failed","table",`${def.name}: ${result}. Następna generacja to powrót, nie spirala.`);
      }
    }
    if(success&&wasAwaiting){ev.recoveries++;ev.awaitingRecovery=false;result+=", powrót po porażce zaliczony";
      emitEvent(state,"evolution.recovered","player",`Powrót po porażce generacji: ${def.name} ${result}.`);}
    ev.parents.push({generation:ev.generation,trait,action,parent:p.parent,cause:p.cause,chance:preview.chance,result});
    if(ev.parents.length>12)ev.parents.splice(0,ev.parents.length-12);
    ev.lastOutcome=`Generacja ${ev.generation}: ${def.name} ${result}. Różnorodność ${evolutionDiversity(ev)}/6, biomasa ${ev.biomass}.`;
    return{ok:true,action,trait,success,generation:ev.generation,level:evolutionTraitLevel(ev,trait),
      biomass:ev.biomass,diversity:evolutionDiversity(ev),detail:ev.lastOutcome};
  }
  function updateEvolution(state,outcome,context){
    const layers=ensureLayers(state),ev=layers.evolution;
    if(!ev.enabled||!evolutionUnlocked(state)||outcome.automated||outcome.countsForContract===false)return null;
    ev.unlockedEver=true;ev.manualBalls++;
    const hits=evolutionHits(state,outcome),coins=(context&&context.coins)||0;
    let bonusPct=0;const triggered=[];
    for(const id of EVOLUTION_TRAIT_IDS){
      const lvl=evolutionTraitLevel(ev,id);
      if(hits[id]){
        ev.evidence[id]=Math.min(8,(ev.evidence[id]||0)+1);
        if(lvl>0){bonusPct+=lvl*(own(EVOLUTION_TRAITS,id)?EVOLUTION_TRAITS[id]:undefined).bonus;triggered.push(id);
          ev.triggerCounts[id]=(ev.triggerCounts[id]||0)+1;
          if(id==="cool"&&lvl>=2)state.heat=clamp(state.heat-1,0,100);
          if(id==="route"&&lvl>=2&&ev.triggerCounts[id]%6===0&&layers.topology.enabled)
            layers.topology.binder=clamp(layers.topology.binder+1,0,999);
          if(id==="field"&&lvl>=2&&ev.triggerCounts[id]%6===0&&layers.fields.enabled)
            layers.fields.shards=clamp(layers.fields.shards+1,0,999);
        }
      }
    }
    bonusPct=Math.min(24,bonusPct);
    const bonusCoins=bonusPct>0?Math.round(coins*bonusPct/100):0;
    if(bonusCoins>0){state.coins+=bonusCoins;state.runCoins+=bonusCoins;state.lifetimeCoins+=bonusCoins;}
    const offeredBefore=ev.pendingChoice?ev.pendingChoice.trait:null;
    ensureEvolutionChoice(state);
    const newChoice=ev.pendingChoice&&ev.pendingChoice.trait!==offeredBefore?ev.pendingChoice:null;
    if(newChoice||bonusCoins>0||triggered.length)
      return {bonusCoins,bonusPct,triggered,pendingChoice:ev.pendingChoice,generation:ev.generation,
        diversity:evolutionDiversity(ev),detail:newChoice?ev.lastOutcome:
          `Cechy ${triggered.map(id=>(own(EVOLUTION_TRAITS,id)?EVOLUTION_TRAITS[id]:undefined).name).join(", ")}: +${bonusCoins} monet (${bonusPct}%).`};
    return {bonusCoins:0,bonusPct:0,triggered:[],pendingChoice:ev.pendingChoice,generation:ev.generation,
      diversity:evolutionDiversity(ev),detail:ev.lastOutcome};
  }
  function applyEvolutionHypothesis(state,elapsed,period){
    const ev=ensureLayers(state).evolution;
    if(!ev.enabled||!evolutionUnlocked(state)||(period?!period.crossed1800:elapsed<=1800))return null;
    ev.unlockedEver=true;
    let best=null;
    for(const id of EVOLUTION_TRAIT_IDS){const e=ev.evidence[id]||0;
      if(e>0&&(!best||e>best.evidence))best={trait:id,evidence:e};}
    ev.hypothesis=best?`Hipoteza offline: ${(own(EVOLUTION_TRAITS,best.trait)?EVOLUTION_TRAITS[best.trait]:undefined).name} ma ${best.evidence}/3 dowodów (${(own(EVOLUTION_TRAITS,best.trait)?EVOLUTION_TRAITS[best.trait]:undefined).cause}). Offline nie hoduje: dokończ aktywną serią.`
      :"Hipoteza offline: brak dowodów cech. Offline nie hoduje: graj aktywnie, żeby populacja miała przyczynę.";
    emitEvent(state,"evolution.hypothesis","table",ev.hypothesis);
    return {hypothesis:ev.hypothesis,detail:ev.hypothesis};
  }


  // P7: klauzule kontraktów. Kontrakt jest umową o regułach: gracz dokłada
  // maks. 3 klauzule różnych typów, widzi warunek/nagrodę/karę/czas przed
  // przyjęciem i może odmówić bez ukrytej kary. Odmowa jest strategią:
  // brak klauzuli nie ryzykuje kary ani nie zmienia serii pod cudzy warunek.
  function contractClausesUnlocked(state){
    const layers=ensureLayers(state);
    return layers.contractClauses.unlockedEver||layers.evolution.generation>=3||
      (state.contractsDone||0)>=12||(state.sparks||0)>=400||(state.prestiges||0)>=4;
  }
  const _clauseSamplerCache=new Map();
  function clauseSampler(state){
    // Prognoza klauzul z samplera rozkładu (widma fizyczne na kopii stołu),
    // nie z heurystyki: sloty/trasy/granice liczy ten sam silnik co histogram.
    const layers=ensureLayers(state);
    const key=JSON.stringify([Math.round((state.heat||0)/25),state.stage,layers.topology.edges,
      layers.fields.law,layers.fields.zone,Math.round((state.lastEmitterX||210)/60),state.activeMutation,state.galaxy]);
    if(_clauseSamplerCache.has(key))return _clauseSamplerCache.get(key);
    let dist;
    try{dist=sampleDistribution(state,{samples:40,seed:9182,aimX:state.lastEmitterX||210,
      aimSpread:70,power:state.lastEmitterPower==null?0.35:state.lastEmitterPower});}
    catch(_){dist={probabilities:[0.08,0.14,0.2,0.16,0.2,0.14,0.08],centerRate:0.16,edgeRate:0.16,
      routeRate:0.25,boundaryRate:0.3,topologyHitsPerBall:1.2,meanPayout:14};}
    if(_clauseSamplerCache.size>256)_clauseSamplerCache.clear();
    _clauseSamplerCache.set(key,dist);
    return dist;
  }
  function clauseForecast(state,def){
    const layers=ensureLayers(state),dist=clauseSampler(state);
    const balls=7,hit=(rate,target)=>{ // P(co najmniej target trafień w serii) aproks. Poissona
      const lam=Math.max(0.01,rate*balls);let term=Math.exp(-lam),sum=term;
      for(let k=1;k<target;k++){term*=lam/k;sum+=term;}return clamp((1-sum)*100,3,97);};
    let chance;
    if(def.id==="edge_duty")chance=hit(dist.edgeRate,2);
    else if(def.id==="center_rival")chance=Math.pow(1-dist.centerRate,balls)*100;
    else if(def.id==="route_flow")chance=hit(dist.routeRate,3);
    else if(def.id==="field_borders")chance=layers.fields.law?hit(Math.min(1,dist.boundaryRate),3):6;
    else if(def.id==="slot_diversity"){
      const distinct=dist.probabilities.reduce((a,pr)=>a+(1-Math.pow(1-pr,balls)),0);
      chance=clamp(50+(distinct-5)*38,5,95);}
    else if(def.id==="module_organs")chance=clamp(30+dist.topologyHitsPerBall*22,8,92);
    else if(def.id==="heat_band")chance=state.heat>=35&&state.heat<=75?78:state.heat<35?52:30;
    else if(def.id==="cool_head")chance=state.heat<=55?84:state.heat<=70?58:24;
    else if(def.id==="no_heavy"||def.id==="no_copper")chance=88;
    else if(def.id==="light_series")chance=(state.materials&&state.materials.light>0)?76:18;
    else if(def.id==="chain_keep")chance=clamp(38+layers.chain.value*7,10,90);
    else if(def.id==="swift_series")chance=clamp(34+dist.meanPayout*1.6,10,88);
    else chance=55;
    return clamp(Math.round(chance),5,95);
  }
  function ensureClauseOffers(state,force){
    const cc=ensureLayers(state).contractClauses;
    if(!cc.enabled||!contractClausesUnlocked(state))return cc.offered;
    if(force)cc.offerClosed=false;
    if(cc.offerClosed)return cc.offered;
    cc.unlockedEver=true;
    const activeTypes=new Set(cc.active.map(e=>(own(CONTRACT_CLAUSES,e.id)?CONTRACT_CLAUSES[e.id]:undefined).type));
    cc.offered=cc.offered.filter(id=>!cc.active.some(e=>e.id===id)&&!activeTypes.has((own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).type));
    if(cc.offered.length>=3&&!force)return cc.offered;
    const seed=(state.contractSeed||1)+(state.contractsDone||0)*131+cc.offerSeed*977+cc.decisions*17;
    const rng=mulberry32(seed);
    const pool=CONTRACT_CLAUSE_IDS.filter(id=>!cc.active.some(e=>e.id===id)&&
      !activeTypes.has((own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).type)&&!cc.offered.includes(id));
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
    // Oferta ma być negocjacją, nie loterią typów: różne typy w trójce.
    const types=new Set(cc.offered.map(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).type));
    for(const id of pool){if(cc.offered.length>=3)break;
      if(!types.has((own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).type)){cc.offered.push(id);types.add((own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).type);}}
    if(cc.offered.length)emitEvent(state,"clause.offered","contract",
      `Oferta klauzul: ${cc.offered.map(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).name).join(", ")}. Warunek, nagroda i kara jawne przed przyjęciem; odmowa bez kary.`);
    return cc.offered;
  }
  function clauseEntryView(state,entry){
    const def=(own(CONTRACT_CLAUSES,entry.id)?CONTRACT_CLAUSES[entry.id]:undefined);
    const status=entry.broken?"złamana":entry.progress>=def.target?"spełniona":"w trakcie";
    return {id:entry.id,def,progress:entry.progress,target:def.target,broken:entry.broken,
      repaired:entry.repaired,ballsSeen:entry.ballsSeen,status,
      detail:`${def.name}: ${status}, postęp ${Math.min(entry.progress,def.target)}/${def.target}, kulek serii ${entry.ballsSeen}.`};
  }
  function contractClausesConfig(state){
    const cc=ensureLayers(state).contractClauses;
    if(cc.enabled&&contractClausesUnlocked(state))ensureClauseOffers(state);
    return {enabled:cc.enabled,unlocked:contractClausesUnlocked(state),maxActive:3,
      active:cc.active.map(e=>clauseEntryView(state,e)),
      offered:cc.offered.map(id=>previewContractClause(state,id)).filter(x=>x.ok),
      precedent:cc.precedent,decisions:cc.decisions,interventions:cc.interventions,
      failures:cc.failures,recoveries:cc.recoveries,accepted:cc.accepted,refused:cc.refused,
      fulfilled:cc.fulfilled,brokenTotal:cc.brokenTotal,awaitingRecovery:cc.awaitingRecovery,
      refusedForContract:cc.refusedForContract,boundContractId:cc.boundContractId,
      lastOutcome:cc.lastOutcome,
      catalog:CONTRACT_CLAUSE_IDS.map(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined))};
  }
  function previewContractClause(state,clauseId){
    const cc=ensureLayers(state).contractClauses;
    if(!cc.enabled)return{ok:false,reason:"Warstwa klauzul jest wyłączona w prototypie."};
    if(!contractClausesUnlocked(state))return{ok:false,reason:"Klauzule otworzą się po 3 generacjach ewolucji, 12 kontraktach, przy 400 Iskrach albo po 4 prestiżach."};
    const raw=String(clauseId||"");
    if(raw==="refuse-all"||raw==="refuse"){
      ensureClauseOffers(state);
      const c0=state.activeContract;
      if(c0&&cc.refusedForContract===c0.id)return{ok:false,reason:"Negocjacje dla tego kontraktu już odmówione: odmowa raz na kontrakt."};
      if(!c0&&cc.refusedForContract==="next")return{ok:false,reason:"Negocjacje następnego kontraktu już odmówione: odmowa raz, bez farmy Precedensu."};
      if(!cc.offered.length)return{ok:false,reason:"Brak realnej oferty klauzul do odmowy."};
      return {ok:true,clauseId:raw,action:"refuse-all",condition:"Gram kontrakt na bazowych zasadach, bez dodatkowych reguł.",
        reward:"Brak premii klauzulowej, ale też brak kary i brak zmiany serii pod warunek.",
        penalty:"Żadna. Odmowa nie jest ukrycie karana.",duration:"Ten kontrakt.",
        decision:"ryzyko: świadomie wybierasz bazowy kontrakt zamiast negocjowanej reguły",
        forecast:100,detail:"Odmowa negocjacji: kontrakt bazowy. To realna strategia, gdy prognozy klauzul są słabe albo seria ma inny cel."};
    }
    const parts=raw.split(":"),action=parts.length>1?parts[0]:"accept",id=parts.length>1?parts[1]:raw;
    const def=(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined);
    if(!def)return{ok:false,reason:"Nieznana klauzula kontraktu."};
    const c=state.activeContract;
    const rewardCoins=c?Math.round(c.rewardCoins*def.rewardPct/100):null;
    const penaltyCoins=c?Math.round(c.rewardCoins*def.penaltyPct/100):null;
    const forecast=clauseForecast(state,def);
    const conflict=cc.active.find(e=>(own(CONTRACT_CLAUSES,e.id)?CONTRACT_CLAUSES[e.id]:undefined).type===def.type&&e.id!==id);
    const riskyCombo=cc.active.some(e=>(e.id==="heat_band"&&id==="cool_head")||(e.id==="cool_head"&&id==="heat_band")||
      (e.id==="center_rival"&&id==="slot_diversity")||(e.id==="edge_duty"&&id==="center_rival"));
    const base={ok:true,clauseId:raw,id,def,action,condition:def.condition,decision:def.decision,
      rewardPct:def.rewardPct,penaltyPct:def.penaltyPct,rewardCoins,penaltyCoins,forecast,
      reward:`+${def.rewardPct}% nagrody kontraktu${rewardCoins!=null?` (+${rewardCoins} monet)`:""} i +1 Precedens${def.rewardPct>=13?", +1 część przy jednej klauzuli":""} po spełnieniu. Kombinacja klauzul dzieli premię (kara pełna).`,
      penalty:`Złamana miękka klauzula: -${def.penaltyPct}% nagrody${penaltyCoins!=null?` (-${penaltyCoins} monet)`:""} przy sukcesie kontraktu, +3% ciepła; build i postęp warstwy zostają.`,
      duration:c?`Do końca aktywnego kontraktu (zostało ${c.ballsLeft} kulek).`:"Od następnego kontraktu do jego końca (7–9 kulek).",
      conflict:conflict?(own(CONTRACT_CLAUSES,conflict.id)?CONTRACT_CLAUSES[conflict.id]:undefined).name:null,riskyCombo,
      expectedPct:Math.round((forecast*def.rewardPct-(100-forecast)*def.penaltyPct)/10)/10};
    if(action==="refuse"){if(!cc.offered.includes(id))return{ok:false,reason:"Ta klauzula nie jest w bieżącej ofercie: odmowa nie losuje nowej oferty."};
      return {...base,detail:`Odrzuć ofertę „${def.name}” bez kary. Warunek był: ${def.condition} Prognoza spełnienia ${forecast}%. Odmowa zostawia bazowy kontrakt i nie losuje nowej oferty (reroll tylko akcją Negocjatorów).`};}
    if(action==="remove"){
      const entry=cc.active.find(e=>e.id===id);
      if(!entry)return{ok:false,reason:"Ta klauzula nie jest aktywna."};
      const cost=entry.ballsSeen>0?2:1;
      return {...base,cost,detail:cost?`Usuń aktywną klauzulę „${def.name}” w trakcie serii za ${cost} Łańcucha Rezonansu (interwencja). Bez kary klauzulowej, ale premia przepada.`
        :`Usuń klauzulę „${def.name}” przed pierwszą kulką serii za 1 Łańcucha. Premia przepada, kary nie ma; cykl accept/remove nie jest darmowy.`};
    }
    if(action!=="accept")return{ok:false,reason:"Nieznana akcja klauzuli. Użyj id, refuse:id, remove:id albo refuse-all."};
    if(cc.active.some(e=>e.id===id))return{ok:false,reason:`Klauzula „${def.name}” jest już aktywna.`};
    if(conflict)return{ok:false,reason:`Konflikt algebry: typ ${def.type} jest już zajęty przez „${(own(CONTRACT_CLAUSES,conflict.id)?CONTRACT_CLAUSES[conflict.id]:undefined).name}”. Klauzule tego samego typu nie stackują się; najpierw usuń tamtą.`};
    if(cc.active.length>=3)return{ok:false,reason:"Maks. 3 aktywne klauzule. Usuń jedną albo odmów negocjacji; przyjmowanie wszystkiego nie jest optimum."};
    if(c&&cc.refusedForContract===c.id)return{ok:false,reason:"Odmówiłeś negocjacji dla tego kontraktu. Klauzule wrócą przy następnym; odmowa ma konsekwencję wyboru, nie karę."};
    ensureClauseOffers(state);
    if(!cc.offered.includes(id))return{ok:false,reason:"Ta klauzula nie jest w bieżącej ofercie negocjacji."};
    return {...base,detail:`${def.name}: ${def.condition} Nagroda ${base.reward} Kara ${base.penalty} Czas: ${base.duration} Zmienia decyzję: ${def.decision}. Prognoza spełnienia ${forecast}% z jawnego stanu stołu${riskyCombo?"; kombinacja ryzykowna z aktywną klauzulą":""}.`};
  }
  function applyContractClause(state,clauseId){
    const preview=previewContractClause(state,clauseId);
    if(!preview.ok)return preview;
    const cc=ensureLayers(state).contractClauses;
    cc.unlockedEver=true;cc.decisions++;
    if(preview.action==="refuse-all"){
      cc.refused++;cc.offered=[];cc.offerSeed++;cc.offerClosed=true;
      const faN=ensureLayers(state).factions;
      if(state.activeContract&&faN.enabled&&faN.faction==="neutral"&&factionsUnlocked(state)){
        faN.neutralRefusals++;
        if(faN.neutralRefusals%3===0)cc.precedent=clamp(cc.precedent+1,0,99);
      }
      cc.refusedForContract=state.activeContract?state.activeContract.id:"next";
      let recovered=false;
      if(cc.awaitingRecovery){cc.recoveries++;cc.awaitingRecovery=false;recovered=true;}
      cc.lastOutcome=`Odmowa negocjacji klauzul: kontrakt bazowy, bez kary i bez premii.${recovered?" Powrót po złamaniu zaliczony: świadoma odmowa też jest powrotem.":""}`;
      emitEvent(state,"clause.refused","player",cc.lastOutcome);
      return {ok:true,action:"refuse-all",recovered,detail:cc.lastOutcome};
    }
    const def=preview.def,id=preview.id;
    if(preview.action==="refuse"){
      cc.refused++;cc.offered=cc.offered.filter(x=>x!==id);cc.offerSeed++;cc.offerClosed=true;
      cc.lastOutcome=`Odrzucono klauzulę „${def.name}” bez kary. Prognoza była ${preview.forecast}%; oferta nie losuje się od nowa, kontrakt bazowy zostaje.`;
      emitEvent(state,"clause.refused","player",cc.lastOutcome);
      return {ok:true,action:"refuse",id,detail:cc.lastOutcome};
    }
    if(preview.action==="remove"){
      if(preview.cost>0){
        const layers=ensureLayers(state);
        if(!layers.chain.enabled||layers.chain.value<preview.cost){
          cc.decisions--;return{ok:false,reason:`Usunięcie w trakcie serii kosztuje ${preview.cost} Łańcucha Rezonansu. Zbuduj łańcuch albo dokończ kontrakt z klauzulą.`};}
        layers.chain.value-=preview.cost;layers.chain.spent+=preview.cost;cc.interventions++;
      }
      cc.active=cc.active.filter(e=>e.id!==id);
      cc.lastOutcome=`Usunięto klauzulę „${def.name}”${preview.cost?` za ${preview.cost} Łańcucha`:" przed serią"}. Premia przepada, kary nie ma, build zostaje.`;
      emitEvent(state,"clause.removed","player",cc.lastOutcome);
      return {ok:true,action:"remove",id,cost:preview.cost,detail:cc.lastOutcome};
    }
    cc.active.push({id,progress:0,broken:false,repaired:false,ballsSeen:0,slots:[],modules:[]});
    cc.accepted++;cc.offered=cc.offered.filter(x=>x!==id);cc.offerClosed=true;
    if(state.activeContract)cc.boundContractId=state.activeContract.id;
    cc.lastOutcome=`Przyjęto klauzulę „${def.name}” (${cc.active.length}/3). ${def.condition} Nagroda +${def.rewardPct}%, kara -${def.penaltyPct}% i +3% ciepła, prognoza ${preview.forecast}%.`;
    emitEvent(state,"clause.accepted","player",cc.lastOutcome);
    return {ok:true,action:"accept",id,active:cc.active.length,forecast:preview.forecast,detail:cc.lastOutcome};
  }
  function bindClausesToContract(state,contract){
    const cc=ensureLayers(state).contractClauses;
    if(!cc.enabled||!contractClausesUnlocked(state))return null;
    cc.unlockedEver=true;cc.boundContractId=contract.id;
    if(cc.refusedForContract==="next")cc.refusedForContract=contract.id;
    else ensureClauseOffers(state,true);
    for(const e of cc.active){e.progress=0;e.broken=false;e.repaired=false;e.ballsSeen=0;e.slots=[];e.modules=[];}
    ensureClauseOffers(state);
    return {active:cc.active.length,offered:cc.offered.slice()};
  }
  function updateContractClauses(state,outcome,context){
    const cc=ensureLayers(state).contractClauses,c=state.activeContract;
    if(!cc.enabled||!contractClausesUnlocked(state)||!c||!cc.active.length)return null;
    if(outcome.automated||outcome.countsForContract===false||outcome.contractId!==c.id)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    const events=[];let changed=false;
    for(const e of cc.active){
      const def=(own(CONTRACT_CLAUSES,e.id)?CONTRACT_CLAUSES[e.id]:undefined);if(!outcome.reserved)e.ballsSeen++;changed=true;
      const wasBroken=e.broken,wasProgress=e.progress;
      if(!e.slots.includes(slot))e.slots.push(slot);
      for(const ev of outcome.events||[])if((own(MODULES,ev)?MODULES[ev]:undefined)&&!e.modules.includes(ev))e.modules.push(ev);
      const breakClause=reason=>{if(!e.broken){e.broken=true;cc.failures++;cc.brokenTotal++;cc.awaitingRecovery=true;
        cc.lastOutcome=`Złamano klauzulę „${def.name}”: ${reason} Kontrakt trwa dalej, build zostaje; kara rozliczy się na końcu, powrót w tej albo następnej serii.`;
        emitEvent(state,"clause.broken","contract",cc.lastOutcome);events.push({id:e.id,broken:true,reason});}};
      if(e.id==="no_heavy"&&outcome.material==="heavy")breakClause("ciężka kulka w serii.");
      if(e.id==="no_copper"&&outcome.material==="copper")breakClause("miedziana kulka w serii.");
      if(e.id==="center_rival"&&slot===3)breakClause("kulka w slocie środkowym rywala.");
      if(e.id==="cool_head"&&heat>70)breakClause(`ciepło ${Math.round(heat)}% powyżej 70%.`);
      if(e.id==="chain_keep"&&context&&context.chainResult&&context.chainResult.result==="break")breakClause("Łańcuch Rezonansu złamany w serii.");
      if(e.id==="swift_series"&&e.ballsSeen>5)breakClause("szósta kulka kontraktu, limit serii przekroczony.");
      if(!e.broken){
        if(e.id==="heat_band"&&heat>=40&&heat<=70)e.progress++;
        else if(e.id==="route_flow"&&(outcome.topologyEdges||[]).length>=2)e.progress++;
        else if(e.id==="module_organs")e.progress=e.modules.length;
        else if(e.id==="slot_diversity")e.progress=e.slots.length;
        else if(e.id==="edge_duty"&&(slot===0||slot===6))e.progress++;
        else if(e.id==="light_series"&&outcome.material==="light")e.progress++;
        else if(e.id==="field_borders")e.progress+=(outcome.fieldCrossings||0);
        else if(e.id==="chain_keep")e.progress=Math.max(e.progress,ensureLayers(state).chain.value);
        else if(e.id==="swift_series")e.progress=e.ballsSeen;
        else if(["no_heavy","no_copper","cool_head","center_rival"].includes(e.id))e.progress=e.ballsSeen;
      }else if(!e.repaired){
        // Powrót w tej samej serii: po złamaniu gracz może naprawić relację
        // z umową, spełniając warunek naprawczy następnymi kulkami. Kara
        // klauzuli zostaje jawna, ale powrót zalicza się od razu.
        const repairHit=(e.id==="center_rival"&&(slot===0||slot===6))||
          (e.id==="cool_head"&&heat<=40)||(e.id==="no_heavy"&&outcome.material==="light")||
          (e.id==="no_copper"&&outcome.material==="light")||
          (e.id==="chain_keep"&&ensureLayers(state).chain.value>=2)||
          (e.id==="swift_series"&&(outcome.slotIndex===3));
        if(repairHit){e.repaired=true;cc.recoveries++;cc.awaitingRecovery=false;
          cc.lastOutcome=`Powrót po złamaniu klauzuli „${def.name}” w tej samej serii. Kara rozliczy się na końcu, ale umowa nie kasuje buildu ani postępu.`;
          emitEvent(state,"clause.recovered","player",cc.lastOutcome);events.push({id:e.id,recovered:true});}
      }
      if(!wasBroken&&!e.broken&&wasProgress<def.target&&e.progress>=def.target&&
          !["swift_series"].includes(e.id)){
        cc.lastOutcome=`Klauzula „${def.name}” spełniona w serii (${e.progress}/${def.target}). Premia rozliczy się z kontraktem.`;
        emitEvent(state,"clause.fulfilled","player",cc.lastOutcome);events.push({id:e.id,fulfilled:true});
      }
    }
    return changed?{active:cc.active.map(e=>clauseEntryView(state,e)),events,detail:cc.lastOutcome}:null;
  }
  function settleContractClauses(state,contract,success,abandoned){
    const cc=ensureLayers(state).contractClauses;
    if(!cc.enabled||!cc.active.length){cc.boundContractId=null;return null;}
    if(abandoned){
      cc.lastOutcome="Kontrakt porzucony: klauzule wygasły bez premii i bez kary klauzulowej. Stawka kontraktu przepada jak zwykle.";
      cc.active=[];cc.boundContractId=null;cc.offerSeed++;ensureClauseOffers(state,true);
      return {bonusCoins:0,bonusParts:0,penaltyCoins:0,fulfilled:0,broken:0,detail:cc.lastOutcome};
    }
    let bonusCoins=0,bonusParts=0,penaltyCoins=0,fulfilled=0,broken=0,precedentGain=0;
    // Algebra kombinacji: premia dzieli się między aktywne klauzule,
    // kara nie. Przyjmowanie wszystkiego nie jest optimum.
    const comboDivisor=1+0.45*Math.max(0,cc.active.length-1);
    const names=[];
    for(const e of cc.active){
      const def=(own(CONTRACT_CLAUSES,e.id)?CONTRACT_CLAUSES[e.id]:undefined);
      const isFulfilled=!e.broken&&(e.id==="swift_series"
        ? success&&e.ballsSeen>0&&e.ballsSeen<=5
        : e.progress>=def.target);
      if(isFulfilled){fulfilled++;cc.fulfilled++;
        if(success){bonusCoins+=Math.round(contract.rewardCoins*def.rewardPct/100/comboDivisor);
          if(def.rewardPct>=13&&cc.active.length===1)bonusParts++;}
        names.push(`${def.name} ✓`);
        emitEvent(state,"clause.fulfilled","contract",
          `Klauzula „${def.name}” spełniona: ${success?`+${Math.round(contract.rewardCoins*def.rewardPct/100/comboDivisor)} monet premii (kombinacja dzieli premię)`:"kontrakt oblany, ale reguła dotrzymana"} i +1 Precedens.`);
      }else if(e.broken){broken++;names.push(`${def.name} ✗`);
        if(success)penaltyCoins+=Math.round(contract.rewardCoins*def.penaltyPct/100);
        state.heat=clamp(state.heat+3,0,100);
      }else{names.push(`${def.name} –`);}
    }
    precedentGain=success?Math.min(2,fulfilled):0;
    if(precedentGain)cc.precedent=clamp(cc.precedent+precedentGain,0,99);
    let recovered=false;
    if(fulfilled>0&&cc.awaitingRecovery&&broken===0){cc.recoveries++;cc.awaitingRecovery=false;recovered=true;
      emitEvent(state,"clause.recovered","player","Powrót po złamaniu klauzuli: następna umowa dotrzymana bez złamania.");}
    cc.lastOutcome=`Klauzule kontraktu: ${names.join(", ")}. Premia +${bonusCoins} monet${bonusParts?` i +${bonusParts} części`:""}, kara -${penaltyCoins} monet, Precedens +${precedentGain} (razem ${cc.precedent}).${recovered?" Powrót po porażce zaliczony.":""}${broken?" Złamanie nie kasuje buildu; następna odmowa albo dotrzymana klauzula to powrót.":""}`;
    cc.active=[];cc.boundContractId=null;cc.offerSeed++;
    if(cc.refusedForContract===contract.id)cc.refusedForContract=null;
    ensureClauseOffers(state,true);
    return {bonusCoins,bonusParts,penaltyCoins,fulfilled,broken,precedentGain,recovered,detail:cc.lastOutcome};
  }

  // P8: frakcje lite + reaktory statystyczne. Kontrakt staje się terytorium:
  // frakcja ma popyt, tabu i własną akcję; zmiana zobowiązania kosztuje
  // Precedensy i biomasę (ujście walut capowanych w endgame). Reaktor to
  // paczka cykli z prognozą średnia/mediana/rozrzut, rozwiązywana aktywną
  // serią ręcznych kulek; automatyka i offline nie farmią ani frakcji, ani reaktora.
  function factionsUnlocked(state){
    const layers=ensureLayers(state);
    return layers.factions.unlockedEver||layers.contractClauses.precedent>=6||
      layers.contractClauses.fulfilled>=6||(state.prestiges||0)>=5||(state.sparks||0)>=600||
      layers.scale.cyclesDone>=100;
  }
  function factionStanding(state,id){return ensureLayers(state).factions.standing[id]||0;}
  function factionJoinCost(state,target){
    const fa=ensureLayers(state).factions;
    if(target===fa.faction)return{precedent:0,biomass:0};
    let precedent,biomass;
    if(target==="neutral"){precedent=2;biomass=1;}
    else if(fa.faction==="neutral"&&fa.switches===0){precedent=2;biomass=1;}
    else{precedent=Math.min(20,5+fa.switches*3);biomass=Math.min(12,3+fa.switches*2);}
    if(fa.commitmentBalls>0&&fa.faction!=="neutral")precedent=Math.min(30,precedent*2); // zdrada w trakcie zobowiązania, cap anty-ściana
    return{precedent,biomass};
  }
  function factionsConfig(state){
    const fa=ensureLayers(state).factions;
    if(fa.enabled&&factionsUnlocked(state))fa.unlockedEver=true;
    return{enabled:fa.enabled,unlocked:factionsUnlocked(state),faction:fa.faction,
      def:(own(FACTIONS,fa.faction)?FACTIONS[fa.faction]:undefined),standing:{...fa.standing},reactor:fa.reactor?{...fa.reactor}:null,
      decisions:fa.decisions,interventions:fa.interventions,failures:fa.failures,recoveries:fa.recoveries,
      switches:fa.switches,commitmentBalls:fa.commitmentBalls,packsDone:fa.packsDone,cyclesDone:fa.cyclesDone,
      sparksFromReactor:fa.sparksFromReactor,precedentSpent:fa.precedentSpent,biomassSpent:fa.biomassSpent,
      awaitingRecovery:fa.awaitingRecovery,gateBypass:fa.gateBypass,lastOutcome:fa.lastOutcome,
      catalog:FACTION_IDS.map(id=>({...FACTIONS[id],standing:fa.standing[id]||0,
        cost:factionJoinCost(state,id),active:fa.faction===id}))};
  }
  function previewFaction(state,factionId){
    const fa=ensureLayers(state).factions;
    if(!fa.enabled)return{ok:false,reason:"Warstwa frakcji jest wyłączona w prototypie."};
    if(!factionsUnlocked(state))return{ok:false,reason:"Frakcje otworzą się przy 6 Precedensach, po 6 spełnionych klauzulach, po 5 prestiżach, przy 600 Iskrach albo 100 cyklach skali."};
    const raw=String(factionId||"");
    if(raw==="action"){
      const def=(own(FACTIONS,fa.faction)?FACTIONS[fa.faction]:undefined);
      if(fa.faction==="neutral")return{ok:false,reason:"Wolny Stół nie ma akcji frakcyjnej; jego siła to brak tabu i węższy rozrzut reaktora."};
      const layers0=ensureLayers(state);
      if(fa.faction==="weavers"&&!layers0.topology.membrane&&!(layers0.topology.edges.length&&!layers0.topology.route))
        return{ok:false,reason:"Przeplot nie ma efektu bez membrany ani wolnej trasy: Wpływ nie zostanie wydany."};
      if(fa.faction==="archivists"&&fa.gateBypass)
        return{ok:false,reason:"Obejście bramki jest już gotowe i nie stackuje się: Wpływ nie zostanie wydany."};
      if(fa.faction==="guardians"&&layers0.liveTable.satiety>=100&&layers0.liveTable.burn<=0)
        return{ok:false,reason:"Żywy stół jest syty i bez oparzenia: akcja Strażników nie ma efektu."};
      const standingCost=3,precedentCost=fa.faction==="negotiators"?2:0;
      return{ok:true,action:"action",faction:fa.faction,def,standingCost,precedentCost,
        canAfford:factionStanding(state,fa.faction)>=standingCost&&
          ensureLayers(state).contractClauses.precedent>=precedentCost,
        detail:`${def.action} Masz ${factionStanding(state,fa.faction)} Wpływu ${def.name}.`};
    }
    const def=(own(FACTIONS,raw)?FACTIONS[raw]:undefined);
    if(!def)return{ok:false,reason:"Nieznana frakcja."};
    if(raw===fa.faction)return{ok:false,reason:`Już należysz do: ${def.name}.`};
    const cost=factionJoinCost(state,raw),layers=ensureLayers(state);
    const canAfford=layers.contractClauses.precedent>=cost.precedent&&layers.evolution.biomass>=cost.biomass;
    return{ok:true,action:raw==="neutral"?"neutral":"join",faction:raw,def,cost,canAfford,
      commitment:raw==="neutral"?0:35,
      standingBefore:fa.faction==="neutral"?0:factionStanding(state,fa.faction),
      detail:`${def.name}: popyt — ${def.demand} Tabu — ${def.taboo} Akcja — ${def.action} `+
        `Koszt zmiany: ${cost.precedent} Precedensów i ${cost.biomass} biomasy`+
        `${fa.commitmentBalls>0&&fa.faction!=="neutral"?` (zobowiązanie jeszcze ${fa.commitmentBalls} kulek: koszt Precedensów podwójny)`:""}`+
        `${fa.faction!=="neutral"?`; Wpływ ${(own(FACTIONS,fa.faction)?FACTIONS[fa.faction]:undefined).name} spadnie o połowę`:""}. `+
        `Masz ${layers.contractClauses.precedent} Precedensów i ${layers.evolution.biomass} biomasy.`};
  }
  function applyFaction(state,factionId){
    const preview=previewFaction(state,factionId);
    if(!preview.ok)return preview;
    const layers=ensureLayers(state),fa=layers.factions;
    if(preview.action==="action"){
      if(!preview.canAfford)return{ok:false,reason:`Akcja frakcji kosztuje ${preview.standingCost} Wpływu${preview.precedentCost?` i ${preview.precedentCost} Precedensy`:""}. Zdobywaj Wpływ popytem frakcji.`};
      fa.standing[fa.faction]-=preview.standingCost;
      if(preview.precedentCost){layers.contractClauses.precedent-=preview.precedentCost;fa.precedentSpent+=preview.precedentCost;}
      fa.decisions++;fa.interventions++;fa.unlockedEver=true;
      let effect="";
      if(fa.faction==="weavers"){
        if(layers.topology.membrane){layers.topology.membraneDir*=-1;effect=`Membrana ${layers.topology.membrane} odwrócona Przeplotem.`;}
        else if(layers.topology.edges.length&&!layers.topology.route){
          const r=startTopologyRoute(state,"zigzag");effect=r.ok?"Kontrakt trasy zygzaka rozpoczęty bez Spoiwa.":"Trasa niedostępna, Przeplot czeka w archiwum decyzji.";}
        else effect="Brak membrany i trasy: Przeplot zapisany jako decyzja bez efektu fizycznego.";
      }else if(fa.faction==="guardians"){
        layers.liveTable.satiety=clamp(layers.liveTable.satiety+15,0,100);
        layers.liveTable.burn=clamp(layers.liveTable.burn-15,0,100);
        effect=`Żywy stół ukojony: sytość ${Math.round(layers.liveTable.satiety)}%, oparzenie ${Math.round(layers.liveTable.burn)}%.`;
      }else if(fa.faction==="negotiators"){
        layers.contractClauses.offered=[];layers.contractClauses.offerSeed++;
        ensureClauseOffers(state,true);
        effect=`Renegocjacja: nowa oferta klauzul (${layers.contractClauses.offered.map(id=>(own(CONTRACT_CLAUSES,id)?CONTRACT_CLAUSES[id]:undefined).name).join(", ")||"brak"}).`;
      }else if(fa.faction==="archivists"){
        fa.gateBypass=true;effect="Obejście bramki gotowe: następny fragment reaktora ignoruje bramkę.";
      }
      fa.lastOutcome=`Akcja frakcji ${preview.def.name}: ${effect} Wpływ teraz ${fa.standing[fa.faction]}.`;
      emitEvent(state,"faction.action","player",fa.lastOutcome);
      return{ok:true,action:"action",faction:fa.faction,effect,detail:fa.lastOutcome};
    }
    if(!preview.canAfford)return{ok:false,reason:`Zmiana zobowiązania kosztuje ${preview.cost.precedent} Precedensów i ${preview.cost.biomass} biomasy. Masz ${layers.contractClauses.precedent} i ${layers.evolution.biomass}. Precedensy dają spełnione klauzule, biomasę generacje ewolucji.`};
    layers.contractClauses.precedent-=preview.cost.precedent;
    layers.evolution.biomass-=preview.cost.biomass;
    fa.precedentSpent+=preview.cost.precedent;fa.biomassSpent+=preview.cost.biomass;
    const from=fa.faction;
    if(from!=="neutral")fa.standing[from]=Math.floor(fa.standing[from]/2);
    fa.faction=preview.faction;fa.switches++;fa.decisions++;fa.unlockedEver=true;
    fa.commitmentBalls=preview.commitment;
    if(fa.awaitingRecovery&&preview.faction==="neutral"){fa.recoveries++;fa.awaitingRecovery=false;}
    fa.lastOutcome=preview.faction==="neutral"
      ?`Wróciłeś do Wolnego Stołu za ${preview.cost.precedent} Precedensy i ${preview.cost.biomass} biomasy. Brak tabu, reaktor spokojniejszy; Wpływ ${(own(FACTIONS,from)?FACTIONS[from]:undefined).name} spadł o połowę.`
      :`Zobowiązanie: ${preview.def.name} na 35 ręcznych kulek za ${preview.cost.precedent} Precedensów i ${preview.cost.biomass} biomasy. Popyt: ${preview.def.demand} Tabu: ${preview.def.taboo}`;
    emitEvent(state,preview.faction==="neutral"?"faction.neutral":"faction.joined","player",fa.lastOutcome);
    return{ok:true,action:preview.action,faction:fa.faction,from,cost:preview.cost,detail:fa.lastOutcome};
  }
  function factionStandingDelta(state,id,delta,cause){
    const fa=ensureLayers(state).factions;
    if(!fa.enabled||id==="neutral"||!delta)return null;
    const before=fa.standing[id]||0;
    fa.standing[id]=clamp(before+delta,-10,30);
    let recovered=false,failed=false;
    if(delta>0&&fa.awaitingRecovery&&fa.faction===id){
      fa.recoveries++;fa.awaitingRecovery=false;recovered=true;
      emitEvent(state,"faction.recovered","player",`Powrót po konflikcie frakcji ${(own(FACTIONS,id)?FACTIONS[id]:undefined).name}: ${cause} Wpływ ${fa.standing[id]}. Build bez strat.`);
    }
    if(delta<0&&fa.standing[id]<0&&fa.faction===id&&!fa.awaitingRecovery){
      fa.failures++;fa.awaitingRecovery=true;failed=true;
      fa.lastOutcome=`Konflikt z frakcją ${(own(FACTIONS,id)?FACTIONS[id]:undefined).name}: ${cause} Wpływ ${fa.standing[id]} (dług). Build zostaje; powrót popytem frakcji albo neutralnością.`;
      emitEvent(state,"faction.conflict","faction",fa.lastOutcome);
    }
    return{standing:fa.standing[id],recovered,failed};
  }
  function reactorCost(size){
    return size>=1000?{precedent:20,biomass:10,sparks:3000}:size>=100?{precedent:5,biomass:3,sparks:300}:{precedent:1,biomass:1,sparks:0};
  }
  function reactorGate(state){
    if(state.activeContract&&state.activeContract.boss)
      return{id:"boss",reason:"Bramka reaktora: aktywny boss. Fragment stoi, żeby boss nie zniknął w statystyce."};
    if((state.mutationOffers||[]).length)
      return{id:"mutation",reason:"Bramka reaktora: wybór mutacji 1 z 3 czeka. Reaktor nie wybiera za gracza."};
    if(ensureLayers(state).recursion.pending)
      return{id:"recursion",reason:"Bramka reaktora: decyzja głębi czeka. Wypłać albo nurkuj ręcznie."};
    return null;
  }
  function parseReactorOptions(options){
    if(typeof options==="string"){const[a,b]=options.split(":");return{size:int(a,100),risk:b||"balanced"};}
    const o=options||{};return{size:int(o.size,100),risk:o.risk||"balanced"};
  }
  function previewStatisticalReactor(state,options){
    const fa=ensureLayers(state).factions,{size,risk}=parseReactorOptions(options);
    if(!fa.enabled)return{ok:false,reason:"Warstwa frakcji/reaktorów jest wyłączona w prototypie."};
    if(!factionsUnlocked(state))return{ok:false,reason:"Reaktory otworzą się razem z frakcjami: 6 Precedensów, 6 spełnionych klauzul, 5 prestiży, 600 Iskier albo 100 cykli skali."};
    if(!REACTOR_SIZES.includes(size))return{ok:false,reason:"Reaktor to paczka 10, 100 albo 1000 cykli."};
    const riskDef=(own(REACTOR_RISKS,risk)?REACTOR_RISKS[risk]:undefined);
    if(!riskDef)return{ok:false,reason:"Ryzyko reaktora: safe, balanced albo wild."};
    const model=scaleModel(state);
    const neutralFactor=fa.faction==="neutral"?0.8:1;
    const variance=riskDef.variance*neutralFactor;
    const meanPerCycle=model.mean*riskDef.meanFactor;
    const spreadPerCycle=Math.max(0.5,meanPerCycle*variance);
    const chunks=size>=1000?10:size>=100?5:1,need=size>=1000?14:size>=100?10:7;
    const cost=reactorCost(size),layers=ensureLayers(state);
    const forecast={size,risk,mean:Math.round(meanPerCycle*size),
      median:Math.round((meanPerCycle-spreadPerCycle*0.12)*size),
      p10:Math.round(Math.max(0,meanPerCycle-spreadPerCycle*1.28)*size),
      p90:Math.round((meanPerCycle+spreadPerCycle*1.28)*size),
      spread:Math.round(spreadPerCycle*2.56*size),meanPerCycle,medianPerCycle:meanPerCycle-spreadPerCycle*0.12,
      p10PerCycle:Math.max(0,meanPerCycle-spreadPerCycle*1.28),p90PerCycle:meanPerCycle+spreadPerCycle*1.28,
      chunks,manualBalls:chunks*need,
      failureChance:Math.round(riskDef.failChance*(fa.faction==="neutral"?0.7:1)*100)};
    return{ok:true,size,risk,riskDef,cost,forecast,gate:reactorGate(state),
      canAfford:layers.contractClauses.precedent>=cost.precedent&&layers.evolution.biomass>=cost.biomass&&(state.sparks||0)>=(cost.sparks||0),
      running:!!fa.reactor,
      detail:`Reaktor ${size} cykli (${riskDef.name}): prognoza Iskier średnia ${forecast.mean}, mediana ${forecast.median}, `+
        `rozrzut p10 ${forecast.p10} – p90 ${forecast.p90}. Rozwiązuje ${forecast.manualBalls} ręcznych kulek aktywnej serii `+
        `(${chunks} fragmentów po ${need}); automatyka i offline nie farmią. Koszt ujścia: ${cost.precedent} Precedensów i ${cost.biomass} biomasy. `+
        `Szansa słabego fragmentu ok. ${forecast.failureChance}%; porażka nie kasuje buildu.`};
  }
  function applyStatisticalReactor(state,options){
    const preview=previewStatisticalReactor(state,options);
    if(!preview.ok)return preview;
    const layers=ensureLayers(state),fa=layers.factions;
    if(fa.reactor)return{ok:false,reason:`Reaktor już działa: zostało ${fa.reactor.remaining}/${fa.reactor.total} cykli.`};
    if(!preview.canAfford)return{ok:false,reason:`Reaktor ${preview.size} kosztuje ${preview.cost.precedent} Precedensów i ${preview.cost.biomass} biomasy. Masz ${layers.contractClauses.precedent} i ${layers.evolution.biomass}.`};
    layers.contractClauses.precedent-=preview.cost.precedent;
    layers.evolution.biomass-=preview.cost.biomass;
    state.sparks-=preview.cost.sparks||0;
    fa.precedentSpent+=preview.cost.precedent;fa.biomassSpent+=preview.cost.biomass;
    fa.reactor={size:preview.size,risk:preview.risk,remaining:preview.size,total:preview.size,
      progress:0,need:preview.forecast.manualBalls/preview.forecast.chunks,chunk:Math.ceil(preview.size/preview.forecast.chunks),perf:0,perfBalls:0,sparks:0,chunksDone:0};
    fa.decisions++;fa.unlockedEver=true;
    fa.lastOutcome=`Reaktor uruchomiony: ${preview.detail}`;
    emitEvent(state,"reactor.started","player",fa.lastOutcome);
    return{ok:true,size:preview.size,risk:preview.risk,cost:preview.cost,forecast:preview.forecast,detail:fa.lastOutcome};
  }
  function advanceStatisticalReactor(state,outcome){
    const layers=ensureLayers(state),fa=layers.factions,r=fa.reactor;
    if(!fa.enabled||!r||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    if(outcome.reserved){if(!r.inFlight)return null;r.inFlight--;}
    const gate=reactorGate(state);
    if(gate&&!fa.gateBypass)return{ok:false,gate,detail:gate.reason,remaining:r.remaining};
    if(gate&&fa.gateBypass){fa.gateBypass=false;
      emitEvent(state,"reactor.gate_bypassed","faction","Obejście bramki Archiwistów użyte: fragment reaktora rusza mimo bramki.");}
    const slot=clamp(int(outcome.slotIndex,3),0,6);
    r.perf+=BOARD.slotMultipliers[slot]+((outcome.topologyEdges||[]).length>=2?0.5:0)+
      ((outcome.heatAtSettle||0)>=35&&(outcome.heatAtSettle||0)<=80?0.25:0);
    if(!outcome.reserved){r.perfBalls++;r.progress++;}
    if(r.progress<r.need)return{ok:true,progress:r.progress,need:r.need,remaining:r.remaining};
    const chunk=Math.min(r.chunk,r.remaining),preview=previewStatisticalReactor(state,{size:r.size,risk:r.risk});
    const perfFactor=clamp(0.72+(r.perf/Math.max(1,r.perfBalls))*0.22,0.72,1.3);
    const seed=(state.rngStreams.factions=(state.rngStreams.factions*1664525+1013904223)>>>0)||127;
    const rng=mulberry32(seed),riskDef=(own(REACTOR_RISKS,r.risk)?REACTOR_RISKS[r.risk]:undefined);
    const variance=riskDef.variance*(fa.faction==="neutral"?0.8:1);
    const meanPerCycle=scaleModel(state).mean*riskDef.meanFactor*perfFactor;
    const sample=clamp(meanPerCycle+(rng()*2-1)*meanPerCycle*variance*1.4,0,60);
    const failChance=riskDef.failChance*(fa.faction==="neutral"?0.7:1);
    const failed=rng()<failChance;
    const sparks=Math.round(sample*chunk*(failed?0.35:1));
    const p10Chunk=preview.forecast.p10PerCycle*chunk*perfFactor;
    r.remaining-=chunk;r.sparks+=sparks;r.chunksDone++;r.progress=0;r.perf=0;r.perfBalls=0;
    fa.cyclesDone+=chunk;fa.sparksFromReactor+=sparks;state.sparks=(state.sparks||0)+sparks;
    const parts=failed?0:Math.floor(chunk/(r.risk==="safe"?50:r.risk==="balanced"?100:200));if(parts)state.parts+=parts;
    if(fa.faction!=="neutral")factionStandingDelta(state,fa.faction,failed?-2:1,
      failed?"słaby fragment reaktora.":"fragment reaktora rozwiązany aktywną serią.");
    let recovered=false;
    if(failed){fa.failures++;fa.awaitingRecovery=true;
      fa.lastOutcome=`Słaby fragment reaktora: ${chunk} cykli dało ${sparks} Iskier, poniżej prognozy p10 (${Math.round(p10Chunk)}). Build zostaje; następny fragment albo neutralność to powrót.`;
      emitEvent(state,"reactor.chunk_failed","reactor",fa.lastOutcome);
    }else{
      if(fa.awaitingRecovery){fa.recoveries++;fa.awaitingRecovery=false;recovered=true;}
      fa.lastOutcome=`Fragment reaktora: ${chunk} cykli rozwiązanych aktywną serią, +${sparks} Iskier${parts?` i +${parts} części`:""} (wydajność serii ×${perfFactor.toFixed(2)}). Zostało ${r.remaining}/${r.total}.${recovered?" Powrót po porażce zaliczony.":""}`;
      emitEvent(state,"reactor.chunk_done","reactor",fa.lastOutcome);
    }
    const done=r.remaining<=0,totalSparks=r.sparks;
    if(done){fa.packsDone++;fa.reactor=null;
      fa.lastOutcome+=` Reaktor ukończony: razem +${totalSparks} Iskier.`;
      emitEvent(state,"reactor.done","reactor",fa.lastOutcome);}
    return{ok:true,chunk,sparks,failed,recovered,done,remaining:r.remaining,detail:fa.lastOutcome};
  }
  function updateFactions(state,outcome,context){
    const layers=ensureLayers(state),fa=layers.factions;
    if(!fa.enabled||!factionsUnlocked(state)||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    fa.unlockedEver=true;fa.manualBalls++;
    if(fa.commitmentBalls>0)fa.commitmentBalls--;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    let delta=0,cause="";
    if(fa.faction==="weavers"){
      if((outcome.topologyEdges||[]).length>=2){delta=1;cause="trasa co najmniej 2 krawędzi.";}
      if(slot===3){delta=-2;cause="lądowanie w środku rywala.";}
    }else if(fa.faction==="guardians"){
      if(heat<45){delta=1;cause="chłodna kulka pod opieką Strażników.";}
      if(heat>85||outcome.overheated){delta=-2;cause="gorąca kulka powyżej 85% ciepła.";}
    }
    const standing=delta?factionStandingDelta(state,fa.faction,delta,cause):null;
    return{standing:fa.faction==="neutral"?null:fa.standing[fa.faction],delta,cause,
      commitmentBalls:fa.commitmentBalls,recovered:!!(standing&&standing.recovered),
      failed:!!(standing&&standing.failed),detail:fa.lastOutcome};
  }
  function factionContractSettled(state,contract,success,abandoned,clauseResult){
    const layers=ensureLayers(state),fa=layers.factions;
    if(!fa.enabled||!factionsUnlocked(state))return null;
    let detail=null;
    if(fa.faction==="negotiators"&&clauseResult){
      if(clauseResult.fulfilled>0)factionStandingDelta(state,"negotiators",2*clauseResult.fulfilled,"spełniona klauzula kontraktu.");
      if(clauseResult.broken>0)factionStandingDelta(state,"negotiators",-2*clauseResult.broken,"złamana klauzula kontraktu.");
      detail=`Negocjatorzy: Wpływ ${fa.standing.negotiators} po rozliczeniu klauzul.`;
    }
    if(fa.faction==="archivists"&&abandoned){
      factionStandingDelta(state,"archivists",-3,"porzucenie kontraktu.");
      detail=`Archiwiści: porzucenie kontraktu, Wpływ ${fa.standing.archivists}.`;
    }
    if(fa.faction==="guardians"&&success&&layers.liveTable.requestsDone>0){
      // Prośba stołu spełniona w tym biegu dokłada Wpływu przy sukcesie kontraktu.
      factionStandingDelta(state,"guardians",1,"kontrakt ukończony przy żywym stole.");
      detail=`Strażnicy: Wpływ ${fa.standing.guardians}.`;
    }
    return detail?{detail}:null;
  }


  // P9: fabryka stołów lite. Blueprint gracza (pole, topologia, moduły,
  // głęboki slot, cechy ewolucji, frakcja) jest wsadem produkcji; prognoza
  // z samplera tego blueprintu, partię testuje aktywna seria, a decyzję
  // wysyłka/złom/przeróbka podejmuje gracz. Automatyka i offline nie farmią:
  // offline daje tylko hipotezę jakości, nie ukończoną partię.
  function factoryUnlocked(state){
    const layers=ensureLayers(state);
    return layers.factory.unlockedEver||layers.factions.cyclesDone>=100||
      layers.factions.packsDone>=2||(state.prestiges||0)>=6||(state.sparks||0)>=900||
      (state.contractsDone||0)>=36;
  }
  function factoryBlueprintId(state){
    const bp=tableBlueprint(state,0),layers=ensureLayers(state);
    const traits=Object.entries(layers.evolution.traits||{}).sort().map(([k,v])=>k+v.level).join(".");
    const mods=bp.modules.map(m=>m.socketId+":"+m.type).sort().join(",");
    return ["bp1",bp.field?bp.field.law+"/"+bp.field.zone+"/"+bp.field.direction:"nofield",
      (bp.topology.edges||[]).join("+")||"notopo",bp.topology.membrane||"-",
      "deep"+bp.deepSlot,mods||"nomod",traits||"notrait",layers.factions.faction,
      state.galaxy||"nogalaxy",state.doctrine||"nodoctrine",state.activeMutation||"nomutation"].join("|").slice(0,160);
  }
  const _factoryForecastCache=new Map(),_factoryDistCache=new Map(); // wielopozycyjny: UI/persona pyta o 5 profili naraz
  function factoryForecast(state,profileId,size){
    const prof=(own(FACTORY_PROFILES,profileId)?FACTORY_PROFILES[profileId]:undefined)||FACTORY_PROFILES.balanced;
    const bpId=factoryBlueprintId(state),layers=ensureLayers(state);
    // Klucz bez ulotnych pol (cieplo co kulke, materialy): inaczej cache
    // nigdy nie trafia i preview symuluje 40 kulek na kazde wywolanie (P9 hang).
    const key=[bpId,prof.id,size,state.stage||1,Math.round((state.heat||0)*10),
      Math.round(layers.liveTable.satiety*10),layers.factions.faction,state.galaxy||"none",
      state.doctrine||"none",state.activeMutation||"none",Math.round((state.lastEmitterX||210)*10),
      Math.round((state.lastEmitterPower||0)*100),state.materials&&state.materials.copper>0?1:0].join("#");
    if(_factoryForecastCache.has(key))return _factoryForecastCache.get(key);
    const distMaterial=prof.material==="copper"&&!(state.materials&&state.materials.copper>0)?"standard":prof.material;
    const distKey=key.split("#").filter((_,i)=>i!==1&&i!==2).join("#")+"#"+distMaterial;
    let dist=_factoryDistCache.get(distKey);
    if(!dist){dist=sampleDistribution(state,{samples:24,seed:2718,aimX:state.lastEmitterX||210,material:distMaterial});
      if(_factoryDistCache.size>256)_factoryDistCache.clear();_factoryDistCache.set(distKey,dist);}
    const routeBonus=prof.id==="route"?(dist.routeRate-0.18)*22:dist.routeRate*8;
    const coolBonus=prof.id==="cool"?((state.heat||0)<45?7:(state.heat||0)>85?-12:-2)+
      (layers.liveTable.satiety>=60?4:layers.liveTable.satiety<=30?-4:0):0;
    const factionBonus=(prof.id==="route"&&layers.factions.faction==="weavers")?4:
      (prof.id==="cool"&&layers.factions.faction==="guardians")?4:0;
    const qualityMean=clamp(58+prof.quality+(dist.meanPayout-14)*0.55+routeBonus+coolBonus+factionBonus
      -dist.edgeRate*14-(state.heat||0)*0.045,5,97);
    const defectBase=clamp(prof.defect+dist.edgeRate*0.22+(state.heat||0)/900
      -(prof.id==="route"?dist.routeRate*0.22:dist.routeRate*0.05)
      -(prof.id==="cool"&&(state.heat||0)<45?0.05:0),0.02,0.68);
    // Prawdziwa wada: quality<55 LUB rng<defectBase*0.55. Preview pokazuje
    // szanse efektywna (jakosc ~N(qualityMean, spread*0.75)), nie sama baze,
    // inaczej balanced/fast obiecywaly 30% przy realnych 40-89%.
    const _z=(55-qualityMean)/Math.max(4,prof.spread*0.75);
    const _pQuality=1/(1+Math.exp(-1.702*_z)); // przyblizenie CDF normalnego
    const defectChance=clamp(1-(1-_pQuality)*(1-defectBase*0.55),0.01,0.92);
    const unitCoins=2.3+(state.stage||1)*0.9;
    const tables=Math.round(size*prof.volume);
    const shipCoins=Math.round(tables*unitCoins*(qualityMean/68)*(1-defectChance*0.55));
    const forecast={profile:prof.id,size,tables,blueprintId:bpId,
      meanPayout:dist.meanPayout,medianPayout:dist.median,centerRate:dist.centerRate,
      edgeRate:dist.edgeRate,routeRate:dist.routeRate,boundaryRate:dist.boundaryRate,
      qualityMean,qualityP10:clamp(qualityMean-prof.spread*1.28,0,100),
      qualityP90:clamp(qualityMean+prof.spread*1.28,0,100),
      defectChance,defectBase,shipCoins,shipParts:Math.max(1,Math.round(tables/14)),
      brandGain:qualityMean>=65?2:1,need:prof.need+(size>=200?7:size<=10?-2:0),
      cause:dist.edgeRate>0.34?"blueprint jest krawędziowy: wady będą z krawędzi stołu":
        dist.routeRate<0.12&&prof.id==="route"?"blueprint ma słabe trasy: linia tkacka nie ma czego certyfikować":
        (state.heat||0)>85?"stół jest gorący: wady termiczne":
        dist.centerRate>0.42?"blueprint jest środkowy: partia będzie monotonna, ale stabilna":
        "blueprint zrównoważony: wady głównie z tempa i kontroli jakości"};
    if(_factoryForecastCache.size>256)_factoryForecastCache.clear();
    _factoryForecastCache.set(key,forecast);
    return forecast;
  }
  function factoryBatchCost(profileId,size,state){
    const prof=(own(FACTORY_PROFILES,profileId)?FACTORY_PROFILES[profileId]:undefined)||FACTORY_PROFILES.balanced;
    const base=size>=200?{parts:16,precedent:5,biomass:5}:size>=50?{parts:7,precedent:2,biomass:2}:{parts:2,precedent:0,biomass:1};
    const stage=state?(state.stage||1):1;
    return{parts:Math.ceil(base.parts*prof.costMult),
      precedent:Math.ceil(base.precedent*prof.costMult),
      biomass:Math.ceil(base.biomass*prof.costMult),
      coins:Math.round(size*(0.8+stage*0.7)*prof.costMult),
      sparks:size>=200?40:size>=50?12:0};
  }
  function parseFactoryOptions(options){
    if(typeof options==="string"){const[a,b]=options.split(":");return{size:int(a,50),profile:b||null};}
    const o=options||{};return{size:int(o.size,50),profile:o.profile||null};
  }
  function factoryConfig(state){
    const fc=ensureLayers(state).factory;
    if(fc.enabled&&factoryUnlocked(state))fc.unlockedEver=true;
    const currentBlueprintId=factoryBlueprintId(state);
    return{enabled:fc.enabled,unlocked:factoryUnlocked(state),blueprintId:fc.blueprintId,
      currentBlueprintId,blueprintDrift:!!(fc.batch&&fc.batch.blueprintId&&fc.batch.blueprintId!==currentBlueprintId),
      lines:fc.lines.map(l=>({...l,def:(own(FACTORY_PROFILES,l.profile)?FACTORY_PROFILES[l.profile]:undefined)})),
      batch:fc.batch?{...fc.batch,slots:[...fc.batch.slots]}:null,brand:fc.brand,
      decisions:fc.decisions,interventions:fc.interventions,failures:fc.failures,recoveries:fc.recoveries,
      refused:fc.refused,batchesDone:fc.batchesDone,shipped:fc.shipped,scrapped:fc.scrapped,
      reworked:fc.reworked,tablesShipped:fc.tablesShipped,coinsFromFactory:fc.coinsFromFactory,
      brandSpent:fc.brandSpent||0,brandReworks:fc.brandReworks||0,brandReworkCost:5,
      awaitingRecovery:fc.awaitingRecovery,hypothesis:fc.hypothesis,lastOutcome:fc.lastOutcome,
      catalog:FACTORY_PROFILE_IDS.map(id=>({...FACTORY_PROFILES[id],
        active:fc.lines[0]&&fc.lines[0].profile===id}))};
  }
  function previewFactory(state,options){
    const layers=ensureLayers(state),fc=layers.factory;
    if(!fc.enabled)return{ok:false,reason:"Warstwa fabryki jest wyłączona w prototypie."};
    if(!factoryUnlocked(state))return{ok:false,reason:"Fabryka otworzy się po 100 cyklach reaktora, 2 paczkach reaktora, po 6 prestiżach, przy 900 Iskrach albo 36 kontraktach."};
    const parsed=parseFactoryOptions(options);
    const profileId=own(FACTORY_PROFILES,parsed.profile)?parsed.profile:(fc.lines[0]?fc.lines[0].profile:"balanced");
    const prof=(own(FACTORY_PROFILES,profileId)?FACTORY_PROFILES[profileId]:undefined);
    if(!FACTORY_BATCH_SIZES.includes(parsed.size))return{ok:false,reason:"Partia fabryki to 10, 50 albo 200 stołów."};
    const forecast=factoryForecast(state,profileId,parsed.size);
    const cost=factoryBatchCost(profileId,parsed.size,state);
    const canAfford=state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent&&
      layers.evolution.biomass>=cost.biomass&&state.coins>=cost.coins&&(state.sparks||0)>=cost.sparks;
    return{ok:true,profile:profileId,def:prof,size:parsed.size,cost,forecast,canAfford,
      running:!!fc.batch,blueprintId:forecast.blueprintId,
      detail:`Linia ${prof.name} (tempo ${prof.tempo}, materiał ${prof.material}, kontrola ${prof.qc}): `+
        `partia ${parsed.size} stołów z twojego blueprintu, prognoza jakości średnia ${Math.round(forecast.qualityMean)}, `+
        `mediana ok. ${Math.round(forecast.qualityMean)}, rozrzut p10 ${Math.round(forecast.qualityP10)} – p90 ${Math.round(forecast.qualityP90)}, `+
        `szansa wady ${Math.round(forecast.defectChance*100)}% (${forecast.cause}). `+
        `Test widmowy: ${forecast.need} ręcznych kulek aktywnej serii; automatyka i offline nie farmią partii. `+
        `Koszt: ${cost.parts} części, ${cost.precedent} Precedensów, ${cost.biomass} biomasy, ${cost.coins} monet i ${cost.sparks} Iskier (ujście skali). `+
        `Wysyłka dobrej partii: ok. ${forecast.shipCoins} monet, +${forecast.shipParts} części i +${forecast.brandGain} Marki. `+
        `Marka (masz ${fc.brand}): wadliwą partię przerobisz za 5 Marki (decyzja brand:rework) zamiast części i biomasy; `+
        `odmowa, złom i ręczna gra zostają realną strategią bez kary.`};
  }
  function applyFactoryChoice(state,choice){
    const layers=ensureLayers(state),fc=layers.factory;
    if(!fc.enabled)return{ok:false,reason:"Warstwa fabryki jest wyłączona w prototypie."};
    if(!factoryUnlocked(state))return{ok:false,reason:"Fabryka otworzy się po 100 cyklach reaktora, 2 paczkach reaktora, po 6 prestiżach, przy 900 Iskrach albo 36 kontraktach."};
    const raw=typeof choice==="string"?choice:
      choice&&choice.action?choice.action+(choice.profile?":"+choice.profile:"")+(choice.size?":"+choice.size:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(fc.batch)return{ok:false,reason:"Partia jest na taśmie: najpierw wysyłka, złom albo przeróbka po teście."};
      if((fc.manualBalls||0)-(fc.manualBallsAtRefuse==null?-999:fc.manualBallsAtRefuse)<35)
        return{ok:false,reason:"Odmowa fabryki już zapisana: kolejna decyzja po 35 ręcznych kulkach albo partii. Ręczna gra bez kary."};
      fc.manualBallsAtRefuse=fc.manualBalls||0;
      fc.decisions++;fc.refused++;fc.unlockedEver=true;
      fc.lastOutcome="Odmowa fabryki: ręczna gra bez partii, bez kary. Blueprint zostaje twój, taśma stoi.";
      emitEvent(state,"factory.refused","player",fc.lastOutcome);
      return{ok:true,action:"refuse",detail:fc.lastOutcome};
    }
    if(raw.startsWith("line:")){
      const prof=own(FACTORY_PROFILES,raw.slice(5))?(own(FACTORY_PROFILES,raw.slice(5))?FACTORY_PROFILES[raw.slice(5)]:undefined):null;
      if(!prof)return{ok:false,reason:"Nieznany profil linii fabryki."};
      if(fc.batch)return{ok:false,reason:"Nie zmienisz linii w trakcie partii: decyzja po teście to wysyłka, złom albo przeróbka."};
      if(fc.lines[0]&&fc.lines[0].profile===prof.id)return{ok:false,reason:`Linia ${prof.name} już jest ustawiona.`};
      fc.lines=[{id:"main",profile:prof.id,tempo:prof.tempo,material:prof.material,qc:prof.qc}];
      fc.blueprintId=factoryBlueprintId(state);fc.decisions++;fc.unlockedEver=true;
      fc.lastOutcome=`Linia fabryki: ${prof.name}. ${prof.desc} Blueprint: ${fc.blueprintId}.`;
      emitEvent(state,"factory.line_changed","player",fc.lastOutcome);
      return{ok:true,action:"line",profile:prof.id,detail:fc.lastOutcome};
    }
    if(raw.startsWith("batch:")){
      const parts=raw.split(":"),size=int(parts[1],50),profile=parts[2]||null;
      const preview=previewFactory(state,{size,profile});
      if(!preview.ok)return preview;
      if(fc.batch)return{ok:false,reason:"Partia już jest na taśmie: dokończ test i decyzję wysyłka/złom/przeróbka."};
      if(!preview.canAfford)return{ok:false,reason:`Partia ${size} kosztuje ${preview.cost.parts} części, ${preview.cost.precedent} Precedensów, ${preview.cost.biomass} biomasy, ${preview.cost.coins} monet i ${preview.cost.sparks} Iskier. Masz ${state.parts}, ${layers.contractClauses.precedent}, ${layers.evolution.biomass}, ${state.coins} i ${state.sparks||0}.`};
      state.parts-=preview.cost.parts;state.coins-=preview.cost.coins;state.sparks-=preview.cost.sparks;
      layers.contractClauses.precedent-=preview.cost.precedent;
      layers.evolution.biomass-=preview.cost.biomass;
      fc.partsSpent+=preview.cost.parts;fc.precedentSpent+=preview.cost.precedent;fc.biomassSpent+=preview.cost.biomass;
      const prof=(own(FACTORY_PROFILES,preview.profile)?FACTORY_PROFILES[preview.profile]:undefined);
      fc.lines=[{id:"main",profile:prof.id,tempo:prof.tempo,material:prof.material,qc:prof.qc}];
      fc.blueprintId=preview.blueprintId;
      fc.batch={size,profile:prof.id,blueprintId:preview.blueprintId,phase:"testing",
        progress:0,need:prof.need+(size>=200?7:size<=10?-2:0),perf:0,perfBalls:0,routeBalls:0,coolBalls:0,hotBalls:0,
        centerBalls:0,edgeBalls:0,slots:[],quality:null,defect:false,defectCause:null,
        reworked:false,cost:{...preview.cost},snapshot:{blueprintId:preview.blueprintId,
          forecast:{...preview.forecast}}};
      fc.decisions++;fc.unlockedEver=true;
      fc.lastOutcome=`Partia na taśmie: ${preview.detail}`;
      emitEvent(state,"factory.batch_started","player",fc.lastOutcome);
      return{ok:true,action:"batch",size,profile:prof.id,cost:preview.cost,forecast:preview.forecast,detail:fc.lastOutcome};
    }
    if(raw==="ship"||raw==="scrap"||raw==="rework"||raw==="brand:rework"){
      const b=fc.batch;
      if(!b||b.phase!=="decision")return{ok:false,reason:"Brak partii po teście widmowym: najpierw aktywna seria testowa."};
      const prof=(own(FACTORY_PROFILES,b.profile)?FACTORY_PROFILES[b.profile]:undefined),
        forecast=(b.snapshot&&b.snapshot.forecast)?b.snapshot.forecast:factoryForecast(state,b.profile,b.size);
      if(raw==="rework"||raw==="brand:rework"){
        if(b.reworked)return{ok:false,reason:"Partia była już przerabiana: teraz wysyłka albo złom."};
        // Debug29 sink Marki: decyzja brand:rework placi 5 Marki zamiast
        // czesci+biomasy. Marka rosla tylko z wysylki, prog snow >=2 byl
        // redundantny, a jedyny sink to disable 5=1 czesc. Odmowa/zlom/wysylka
        // wadliwej zostaja bez kary, wiec wydanie Marki jest wyborem, nie musem.
        const payBrand=raw==="brand:rework";
        const cost=payBrand?{brand:5}:{parts:Math.max(1,Math.ceil(b.cost.parts*0.4)),biomass:1};
        if(payBrand&&(fc.brand||0)<5)
          return{ok:false,reason:`Przeróbka za Markę kosztuje 5 Marki. Masz ${fc.brand||0}. Zostaje przeróbka za części i biomasę, złom albo wysyłka.`};
        if(!payBrand&&(state.parts<cost.parts||layers.evolution.biomass<cost.biomass))
          return{ok:false,reason:`Przeróbka kosztuje ${cost.parts} części i 1 biomasę. Masz ${state.parts} i ${layers.evolution.biomass}.`};
        if(payBrand){const paid=Math.min(5,Math.max(0,fc.brand||0));fc.brand=Math.max(0,(fc.brand||0)-paid);
          fc.brandSpent=(fc.brandSpent||0)+paid;fc.brandReworks=(fc.brandReworks||0)+1;}
        else{state.parts-=cost.parts;layers.evolution.biomass-=cost.biomass;
          fc.partsSpent+=cost.parts;fc.biomassSpent+=cost.biomass;}
        b.reworked=true;b.phase="testing";b.progress=0;b.need=3;b.perf=0;b.perfBalls=0;b.perfSamples=0;b.hotBalls=0;b.routeBalls=0;b.coolBalls=0;b.centerBalls=0;b.edgeBalls=0;b.slots=[];
        fc.decisions++;fc.interventions++;fc.reworked++;
        fc.lastOutcome=(payBrand?`Przeróbka partii za 5 Marki (zostało ${fc.brand}): reputacja płaci za warsztat, części i biomasa zostają. `
          :`Przeróbka partii za ${cost.parts} części i 1 biomasę: `)+`przyczyna wady (${b.defectCause||"jakość poniżej progu"}) idzie na warsztat, `+
          `potrzebne 3 ręczne kulki testu poprawki. Build bez strat.`;
        emitEvent(state,"factory.rework","player",fc.lastOutcome);
        return{ok:true,action:payBrand?"brand:rework":"rework",cost,brand:fc.brand,detail:fc.lastOutcome};
      }
      fc.decisions++;fc.batchesDone++;
      const quality=b.quality==null?forecast.qualityMean:b.quality;
      if(raw==="scrap"){
        const salvage=Math.max(1,Math.floor(b.cost.parts*0.45));
        state.parts+=salvage;fc.scrapped++;
        let recovered=false;
        if(fc.awaitingRecovery||b.defect){fc.recoveries++;fc.awaitingRecovery=false;recovered=true;}
        fc.lastOutcome=`Złom partii ${b.size} stołów (jakość ${Math.round(quality)}${b.defect?", wada: "+b.defectCause:""}): `+
          `odzysk +${salvage} części, Marka bez zmian, build bez strat.${recovered?" Powrót po awarii zaliczony.":""}`;
        emitEvent(state,"factory.scrapped","player",fc.lastOutcome);
        fc.batch=null;
        return{ok:true,action:"scrap",salvage,recovered,detail:fc.lastOutcome};
      }
      // ship
      const tables=Math.round(b.size*prof.volume*(b.defect?0.55:1));
      const coins=Math.round(forecast.shipCoins*(quality/Math.max(1,forecast.qualityMean))*(b.defect?0.45:1));
      const partsGain=b.defect?0:forecast.shipParts;
      const brandGain=b.defect?-1:forecast.brandGain;
      state.coins+=coins;state.runCoins+=coins;state.lifetimeCoins+=coins;trackCoinSource(state,"factory",coins);
      state.parts+=partsGain;fc.brand=clamp(fc.brand+brandGain,0,99);
      fc.shipped++;fc.tablesShipped+=tables;fc.coinsFromFactory+=coins;
      let standingDetail="";
      if(!b.defect&&(b.profile==="route"||b.profile==="cool")){
        const fid=b.profile==="route"?"weavers":"guardians";
        const gain=layers.factions.faction===fid?2:1;
        factionStandingDelta(state,fid,gain,b.profile==="route"?"certyfikowana partia trasowa.":"certyfikowana partia chłodna.");
        standingDetail=` ${(own(FACTIONS,fid)?FACTIONS[fid]:undefined).name}: +${gain} Wpływu za certyfikat linii.`;
      }
      if(b.defect){
        fc.failures++;fc.awaitingRecovery=true;
        if(b.profile==="route")factionStandingDelta(state,"weavers",-1,"wadliwa partia trasowa wysłana do klienta.");
        if(b.profile==="cool")factionStandingDelta(state,"guardians",-1,"wadliwa partia chłodna wysłana do klienta.");
        fc.lastOutcome=`Wysłano wadliwą partię ${tables} stołów (jakość ${Math.round(quality)}, wada: ${b.defectCause}): `+
          `+${coins} monet, Marka ${brandGain}. Reklamacja boli, build zostaje; powrót złomem/przeróbką następnej partii albo dobrą wysyłką.`;
        emitEvent(state,"factory.shipped_defect","factory",fc.lastOutcome);
      }else{
        let recovered=false;
        if(fc.awaitingRecovery){fc.recoveries++;fc.awaitingRecovery=false;recovered=true;}
        fc.lastOutcome=`Wysłano partię ${tables} stołów z twojego blueprintu (jakość ${Math.round(quality)}): `+
          `+${coins} monet, +${partsGain} części, Marka +${brandGain}.${standingDetail}${recovered?" Powrót po awarii zaliczony.":""}`;
        emitEvent(state,"factory.shipped","player",fc.lastOutcome);
      }
      const detail=fc.lastOutcome;fc.batch=null;
      return{ok:true,action:"ship",tables,coins,parts:partsGain,brandGain,defect:b.defect,detail};
    }
    return{ok:false,reason:"Wybór fabryki: line:<profil>, batch:<10|50|200>, ship, scrap, rework, brand:rework (5 Marki) albo refuse."};
  }
  function advanceFactory(state,outcome){
    const layers=ensureLayers(state),fc=layers.factory,b=fc.batch;
    if(!fc.enabled||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    fc.manualBalls++; // takze bez partii: odmowa odnawia sie po 35 kulkach
    if(!b||b.phase!=="testing")return null;
    if(outcome.reserved){if(!b.inFlight)return null;b.inFlight--;}
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    if(!b.slots.includes(slot))b.slots.push(slot);
    if((outcome.topologyEdges||[]).length>=2)b.routeBalls++;
    if(heat<45)b.coolBalls++;
    if(heat>85||outcome.overheated)b.hotBalls++;
    if(slot===3)b.centerBalls++;
    if(slot===0||slot===6)b.edgeBalls++;
    const prof=(own(FACTORY_PROFILES,b.profile)?FACTORY_PROFILES[b.profile]:undefined);
    let perf=BOARD.slotMultipliers[slot];
    if(b.profile==="route")perf+=((outcome.topologyEdges||[]).length>=2?1.2:-0.5)+(slot===3?-0.7:0);
    if(b.profile==="cool")perf+=(heat<45?1:heat>85?-1.4:0);
    if(outcome.material===prof.material)perf+=0.3;
    b.perf+=perf;b.perfSamples=(b.perfSamples||0)+1;if(!outcome.reserved){b.perfBalls++;b.progress++;}
    if((b.perfSamples||0)<b.need)return{ok:true,progress:b.progress,need:b.need,phase:"testing"};
    const forecast=factoryForecast(state,b.profile,b.size);
    const perfAvg=b.perf/Math.max(1,b.perfBalls);
    const diversity=b.slots.length;
    const drift=b.blueprintId&&b.blueprintId!==factoryBlueprintId(state);
    const seed=(state.rngStreams.factory=(state.rngStreams.factory*1664525+1013904223)>>>0)||139;
    const rng=mulberry32(seed);
    let quality=forecast.qualityMean+(perfAvg-1.6)*7+(diversity-4)*1.6+(b.reworked?8:0)
      +(rng()*2-1)*prof.spread-(drift?6:0);
    quality=clamp(quality,0,100);
    const defectChance=clamp((forecast.defectBase!=null?forecast.defectBase:forecast.defectChance)*(b.reworked?0.45:1)
      +(b.hotBalls/Math.max(1,b.perfBalls))*0.18-(b.routeBalls/Math.max(1,b.perfBalls))*0.06,0.01,0.8);
    const defect=quality<55||rng()<defectChance*0.55;
    b.quality=quality;b.defect=defect;b.phase="decision";
    b.defectCause=!defect?null:
      drift?"dryf blueprintu w trakcie partii: stół zmienił się po starcie taśmy":
      b.hotBalls>=Math.ceil(b.perfBalls/2)?"przegrzanie serii testowej: ciepło powyżej 85% psuje kopie":
      b.profile==="route"&&b.routeBalls<Math.ceil(b.perfBalls/2)?"słabe trasy w teście: blueprint nie certyfikuje przepływu":
      b.centerBalls>=Math.ceil(b.perfBalls*0.7)?"monokultura środka: kopie są stabilne, ale nudne dla rynku":
      b.edgeBalls>=Math.ceil(b.perfBalls*0.7)?"krawędziowy blueprint: kopie uciekają na boki":
      diversity<=2?"niska różnorodność slotów w teście: przyczyna wady niepewna, przeróbka bezpieczniejsza":
      "tempo i kontrola jakości linii "+prof.name;
    fc.lastOutcome=`Test widmowy partii ${b.size} (${prof.name}): jakość ${Math.round(quality)} `+
      `(prognoza średnia ${Math.round(forecast.qualityMean)}, p10 ${Math.round(forecast.qualityP10)} – p90 ${Math.round(forecast.qualityP90)}), `+
      `trasy ${b.routeBalls}/${b.perfBalls}, chłodne ${b.coolBalls}/${b.perfBalls}, gorące ${b.hotBalls}/${b.perfBalls}, różnorodność ${diversity}/7.`+
      (defect?` Wada: ${b.defectCause}. Decyzja: wysyłka z reklamacją, złom z odzyskiem albo przeróbka.`
        :" Partia czysta. Decyzja: wysyłka po Markę albo złom, jeśli ręczna gra płaci lepiej.");
    emitEvent(state,defect?"factory.batch_defect":"factory.batch_tested","factory",fc.lastOutcome);
    return{ok:true,phase:"decision",quality,defect,defectCause:b.defectCause,detail:fc.lastOutcome};
  }
  function applyFactoryHypothesis(state,elapsed,period){
    const layers=ensureLayers(state),fc=layers.factory;
    if(!fc.enabled||!factoryUnlocked(state)||(period?!period.crossed1800:elapsed<=1800))return null;
    const prof=FACTORY_PROFILES[fc.lines[0]?fc.lines[0].profile:"balanced"];
    const forecast=factoryForecast(state,prof.id,50);
    fc.hypothesis=`Hipoteza nocnej taśmy (${prof.name}): ${forecast.cause}; prognoza jakości ${Math.round(forecast.qualityMean)}, `+
      `szansa wady ${Math.round(forecast.defectChance*100)}%. Offline nie ukończył partii ani nie farmił Marki — `+
      `decyzja i test widmowy czekają na aktywną serię.`;
    fc.offlineReports++;
    emitEvent(state,"factory.hypothesis","offline",fc.hypothesis);
    return{hypothesis:fc.hypothesis,profile:prof.id,qualityMean:forecast.qualityMean,defectChance:forecast.defectChance};
  }

  // P10: sny + Kompilator polityk. Sen to hipoteza z offline; trwaly
  // wglad i slot reguly daje dopiero aktywny test. Kompilator wykonuje
  // reguly gracza z ladunkami, tylko na recznych kulkach, maks. jeden
  // wyzwalacz na kulke. Automatyka i offline nie farmia zadnej warstwy.
  function dreamsUnlocked(state){
    const layers=ensureLayers(state);
    return layers.dreams.unlockedEver||layers.factory.batchesDone>=1||layers.factory.brand>=2||
      (state.prestiges||0)>=7||(state.sparks||0)>=1200||(state.contractsDone||0)>=42;
  }
  function policyCompilerUnlocked(state){
    const layers=ensureLayers(state);
    return layers.policyCompiler.unlockedEver||layers.dreams.confirmed>=1||
      layers.factory.shipped>=3||(state.prestiges||0)>=8||(state.sparks||0)>=1500;
  }
  function dreamForecast(state,kind){
    const layers=ensureLayers(state),heat=state.heat||0;
    let chance={route:layers.topology.edges.length>=3?52:layers.topology.edges.length?34:8,
      cool:heat<45?58:heat>80?22:42,diversity:46,center:52,edge:30,
      field:layers.fields.law?44:6}[kind]||40;
    if(layers.factions.faction==="weavers"&&kind==="route")chance+=8;
    if(layers.factions.faction==="guardians"&&kind==="cool")chance+=8;
    if(layers.liveTable.satiety>=60&&kind==="cool")chance+=5;
    if(layers.liveTable.burn>=55&&kind==="cool")chance-=10;
    return clamp(Math.round(chance),3,92);
  }
  function dreamProposal(state,kind){
    const def=own(DREAM_KINDS,kind)?(own(DREAM_KINDS,kind)?DREAM_KINDS[kind]:undefined):null,layers=ensureLayers(state);
    const cause=kind==="route"?(layers.topology.edges.length?
        `Blueprint ma ${layers.topology.edges.length} krawędzi: sen pyta, czy przepływ jest powtarzalny.`:
        "Blueprint bez krawędzi: hipoteza tras jest słaba i test to pokaże."):
      kind==="cool"?`Ciepło ${Math.round(state.heat||0)}%, sytość żywego stołu ${Math.round(layers.liveTable.satiety)}%, oparzenie ${Math.round(layers.liveTable.burn)}%.`:
      kind==="field"?(layers.fields.law?`Prawo pola ${(own(FIELD_LAWS,layers.fields.law)?FIELD_LAWS[layers.fields.law]:undefined).name} w strefie ${(own(FIELD_ZONES,layers.fields.zone)?FIELD_ZONES[layers.fields.zone]:undefined).name}.`:"Brak prawa pola: hipoteza prawie na pewno padnie."):
      def.desc;
    return{kind,need:def.need,target:def.target,forecast:dreamForecast(state,kind),cause};
  }
  function dreamsConfig(state){
    const dr=ensureLayers(state).dreams;
    if(dr.enabled&&dreamsUnlocked(state))dr.unlockedEver=true;
    return{enabled:dr.enabled,unlocked:dreamsUnlocked(state),report:dr.report,
      proposals:dr.proposals.map(pr=>({...pr,def:(own(DREAM_KINDS,pr.kind)?DREAM_KINDS[pr.kind]:undefined)})),
      test:dr.test?{...dr.test,slots:[...dr.test.slots],def:(own(DREAM_KINDS,dr.test.kind)?DREAM_KINDS[dr.test.kind]:undefined)}:null,
      insights:{...dr.insights},insightCount:Object.keys(dr.insights).length,
      lucidity:dr.lucidity,decisions:dr.decisions,interventions:dr.interventions,
      failures:dr.failures,recoveries:dr.recoveries,reports:dr.reports,confirmed:dr.confirmed,
      refused:dr.refused,abandoned:dr.abandoned,reinterpreted:dr.reinterpreted,
      awaitingRecovery:dr.awaitingRecovery,lastOutcome:dr.lastOutcome,
      catalog:DREAM_KIND_IDS.map(id=>({...DREAM_KINDS[id],confirmed:!!dr.insights[id],
        forecast:dreamForecast(state,id)}))};
  }
  function previewDream(state,choice){
    const layers=ensureLayers(state),dr=layers.dreams;
    if(!dr.enabled)return{ok:false,reason:"Warstwa snów jest wyłączona w prototypie."};
    if(!dreamsUnlocked(state))return{ok:false,reason:"Sny otworzą się po pierwszej partii fabryki, przy 2 Marki, po 7 prestiżach, przy 1200 Iskrach albo 42 kontraktach."};
    const kind=typeof choice==="string"?choice.replace(/^test:/,""):choice&&choice.kind;
    if(kind&&own(DREAM_KINDS,kind)){
      const pr=dr.proposals.find(x=>x.kind===kind)||dreamProposal(state,kind);
      const def=(own(DREAM_KINDS,kind)?DREAM_KINDS[kind]:undefined);
      return{ok:true,kind,def,proposal:pr,forecast:pr.forecast,
        detail:`${def.glyph} ${def.name}: hipoteza offline, nie nagroda. Test: ${pr.need} ręcznych kulek, cel ${pr.target}× (${def.condition}). `+
          `Prognoza potwierdzenia ok. ${pr.forecast}% (${pr.cause}). Potwierdzenie daje trwały wgląd, +3 Świadomości snu i +1 slot reguły Kompilatora. `+
          `Porażka nie kasuje buildu: reinterpretacja za 1 Świadomość albo 2 części, albo porzucenie i powrót następnym snem. Odmowa bez kary.`};
    }
    return{ok:true,report:dr.report,proposals:dreamsConfig(state).proposals,test:dreamsConfig(state).test,
      detail:dr.test?`Test snu w toku: ${dr.test.progress}/${dr.test.need} ręcznych kulek, trafienia ${dr.test.hits}/${dr.test.target}.`:
        dr.proposals.length?"Wybierz hipotezę do aktywnego testu albo odmów snu bez kary.":
        "Brak raportu snu: wróć po co najmniej 30 minutach offline. Sen nie farmi nagród, daje tylko hipotezy."};
  }
  function applyDreamHypothesis(state,elapsed,histogram,period){
    const layers=ensureLayers(state),dr=layers.dreams;
    if(!dr.enabled||!dreamsUnlocked(state)||(period?!period.crossed1800:elapsed<=1800))return null;
    if(dr.test||dr.proposals.length)return null;
    if(dr.manualBalls-dr.manualBallsAtRefuse<35)return null;
    dr.unlockedEver=true;
    const heat=state.heat||0;
    const anomaly=heat>80?"Stół spał gorący: sen podejrzewa, że chłodna seria jest fikcją.":
      layers.topology.edges.length>=3?"Trasy śniły o przepływie: blueprint wygląda jak sieć, nie dekoracja.":
      layers.liveTable.burn>=55?"Żywy stół śnił niespokojnie: oparzenie zostawia ślad w hipotezach.":
      layers.factory.brand>=2?"Taśma fabryki śniła o blueprintcie: kopie pytają, czy oryginał jest powtarzalny.":
      "Stół spał spokojnie: sen przynosi hipotezy, nie monety.";
    const scored=DREAM_KIND_IDS.map(id=>({id,score:dreamForecast(state,id)
      +(dr.insights[id]?-25:0)+(((dr.reports*7+id.length*3)%11)-5)}))
      .sort((a,b)=>b.score-a.score);
    dr.proposals=scored.slice(0,3).map(x=>dreamProposal(state,x.id));
    dr.report={hours:Math.round(elapsed/360)/10,anomaly,blueprintId:factoryBlueprintId(state)};
    dr.reports++;
    dr.lastOutcome=`Raport snu po ${dr.report.hours} h offline: ${anomaly} Propozycje: `+
      dr.proposals.map(pr=>`${(own(DREAM_KINDS,pr.kind)?DREAM_KINDS[pr.kind]:undefined).name} (prognoza ${pr.forecast}%)`).join(", ")+
      ". Offline nie dał nagrody ani wglądu: potwierdzi je dopiero aktywna seria, odmowa bez kary.";
    emitEvent(state,"dreams.report","offline",dr.lastOutcome);
    return{report:dr.report,proposals:dr.proposals.map(pr=>({...pr})),detail:dr.lastOutcome};
  }
  function applyDreamChoice(state,choice){
    const layers=ensureLayers(state),dr=layers.dreams;
    if(!dr.enabled)return{ok:false,reason:"Warstwa snów jest wyłączona w prototypie."};
    if(!dreamsUnlocked(state))return{ok:false,reason:"Sny otworzą się po pierwszej partii fabryki, przy 2 Marki, po 7 prestiżach, przy 1200 Iskrach albo 42 kontraktach."};
    const raw=typeof choice==="string"?choice:choice&&choice.action?choice.action+(choice.kind?":"+choice.kind:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(dr.test)return{ok:false,reason:"Test snu jest w toku: potwierdź, reinterpretuj albo porzuć hipotezę."};
      if(!dr.proposals.length)return{ok:false,reason:"Brak propozycji snu do odmówienia. Następny raport po offline i aktywnej serii."};
      dr.decisions++;dr.refused++;dr.unlockedEver=true;
      dr.manualBallsAtRefuse=dr.manualBalls;dr.proposals=[];dr.report=null;
      dr.lastOutcome="Odmowa snu: ręczna gra bez hipotezy i bez kary. Następny sen dopiero po offline i 35 ręcznych kulkach.";
      emitEvent(state,"dreams.refused","player",dr.lastOutcome);
      return{ok:true,action:"refuse",detail:dr.lastOutcome};
    }
    if(raw.startsWith("test:")){
      const kind=raw.slice(5),pr=dr.proposals.find(x=>x.kind===kind);
      if(dr.test)return{ok:false,reason:"Inny test snu jest w toku: jedna hipoteza naraz."};
      if(!pr)return{ok:false,reason:"Ta hipoteza nie ma raportu snu. Wybierz jedną z propozycji po powrocie offline."};
      dr.test={...pr,phase:"testing",progress:0,hits:0,slots:[],reinterpreted:false};
      dr.proposals=[];dr.report=null;dr.decisions++;dr.unlockedEver=true;
      dr.lastOutcome=`Test snu: ${previewDream(state,kind).detail}`;
      emitEvent(state,"dreams.test_started","player",dr.lastOutcome);
      return{ok:true,action:"test",kind,detail:dr.lastOutcome};
    }
    const t=dr.test;
    if(raw==="confirm"){
      if(!t||t.phase!=="decision")return{ok:false,reason:"Brak snu po teście: najpierw aktywna seria testowa."};
      if(t.hits<t.target)return{ok:false,reason:`Hipoteza niepotwierdzona: ${t.hits}/${t.target}. Reinterpretuj za 1 Świadomość albo 2 części, albo porzuć bez straty buildu.`};
      const first=!dr.insights[t.kind];
      dr.insights[t.kind]=(dr.insights[t.kind]||0)+1;
      dr.lucidity=clamp(dr.lucidity+3,0,12);state.parts+=6;
      dr.decisions++;dr.confirmed++;dr.unlockedEver=true;
      let recovered=false;
      if(dr.awaitingRecovery){dr.recoveries++;dr.awaitingRecovery=false;recovered=true;}
      dr.lastOutcome=`Sen potwierdzony aktywną serią: ${(own(DREAM_KINDS,t.kind)?DREAM_KINDS[t.kind]:undefined).name} ${t.hits}/${t.target}. `+
        `${first?"Trwały wgląd odblokowany: +1 slot reguły Kompilatora.":"Wgląd pogłębiony."} +3 Świadomości snu, +6 części.`+
        (recovered?" Powrót po porażce snu zaliczony.":"");
      emitEvent(state,"dreams.confirmed","player",dr.lastOutcome);
      const detail=dr.lastOutcome;dr.test=null;
      return{ok:true,action:"confirm",kind:t.kind,first,detail};
    }
    if(raw==="reinterpret"){
      if(!t||t.phase!=="decision")return{ok:false,reason:"Reinterpretacja wymaga snu po teście."};
      if(t.reinterpreted)return{ok:false,reason:"Sen był już reinterpretowany: potwierdź albo porzuć."};
      let cost;
      if(dr.lucidity>=1){dr.lucidity-=1;cost="1 Świadomość snu";}
      else if(state.parts>=2){state.parts-=2;cost="2 części";}
      else return{ok:false,reason:"Reinterpretacja kosztuje 1 Świadomość snu albo 2 części."};
      t.reinterpreted=true;t.target=Math.max(2,t.target-1);t.need=t.progress+3;t.phase="testing";
      dr.decisions++;dr.interventions++;dr.reinterpreted++;
      dr.lastOutcome=`Reinterpretacja snu za ${cost}: cel obniżony do ${t.target}, potrzebne jeszcze 3 ręczne kulki. Hipoteza zmienia się jawnie, build bez strat.`;
      emitEvent(state,"dreams.reinterpreted","player",dr.lastOutcome);
      return{ok:true,action:"reinterpret",cost,detail:dr.lastOutcome};
    }
    if(raw==="abandon"){
      if(!t)return{ok:false,reason:"Brak testu snu do porzucenia."};
      const failed=t.phase==="decision"&&t.hits<t.target;
      dr.decisions++;dr.abandoned++;
      if(failed){dr.failures++;dr.awaitingRecovery=true;}
      dr.manualBallsAtRefuse=dr.manualBalls;
      dr.lastOutcome=failed?`Hipoteza snu porzucona po porażce ${t.hits}/${t.target}: build bez strat, następny sen po offline i aktywnej serii. Powrót to potwierdzenie kolejnej hipotezy.`:
        "Test snu porzucony przed werdyktem: bez kary, następny sen po offline i 35 ręcznych kulkach.";
      emitEvent(state,failed?"dreams.failed":"dreams.abandoned","player",dr.lastOutcome);
      const detail=dr.lastOutcome;dr.test=null;
      return{ok:true,action:"abandon",failed,detail};
    }
    return{ok:false,reason:"Wybór snu: test:<rodzaj>, confirm, reinterpret, abandon albo refuse."};
  }
  function advanceDreams(state,outcome){
    const layers=ensureLayers(state),dr=layers.dreams;
    if(!dr.enabled||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    dr.manualBalls++;
    const t=dr.test;
    if(!t||t.phase!=="testing")return null;
    if(outcome.reserved){if(!t.inFlight)return null;t.inFlight--;}
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    if(!t.slots.includes(slot))t.slots.push(slot);
    let hit=false;
    if(t.kind==="route")hit=(outcome.topologyEdges||[]).length>=2;
    else if(t.kind==="cool")hit=heat<45&&slot>=1&&slot<=5;
    else if(t.kind==="diversity")hit=false; // trafienia = rozne sloty, liczone nizej
    else if(t.kind==="center")hit=slot>=2&&slot<=4;
    else if(t.kind==="edge")hit=slot===0||slot===6;
    else if(t.kind==="field")hit=(outcome.fieldCrossings||0)>0;
    if(hit)t.hits++;
    if(t.kind==="diversity")t.hits=t.slots.length;
    if(!outcome.reserved)t.progress++;
    if(t.progress<t.need)return{ok:true,progress:t.progress,need:t.need,hits:t.hits,target:t.target,phase:"testing"};
    t.phase="decision";
    dr.lastOutcome=`Test snu ${(own(DREAM_KINDS,t.kind)?DREAM_KINDS[t.kind]:undefined).name}: ${t.hits}/${t.target} w ${t.progress} ręcznych kulkach `+
      `(prognoza ${t.forecast}%, sloty ${t.slots.map(x=>x+1).join(",")}). `+
      (t.hits>=t.target?"Hipoteza potwierdzona: potwierdź wgląd albo porzuć.":"Hipoteza słaba: reinterpretacja albo porzucenie bez straty buildu.");
    emitEvent(state,t.hits>=t.target?"dreams.test_passed":"dreams.test_weak","dreams",dr.lastOutcome);
    return{ok:true,phase:"decision",hits:t.hits,target:t.target,detail:dr.lastOutcome};
  }
  function policyRuleCost(charges){
    return{parts:2*charges,precedent:Math.ceil(charges/2),biomass:charges>=3?1:0};
  }
  function policyMaxRules(state){
    return clamp(2+Object.keys(ensureLayers(state).dreams.insights).length,2,5);
  }
  function policyRuleForecast(state,ruleId,charges){
    const layers=ensureLayers(state),heat=state.heat||0;
    const chance={cool_guard:heat>=75?34:heat>=55?18:6,
      edge_guard:20,route_memory:layers.topology.edges.length>=3?38:layers.topology.edges.length?20:0,
      chain_saver:16,factory_qc:layers.factory.batch&&layers.factory.batch.phase==="testing"?(heat>=70?36:14):3}[ruleId]||0;
    return{chance,expectedTriggers:Math.min(charges,Math.round(35*chance/100*10)/10)};
  }
  function policyCompilerConfig(state){
    const pc=ensureLayers(state).policyCompiler;
    if(pc.enabled&&policyCompilerUnlocked(state))pc.unlockedEver=true;
    return{enabled:pc.enabled,unlocked:policyCompilerUnlocked(state),
      rules:pc.rules.map(r=>({...r,def:(own(POLICY_RULES,r.id)?POLICY_RULES[r.id]:undefined)})),
      maxRules:policyMaxRules(state),decisions:pc.decisions,interventions:pc.interventions,
      failures:pc.failures,recoveries:pc.recoveries,activated:pc.activated,removed:pc.removed,
      refused:pc.refused,triggers:pc.triggers,expired:pc.expired,
      awaitingRecovery:pc.awaitingRecovery,lastOutcome:pc.lastOutcome,
      catalog:POLICY_RULE_IDS.map(id=>({...POLICY_RULES[id],
        active:pc.rules.some(r=>r.id===id),forecast:policyRuleForecast(state,id,2)}))};
  }
  function parsePolicyRule(rule){
    if(typeof rule==="string"){const parts=rule.split(":");
      if(parts[0]==="add")return{id:parts[1],charges:int(parts[2],2)};
      return{id:parts[0],charges:int(parts[1],2)};}
    const o=rule||{};return{id:o.id||o.rule,charges:int(o.charges,2)};
  }
  function previewPolicyRule(state,rule){
    const layers=ensureLayers(state),pc=layers.policyCompiler;
    if(!pc.enabled)return{ok:false,reason:"Warstwa Kompilatora jest wyłączona w prototypie."};
    if(!policyCompilerUnlocked(state))return{ok:false,reason:"Kompilator otworzy się po pierwszym potwierdzonym śnie, 3 wysyłkach fabryki, po 8 prestiżach albo przy 1500 Iskrach."};
    const parsed=parsePolicyRule(rule),def=own(POLICY_RULES,parsed.id)?(own(POLICY_RULES,parsed.id)?POLICY_RULES[parsed.id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznana reguła Kompilatora."};
    if(![1,2,3].includes(parsed.charges))return{ok:false,reason:"Reguła ma 1, 2 albo 3 ładunki na serię 35 ręcznych kulek."};
    const cost=policyRuleCost(parsed.charges),forecast=policyRuleForecast(state,def.id,parsed.charges);
    const canAfford=state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent&&
      layers.evolution.biomass>=cost.biomass;
    return{ok:true,rule:def.id,def,charges:parsed.charges,cost,forecast,canAfford,
      active:pc.rules.some(r=>r.id===def.id),maxRules:policyMaxRules(state),
      detail:`${def.glyph} ${def.name}: WARUNEK ${def.condition}; AKCJA ${def.action}; `+
        `${parsed.charges} ładunki na 35 ręcznych kulek, maks. 1 wyzwalacz na kulkę, automatyka i offline nie wyzwalają. `+
        `Koszt ujścia: ${cost.parts} części, ${cost.precedent} Precedensów, ${cost.biomass} biomasy. `+
        `Prognoza: warunek ok. ${forecast.chance}% kulek, oczekiwane wyzwalacze ${forecast.expectedTriggers}. `+
        `Usunięcie od ręki i za darmo; wygaśnięcie bez wyzwalacza to porażka reguły, nie kara dla buildu. Brak reguły i ręczna gra zostają strategią.`};
  }
  function applyPolicyRule(state,rule){
    const layers=ensureLayers(state),pc=layers.policyCompiler;
    if(!pc.enabled)return{ok:false,reason:"Warstwa Kompilatora jest wyłączona w prototypie."};
    if(!policyCompilerUnlocked(state))return{ok:false,reason:"Kompilator otworzy się po pierwszym potwierdzonym śnie, 3 wysyłkach fabryki, po 8 prestiżach albo przy 1500 Iskrach."};
    const raw=typeof rule==="string"?rule:rule&&rule.action?rule.action+(rule.id?":"+rule.id:"")+(rule.charges?":"+rule.charges:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(pc.rules.length)return{ok:false,reason:"Reguły są aktywne: usuń je, jeśli wybierasz ręczną grę."};
      if(pc.manualBalls-pc.manualBallsAtRefuse<35&&pc.refused>0)
        return{ok:false,reason:"Odmowa Kompilatora już zapisana na tę serię: ręczna gra bez spamu decyzji."};
      pc.decisions++;pc.refused++;pc.unlockedEver=true;pc.manualBallsAtRefuse=pc.manualBalls;
      pc.lastOutcome="Odmowa Kompilatora: ręczna gra bez reguł i bez kary. Reguły wrócą, gdy sam je napiszesz.";
      emitEvent(state,"policyCompiler.refused","player",pc.lastOutcome);
      return{ok:true,action:"refuse",detail:pc.lastOutcome};
    }
    if(raw.startsWith("remove:")||raw==="clear"){
      const id=raw==="clear"?null:raw.slice(7);
      const before=pc.rules.length;
      pc.rules=id?pc.rules.filter(r=>r.id!==id):[];
      if(pc.rules.length===before)return{ok:false,reason:"Taka reguła nie jest aktywna."};
      pc.decisions++;pc.removed+=before-pc.rules.length;pc.interventions++;
      let recovered=false;
      if(pc.awaitingRecovery){pc.recoveries++;pc.awaitingRecovery=false;recovered=true;}
      pc.lastOutcome=`Reguła usunięta od ręki za darmo${id?": "+(own(POLICY_RULES,id)?POLICY_RULES[id]:undefined).name:" (wszystkie)"}. Build bez strat.`+
        (recovered?" Powrót po złej regule zaliczony.":"");
      emitEvent(state,"policyCompiler.rule_removed","player",pc.lastOutcome);
      return{ok:true,action:"remove",detail:pc.lastOutcome};
    }
    const parsed=parsePolicyRule(raw.startsWith("add:")?raw:raw);
    const preview=previewPolicyRule(state,parsed);
    if(!preview.ok)return preview;
    if(preview.active)return{ok:false,reason:`Reguła ${preview.def.name} już działa: usuń ją albo poczekaj na wygaśnięcie.`};
    if(pc.rules.length>=policyMaxRules(state))
      return{ok:false,reason:`Limit reguł ${policyMaxRules(state)}: potwierdź sny, żeby odblokować więcej slotów, albo usuń regułę.`};
    if(!preview.canAfford)return{ok:false,reason:`Reguła kosztuje ${preview.cost.parts} części, ${preview.cost.precedent} Precedensów i ${preview.cost.biomass} biomasy. Masz ${state.parts}, ${layers.contractClauses.precedent} i ${layers.evolution.biomass}.`};
    state.parts-=preview.cost.parts;
    layers.contractClauses.precedent-=preview.cost.precedent;
    layers.evolution.biomass-=preview.cost.biomass;
    pc.rules.push({id:preview.rule,charges:preview.charges,chargesTotal:preview.charges,ballsLeft:35,triggers:0});
    pc.decisions++;pc.activated++;pc.unlockedEver=true;
    pc.lastOutcome=`Reguła skompilowana: ${preview.detail}`;
    emitEvent(state,"policyCompiler.rule_added","player",pc.lastOutcome);
    return{ok:true,action:"add",rule:preview.rule,charges:preview.charges,cost:preview.cost,forecast:preview.forecast,detail:pc.lastOutcome};
  }
  function advancePolicyCompiler(state,outcome,ctx){
    const layers=ensureLayers(state),pc=layers.policyCompiler;
    if(!pc.enabled||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    pc.manualBalls++;
    if(!pc.rules.length)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    let triggered=null;
    for(const r of pc.rules){
      if(triggered)break;
      let fire=false;
      if(r.id==="cool_guard")fire=heat>=75;
      else if(r.id==="edge_guard")fire=slot===0||slot===6;
      else if(r.id==="route_memory")fire=(outcome.topologyEdges||[]).length>=2;
      else if(r.id==="chain_saver")fire=!!(ctx&&ctx.chainResult&&ctx.chainResult.result==="break");
      else if(r.id==="factory_qc")fire=!!(layers.factory.batch&&layers.factory.batch.phase==="testing"&&heat>=70);
      if(!fire||r.charges<=0)continue;
      r.charges--;r.triggers++;pc.triggers++;pc.interventions++;
      let effect="";
      if(r.id==="cool_guard"){state.heat=clamp(state.heat-8,0,100);effect="reaktor -8% ciepła";}
      else if(r.id==="edge_guard"){state.heat=clamp(state.heat-4,0,100);
        if(layers.fields.enabled)layers.fields.shards=clamp(layers.fields.shards+1,0,999);
        effect="-4% ciepła"+(layers.fields.enabled?", +1 Odłamek Prawa":"");}
      else if(r.id==="route_memory"){const t=layers.topology;t.flowBalls=(t.flowBalls||0)+2;
        if(t.flowBalls%12<2){t.binder=clamp(t.binder+1,0,999);effect="kamień milowy przepływu: +1 Spoiwo";}
        else effect="+2 do kamienia milowego Spoiwa";}
      else if(r.id==="chain_saver"){layers.chain.value=clamp(layers.chain.value+1,0,12);
        layers.chain.peak=Math.max(layers.chain.peak,layers.chain.value);effect="łańcuch +1 po złamaniu";}
      else if(r.id==="factory_qc"){outcome.heatAtSettle=Math.max(0,heat-12);
        state.heat=clamp(state.heat-4,0,100);effect="kulka testowa liczona chłodniej, reaktor -4% ciepła";}
      triggered={rule:r.id,effect,chargesLeft:r.charges};
      pc.lastOutcome=`Reguła ${(own(POLICY_RULES,r.id)?POLICY_RULES[r.id]:undefined).name} wyzwolona ręczną kulką: ${effect}. Zostało ładunków ${r.charges}.`;
      emitEvent(state,"policyCompiler.triggered","policy",pc.lastOutcome);
      if(pc.awaitingRecovery){pc.recoveries++;pc.awaitingRecovery=false;}
    }
    const expired=[];
    for(const r of pc.rules){
      if(!outcome.reserved)r.ballsLeft--;
      if(r.charges<=0||r.ballsLeft<=0)expired.push(r);
    }
    if(expired.length){
      pc.rules=pc.rules.filter(r=>!expired.includes(r));
      for(const r of expired){
        pc.expired++;
        if(r.triggers===0){pc.failures++;pc.awaitingRecovery=true;
          pc.lastOutcome=`Reguła ${(own(POLICY_RULES,r.id)?POLICY_RULES[r.id]:undefined).name} wygasła bez wyzwalacza: zła prognoza, nie kara. Usuń/edytuj reguły albo potwierdź sen; build bez strat.`;
          emitEvent(state,"policyCompiler.rule_expired","policy",pc.lastOutcome);}
      }
    }
    return triggered?{ok:true,...triggered,detail:pc.lastOutcome}:null;
  }

  // P11: konstytucja + czas lite. Artykul to zobowiazanie na 35 recznych
  // kulek z jawnym warunkiem, naruszeniem i prognoza; czas zmienia ryzyko
  // serii. Offline nie lamie artykulow i nie farmi czasu.
  function constitutionUnlocked(state){
    const layers=ensureLayers(state);
    return layers.constitution.unlockedEver||layers.dreams.confirmed>=1||
      layers.policyCompiler.activated>=1||(state.prestiges||0)>=9||(state.sparks||0)>=2000;
  }
  function timeUnlocked(state){
    const layers=ensureLayers(state);
    return layers.time.unlockedEver||constitutionUnlocked(state);
  }
  function constitutionForecast(state,ruleId){
    const layers=ensureLayers(state),heat=state.heat||0;
    let chance={cool_head:heat<45?72:heat>80?18:48,
      open_routes:layers.topology.edges.length>=3?42:layers.topology.edges.length?24:2,
      no_monoculture:58,edge_rights:26,chain_oath:44}[ruleId]||40;
    if(layers.factions.faction==="guardians"&&ruleId==="cool_head")chance+=8;
    if(layers.factions.faction==="weavers"&&ruleId==="open_routes")chance+=8;
    if(layers.time.mode==="slow"&&ruleId==="cool_head")chance+=10;
    if(layers.time.mode==="fast"&&ruleId==="cool_head")chance-=10;
    return clamp(Math.round(chance),2,92);
  }
  function constitutionCost(state,ruleId){
    const cn=ensureLayers(state).constitution;
    return{parts:cn.rules.length?7:4,precedent:cn.rules.length?3:2,
      legitimacy:cn.amended>0&&cn.rules.length?1:0};
  }
  function constitutionConfig(state){
    const cn=ensureLayers(state).constitution;
    if(cn.enabled&&constitutionUnlocked(state))cn.unlockedEver=true;
    return{enabled:cn.enabled,unlocked:constitutionUnlocked(state),
      rules:cn.rules.map(r=>({...r,slots:[...r.slots],def:(own(CONSTITUTION_RULES,r.id)?CONSTITUTION_RULES[r.id]:undefined)})),
      legitimacy:cn.legitimacy,maxRules:2,decisions:cn.decisions,interventions:cn.interventions,
      failures:cn.failures,recoveries:cn.recoveries,adopted:cn.adopted,fulfilled:cn.fulfilled,
      broken:cn.broken,refused:cn.refused,amended:cn.amended,awaitingRecovery:cn.awaitingRecovery,
      lastOutcome:cn.lastOutcome,
      catalog:CONSTITUTION_RULE_IDS.map(id=>({...CONSTITUTION_RULES[id],
        active:cn.rules.some(r=>r.id===id),forecast:constitutionForecast(state,id),
        cost:constitutionCost(state,id)}))};
  }
  function previewConstitutionRule(state,rule){
    const layers=ensureLayers(state),cn=layers.constitution;
    if(!cn.enabled)return{ok:false,reason:"Warstwa konstytucji jest wyłączona w prototypie."};
    if(!constitutionUnlocked(state))return{ok:false,reason:"Konstytucja otworzy się po potwierdzonym śnie, regule Kompilatora, po 9 prestiżach albo przy 2000 Iskrach."};
    const id=typeof rule==="string"?rule.replace(/^add:/,""):rule&&(rule.id||rule.rule);
    const def=own(CONSTITUTION_RULES,id)?(own(CONSTITUTION_RULES,id)?CONSTITUTION_RULES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznany artykuł konstytucji."};
    const cost=constitutionCost(state,id),forecast=constitutionForecast(state,id);
    const canAfford=state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent&&cn.legitimacy>=cost.legitimacy;
    return{ok:true,rule:id,def,cost,forecast,canAfford,active:cn.rules.some(r=>r.id===id),
      detail:`${def.glyph} ${def.name}: WARUNEK ${def.condition}; cel ${def.target} trafień w 35 ręcznych kulkach, `+
        `naruszenie: ${def.breach} (maks. ${def.maxBreaches}). Prognoza spełnienia ok. ${forecast}%. `+
        `Koszt przyjęcia/zmiany: ${cost.parts} części, ${cost.precedent} Precedensów, ${cost.legitimacy} Legitymacji. `+
        `Spełnienie: +3 Legitymacji, części maleją przy powtarzaniu praw (12→4, bonusy proporcjonalnie) i zwrot 2 Precedensów. Złamanie nie kasuje buildu ani offline nie łamie artykułu. `+
        `Brak artykułu i odmowa zostają strategią; nowelizacja w trakcie serii kosztuje jak zmiana.`};
  }
  function applyConstitutionRule(state,rule){
    const layers=ensureLayers(state),cn=layers.constitution;
    if(!cn.enabled)return{ok:false,reason:"Warstwa konstytucji jest wyłączona w prototypie."};
    if(!constitutionUnlocked(state))return{ok:false,reason:"Konstytucja otworzy się po potwierdzonym śnie, regule Kompilatora, po 9 prestiżach albo przy 2000 Iskrach."};
    const raw=typeof rule==="string"?rule:rule&&rule.action?rule.action+(rule.id?":"+rule.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(cn.rules.length)return{ok:false,reason:"Artykuły są aktywne: nowelizuj je albo dokończ serię. Odmowa dotyczy braku konstytucji."};
      if(cn.manualBalls-cn.manualBallsAtRefuse<35&&cn.refused>0)
        return{ok:false,reason:"Odmowa konstytucji już zapisana na tę serię: gra bez artykułów, bez spamu decyzji."};
      cn.decisions++;cn.refused++;cn.unlockedEver=true;cn.manualBallsAtRefuse=cn.manualBalls;
      cn.lastOutcome="Odmowa konstytucji: świat bez artykułów i bez kary. Zasady wrócą, gdy sam je uchwalisz.";
      emitEvent(state,"constitution.refused","player",cn.lastOutcome);
      return{ok:true,action:"refuse",detail:cn.lastOutcome};
    }
    if(raw.startsWith("amend:")||raw.startsWith("remove:")){
      const id=raw.split(":")[1];
      const idx=cn.rules.findIndex(r=>r.id===id);
      if(idx<0)return{ok:false,reason:"Taki artykuł nie jest aktywny."};
      const cost={parts:4,precedent:1};
      if(state.parts<cost.parts||layers.contractClauses.precedent<cost.precedent)
        return{ok:false,reason:`Nowelizacja kosztuje ${cost.parts} części i ${cost.precedent} Precedens. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
      state.parts-=cost.parts;layers.contractClauses.precedent-=cost.precedent;
      cn.rules.splice(idx,1);cn.decisions++;cn.amended++;cn.interventions++;
      let recovered=false;
      if(cn.awaitingRecovery){cn.recoveries++;cn.awaitingRecovery=false;recovered=true;}
      cn.lastOutcome=`Nowelizacja: ${(own(CONSTITUTION_RULES,id)?CONSTITUTION_RULES[id]:undefined).name} uchylony za ${cost.parts} części i ${cost.precedent} Precedens. Build bez strat.`+
        (recovered?" Powrót po złamanym artykule zaliczony.":"");
      emitEvent(state,"constitution.amended","player",cn.lastOutcome);
      return{ok:true,action:"amend",rule:id,cost,detail:cn.lastOutcome};
    }
    const preview=previewConstitutionRule(state,raw.startsWith("add:")?raw.slice(4):raw);
    if(!preview.ok)return preview;
    if(preview.active)return{ok:false,reason:`${preview.def.name} już obowiązuje: nowelizuj go albo dokończ serię.`};
    if(cn.rules.length>=2)return{ok:false,reason:"Konstytucja ma maks. 2 artykuły naraz: nowelizuj jeden albo dokończ serię."};
    if(!preview.canAfford)return{ok:false,reason:`Artykuł kosztuje ${preview.cost.parts} części, ${preview.cost.precedent} Precedensów i ${preview.cost.legitimacy} Legitymacji. Masz ${state.parts}, ${layers.contractClauses.precedent} i ${cn.legitimacy}.`};
    state.parts-=preview.cost.parts;
    layers.contractClauses.precedent-=preview.cost.precedent;
    cn.legitimacy-=preview.cost.legitimacy;
    cn.rules.push({id:preview.rule,progress:0,hits:0,breaches:0,slots:[],forecast:preview.forecast});
    cn.decisions++;cn.adopted++;cn.unlockedEver=true;
    cn.lastOutcome=`Artykuł uchwalony: ${preview.detail}`;
    emitEvent(state,"constitution.adopted","player",cn.lastOutcome);
    return{ok:true,action:"add",rule:preview.rule,cost:preview.cost,forecast:preview.forecast,detail:cn.lastOutcome};
  }
  function timeCost(mode){
    return mode==="slow"?{parts:2,lucidity:1}:mode==="fast"?{parts:2,lucidity:0}:
      mode==="rewind"?{parts:2,lucidity:1}:{parts:0,lucidity:0};
  }
  function timeConfig(state){
    const tm=ensureLayers(state).time;
    if(tm.enabled&&timeUnlocked(state))tm.unlockedEver=true;
    return{enabled:tm.enabled,unlocked:timeUnlocked(state),mode:tm.mode,
      def:(own(TIME_MODES,tm.mode)?TIME_MODES[tm.mode]:undefined),ballsLeft:tm.ballsLeft,rewindLeft:tm.rewindLeft,
      decisions:tm.decisions,interventions:tm.interventions,failures:tm.failures,
      recoveries:tm.recoveries,changes:tm.changes,refused:tm.refused,rewinds:tm.rewinds,
      partsFromFast:tm.partsFromFast,awaitingRecovery:tm.awaitingRecovery,lastOutcome:tm.lastOutcome,
      catalog:TIME_MODE_IDS.map(id=>({...TIME_MODES[id],active:tm.mode===id,cost:timeCost(id)}))};
  }
  function previewTimeChange(state,change){
    const layers=ensureLayers(state),tm=layers.time;
    if(!tm.enabled)return{ok:false,reason:"Warstwa czasu jest wyłączona w prototypie."};
    if(!timeUnlocked(state))return{ok:false,reason:"Czas otworzy się z konstytucją po śnie/Kompilatorze, po 9 prestiżach albo przy 2000 Iskrach."};
    const mode=typeof change==="string"?change.replace(/^mode:/,""):change&&(change.mode||change.id);
    const def=own(TIME_MODES,mode)?(own(TIME_MODES,mode)?TIME_MODES[mode]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznany tryb czasu."};
    const cost=timeCost(mode);
    const canAfford=state.parts>=cost.parts&&layers.dreams.lucidity>=cost.lucidity;
    return{ok:true,mode,def,cost,canAfford,active:tm.mode===mode,
      detail:`${def.glyph} ${def.name}: ${def.desc} Efekt: ${def.effect}, przez 35 ręcznych kulek. `+
        `Koszt: ${cost.parts} części i ${cost.lucidity} Świadomości snu. Automatyka i offline nie zużywają ani nie farmią czasu. `+
        `Czas zwykły i odmowa zostają strategią; zmiana w trakcie serii zastępuje tryb jawnie.`};
  }
  function applyTimeChange(state,change){
    const layers=ensureLayers(state),tm=layers.time;
    if(!tm.enabled)return{ok:false,reason:"Warstwa czasu jest wyłączona w prototypie."};
    if(!timeUnlocked(state))return{ok:false,reason:"Czas otworzy się z konstytucją po śnie/Kompilatorze, po 9 prestiżach albo przy 2000 Iskrach."};
    const raw=typeof change==="string"?change:change&&change.action?change.action+(change.mode?":"+change.mode:""):"";
    if(raw==="refuse"||raw==="manual"||raw==="normal"||raw==="mode:normal"){
      if(tm.mode!=="normal"&&raw!=="normal"&&raw!=="mode:normal")
        return{ok:false,reason:"Tryb czasu jest aktywny: wróć do czasu zwykłego albo dokończ serię."};
      if(tm.mode==="normal"&&tm.manualBalls-tm.manualBallsAtRefuse<35&&tm.refused>0)
        return{ok:false,reason:"Czas zwykły już zapisany na tę serię: bez spamu decyzji."};
      tm.mode="normal";tm.ballsLeft=0;tm.rewindLeft=0;
      tm.decisions++;tm.refused++;tm.unlockedEver=true;tm.manualBallsAtRefuse=tm.manualBalls;
      tm.lastOutcome="Czas zwykły: seria bez spowolnienia, przyspieszenia i cofnięć, bez kary.";
      emitEvent(state,"time.refused","player",tm.lastOutcome);
      return{ok:true,action:"refuse",mode:"normal",detail:tm.lastOutcome};
    }
    const preview=previewTimeChange(state,raw);
    if(!preview.ok)return preview;
    if(preview.active)return{ok:false,reason:`${preview.def.name} już działa: zostało ${tm.ballsLeft} ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Tryb kosztuje ${preview.cost.parts} części i ${preview.cost.lucidity} Świadomości snu. Masz ${state.parts} i ${layers.dreams.lucidity}.`};
    state.parts-=preview.cost.parts;layers.dreams.lucidity-=preview.cost.lucidity;
    tm.mode=preview.mode;tm.ballsLeft=35;tm.rewindLeft=preview.mode==="rewind"?1:0;
    tm.decisions++;tm.changes++;tm.unlockedEver=true;
    tm.lastOutcome=`Czas zmieniony: ${preview.detail}`;
    emitEvent(state,"time.changed","player",tm.lastOutcome);
    return{ok:true,action:"mode",mode:preview.mode,cost:preview.cost,detail:tm.lastOutcome};
  }
  function advanceConstitutionTime(state,outcome,ctx){
    const layers=ensureLayers(state),cn=layers.constitution,tm=layers.time;
    if(!outcome||outcome.automated||outcome.countsForContract===false)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    let detail=null;
    if(tm.enabled&&timeUnlocked(state)){
      tm.manualBalls++;
      if(tm.mode!=="normal"&&(tm.ballsLeft>0||outcome.reserved)){
        if(!outcome.reserved)tm.ballsLeft--;
        if(tm.mode==="slow"){state.heat=clamp(state.heat-2,0,100);tm.interventions++;}
        else if(tm.mode==="fast"){state.heat=clamp(state.heat+2,0,100);tm.interventions++;
          if(tm.manualBalls%14===0){state.parts+=1;tm.partsFromFast++;}}
        if(tm.ballsLeft<=0){const doneMode=tm.mode;tm.mode="normal";tm.rewindLeft=0;
          tm.lastOutcome=`Tryb ${(own(TIME_MODES,doneMode)?TIME_MODES[doneMode]:undefined).name} wygasł po serii: czas zwykły, bez kary za nieobecność.`;
          detail=tm.lastOutcome;emitEvent(state,"time.expired","time",detail);}
      }
    }
    if(!cn.enabled||!constitutionUnlocked(state))return detail?{ok:true,detail}:null;
    cn.manualBalls++;
    if(cn.lastSlot===slot)cn.lastSlotStreak++;else{cn.lastSlot=slot;cn.lastSlotStreak=1;}
    if(!cn.rules.length)return detail?{ok:true,detail}:null;
    const finished=[];
    for(const r of cn.rules){
      if(outcome.reserved){if(!r.inFlight)continue;r.inFlight--;}
      const def=(own(CONSTITUTION_RULES,r.id)?CONSTITUTION_RULES[r.id]:undefined);
      if(!r.slots.includes(slot))r.slots.push(slot);
      let hit=false,breach=false;
      if(r.id==="cool_head"){hit=heat<60;breach=heat>=85;}
      else if(r.id==="open_routes"){hit=(outcome.topologyEdges||[]).length>=2;breach=slot===3&&!hit&&heat>=75;}
      else if(r.id==="no_monoculture"){hit=false;breach=cn.lastSlotStreak>=4;}
      else if(r.id==="edge_rights"){hit=slot===0||slot===6;breach=slot===3&&heat>=75;}
      else if(r.id==="edge_rights"){state.parts+=Math.ceil(rewardParts/3);bonus=` Bonus krawędzi: +${Math.ceil(rewardParts/3)} części.`;}else if(r.id==="chain_oath"){hit=!!(ctx&&ctx.chainResult&&ctx.chainResult.result==="success");
        breach=!!(ctx&&ctx.chainResult&&ctx.chainResult.result==="break"&&(ctx.chainResult.before||0)>=4);}
      if(hit)r.hits++;
      if(r.id==="no_monoculture")r.hits=r.slots.length;
      if(breach){
        if(tm.enabled&&tm.mode==="rewind"&&tm.rewindLeft>0){
          tm.rewindLeft--;tm.rewinds++;tm.interventions++;
          if(layers.chain.enabled)layers.chain.value=clamp(layers.chain.value+2,0,12);
          tm.lastOutcome=`Cofnięcie czasu: naruszenie ${def.name} skasowane, łańcuch +2. Zostało ${tm.ballsLeft} kulek trybu.`;
          detail=tm.lastOutcome;emitEvent(state,"time.rewound","time",detail);
        }else r.breaches++;
      }
      if(!outcome.reserved)r.progress++;
      if(r.breaches>def.maxBreaches||r.progress>=35)finished.push(r);
    }
    for(const r of finished){
      const def=(own(CONSTITUTION_RULES,r.id)?CONSTITUTION_RULES[r.id]:undefined);
      cn.rules=cn.rules.filter(x=>x!==r);
      const fulfilled=r.hits>=def.target&&r.breaches<=def.maxBreaches;
      if(fulfilled){
        const rewardParts=Math.max(4,12-Math.floor(cn.fulfilled/3)*2);cn.fulfilled++;cn.legitimacy=clamp(cn.legitimacy+3,0,99);state.parts+=rewardParts;layers.contractClauses.precedent=clamp(layers.contractClauses.precedent+2,0,99);let bonus="";if(r.id==="cool_head"){layers.dreams.lucidity=clamp(layers.dreams.lucidity+2,0,12);state.parts+=Math.ceil(rewardParts/2);bonus=` Bonus chłodu: +${Math.ceil(rewardParts/2)} części, +2 Świadomości snu.`;}else if(r.id==="open_routes"){layers.topology.binder=clamp((layers.topology.binder||0)+4,0,999);state.parts+=Math.ceil(rewardParts/2);bonus=` Bonus tras: +${Math.ceil(rewardParts/2)} części, +4 Spoiwa.`;}else if(r.id==="edge_rights"){state.parts+=Math.ceil(rewardParts/3);bonus=` Bonus krawędzi: +${Math.ceil(rewardParts/3)} części.`;}else if(r.id==="chain_oath"){layers.contractClauses.precedent=clamp(layers.contractClauses.precedent+2,0,99);bonus=" Bonus łańcucha: +2 Precedensy.";}
        let recovered=false;
        if(cn.awaitingRecovery){cn.recoveries++;cn.awaitingRecovery=false;recovered=true;}
        cn.lastOutcome=`${def.name} spełniony: ${r.hits}/${def.target} trafień, naruszenia ${r.breaches}/${def.maxBreaches} `+
          `(prognoza ${Math.round(r.forecast)}%). +3 Legitymacji, +${rewardParts} części, +2 Precedensy.${bonus}${recovered?" Powrót po złamanym artykule zaliczony.":""}`;
        emitEvent(state,"constitution.fulfilled","constitution",cn.lastOutcome);
      }else{
        cn.broken++;cn.failures++;cn.awaitingRecovery=true;
        cn.lastOutcome=`${def.name} złamany: ${r.hits}/${def.target} trafień, naruszenia ${r.breaches}/${def.maxBreaches} `+
          `(prognoza ${Math.round(r.forecast)}%). Build bez strat; powrót to spełnienie kolejnego artykułu albo nowelizacja.`;
        emitEvent(state,"constitution.broken","constitution",cn.lastOutcome);
      }
      detail=cn.lastOutcome;
    }
    return detail?{ok:true,detail}:null;
  }

  // P12: kolaps + atlas. Kolaps to seria 35 recznych kulek pod nowym
  // prawem; sukces odkrywa wpis atlasu, porazka jest miekka. Atlas daje
  // wybor na serie, nie automatyczna premie. Offline/automatyka nie farmia.
  function collapseUnlocked(state){
    const layers=ensureLayers(state);
    return layers.collapse.unlockedEver||layers.constitution.fulfilled>=1||
      layers.constitution.legitimacy>=3||(state.prestiges||0)>=10||(state.sparks||0)>=2600;
  }
  function atlasUnlocked(state){
    const layers=ensureLayers(state);
    return layers.atlas.unlockedEver||collapseUnlocked(state);
  }
  function collapseForecast(state,lawId){
    const layers=ensureLayers(state),heat=state.heat||0;
    let chance={cool_collapse:heat<45?72:heat>80?18:48,
      route_collapse:layers.topology.edges.length>=3?46:layers.topology.edges.length?26:2,
      edge_collapse:28,diversity_collapse:56}[lawId]||40;
    if(layers.time.mode==="slow"&&lawId==="cool_collapse")chance+=8;
    if(layers.factions.faction==="weavers"&&lawId==="route_collapse")chance+=8;
    return clamp(Math.round(chance),2,92);
  }
  function collapseCost(){return{parts:4,precedent:1};} // Debug11: bylo 6/2, odmowa wygrywala 32/80
  function collapseConfig(state){
    const cl=ensureLayers(state).collapse;
    if(cl.enabled&&collapseUnlocked(state))cl.unlockedEver=true;
    return{enabled:cl.enabled,unlocked:collapseUnlocked(state),
      active:cl.active?{...cl.active,slots:[...cl.active.slots],def:(own(COLLAPSE_LAWS,cl.active.id)?COLLAPSE_LAWS[cl.active.id]:undefined)}:null,
      collapses:cl.collapses,decisions:cl.decisions,interventions:cl.interventions,
      failures:cl.failures,recoveries:cl.recoveries,refused:cl.refused,
      awaitingRecovery:cl.awaitingRecovery,lastOutcome:cl.lastOutcome,
      catalog:COLLAPSE_LAW_IDS.map(id=>({...COLLAPSE_LAWS[id],
        active:!!(cl.active&&cl.active.id===id),forecast:collapseForecast(state,id),
        cost:collapseCost()}))};
  }
  function previewCollapse(state,choice){
    const layers=ensureLayers(state),cl=layers.collapse;
    if(!cl.enabled)return{ok:false,reason:"Warstwa kolapsu jest wyłączona w prototypie."};
    if(!collapseUnlocked(state))return{ok:false,reason:"Kolaps otworzy się po spełnionym artykule, przy 3 Legitymacji, po 10 prestiżach albo przy 2600 Iskrach."};
    const id=typeof choice==="string"?choice.replace(/^collapse:/,""):choice&&(choice.id||choice.law);
    const def=own(COLLAPSE_LAWS,id)?(own(COLLAPSE_LAWS,id)?COLLAPSE_LAWS[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznane prawo kolapsu."};
    const cost=collapseCost(),forecast=collapseForecast(state,id);
    const canAfford=state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent;
    return{ok:true,law:id,def,cost,forecast,canAfford,active:!!(cl.active&&cl.active.id===id),
      keeps:"atlas, blueprinty, Legitymacja, build i konto zostają",
      loses:`koszt ${cost.parts} części i ${cost.precedent} Precedensów; tryb czasu wraca do zwykłego, ciepło startuje z 35%`,
      detail:`${def.glyph} ${def.name}: PRAWO ${def.law}; warunek: ${def.condition}, cel ${def.target} trafień w 35 ręcznych kulkach. `+
        `ZOSTAJE: atlas, blueprinty, Legitymacja, build i konto. ZNIKA: koszt ${cost.parts} części i ${cost.precedent} Precedensów, `+
        `tryb czasu wraca do zwykłego, ciepło startuje z 35%. Prognoza spełnienia ok. ${forecast}%. `+
        `Sukces: +${Math.max(3,def.reward-Math.floor(cl.collapses/3)*2)} części (maleje przy powtarzaniu), +2 Legitymacji i wpis atlasu ${(own(ATLAS_ENTRIES,def.entry)?ATLAS_ENTRIES[def.entry]:undefined).name} jako wybór. `+
        `Porażka nie kasuje buildu ani atlasu; brak kolapsu i odmowa zostają strategią.`};
  }
  function applyCollapse(state,choice){
    const layers=ensureLayers(state),cl=layers.collapse;
    if(!cl.enabled)return{ok:false,reason:"Warstwa kolapsu jest wyłączona w prototypie."};
    if(!collapseUnlocked(state))return{ok:false,reason:"Kolaps otworzy się po spełnionym artykule, przy 3 Legitymacji, po 10 prestiżach albo przy 2600 Iskrach."};
    const raw=typeof choice==="string"?choice:choice&&choice.action?choice.action+(choice.id?":"+choice.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(cl.active)return{ok:false,reason:"Kolaps jest aktywny: dokończ serię nowego prawa. Odmowa dotyczy braku kolapsu."};
      if(cl.manualBalls-cl.manualBallsAtRefuse<35&&cl.refused>0)
        return{ok:false,reason:"Odmowa kolapsu już zapisana na tę serię: obecny świat bez spamu decyzji."};
      cl.decisions++;cl.refused++;cl.unlockedEver=true;cl.manualBallsAtRefuse=cl.manualBalls;
      cl.lastOutcome="Odmowa kolapsu: obecny świat i build zostają, bez kary. Prawa zmienisz, gdy sam wybierzesz kolaps.";
      emitEvent(state,"collapse.refused","player",cl.lastOutcome);
      return{ok:true,action:"refuse",detail:cl.lastOutcome};
    }
    const preview=previewCollapse(state,raw);
    if(!preview.ok)return preview;
    if(cl.active)return{ok:false,reason:`${(own(COLLAPSE_LAWS,cl.active.id)?COLLAPSE_LAWS[cl.active.id]:undefined).name} już trwa: ${cl.active.progress}/35 ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Kolaps kosztuje ${preview.cost.parts} części i ${preview.cost.precedent} Precedensów. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
    state.parts-=preview.cost.parts;
    layers.contractClauses.precedent-=preview.cost.precedent;
    if(layers.time.enabled){layers.time.mode="normal";layers.time.ballsLeft=0;layers.time.rewindLeft=0;}
    state.heat=35;
    cl.active={id:preview.law,progress:0,hits:0,slots:[],forecast:preview.forecast};
    cl.decisions++;cl.unlockedEver=true;
    cl.lastOutcome=`Kolaps rozpoczęty: ${preview.detail}`;
    emitEvent(state,"collapse.started","player",cl.lastOutcome);
    return{ok:true,action:"collapse",law:preview.law,cost:preview.cost,forecast:preview.forecast,detail:cl.lastOutcome};
  }
  function atlasConfig(state){
    const at=ensureLayers(state).atlas;
    if(at.enabled&&atlasUnlocked(state))at.unlockedEver=true;
    return{enabled:at.enabled,unlocked:atlasUnlocked(state),entries:[...at.entries],
      active:at.active?{...at.active,slots:[...at.active.slots],def:(own(ATLAS_ENTRIES,at.active.id)?ATLAS_ENTRIES[at.active.id]:undefined)}:null,
      decisions:at.decisions,interventions:at.interventions,failures:at.failures,
      recoveries:at.recoveries,applied:at.applied,refused:at.refused,
      awaitingRecovery:at.awaitingRecovery,lastOutcome:at.lastOutcome,
      catalog:ATLAS_ENTRY_IDS.map(id=>({...ATLAS_ENTRIES[id],
        discovered:at.entries.includes(id),active:!!(at.active&&at.active.id===id),
        cost:{parts:2}}))};
  }
  function previewAtlasEntry(state,entryId){
    const layers=ensureLayers(state),at=layers.atlas;
    if(!at.enabled)return{ok:false,reason:"Warstwa atlasu jest wyłączona w prototypie."};
    if(!atlasUnlocked(state))return{ok:false,reason:"Atlas otworzy się z kolapsem po artykule/Legitymacji, po 10 prestiżach albo przy 2600 Iskrach."};
    const id=typeof entryId==="string"?entryId.replace(/^entry:/,""):entryId&&(entryId.id||entryId.entry);
    const def=own(ATLAS_ENTRIES,id)?(own(ATLAS_ENTRIES,id)?ATLAS_ENTRIES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznany wpis atlasu."};
    const discovered=at.entries.includes(id),cost={parts:2};
    return{ok:true,entry:id,def,cost,discovered,canAfford:discovered&&state.parts>=cost.parts,
      active:!!(at.active&&at.active.id===id),
      detail:`${def.glyph} ${def.name}: ${def.desc} Efekt przez 35 ręcznych kulek: ${def.effect}. `+
        `Koszt włączenia: ${cost.parts} części. ${discovered?"Wpis odkryty w atlasie.":`Wpis nieodkryty: najpierw spełnij ${(own(COLLAPSE_LAWS,def.from)?COLLAPSE_LAWS[def.from]:undefined).name}.`} `+
        `Atlas zachowuje różnorodność jako wybór, nie automatyczną premię; brak wpisu i odmowa zostają strategią.`};
  }
  function applyAtlasEntry(state,entryId){
    const layers=ensureLayers(state),at=layers.atlas;
    if(!at.enabled)return{ok:false,reason:"Warstwa atlasu jest wyłączona w prototypie."};
    if(!atlasUnlocked(state))return{ok:false,reason:"Atlas otworzy się z kolapsem po artykule/Legitymacji, po 10 prestiżach albo przy 2600 Iskrach."};
    const raw=typeof entryId==="string"?entryId:entryId&&entryId.action?entryId.action+(entryId.id?":"+entryId.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(at.active)return{ok:false,reason:"Wpis atlasu jest aktywny: dokończ serię. Odmowa dotyczy braku wpisu."};
      if(at.manualBalls-at.manualBallsAtRefuse<35&&at.refused>0)
        return{ok:false,reason:"Odmowa atlasu już zapisana na tę serię: bez spamu decyzji."};
      at.decisions++;at.refused++;at.unlockedEver=true;at.manualBallsAtRefuse=at.manualBalls;
      at.lastOutcome="Odmowa atlasu: odkrycia zostają w atlasie, seria bez wpisu i bez kary.";
      emitEvent(state,"atlas.refused","player",at.lastOutcome);
      return{ok:true,action:"refuse",detail:at.lastOutcome};
    }
    const preview=previewAtlasEntry(state,raw);
    if(!preview.ok)return preview;
    if(!preview.discovered)return{ok:false,reason:`${preview.def.name} jest nieodkryty: najpierw spełnij ${(own(COLLAPSE_LAWS,preview.def.from)?COLLAPSE_LAWS[preview.def.from]:undefined).name}. Atlas nie daje premii bez odkrycia.`};
    if(at.active)return{ok:false,reason:`${(own(ATLAS_ENTRIES,at.active.id)?ATLAS_ENTRIES[at.active.id]:undefined).name} już działa: ${at.active.progress}/35 ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Wpis atlasu kosztuje ${preview.cost.parts} części. Masz ${state.parts}.`};
    state.parts-=preview.cost.parts;
    at.active={id:preview.entry,progress:0,hits:0,slots:[]};
    at.decisions++;at.applied++;at.unlockedEver=true;
    at.lastOutcome=`Wpis atlasu włączony: ${preview.detail}`;
    emitEvent(state,"atlas.applied","player",at.lastOutcome);
    return{ok:true,action:"entry",entry:preview.entry,cost:preview.cost,detail:at.lastOutcome};
  }
  function advanceCollapseAtlas(state,outcome,ctx){
    const layers=ensureLayers(state),cl=layers.collapse,at=layers.atlas;
    if(!outcome||outcome.automated||outcome.countsForContract===false)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    const edges=(outcome.topologyEdges||[]).length;
    let detail=null;
    if(at.enabled&&atlasUnlocked(state)){
      at.manualBalls++;
      if(at.active&&(!outcome.reserved||at.active.inFlight)){
        const a=at.active;if(outcome.reserved)a.inFlight--;if(!outcome.reserved)a.progress++;
        if(a.id==="atlas_cool"){state.heat=clamp(state.heat-1,0,100);at.interventions++;
          if(heat<60){a.hits++;if(a.hits%14===0)state.parts+=1;}}
        else if(a.id==="atlas_route"&&edges>=2){a.hits++;at.interventions++;
          if(a.hits%5===0&&layers.topology.enabled)layers.topology.binder=clamp(layers.topology.binder+1,0,999);}
        else if(a.id==="atlas_edge"&&(slot===0||slot===6)){a.hits++;at.interventions++;
          if(a.hits%3===0&&layers.fields.enabled)layers.fields.shards=clamp(layers.fields.shards+1,0,999);}
        else if(a.id==="atlas_diversity"&&!a.slots.includes(slot)){a.slots.push(slot);a.hits++;
          if(a.hits%2===0)state.parts+=1;at.interventions++;}
        if(a.progress>=35){
          at.active=null;
          let recovered=false;
          if(at.awaitingRecovery){at.recoveries++;at.awaitingRecovery=false;recovered=true;}
          at.lastOutcome=`${(own(ATLAS_ENTRIES,a.id)?ATLAS_ENTRIES[a.id]:undefined).name} zakończył serię: trafienia ${a.hits}. Wpis zostaje w atlasie jako wybór na kolejną serię.${recovered?" Powrót po porażce zaliczony.":""}`;
          detail=at.lastOutcome;emitEvent(state,"atlas.expired","atlas",detail);
        }
      }
    }
    if(!cl.enabled||!collapseUnlocked(state))return detail?{ok:true,detail}:null;
    cl.manualBalls++;
    if(!cl.active)return detail?{ok:true,detail}:null;
    const a=cl.active,def=(own(COLLAPSE_LAWS,a.id)?COLLAPSE_LAWS[a.id]:undefined);
    if(outcome.reserved){if(!a.inFlight)return detail?{ok:true,detail}:null;a.inFlight--;}
    if(!a.slots.includes(slot))a.slots.push(slot);
    let hit=false;
    if(a.id==="cool_collapse")hit=heat<60;
    else if(a.id==="route_collapse")hit=edges>=2;
    else if(a.id==="edge_collapse")hit=slot===0||slot===6;
    if(hit)a.hits++;
    if(a.id==="diversity_collapse")a.hits=a.slots.length;
    if(!outcome.reserved)a.progress++;
    if(a.progress>=35){
      cl.active=null;
      const fulfilled=a.hits>=def.target;
      if(fulfilled){
        const collapseReward=Math.max(3,def.reward-Math.floor(cl.collapses/3)*2);cl.collapses++;state.parts+=collapseReward;
        if(layers.constitution.enabled)layers.constitution.legitimacy=clamp(layers.constitution.legitimacy+2,0,99);
        const isNew=!at.entries.includes(def.entry)&&
          !(at.archived&&at.archived.entries.includes(def.entry));
        // Debug10: wpis odkryty przy wylaczonym atlasie trafia do archiwum,
        // inaczej re-enable nadpisywal entries i odkrycie znikalo.
        if(isNew){if(at.archived&&!at.enabled)at.archived.entries.push(def.entry);
          else at.entries.push(def.entry);}
        let recovered=false;
        if(cl.awaitingRecovery){cl.recoveries++;cl.awaitingRecovery=false;recovered=true;}
        cl.lastOutcome=`${def.name} spełniony: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). `+
          `+${collapseReward} części, +2 Legitymacji${isNew?`, nowy wpis atlasu: ${(own(ATLAS_ENTRIES,def.entry)?ATLAS_ENTRIES[def.entry]:undefined).name}`:", wpis atlasu już znany"}.`+
          `${recovered?" Powrót po złym kolapsie zaliczony.":""}`;
        emitEvent(state,"collapse.fulfilled","collapse",cl.lastOutcome);
      }else{
        cl.failures++;cl.awaitingRecovery=true;
        if(at.enabled)at.awaitingRecovery=true;
        cl.lastOutcome=`${def.name} niespełniony: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). `+
          `Build, konto i atlas bez strat; powrót to kolejny kolaps albo wpis atlasu w następnej serii.`;
        emitEvent(state,"collapse.failed","collapse",cl.lastOutcome);
      }
      detail=cl.lastOutcome;
    }
    return detail?{ok:true,detail}:null;
  }


  // P13: rynek + pogoda. Epoka = 35 recznych kulek; ceny i pogoda
  // zapowiedziane przed seria, nastepna epoka jawna. Offline daje raport,
  // nie transakcje ani odblokowania; automatyka nie rusza epoki.
  function marketUnlocked(state){
    const layers=ensureLayers(state);
    return layers.market.unlockedEver||layers.collapse.collapses>=1||
      layers.atlas.applied>=1||(state.prestiges||0)>=11||(state.sparks||0)>=3200;
  }
  function weatherUnlocked(state){
    const layers=ensureLayers(state);
    return layers.weather.unlockedEver||marketUnlocked(state);
  }
  function marketPriceAt(epoch){
    const h=Math.sin((epoch+1)*127.1+223*311.7)*43758.5453;
    const frac=h-Math.floor(h);
    const sell=12+Math.round(frac*28);
    return{sell,buy:sell+3};
  }
  function marketForecastAt(epoch){
    // Debug12: nastepna cena to prognoza z bledem +-6, nie pewnik:
    // dokladna zapowiedz dawala bezryzykowy arbitraz miedzy epokami.
    const actual=marketPriceAt(epoch).sell;
    const h=Math.sin((epoch+1)*57.3+223*91.7)*24634.6345;
    const err=Math.round((h-Math.floor(h))*12)-6;
    return clamp(actual+err,8,48);
  }
  function weatherKindAt(epoch){
    const h=Math.sin((epoch+1)*269.5+227*183.3)*28001.8384;
    const frac=h-Math.floor(h);
    return WEATHER_KIND_IDS[Math.floor(frac*WEATHER_KIND_IDS.length)%WEATHER_KIND_IDS.length];
  }
  function marketPrices(state){
    const mk=ensureLayers(state).market,base=marketPriceAt(mk.epoch),impact=clamp(int(mk.impact,0),-6,6);
    const cur={sell:Math.max(4,base.sell+impact),buy:Math.max(6,base.buy+impact)},nextSell=marketForecastAt(mk.epoch+1),next={sell:nextSell,buy:nextSell+3};
    return{epoch:mk.epoch,ballsLeft:mk.ballsLeft,partsSell:cur.sell,partsBuy:cur.buy,impact,
      nextSell:next.sell,nextBuy:next.buy,trend:next.sell>cur.sell?"rośnie":next.sell<cur.sell?"spada":"stoi",
      tradesLeft:mk.tradesLeft,lot:5};
  }
  function weatherForecast(state){
    const wt=ensureLayers(state).weather;
    return{epoch:wt.epoch,ballsLeft:wt.ballsLeft,current:weatherKindAt(wt.epoch),
      next:weatherKindAt(wt.epoch+1),stance:wt.stance};
  }
  function marketConfig(state){
    const mk=ensureLayers(state).market;
    if(mk.enabled&&marketUnlocked(state))mk.unlockedEver=true;
    mk.prices=marketPrices(state);
    return{enabled:mk.enabled,unlocked:marketUnlocked(state),prices:mk.prices,
      epoch:mk.epoch,ballsLeft:mk.ballsLeft,tradesLeft:mk.tradesLeft,trades:mk.trades,
      hedge:mk.hedge?{...mk.hedge}:null,decisions:mk.decisions,interventions:mk.interventions,
      failures:mk.failures,recoveries:mk.recoveries,refused:mk.refused,refusedEpoch:mk.refusedEpoch,tradedEpoch:mk.tradedEpoch,
      awaitingRecovery:mk.awaitingRecovery,lastOutcome:mk.lastOutcome};
  }
  function previewMarket(state){
    const layers=ensureLayers(state),mk=layers.market;
    if(!mk.enabled)return{ok:false,reason:"Warstwa rynku jest wyłączona w prototypie."};
    if(!marketUnlocked(state))return{ok:false,reason:"Rynek otworzy się po kolapsie, wpisie atlasu, po 11 prestiżach albo przy 3200 Iskrach."};
    const pr=marketPrices(state);mk.prices=pr;
    const refused=mk.refusedEpoch===mk.epoch;
    return{ok:true,prices:pr,refused,refusedEpoch:mk.refusedEpoch,tradedEpoch:mk.tradedEpoch,
      canSell:!refused&&mk.tradesLeft>0&&state.parts>=5,
      canBuy:!refused&&mk.tradesLeft>0&&state.coins>=pr.partsBuy*5,
      canHedge:!refused&&!mk.hedge&&mk.tradesLeft>0&&state.parts>=1,
      detail:`Rynek epoki ${pr.epoch}: sprzedaż części ${pr.partsSell} monet/szt., kupno ${pr.partsBuy} monet/szt. `+
        `(spread ${pr.partsBuy-pr.partsSell}), paczka 5 części, transakcji w epoce zostało ${pr.tradesLeft}/3, `+
        `epoka kończy się za ${pr.ballsLeft} ręcznych kulek. Następna epoka (prognoza ±6, nie pewnik): sprzedaż ~${pr.nextSell}, kupno ~${pr.nextBuy} (trend: ${pr.trend}). `+
        `Zabezpieczenie kosztuje 1 część i przy zmianie epoki płaci różnicę ×3, jeśli cena sprzedaży spadnie. `+
        `Trzymanie części i odmowa zostają strategią; offline daje raport, nie transakcje.`};
  }
  function applyMarketChoice(state,choice){
    const layers=ensureLayers(state),mk=layers.market;
    if(!mk.enabled)return{ok:false,reason:"Warstwa rynku jest wyłączona w prototypie."};
    if(!marketUnlocked(state))return{ok:false,reason:"Rynek otworzy się po kolapsie, wpisie atlasu, po 11 prestiżach albo przy 3200 Iskrach."};
    const raw=typeof choice==="string"?choice:choice&&(choice.action||choice.id)||"";
    const pr=marketPrices(state);mk.prices=pr;
    if(raw==="refuse"||raw==="hold"||raw==="manual"){
      if(mk.tradedEpoch===mk.epoch)
        return{ok:false,reason:"W tej epoce była już transakcja: odmowa oznacza brak transakcji, nie liczy się po handlu."};
      if(mk.refusedEpoch===mk.epoch||(mk.manualBalls-mk.manualBallsAtRefuse<35&&mk.refused>0))
        return{ok:false,reason:"Trzymanie części już zapisane na tę epokę: bez spamu decyzji."};
      mk.decisions++;mk.refused++;mk.refusedEpoch=mk.epoch;mk.unlockedEver=true;mk.manualBallsAtRefuse=mk.manualBalls;
      mk.lastOutcome=`Rynek: trzymasz części w epoce ${pr.epoch} (sprzedaż ${pr.partsSell}, następna ${pr.nextSell}). Bez kary.`;
      emitEvent(state,"market.refused","player",mk.lastOutcome);
      return{ok:true,action:"refuse",prices:pr,detail:mk.lastOutcome};
    }
    if(raw==="sell"||raw==="buy"){
      if(mk.refusedEpoch===mk.epoch)return{ok:false,reason:"Odmówiłeś transakcji w tej epoce: handel wraca w następnej epoce."};
      if(mk.tradesLeft<=0)return{ok:false,reason:"Limit 3 transakcji w epoce wyczerpany: ceny zmienią się po serii, arbitraż bez kosztu nie działa."};
      if(raw==="sell"&&state.parts<5)return{ok:false,reason:`Sprzedaż paczki wymaga 5 części. Masz ${state.parts}.`};
      if(raw==="buy"&&state.coins<pr.partsBuy*5)return{ok:false,reason:`Kupno paczki kosztuje ${pr.partsBuy*5} monet. Masz ${state.coins}.`};
      let coinsDelta=0;
      if(raw==="sell"){state.parts-=5;coinsDelta=pr.partsSell*5;state.coins+=coinsDelta;trackCoinSource(state,"market",coinsDelta);}
      else{state.coins-=pr.partsBuy*5;coinsDelta=-pr.partsBuy*5;state.parts+=5;}
      mk.tradesLeft--;mk.trades++;mk.tradedEpoch=mk.epoch;mk.impact=clamp((mk.impact||0)+(raw==="sell"?-2:2),-6,6);mk.decisions++;mk.interventions++;mk.unlockedEver=true;
      mk.lastTrade={kind:raw,price:raw==="sell"?pr.partsSell:pr.partsBuy,epoch:mk.epoch};
      mk.lastOutcome=raw==="sell"
        ?`Rynek: sprzedano 5 części po ${pr.partsSell} = +${coinsDelta} monet. Transakcji w epoce zostało ${mk.tradesLeft}.`
        :`Rynek: kupiono 5 części po ${pr.partsBuy} = ${coinsDelta} monet. Transakcji w epoce zostało ${mk.tradesLeft}.`;
      emitEvent(state,"market.trade","player",mk.lastOutcome);
      return{ok:true,action:raw,prices:pr,coinsDelta,detail:mk.lastOutcome};
    }
    if(raw==="hedge"){
      if(mk.refusedEpoch===mk.epoch)return{ok:false,reason:"Odmówiłeś transakcji w tej epoce: zabezpieczenie wraca w następnej epoce."};
      if(mk.hedge)return{ok:false,reason:`Zabezpieczenie już działa na cenę ${mk.hedge.price}: jedno na epokę.`};
      if(mk.tradesLeft<=0)return{ok:false,reason:"Limit 3 transakcji w epoce wyczerpany: zabezpieczenie też jest transakcją."};
      if(state.parts<1)return{ok:false,reason:`Zabezpieczenie kosztuje 1 część. Masz ${state.parts}.`};
      state.parts-=1;mk.tradesLeft--;mk.tradedEpoch=mk.epoch;mk.hedge={price:pr.partsSell,epoch:mk.epoch};
      mk.decisions++;mk.interventions++;mk.unlockedEver=true;
      mk.lastOutcome=`Rynek: zabezpieczenie ceny sprzedaży ${pr.partsSell} za 1 część. Przy zmianie epoki rynek dopłaci różnicę ×3, jeśli cena spadnie (następna prognoza ${pr.nextSell}).`;
      emitEvent(state,"market.hedge","player",mk.lastOutcome);
      return{ok:true,action:"hedge",prices:pr,detail:mk.lastOutcome};
    }
    return{ok:false,reason:"Nieznany wybór rynku: sell, buy, hedge albo refuse."};
  }
  function weatherConfig(state){
    const wt=ensureLayers(state).weather;
    if(wt.enabled&&weatherUnlocked(state))wt.unlockedEver=true;
    wt.forecast=weatherForecast(state);
    return{enabled:wt.enabled,unlocked:weatherUnlocked(state),forecast:wt.forecast,
      current:(own(WEATHER_KINDS,wt.forecast.current)?WEATHER_KINDS[wt.forecast.current]:undefined),next:(own(WEATHER_KINDS,wt.forecast.next)?WEATHER_KINDS[wt.forecast.next]:undefined),
      stance:wt.stance,stanceDef:(own(WEATHER_STANCES,wt.stance)?WEATHER_STANCES[wt.stance]:undefined),epoch:wt.epoch,ballsLeft:wt.ballsLeft,
      decisions:wt.decisions,interventions:wt.interventions,failures:wt.failures,
      recoveries:wt.recoveries,refused:wt.refused,awaitingRecovery:wt.awaitingRecovery,
      lastOutcome:wt.lastOutcome,
      catalog:WEATHER_STANCE_IDS.map(id=>({...WEATHER_STANCES[id],active:wt.stance===id}))};
  }
  function previewWeather(state){
    const layers=ensureLayers(state),wt=layers.weather;
    if(!wt.enabled)return{ok:false,reason:"Warstwa pogody jest wyłączona w prototypie."};
    if(!weatherUnlocked(state))return{ok:false,reason:"Pogoda otworzy się z rynkiem po kolapsie/atlasie, po 11 prestiżach albo przy 3200 Iskrach."};
    const fc=weatherForecast(state);wt.forecast=fc;
    const cur=(own(WEATHER_KINDS,fc.current)?WEATHER_KINDS[fc.current]:undefined),next=(own(WEATHER_KINDS,fc.next)?WEATHER_KINDS[fc.next]:undefined);
    return{ok:true,forecast:fc,current:cur,next,
      detail:`Pogoda epoki ${fc.epoch}: ${cur.glyph} ${cur.name} — ${cur.desc} Ryzyko: ${cur.risk}. `+
        `Epoka kończy się za ${fc.ballsLeft} ręcznych kulek; następna: ${next.glyph} ${next.name}. `+
        `Postawy: `+WEATHER_STANCE_IDS.filter(id=>id!=="none").map(id=>{
          const d=WEATHER_STANCES[id];
          return `${d.name.toLowerCase()} ${d.cost.parts?d.cost.parts+" części":"za darmo"} (${d.effect})`;}).join(", ")+
        `, brak postawy bez kary. Automatyka i offline nie farmią pogody.`};
  }
  function applyWeatherChoice(state,choice){
    const layers=ensureLayers(state),wt=layers.weather;
    if(!wt.enabled)return{ok:false,reason:"Warstwa pogody jest wyłączona w prototypie."};
    if(!weatherUnlocked(state))return{ok:false,reason:"Pogoda otworzy się z rynkiem po kolapsie/atlasie, po 11 prestiżach albo przy 3200 Iskrach."};
    const raw=typeof choice==="string"?choice.replace(/^stance:/,""):choice&&(choice.stance||choice.id||choice.action)||"";
    const id=raw==="refuse"||raw==="manual"?"none":raw;
    const def=own(WEATHER_STANCES,id)?(own(WEATHER_STANCES,id)?WEATHER_STANCES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznana postawa pogodowa."};
    if(wt.stance===id){
      if(id==="none"&&wt.manualBalls-wt.manualBallsAtRefuse<35&&wt.refused>0)
        return{ok:false,reason:"Brak postawy już zapisany na tę epokę: bez spamu decyzji."};
      if(id!=="none")return{ok:false,reason:`${def.name} już działa w tej epoce.`};
    }
    if(state.parts<def.cost.parts)return{ok:false,reason:`Postawa ${def.name} kosztuje ${def.cost.parts} części. Masz ${state.parts}.`};
    state.parts-=def.cost.parts;
    wt.stance=id;wt.unlockedEver=true;
    // Debug10: darmowy cykl ride<->none farmil decyzje i odblokowywal P14
    // bez kulki. Zmiana postawy zawsze wolna (nie wiezi w ride), ale
    // decyzja/odmowa liczy sie raz na 35 recznych kulek.
    if(wt.manualBalls-(wt.manualBallsAtDecision==null?-999:wt.manualBallsAtDecision)>=35){
      wt.decisions++;wt.manualBallsAtDecision=wt.manualBalls;
      if(id==="none"){wt.refused++;wt.manualBallsAtRefuse=wt.manualBalls;}
    }
    const pv=previewWeather(state);
    wt.lastOutcome=`Pogoda: postawa ${def.name} (${def.effect}). ${pv.detail}`;
    emitEvent(state,"weather.stance","player",wt.lastOutcome);
    return{ok:true,action:id,stance:id,cost:def.cost,forecast:wt.forecast,detail:wt.lastOutcome};
  }
  function advanceMarketWeather(state,outcome,ctx){
    const layers=ensureLayers(state),mk=layers.market,wt=layers.weather;
    if(!outcome||outcome.automated||outcome.countsForContract===false)return null;
    const heat=num(outcome.heatAtSettle,state.heat||0);
    let detail=null;
    if(wt.enabled&&weatherUnlocked(state)){
      wt.manualBalls++;
      const kind=weatherKindAt(wt.epoch);
      if(kind==="heatwave"||kind==="storm")state.heat=clamp(state.heat+1,0,100);
      else if(kind==="frost")state.heat=clamp(state.heat-1,0,100);
      else if(kind==="aurora"&&(outcome.fieldCrossings||0)>0&&layers.fields.enabled){
        layers.fields.shards=clamp(layers.fields.shards+1,0,999);wt.interventions++;}
      if(wt.stance==="shelter"){state.heat=clamp(state.heat-2,0,100);wt.interventions++;
        if(wt.manualBalls%10===0)state.parts+=1;}
      else if(wt.stance==="ride"){state.heat=clamp(state.heat+6,0,100);wt.interventions++;
        if((kind==="storm"||kind==="heatwave")&&wt.manualBalls%24===0)state.parts+=1;}
      else if(wt.stance==="anchor"){state.heat=clamp(state.heat-1,0,100);wt.interventions++;
        if(wt.manualBalls%7===0&&layers.fields.enabled)layers.fields.shards=clamp(layers.fields.shards+1,0,999);}
      if(heat>=(wt.stance==="ride"?90:95)&&!wt.epochFailed&&(wt.stance==="ride"||kind==="heatwave")){
        wt.epochFailed=true;wt.failures++;wt.awaitingRecovery=true;
        wt.lastOutcome=`Pogoda ${(own(WEATHER_KINDS,kind)?WEATHER_KINDS[kind]:undefined).name}: seria przegrzana przy postawie ${(own(WEATHER_STANCES,wt.stance)?WEATHER_STANCES[wt.stance]:undefined).name}. Build bez strat; powrót to schronienie/kotwica w kolejnej epoce.`;
        detail=wt.lastOutcome;emitEvent(state,"weather.failed","weather",detail);
      }
      if(!outcome.reserved)wt.ballsLeft--;
      if(wt.ballsLeft<=0){
        const doneStance=wt.stance,wasFailed=wt.epochFailed;
        wt.epoch++;wt.ballsLeft=35;wt.stance="none";wt.epochFailed=false;
        wt.forecast=weatherForecast(state);
        if(wt.awaitingRecovery&&!wasFailed&&(doneStance==="shelter"||doneStance==="anchor")){
          wt.recoveries++;wt.awaitingRecovery=false;
          wt.lastOutcome=`Pogoda: epoka ${wt.epoch} (${(own(WEATHER_KINDS,wt.forecast.current)?WEATHER_KINDS[wt.forecast.current]:undefined).name}), powrót po przegrzanej serii zaliczony postawą ${(own(WEATHER_STANCES,doneStance)?WEATHER_STANCES[doneStance]:undefined).name}.`;
        }else wt.lastOutcome=`Pogoda: nowa epoka ${wt.epoch}: ${(own(WEATHER_KINDS,wt.forecast.current)?WEATHER_KINDS[wt.forecast.current]:undefined).name}, następna ${(own(WEATHER_KINDS,wt.forecast.next)?WEATHER_KINDS[wt.forecast.next]:undefined).name}. Wybierz postawę albo graj bez niej.`;
        detail=wt.lastOutcome;emitEvent(state,"weather.epoch","weather",detail);
      }
    }
    if(mk.enabled&&marketUnlocked(state)){
      mk.manualBalls++;if(!outcome.reserved)mk.ballsLeft--;
      if(mk.ballsLeft<=0){
        const old=marketPriceAt(mk.epoch),next=marketPriceAt(mk.epoch+1);
        let hedgePay=0;
        if(mk.hedge){hedgePay=Math.max(0,mk.hedge.price-next.sell)*3;state.coins+=hedgePay;mk.hedge=null;}
        if(mk.lastTrade&&mk.lastTrade.epoch===mk.epoch){
          const bad=(mk.lastTrade.kind==="sell"&&next.sell>mk.lastTrade.price+8)||
            (mk.lastTrade.kind==="buy"&&next.buy<mk.lastTrade.price-8);
          const good=(mk.lastTrade.kind==="sell"&&next.sell<mk.lastTrade.price)||
            (mk.lastTrade.kind==="buy"&&next.buy>mk.lastTrade.price);
          if(bad){mk.failures++;mk.awaitingRecovery=true;}
          else if(good&&mk.awaitingRecovery){mk.recoveries++;mk.awaitingRecovery=false;}
        }
        mk.epoch++;mk.ballsLeft=35;mk.tradesLeft=3;mk.impact=0;mk.prices=marketPrices(state);
        mk.lastOutcome=`Rynek: nowa epoka ${mk.epoch}, sprzedaż ${mk.prices.partsSell}, kupno ${mk.prices.partsBuy}, następna sprzedaż ${mk.prices.nextSell}.`+
          (hedgePay?` Zabezpieczenie dopłaciło ${hedgePay} monet.`:"")+
          (mk.awaitingRecovery?" Ostatnia transakcja była zła względem nowej ceny; build bez strat, powrót to trafiona decyzja w kolejnej epoce.":"");
        detail=mk.lastOutcome;emitEvent(state,"market.epoch","market",detail);
      }
    }
    return detail?{ok:true,detail}:null;
  }


  // P14: orbity + echa + wszechswiaty. Serie 35 recznych kulek, prawa
  // jawne przed wyborem, porazka miekka, offline/automatyka nie farmia.
  function orbitsUnlocked(state){
    const layers=ensureLayers(state);
    return layers.orbits.unlockedEver||layers.market.trades>=1||
      layers.weather.decisions>=2||(state.prestiges||0)>=12||(state.sparks||0)>=4000;
  }
  function echoesUnlocked(state){
    const layers=ensureLayers(state);
    return layers.echoes.unlockedEver||orbitsUnlocked(state);
  }
  function universesUnlocked(state){
    const layers=ensureLayers(state);
    return layers.universes.unlockedEver||orbitsUnlocked(state);
  }
  function seriesForecast(state,kind,id){
    const layers=ensureLayers(state),heat=state.heat||0;
    const table=kind==="orbit"
      ?{low_orbit:heat<55?62:34,edge_orbit:28,
        route_orbit:layers.topology.edges.length>=3?46:layers.topology.edges.length?26:2,
        hot_orbit:heat>55?64:30}
      :{repeat_echo:34,diversity_echo:56,chain_echo:44,cool_echo:heat<45?72:heat>80?18:48};
    return clamp(Math.round(table[id]||40),2,92);
  }
  function orbitCost(){return{parts:3,precedent:1};} // Debug11: bylo 4/1
  function echoCost(){return{parts:2,precedent:1};} // Debug11: bylo 3/1
  function universeCost(){return{parts:3,precedent:1};} // Debug11: bylo 5/2, odmowa 24/80
  function orbitsConfig(state){
    const ob=ensureLayers(state).orbits;
    if(ob.enabled&&orbitsUnlocked(state))ob.unlockedEver=true;
    return{enabled:ob.enabled,unlocked:orbitsUnlocked(state),
      active:ob.active?{...ob.active,slots:[...ob.active.slots],def:(own(ORBITS,ob.active.id)?ORBITS[ob.active.id]:undefined)}:null,
      decisions:ob.decisions,interventions:ob.interventions,failures:ob.failures,
      recoveries:ob.recoveries,completed:ob.completed,refused:ob.refused,
      awaitingRecovery:ob.awaitingRecovery,lastOutcome:ob.lastOutcome,
      catalog:ORBIT_IDS.map(id=>({...ORBITS[id],active:!!(ob.active&&ob.active.id===id),
        forecast:seriesForecast(state,"orbit",id),cost:orbitCost()}))};
  }
  function previewOrbit(state,orbitId){
    const layers=ensureLayers(state),ob=layers.orbits;
    if(!ob.enabled)return{ok:false,reason:"Warstwa orbit jest wyłączona w prototypie."};
    if(!orbitsUnlocked(state))return{ok:false,reason:"Orbity otworzą się po transakcji rynku, 2 decyzjach pogody, po 12 prestiżach albo przy 4000 Iskrach."};
    const id=typeof orbitId==="string"?orbitId.replace(/^orbit:/,""):orbitId&&(orbitId.id||orbitId.orbit);
    const def=own(ORBITS,id)?(own(ORBITS,id)?ORBITS[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznana orbita."};
    const cost=orbitCost(),forecast=seriesForecast(state,"orbit",id);
    return{ok:true,orbit:id,def,cost,forecast,
      canAfford:state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent,
      active:!!(ob.active&&ob.active.id===id),
      detail:`${def.glyph} ${def.name}: ${def.desc} Efekt przez 35 ręcznych kulek: ${def.effect}. `+
        `Warunek: ${def.condition}, cel ${def.target} trafień. Prognoza ok. ${forecast}%. `+
        `Koszt: ${cost.parts} części i ${cost.precedent} Precedens. Sukces: części maleją przy powtarzaniu (8→3). `+
        `Porażka bez kasowania buildu; brak orbity i odmowa zostają strategią.`};
  }
  function applyOrbit(state,orbitId){
    const layers=ensureLayers(state),ob=layers.orbits;
    if(!ob.enabled)return{ok:false,reason:"Warstwa orbit jest wyłączona w prototypie."};
    if(!orbitsUnlocked(state))return{ok:false,reason:"Orbity otworzą się po transakcji rynku, 2 decyzjach pogody, po 12 prestiżach albo przy 4000 Iskrach."};
    const raw=typeof orbitId==="string"?orbitId:orbitId&&orbitId.action?orbitId.action+(orbitId.id?":"+orbitId.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(ob.active)return{ok:false,reason:"Orbita jest aktywna: dokończ serię. Odmowa dotyczy braku orbity."};
      if(ob.manualBalls-ob.manualBallsAtRefuse<35&&ob.refused>0)
        return{ok:false,reason:"Odmowa orbity już zapisana na tę serię: bez spamu decyzji."};
      ob.decisions++;ob.refused++;ob.unlockedEver=true;ob.manualBallsAtRefuse=ob.manualBalls;
      ob.lastOutcome="Odmowa orbity: seria na obecnych prawach, bez kary.";
      emitEvent(state,"orbits.refused","player",ob.lastOutcome);
      return{ok:true,action:"refuse",detail:ob.lastOutcome};
    }
    const preview=previewOrbit(state,raw);
    if(!preview.ok)return preview;
    if(ob.active)return{ok:false,reason:`${(own(ORBITS,ob.active.id)?ORBITS[ob.active.id]:undefined).name} już trwa: ${ob.active.progress}/35 ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Orbita kosztuje ${preview.cost.parts} części i ${preview.cost.precedent} Precedens. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
    state.parts-=preview.cost.parts;layers.contractClauses.precedent-=preview.cost.precedent;
    ob.active={id:preview.orbit,progress:0,hits:0,slots:[],forecast:preview.forecast};
    ob.decisions++;ob.unlockedEver=true;
    ob.lastOutcome=`Orbita wybrana: ${preview.detail}`;
    emitEvent(state,"orbits.started","player",ob.lastOutcome);
    return{ok:true,action:"orbit",orbit:preview.orbit,cost:preview.cost,forecast:preview.forecast,detail:ob.lastOutcome};
  }
  function echoesConfig(state){
    const ec=ensureLayers(state).echoes;
    if(ec.enabled&&echoesUnlocked(state))ec.unlockedEver=true;
    return{enabled:ec.enabled,unlocked:echoesUnlocked(state),
      active:ec.active?{...ec.active,slots:[...ec.active.slots],def:(own(ECHOES,ec.active.id)?ECHOES[ec.active.id]:undefined)}:null,
      decisions:ec.decisions,interventions:ec.interventions,failures:ec.failures,
      recoveries:ec.recoveries,completed:ec.completed,refused:ec.refused,
      awaitingRecovery:ec.awaitingRecovery,lastOutcome:ec.lastOutcome,
      catalog:ECHO_IDS.map(id=>({...ECHOES[id],active:!!(ec.active&&ec.active.id===id),
        forecast:seriesForecast(state,"echo",id),cost:echoCost()}))};
  }
  function previewEcho(state,echoId){
    const layers=ensureLayers(state),ec=layers.echoes;
    if(!ec.enabled)return{ok:false,reason:"Warstwa ech jest wyłączona w prototypie."};
    if(!echoesUnlocked(state))return{ok:false,reason:"Echa otworzą się z orbitami po rynku/pogodzie, po 12 prestiżach albo przy 4000 Iskrach."};
    const id=typeof echoId==="string"?echoId.replace(/^echo:/,""):echoId&&(echoId.id||echoId.echo);
    const def=own(ECHOES,id)?(own(ECHOES,id)?ECHOES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznane echo."};
    const cost=echoCost(),forecast=seriesForecast(state,"echo",id);
    return{ok:true,echo:id,def,cost,forecast,
      canAfford:state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent,
      active:!!(ec.active&&ec.active.id===id),
      detail:`${def.glyph} ${def.name}: ${def.desc} Warunek przez 35 ręcznych kulek: ${def.condition}, cel ${def.target} trafień. `+
        `Prognoza ok. ${forecast}%. Koszt: ${cost.parts} części i ${cost.precedent} Precedens. `+
        `Sukces: części maleją przy powtarzaniu (8→3) i +1 Legitymacji. Porażka bez kasowania buildu; brak echa i odmowa zostają strategią.`};
  }
  function applyEcho(state,echoId){
    const layers=ensureLayers(state),ec=layers.echoes;
    if(!ec.enabled)return{ok:false,reason:"Warstwa ech jest wyłączona w prototypie."};
    if(!echoesUnlocked(state))return{ok:false,reason:"Echa otworzą się z orbitami po rynku/pogodzie, po 12 prestiżach albo przy 4000 Iskrach."};
    const raw=typeof echoId==="string"?echoId:echoId&&echoId.action?echoId.action+(echoId.id?":"+echoId.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(ec.active)return{ok:false,reason:"Echo jest aktywne: dokończ serię. Odmowa dotyczy braku echa."};
      if(ec.manualBalls-ec.manualBallsAtRefuse<35&&ec.refused>0)
        return{ok:false,reason:"Odmowa echa już zapisana na tę serię: bez spamu decyzji."};
      ec.decisions++;ec.refused++;ec.unlockedEver=true;ec.manualBallsAtRefuse=ec.manualBalls;
      ec.lastOutcome="Odmowa echa: seria bez pamięci echa, bez kary.";
      emitEvent(state,"echoes.refused","player",ec.lastOutcome);
      return{ok:true,action:"refuse",detail:ec.lastOutcome};
    }
    const preview=previewEcho(state,raw);
    if(!preview.ok)return preview;
    if(ec.active)return{ok:false,reason:`${(own(ECHOES,ec.active.id)?ECHOES[ec.active.id]:undefined).name} już trwa: ${ec.active.progress}/35 ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Echo kosztuje ${preview.cost.parts} części i ${preview.cost.precedent} Precedens. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
    state.parts-=preview.cost.parts;layers.contractClauses.precedent-=preview.cost.precedent;
    ec.active={id:preview.echo,progress:0,hits:0,slots:[],forecast:preview.forecast};
    ec.decisions++;ec.unlockedEver=true;
    ec.lastOutcome=`Echo wybrane: ${preview.detail}`;
    emitEvent(state,"echoes.started","player",ec.lastOutcome);
    return{ok:true,action:"echo",echo:preview.echo,cost:preview.cost,forecast:preview.forecast,detail:ec.lastOutcome};
  }
  function universesConfig(state){
    const un=ensureLayers(state).universes;
    if(un.enabled&&universesUnlocked(state))un.unlockedEver=true;
    return{enabled:un.enabled,unlocked:universesUnlocked(state),active:un.active,
      activeDef:(own(UNIVERSES,un.active)?UNIVERSES[un.active]:undefined),decisions:un.decisions,interventions:un.interventions,
      failures:un.failures,recoveries:un.recoveries,changes:un.changes,refused:un.refused,
      awaitingRecovery:un.awaitingRecovery,lastOutcome:un.lastOutcome,
      cooldownLeft:Math.max(0,35-(un.manualBalls-un.lastChangeManualBalls)),
      catalog:UNIVERSE_IDS.map(id=>({...UNIVERSES[id],active:un.active===id,
        cost:id==="home"?{parts:0,precedent:0}:universeCost()}))};
  }
  function previewUniverse(state,universeId){
    const layers=ensureLayers(state),un=layers.universes;
    if(!un.enabled)return{ok:false,reason:"Warstwa wszechświatów jest wyłączona w prototypie."};
    if(!universesUnlocked(state))return{ok:false,reason:"Wszechświaty otworzą się z orbitami po rynku/pogodzie, po 12 prestiżach albo przy 4000 Iskrach."};
    const id=typeof universeId==="string"?universeId.replace(/^universe:/,""):universeId&&(universeId.id||universeId.universe);
    const def=own(UNIVERSES,id)?(own(UNIVERSES,id)?UNIVERSES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznany wszechświat."};
    const cost=id==="home"?{parts:0,precedent:0}:universeCost();
    const cooldownLeft=Math.max(0,35-(un.manualBalls-un.lastChangeManualBalls));
    return{ok:true,universe:id,def,cost,cooldownLeft,active:un.active===id,
      canAfford:state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent,
      detail:`${def.glyph} ${def.name}: PRAWO ${def.law}. Efekt: ${def.effect}. ${def.desc} `+
        `Koszt zmiany: ${cost.parts} części i ${cost.precedent} Precedensów; kolejna zmiana po 35 ręcznych kulkach`+
        `${cooldownLeft?` (zostało ${cooldownLeft})`:""}. Prawa zmieniają fizykę/ryzyko/akcje, nie tylko liczby. `+
        `Obecny wszechświat i odmowa zostają strategią; powrót do domowego jest darmowy po cooldownie.`};
  }
  function applyUniverse(state,universeId){
    const layers=ensureLayers(state),un=layers.universes;
    if(!un.enabled)return{ok:false,reason:"Warstwa wszechświatów jest wyłączona w prototypie."};
    if(!universesUnlocked(state))return{ok:false,reason:"Wszechświaty otworzą się z orbitami po rynku/pogodzie, po 12 prestiżach albo przy 4000 Iskrach."};
    const raw=typeof universeId==="string"?universeId:universeId&&universeId.action?universeId.action+(universeId.id?":"+universeId.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(un.active!=="home")return{ok:false,reason:"Jesteś w innym wszechświecie: wróć do domowego po cooldownie albo graj na jego prawach."};
      if(un.manualBalls-un.manualBallsAtRefuse<35&&un.refused>0)
        return{ok:false,reason:"Odmowa wszechświata już zapisana na tę serię: domowe prawa bez spamu decyzji."};
      un.decisions++;un.refused++;un.unlockedEver=true;un.manualBallsAtRefuse=un.manualBalls;
      un.lastOutcome="Odmowa wszechświata: domowe prawa zostają, bez kary.";
      emitEvent(state,"universes.refused","player",un.lastOutcome);
      return{ok:true,action:"refuse",universe:"home",detail:un.lastOutcome};
    }
    const preview=previewUniverse(state,raw);
    if(!preview.ok)return preview;
    if(preview.active)return{ok:false,reason:`${preview.def.name} już obowiązuje.`};
    if(preview.cooldownLeft>0)return{ok:false,reason:`Zmiana wszechświata ma cooldown 35 ręcznych kulek: zostało ${preview.cooldownLeft}. Obecne prawa działają dalej.`};
    if(!preview.canAfford)return{ok:false,reason:`Zmiana wszechświata kosztuje ${preview.cost.parts} części i ${preview.cost.precedent} Precedensów. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
    state.parts-=preview.cost.parts;layers.contractClauses.precedent-=preview.cost.precedent;
    un.active=preview.universe;un.decisions++;un.changes++;un.unlockedEver=true;
    un.lastChangeManualBalls=un.manualBalls;
    let recovered=false;
    if(un.awaitingRecovery){un.recoveries++;un.awaitingRecovery=false;recovered=true;}
    un.lastOutcome=`Wszechświat zmieniony: ${preview.detail}${recovered?" Powrót po złym wszechświecie zaliczony.":""}`;
    emitEvent(state,"universes.changed","player",un.lastOutcome);
    return{ok:true,action:"universe",universe:preview.universe,cost:preview.cost,detail:un.lastOutcome};
  }
  function advanceOrbitsEchoesUniverses(state,outcome,ctx){
    const layers=ensureLayers(state),ob=layers.orbits,ec=layers.echoes,un=layers.universes;
    if(!outcome||outcome.automated||outcome.countsForContract===false)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    const edges=(outcome.topologyEdges||[]).length;
    let detail=null;
    if(un.enabled&&universesUnlocked(state)){
      un.manualBalls++;
      // Debug13: wszechswiat nie jest darmowy na zawsze - upkeep co serie 35.
      if(un.active!=="home"&&un.manualBalls-(un.lastChangeManualBalls||0)>0&&(un.manualBalls-(un.lastChangeManualBalls||0))%35===0){
        if(state.parts>=2){state.parts-=2;un.lastOutcome="Upkeep wszechświata: -2 części za kolejną serię 35 kulek.";}
        else{un.active="home";un.lastChangeManualBalls=un.manualBalls;un.lastOutcome="Brak części na upkeep wszechświata: powrót do domowych praw, bez kary.";}
        detail=un.lastOutcome;emitEvent(state,"universes.upkeep","universes",detail);
      }
      if(un.active==="inverted"){
        if(slot===0||slot===6){un.interventions++;if(un.manualBalls%3===0)state.parts+=1;}
        else if(slot===3)state.heat=clamp(state.heat+2,0,100);
      }else if(un.active==="cold"){state.heat=clamp(state.heat-2,0,100);un.interventions++;
        if(heat<60&&un.manualBalls%14===0)state.parts+=1;}
      else if(un.active==="route"){
        if(edges>=2){un.interventions++;for(const id of Object.keys(layers.topology.loads))layers.topology.loads[id]=Math.max(0,layers.topology.loads[id]*0.7-0.1);
          if(un.manualBalls%4===0&&layers.topology.enabled)
          layers.topology.binder=clamp(layers.topology.binder+1,0,999);
          if(un.manualBalls%10===0)state.parts+=1;}
        else if(slot===3)state.heat=clamp(state.heat+1,0,100);
      }else if(un.active==="fragile"){state.heat=clamp(state.heat+2,0,100);un.interventions++;
        if(un.manualBalls%12===0)state.parts+=1;
        if(heat>=95&&!un.awaitingRecovery){un.failures++;un.awaitingRecovery=true;
          un.lastOutcome="Wszechświat kruchy przegrzał serię. Build i atlas bez strat; powrót to zmiana wszechświata po cooldownie.";
          detail=un.lastOutcome;emitEvent(state,"universes.failed","universes",detail);}}
    }
    if(ob.enabled&&orbitsUnlocked(state)){
      ob.manualBalls++;
      if(ob.active&&(!outcome.reserved||ob.active.inFlight)){
        const a=ob.active;if(outcome.reserved)a.inFlight--;const def=(own(ORBITS,a.id)?ORBITS[a.id]:undefined);
        if(!a.slots.includes(slot))a.slots.push(slot);
        let hit=false;
        if(a.id==="low_orbit"){hit=slot>=2&&slot<=4&&heat<70;state.heat=clamp(state.heat-1,0,100);ob.interventions++;}
        else if(a.id==="edge_orbit"){hit=slot===0||slot===6;state.heat=clamp(state.heat+1,0,100);ob.interventions++;
          if(hit&&a.hits%3===2&&layers.fields.enabled)layers.fields.shards=clamp(layers.fields.shards+1,0,999);}
        else if(a.id==="route_orbit"){hit=edges>=2;ob.interventions++;
          if(hit)for(const id of Object.keys(layers.topology.loads))layers.topology.loads[id]=Math.max(0,layers.topology.loads[id]*0.7-0.1);
          if(hit&&a.hits%5===4&&layers.topology.enabled)layers.topology.binder=clamp(layers.topology.binder+1,0,999);}
        else if(a.id==="hot_orbit"){hit=heat>=55;state.heat=clamp(state.heat+2,0,100);ob.interventions++;
          if(a.progress%10===9)state.parts+=1;}
        if(hit)a.hits++;
        if(!outcome.reserved)a.progress++;
        if(a.progress>=35){
          ob.active=null;
          if(a.hits>=def.target){const rp=Math.max(3,8-Math.floor(ob.completed/3)*2);ob.completed++;state.parts+=rp;
            let recovered=false;
            if(ob.awaitingRecovery){ob.recoveries++;ob.awaitingRecovery=false;recovered=true;}
            ob.lastOutcome=`${def.name} spełniona: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). +${rp} części.${recovered?" Powrót po złej orbicie zaliczony.":""}`;
            emitEvent(state,"orbits.fulfilled","orbits",ob.lastOutcome);
          }else{ob.failures++;ob.awaitingRecovery=true;
            ob.lastOutcome=`${def.name} niespełniona: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). Build bez strat; powrót to kolejna orbita albo odmowa.`;
            emitEvent(state,"orbits.failed","orbits",ob.lastOutcome);}
          detail=ob.lastOutcome;
        }
      }
    }
    if(ec.enabled&&echoesUnlocked(state)){
      ec.manualBalls++;
      if(ec.active&&(!outcome.reserved||ec.active.inFlight)){
        const a=ec.active;if(outcome.reserved)a.inFlight--;const def=(own(ECHOES,a.id)?ECHOES[a.id]:undefined);
        if(!a.slots.includes(slot))a.slots.push(slot);
        let hit=false;
        if(a.id==="repeat_echo")hit=ec.lastSlot===slot;
        else if(a.id==="chain_echo")hit=!!(ctx&&ctx.chainResult&&ctx.chainResult.result==="success");
        else if(a.id==="cool_echo")hit=heat<60;
        if(hit)a.hits++;
        if(a.id==="diversity_echo")a.hits=a.slots.length;
        if(!outcome.reserved)a.progress++;
        if(a.progress>=35){
          ec.active=null;
          if(a.hits>=def.target){const rp=Math.max(3,8-Math.floor(ec.completed/3)*2);ec.completed++;state.parts+=rp;
            if(layers.constitution.enabled)layers.constitution.legitimacy=clamp(layers.constitution.legitimacy+1,0,99);
            let recovered=false;
            if(ec.awaitingRecovery){ec.recoveries++;ec.awaitingRecovery=false;recovered=true;}
            ec.lastOutcome=`${def.name} spełnione: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). +${rp} części, +1 Legitymacji.${recovered?" Powrót po złym echu zaliczony.":""}`;
            emitEvent(state,"echoes.fulfilled","echoes",ec.lastOutcome);
          }else{ec.failures++;ec.awaitingRecovery=true;
            ec.lastOutcome=`${def.name} niespełnione: ${a.hits}/${def.target} trafień (prognoza ${Math.round(a.forecast)}%). Build bez strat; powrót to kolejne echo albo odmowa.`;
            emitEvent(state,"echoes.failed","echoes",ec.lastOutcome);}
          detail=ec.lastOutcome;
        }
      }
      ec.lastSlot=slot;
    }
    return detail?{ok:true,detail}:null;
  }


  // Boss Regulatora: seria 35 recznych kulek pod zapowiedziana regula.
  // Interwencje w serii: wentylacja, kotwica, skupienie. Offline i
  // automatyka nie wygrywaja bossa.
  function bossRegulatorUnlocked(state){
    const layers=ensureLayers(state);
    return layers.bossRegulator.unlockedEver||layers.universes.changes>=1||
      layers.orbits.completed>=1||(state.prestiges||0)>=13||(state.sparks||0)>=5000;
  }
  function regulatorForecast(state,ruleId){
    const heat=state.heat||0;
    const table={narrow_center:58,edge_tax:48,
      cool_cap:heat<45?64:heat>80?20:50,diversity_audit:52};
    return clamp(Math.round((table[ruleId]||40)+ensureLayers(state).bossRegulator.targetRelief*4),2,94);
  }
  function regulatorCost(){return{parts:8,precedent:4};}
  function bossRegulatorConfig(state){
    const br=ensureLayers(state).bossRegulator;
    if(br.enabled&&bossRegulatorUnlocked(state))br.unlockedEver=true;
    return{enabled:br.enabled,unlocked:bossRegulatorUnlocked(state),
      active:br.active?{...br.active,slots:[...br.active.slots],def:(own(REGULATOR_RULES,br.active.id)?REGULATOR_RULES[br.active.id]:undefined)}:null,
      decisions:br.decisions,interventions:br.interventions,failures:br.failures,
      recoveries:br.recoveries,wins:br.wins,refused:br.refused,targetRelief:br.targetRelief,
      awaitingRecovery:br.awaitingRecovery,lastOutcome:br.lastOutcome,
      catalog:REGULATOR_RULE_IDS.map(id=>({...REGULATOR_RULES[id],
        target:Math.max(1,(own(REGULATOR_RULES,id)?REGULATOR_RULES[id]:undefined).target-br.targetRelief),
        active:!!(br.active&&br.active.id===id),
        forecast:regulatorForecast(state,id),cost:regulatorCost()}))};
  }
  function previewBossRegulator(state,choice){
    const layers=ensureLayers(state),br=layers.bossRegulator;
    if(!br.enabled)return{ok:false,reason:"Warstwa Regulatora jest wyłączona w prototypie."};
    if(!bossRegulatorUnlocked(state))return{ok:false,reason:"Regulator otworzy się po zmianie wszechświata, ukończonej orbicie, po 13 prestiżach albo przy 5000 Iskrach."};
    const id=typeof choice==="string"?choice.replace(/^boss:/,""):choice&&(choice.id||choice.rule);
    const def=own(REGULATOR_RULES,id)?(own(REGULATOR_RULES,id)?REGULATOR_RULES[id]:undefined):null;
    if(!def)return{ok:false,reason:"Nieznana reguła Regulatora."};
    const cost=regulatorCost(),forecast=regulatorForecast(state,id);
    const target=Math.max(1,def.target-br.targetRelief);
    return{ok:true,rule:id,def,cost,forecast,target,
      canAfford:state.parts>=cost.parts&&layers.contractClauses.precedent>=cost.precedent,
      active:!!(br.active&&br.active.id===id),
      detail:`${def.glyph} ${def.name}: REGUŁA ${def.condition}, cel ${target} trafień w 35 ręcznych kulkach`+
        `${br.targetRelief?` (obniżony o ${br.targetRelief} po porażce — informacja zwrotna Regulatora)`:""}. `+
        `${def.desc} Prognoza ok. ${forecast}%. Koszt przyjęcia: ${cost.parts} części i ${cost.precedent} Precedensów. `+
        `Nagroda: +${Math.max(3,(id==="edge_tax"||id==="diversity_audit"?12:8)-Math.floor(br.wins/3)*2)} części (maleje przy powtarzaniu), +3 Precedensy, +2 Legitymacji. Interwencje w serii: wentylacja 3 części (-12% ciepła, maks. 3), `+
        `kotwica 2 Precedensy (+2 trafienia, raz), skupienie 3 części (następne trafienie liczy się podwójnie${id==="diversity_audit"?"; w audycie różnorodności niedostępne, bo trafienia to różne sloty":""}). `+
        `Odmowa bez kary i powrót później; porażka bez kasowania buildu, cel spada o 2 przy powrocie. Offline nie wygrywa bossa.`};
  }
  function applyBossRegulator(state,choice){
    const layers=ensureLayers(state),br=layers.bossRegulator;
    if(!br.enabled)return{ok:false,reason:"Warstwa Regulatora jest wyłączona w prototypie."};
    if(!bossRegulatorUnlocked(state))return{ok:false,reason:"Regulator otworzy się po zmianie wszechświata, ukończonej orbicie, po 13 prestiżach albo przy 5000 Iskrach."};
    const raw=typeof choice==="string"?choice:choice&&choice.action?choice.action+(choice.id?":"+choice.id:""):"";
    if(raw==="refuse"||raw==="manual"){
      if(br.active)return{ok:false,reason:"Regulator jest aktywny: dokończ serię albo użyj interwencji. Odmowa dotyczy braku bossa."};
      if(br.manualBalls-br.manualBallsAtRefuse<35&&br.refused>0)
        return{ok:false,reason:"Odmowa Regulatora już zapisana na tę serię: powrót później bez spamu decyzji."};
      br.decisions++;br.refused++;br.unlockedEver=true;br.manualBallsAtRefuse=br.manualBalls;
      br.lastOutcome="Odmowa Regulatora: boss czeka, bez kary. Wrócisz, gdy build będzie gotowy.";
      emitEvent(state,"bossRegulator.refused","player",br.lastOutcome);
      return{ok:true,action:"refuse",detail:br.lastOutcome};
    }
    if(raw.startsWith("intervene:")){
      const kind=raw.split(":")[1];
      if(!br.active)return{ok:false,reason:"Interwencja Regulatora działa tylko w aktywnej serii bossa."};
      const a=br.active;
      if(kind==="vent"){
        if(a.vents>=3)return{ok:false,reason:"Wentylacja Regulatora wyczerpana w tej serii (maks. 3)."};
        if(state.parts<3)return{ok:false,reason:`Wentylacja kosztuje 3 części. Masz ${state.parts}.`};
        state.parts-=3;a.vents++;state.heat=clamp(state.heat-12,0,100);
        br.decisions++;br.interventions++;
        br.lastOutcome=`Interwencja Regulatora: wentylacja -12% ciepła (teraz ${Math.round(state.heat)}%), zostało ${3-a.vents}. Seria ${a.progress}/35, trafienia ${a.hits}/${a.target}.`;
      }else if(kind==="anchor"){
        if(a.anchored)return{ok:false,reason:"Kotwica Regulatora już użyta w tej serii."};
        if(layers.contractClauses.precedent<2)return{ok:false,reason:`Kotwica kosztuje 2 Precedensy. Masz ${layers.contractClauses.precedent}.`};
        layers.contractClauses.precedent-=2;a.anchored=true;a.hits+=2;
        br.decisions++;br.interventions++;
        br.lastOutcome=`Interwencja Regulatora: kotwica +2 trafienia (${a.hits}/${a.target}). Seria ${a.progress}/35.`;
      }else if(kind==="focus"){
        if(a.id==="diversity_audit")return{ok:false,reason:"Skupienie nie działa w audycie różnorodności: trafienia to różne sloty, nie pojedyncze trafienie. Użyj kotwicy albo wentylacji."};
        if(a.focus>=1)return{ok:false,reason:"Skupienie Regulatora już czeka na następne trafienie."};
        if(state.parts<3)return{ok:false,reason:`Skupienie kosztuje 3 części. Masz ${state.parts}.`};
        state.parts-=3;a.focus=1;
        br.decisions++;br.interventions++;
        br.lastOutcome=`Interwencja Regulatora: skupienie — następne trafienie liczy się podwójnie. Seria ${a.progress}/35, trafienia ${a.hits}/${a.target}.`;
      }else return{ok:false,reason:"Nieznana interwencja Regulatora: vent, anchor albo focus."};
      emitEvent(state,"bossRegulator.intervention","player",br.lastOutcome);
      return{ok:true,action:"intervene",kind,detail:br.lastOutcome};
    }
    const preview=previewBossRegulator(state,raw);
    if(!preview.ok)return preview;
    if(br.active)return{ok:false,reason:`${(own(REGULATOR_RULES,br.active.id)?REGULATOR_RULES[br.active.id]:undefined).name} już trwa: ${br.active.progress}/35 ręcznych kulek.`};
    if(!preview.canAfford)return{ok:false,reason:`Regulator kosztuje ${preview.cost.parts} części i ${preview.cost.precedent} Precedensów. Masz ${state.parts} i ${layers.contractClauses.precedent}.`};
    state.parts-=preview.cost.parts;layers.contractClauses.precedent-=preview.cost.precedent;
    br.active={id:preview.rule,progress:0,hits:0,slots:[],forecast:preview.forecast,
      target:preview.target,vents:0,anchored:false,focus:0};
    br.decisions++;br.unlockedEver=true;
    br.lastOutcome=`Regulator przyjęty: ${preview.detail}`;
    emitEvent(state,"bossRegulator.started","player",br.lastOutcome);
    return{ok:true,action:"boss",rule:preview.rule,cost:preview.cost,forecast:preview.forecast,target:preview.target,detail:br.lastOutcome};
  }
  function advanceBossRegulator(state,outcome,ctx){
    const layers=ensureLayers(state),br=layers.bossRegulator;
    if(!outcome||outcome.automated||outcome.countsForContract===false)return null;
    if(!br.enabled||!bossRegulatorUnlocked(state))return null;
    br.manualBalls++;
    if(!br.active)return null;
    const slot=clamp(int(outcome.slotIndex,3),0,6),heat=num(outcome.heatAtSettle,state.heat||0);
    const a=br.active,def=(own(REGULATOR_RULES,a.id)?REGULATOR_RULES[a.id]:undefined);
    if(outcome.reserved){if(!a.inFlight)return null;a.inFlight--;}
    if(!a.slots.includes(slot))a.slots.push(slot);
    let hit=false;
    if(a.id==="narrow_center"){hit=slot===3;
      if(!hit){state.coins=Math.max(0,state.coins-2);br.interventions++;}}
    else if(a.id==="edge_tax"){hit=slot!==0&&slot!==6;
      if(!hit){state.coins=Math.max(0,state.coins-3);br.interventions++;}}
    else if(a.id==="cool_cap"){hit=heat<65;
      if(!hit){state.coins=Math.max(0,state.coins-2);br.interventions++;}}
    if(hit){a.hits+=a.focus?2:1;if(a.focus)a.focus=0;}
    if(a.id==="diversity_audit")a.hits=a.slots.length+(a.anchored?2:0);
    if(!outcome.reserved)a.progress++;
    if(a.progress<35)return null;
    br.active=null;
    if(a.hits>=a.target){
      const bossReward=Math.max(3,(a.id==="edge_tax"||a.id==="diversity_audit"?12:8)-Math.floor(br.wins/3)*2);br.wins++;state.parts+=bossReward;layers.contractClauses.precedent+=3;
      if(layers.constitution.enabled)layers.constitution.legitimacy=clamp(layers.constitution.legitimacy+2,0,99);
      let recovered=false;
      if(br.awaitingRecovery){br.recoveries++;br.awaitingRecovery=false;recovered=true;}
      br.targetRelief=0;
      br.lastOutcome=`Regulator pokonany (${def.name}): ${a.hits}/${a.target} trafień (prognoza ${Math.round(a.forecast)}%). `+
        `+${bossReward} części, +3 Precedensy, +2 Legitymacji.${recovered?" Powrót po porażce zaliczony.":""}`;
      emitEvent(state,"bossRegulator.won","bossRegulator",br.lastOutcome);
    }else{
      br.failures++;br.awaitingRecovery=true;
      br.targetRelief=clamp(br.targetRelief+2,0,4);
      br.lastOutcome=`Regulator wygrał (${def.name}): ${a.hits}/${a.target} trafień (prognoza ${Math.round(a.forecast)}%). `+
        `Build bez strat; informacja zwrotna: cel kolejnej próby spada o 2 (ulga ${br.targetRelief}), interwencje w serii zmieniają wynik.`;
      emitEvent(state,"bossRegulator.lost","bossRegulator",br.lastOutcome);
    }
    return{ok:true,detail:br.lastOutcome};
  }


  // P4: skala prestiżu. Paczka nie resetuje głównego biegu w kółko:
  // statystyczne cykle imperium rozwiązują się aktywną serią gracza,
  // a polityka decyduje o progach, bramkach i zachowaniu wcześniejszych warstw.
  function scaleUnlocked(state) {
    const layers=ensureLayers(state);
    return layers.scale.unlockedEver || layers.scale.cyclesDone>0 ||
      (state.prestiges||0)>=2 || (state.sparks||0)>=150 || layers.topology.routesDone>=3;
  }
  function scaleGate(state, policyId) {
    const layers=ensureLayers(state), pol=(own(SCALE_POLICIES,policyId||layers.scale.policy)?SCALE_POLICIES[policyId||layers.scale.policy]:undefined)||SCALE_POLICIES.guardian;
    const gates=new Set(pol.gates);
    if (gates.has("boss") && state.activeContract && state.activeContract.boss)
      return {id:"boss",reason:"Bramka: aktywny boss. Paczka stoi, żeby boss nie zniknął w statystyce."};
    if (gates.has("boss") && (state.signals||0)>=3)
      return {id:"boss",reason:"Bramka: boss etapu jest gotowy (3 sygnały). Pokonaj go albo zmień politykę na Sprintera tylko świadomie."};
    if (gates.has("mutation") && (state.mutationOffers||[]).length)
      return {id:"mutation",reason:"Bramka: wybór mutacji 1 z 3 czeka. Polityka nie wybiera mutacji za gracza."};
    if (gates.has("galaxy") && state.galaxy!=="none" && (state.stage||1)<5)
      return {id:"galaxy",reason:"Bramka: galaktyka biegu nie ma jeszcze bossa etapu 5. Paczka nie farmi Rdzeni."};
    if (gates.has("route") && layers.topology.route)
      return {id:"route",reason:"Bramka: kontrakt trasy jest aktywny. Dokończ trasę, paczka ruszy dalej."};
    if (gates.has("recursion") && layers.recursion.pending)
      return {id:"recursion",reason:"Bramka: decyzja głębi czeka. Wypłać albo nurkuj ręcznie."};
    return null;
  }
  function scaleModel(state, options) {
    const opts=options||{}, layers=ensureLayers(state), sc=layers.scale;
    const pol=(own(SCALE_POLICIES,opts.policy||sc.policy)?SCALE_POLICIES[opts.policy||sc.policy]:undefined)||SCALE_POLICIES.guardian;
    const threshold=SCALE_THRESHOLDS.includes(int(opts.threshold,sc.threshold))?int(opts.threshold,sc.threshold):pol.threshold;
    const bp=opts.blueprint||tableBlueprint(state,0);
    const topo=bp.topology||{};
    let base=7 + Math.min(4,Math.max(0,(state.stage||1)-1))*2.1 + Math.min(6,(state.contractsDone||0)/18) +
      Math.min(4,(state.prestiges||0)*0.08) + ((state.trees&&state.trees.sparks)||[]).length*0.55;
    if (bp.field) base += bp.field.law==="well"?1.1:bp.field.law==="mirror"?0.7:0.9;
    if (topo.edges&&topo.edges.length) base += Math.min(2.4,topo.edges.length*0.42);
    if (pol.id==="cartographer") base += topo.edges&&topo.edges.length>=3?0.8:-2.2;
    if (layers.recursion.slotChosen) base += 0.8;
    if (state.automation&&state.automation.unlocked) base += 0.7;
    if (state.galaxy&&state.galaxy!=="none") base += 1.2;
    if (hasNode(state,"sparks","spark_magnet")) base*=1.3;
    const thresholdFactor=1.12-threshold/140;
    const mean=clamp(base*pol.sparkFactor*thresholdFactor,1,30);
    const spread=Math.max(0.7,mean*pol.variance*(1.25-threshold/70));
    return {policy:pol,threshold,base,mean,median:clamp(mean-spread*0.12,1,30),
      p10:clamp(mean-spread*1.28,0,30),p90:clamp(mean+spread*1.28,0,30),
      progressNeed:pol.progressNeed,batch:pol.batch,blueprint:bp,
      ready:mean>=threshold*0.72, reason:mean>=threshold*0.72?"Model cyklu spełnia próg polityki.":
        `Model cyklu ${mean.toFixed(1)} Iskry jest poniżej progu ${threshold}. Obniż próg, popraw build/topologię albo wybierz Sprintera.`};
  }
  function simulatePrestigePack(state, options) {
    const opts=options||{}, count=clamp(int(opts.count,10),1,1000000);
    const model=scaleModel(state,opts), seed=int(opts.seed,state.rngStreams&&state.rngStreams.scale||67)||67;
    const rng=mulberry32(seed), values=[];
    let sparks=0;
    // Dla milionów nie alokujemy tablicy: momenty i kwantyle z modelu,
    // próbka tylko do walidacji rozkładu przy małych paczkach.
    const sampleN=Math.min(count,2000);
    for(let i=0;i<sampleN;i++){
      const v=clamp(model.mean+(rng()*2-1)*model.mean*model.policy.variance*1.4,0,40);
      values.push(v); if(count<=2000)sparks+=v;
    }
    if(count>2000)sparks=model.mean*count;
    values.sort((a,b)=>a-b);
    const at=q=>values[clamp(Math.floor(q*(values.length-1)),0,values.length-1)]||model.mean;
    const series=Math.ceil(count/(model.batch*(opts.packSize>=1000?10:opts.packSize>=100?4:opts.packSize>=10?2:1)));
    return {count,policy:model.policy.id,threshold:model.threshold,meanSparks:model.mean,
      medianSparks:count<=2000?at(0.5):model.median,p10Sparks:at(0.1),p90Sparks:at(0.9),
      sparks:Math.round(sparks),prestiges:count,series,manualBalls:series*model.progressNeed,
      cyclesCurrency:Math.floor(count/model.policy.cycleEvery),ready:model.ready,reason:model.reason,
      gate:scaleGate(state,model.policy.id)};
  }
  function scaleConfig(state) {
    const layers=ensureLayers(state),sc=layers.scale,model=scaleModel(state);
    return {enabled:sc.enabled,unlocked:scaleUnlocked(state),cycles:sc.cycles,
      policy:(own(SCALE_POLICIES,sc.policy)?SCALE_POLICIES[sc.policy]:undefined),policies:Object.values(SCALE_POLICIES),
      threshold:sc.threshold,packSize:sc.packSize,queueRemaining:sc.queueRemaining,
      queueTotal:sc.queueTotal,progress:sc.progress,progressNeed:model.progressNeed,
      packsDone:sc.packsDone,cyclesDone:sc.cyclesDone,prestigesFromPacks:sc.prestigesFromPacks,
      sparksFromPacks:sc.sparksFromPacks,gateStops:sc.gateStops,decisions:sc.decisions,
      policyChanges:sc.policyChanges,lastGate:sc.lastGate,lastReport:sc.lastReport,
      lastOutcome:sc.lastOutcome,model:{mean:model.mean,median:model.median,p10:model.p10,p90:model.p90,ready:model.ready,reason:model.reason},
      gate:scaleGate(state),forecast:simulatePrestigePack(state,{count:sc.packSize,packSize:sc.packSize})};
  }
  function applyScalePolicy(state, policyId, countDecision) {
    const layers=ensureLayers(state),sc=layers.scale,pol=(own(SCALE_POLICIES,policyId)?SCALE_POLICIES[policyId]:undefined);
    if(!pol)return{ok:false,reason:"Nieznana polityka skali prestiżu."};
    if(!sc.enabled)return{ok:false,reason:"Warstwa skali prestiżu jest wyłączona w prototypie."};
    if(!scaleUnlocked(state))return{ok:false,reason:"Skala prestiżu odblokuje się po 2 prestiżach, przy 150 Iskrach albo po 3 kontraktach tras."};
    const changed=sc.policy!==policyId;
    sc.policy=policyId; sc.unlockedEver=true;
    if(changed&&countDecision!==false){sc.decisions+=1;sc.policyChanges+=1;}
    layers.recursion.policy=pol.recursionPolicy;
    if(state.automation){state.automation.heatCap=pol.heatCap;state.automation.reserve=pol.reserve;}
    sc.lastOutcome=`Polityka imperium: ${pol.glyph} ${pol.name}. ${pol.desc}`;
    emitEvent(state,"policy.decision","player",sc.lastOutcome);
    return{ok:true,policy:pol,detail:sc.lastOutcome};
  }
  function setScaleThreshold(state, threshold) {
    const layers=ensureLayers(state),sc=layers.scale,t=int(threshold,0);
    if(!sc.enabled||!scaleUnlocked(state))return{ok:false,reason:"Skala prestiżu nie jest aktywna."};
    if(!SCALE_THRESHOLDS.includes(t))return{ok:false,reason:"Próg polityki to 8, 16 albo 28 Iskier modelu cyklu."};
    if(sc.threshold!==t){sc.threshold=t;sc.decisions+=1;sc.policyChanges+=1;}
    const model=scaleModel(state);
    sc.lastOutcome=`Próg paczki: ${t} Iskier. Model cyklu ${model.mean.toFixed(1)} Iskry, mediana ${model.median.toFixed(1)}. ${model.reason}`;
    emitEvent(state,"policy.decision","player",sc.lastOutcome);
    return{ok:true,threshold:t,model,detail:sc.lastOutcome};
  }
  function startPrestigePack(state, packSize) {
    const layers=ensureLayers(state),sc=layers.scale,size=int(packSize,sc.packSize);
    if(!sc.enabled)return{ok:false,reason:"Warstwa skali prestiżu jest wyłączona w prototypie."};
    if(!scaleUnlocked(state))return{ok:false,reason:"Skala prestiżu odblokuje się po 2 prestiżach, przy 150 Iskrach albo po 3 kontraktach tras."};
    if(!SCALE_PACKS.includes(size))return{ok:false,reason:"Paczka to 1, 10, 100 albo 1000 cykli."};
    if(sc.queueRemaining>0)return{ok:false,reason:`Paczka już działa: zostało ${sc.queueRemaining}/${sc.queueTotal} cykli.`};
    const cost=size>=1000?60:size>=100?8:0;
    const sparkCost=size>=1000?15000:size>=100?1000:size>=10?50:0;
    if(sc.cycles<cost)return{ok:false,reason:`Paczka ${size} wymaga ${cost} Cykli, masz ${sc.cycles}. Cykle daje ukończona paczka według polityki; mniejsza paczka jest tańsza.`};
    if((state.sparks||0)<sparkCost)return{ok:false,reason:`Paczka ${size} wymaga ${sparkCost} Iskier jako ujścia skali, masz ${state.sparks||0}. Mniejsza paczka kosztuje mniej.`};
    const forecast=simulatePrestigePack(state,{count:size,packSize:size});
    sc.cycles-=cost;state.sparks-=sparkCost;sc.packSize=size;sc.queueRemaining=size;sc.queueTotal=size;sc.progress=0;
    sc.unlockedEver=true;sc.decisions+=1;sc.lastGate=forecast.gate?forecast.gate.reason:null;
    sc.lastOutcome=`Paczka ${size} cykli uruchomiona polityką ${(own(SCALE_POLICIES,sc.policy)?SCALE_POLICIES[sc.policy]:undefined).name}. Prognoza: ok. ${forecast.sparks} Iskier, mediana ${forecast.medianSparks.toFixed(1)}/cykl, ok. ${forecast.manualBalls} ręcznych kulek aktywnej serii. Offline i automatyka nie rozwiązują cykli.`;
    emitEvent(state,"scale.pack_started","player",sc.lastOutcome);
    return{ok:true,packSize:size,cost,sparkCost,forecast,detail:sc.lastOutcome};
  }
  function resolveScaleCycles(state, wanted) {
    const layers=ensureLayers(state),sc=layers.scale,pol=(own(SCALE_POLICIES,sc.policy)?SCALE_POLICIES[sc.policy]:undefined);
    const count=Math.min(sc.queueRemaining,Math.max(0,int(wanted,0)));
    if(count<=0)return null;
    const model=scaleModel(state);
    let seed=(state.rngStreams.scale=(state.rngStreams.scale*1664525+1013904223)>>>0)||67;
    const rng=mulberry32(seed); let sparks=0; const vals=[];
    for(let i=0;i<count;i++){
      const v=clamp(Math.round(model.mean+(rng()*2-1)*model.mean*pol.variance*2.0),0,40);
      sparks+=v;vals.push(v);
    }
    vals.sort((a,b)=>a-b);
    const cyclesCurrency=Math.floor((sc.cyclesDone%pol.cycleEvery+count)/pol.cycleEvery);
    sc.queueRemaining-=count;sc.cyclesDone+=count;sc.prestigesFromPacks+=count;
    sc.sparksFromPacks+=sparks;sc.cycles=clamp(sc.cycles+cyclesCurrency,0,200);
    state.prestiges=(state.prestiges||0)+count;state.sparks=(state.sparks||0)+sparks;
    const report={packSize:sc.queueTotal,cycles:count,sparks,cyclesCurrency,
      meanSparks:sparks/count,medianSparks:vals[Math.floor((vals.length-1)/2)]||0,
      gateStops:sc.gateStops,policy:sc.policy,threshold:sc.threshold};
    if(sc.queueRemaining<=0){
      sc.packsDone+=1;sc.lastReport={...report,packSize:sc.queueTotal,
        cycles:sc.queueTotal,sparks:sc.lastReport&&sc.lastReport.packSize===sc.queueTotal?sc.lastReport.sparks+sparks:sparks};
      sc.lastOutcome=`Paczka ukończona: +${count} cykli w tej serii, łącznie ${sc.queueTotal} prestiży z paczki. Raport imperium zapisany; wybierz kolejną politykę/próg świadomie.`;
      emitEvent(state,"scale.pack_done","policy",sc.lastOutcome);
    } else {
      sc.lastOutcome=`Paczka: rozwiązano ${count} cykli, +${sparks} Iskier${cyclesCurrency?`, +${cyclesCurrency} Cykli`:""}. Zostało ${sc.queueRemaining}/${sc.queueTotal}.`;
      emitEvent(state,"scale.cycles_resolved","policy",sc.lastOutcome);
    }
    return{...report,queueRemaining:sc.queueRemaining,detail:sc.lastOutcome};
  }
  function advancePrestigePack(state, outcome) {
    const layers=ensureLayers(state),sc=layers.scale;
    if(!sc.enabled||sc.queueRemaining<=0||!outcome||outcome.automated||outcome.countsForContract===false)return null;
    const pol=(own(SCALE_POLICIES,sc.policy)?SCALE_POLICIES[sc.policy]:undefined);
    // Kartograf dokłada decyzję trasy, zamiast tylko mnożyć dochód.
    if(pol.id==="cartographer"&&layers.topology.enabled&&topologyUnlocked(state)&&layers.topology.edges.length&&!layers.topology.route&&!(state.activeContract&&state.activeContract.boss)){
      const routeId=sc.cyclesDone%2?"zigzag":"edge";
      if(startTopologyRoute(state,routeId).ok)sc.decisions+=1;
    }
    const gate=scaleGate(state);
    if(gate){
      // Epizod bramki liczymy po id, nie po tekście: komunikat z liczbą
      // zmienia się co kulkę i zawyżał gateStops bez nowej decyzji gracza.
      if(!Array.isArray(sc.gateEpisode))sc.gateEpisode=[];
      if(!sc.gateEpisode.includes(gate.id)){sc.gateEpisode.push(gate.id);sc.gateStops+=1;sc.lastGateId=gate.id;}
      sc.lastGate=gate.reason;sc.lastOutcome=gate.reason;
      return{ok:false,gate,detail:gate.reason,queueRemaining:sc.queueRemaining};
    }
    sc.lastGate=null;sc.lastGateId=null;sc.gateEpisode=[];
    const model=scaleModel(state);
    if(!model.ready){
      const reason=model.reason;
      if(!Array.isArray(sc.gateEpisode))sc.gateEpisode=[];
      if(!sc.gateEpisode.includes("threshold")){sc.gateEpisode.push("threshold");sc.gateStops+=1;sc.lastGateId="threshold";
        emitEvent(state,"scale.gate_stop","policy",reason);}
      sc.lastGate=reason;sc.lastOutcome=reason;
      return{ok:false,gate:{id:"threshold",reason},detail:reason,queueRemaining:sc.queueRemaining};
    }
    let gain=1;
    if(outcome.topologyRouteDone)gain+=1;
    if(outcome.recursionReturn)gain+=1;
    if(outcome.contractDone)gain+=1;
    gain=Math.min(gain,3);
    sc.progress+=gain;
    if(sc.progress<pol.progressNeed)return{ok:true,progress:sc.progress,progressNeed:pol.progressNeed,queueRemaining:sc.queueRemaining};
    sc.progress-=pol.progressNeed;
    const batch=pol.batch*(sc.packSize>=1000?10:sc.packSize>=100?4:sc.packSize>=10?2:1);
    return resolveScaleCycles(state,batch);
  }
  // Wspólny blueprint stołu: ten sam opis zasila stół główny, mini-stół,
  // sampler histogramu, prognozę rekurencji i przyszłe reaktory/fabrykę.
  // Blueprint jest danymi, nie runtime; nie mutuje stanu.
  function tableBlueprint(state, depth) {
    const layers = ensureLayers(state);
    const field = fieldConfig(state);
    const r = layers.recursion;
    const tableDepth = clamp(int(depth, 0), 0, 2);
    const orientation = r.deepSlot < 3 ? -1 : 1;
    const innerSlots = orientation > 0 ? RECURSION_INNER_SLOTS : [...RECURSION_INNER_SLOTS].reverse();
    return {
      version: 1,
      depth: tableDepth,
      stage: state.stage || 1,
      galaxy: state.galaxy || "none",
      doctrine: state.doctrine || null,
      mutation: state.activeMutation || null,
      heat: clamp(num(state.heat, 0), 0, 100),
      slotMultipliers: [...BOARD.slotMultipliers],
      deepSlot: r.deepSlot,
      slotChosen: r.slotChosen,
      seal: r.seal,
      echo: r.echo,
      orientation,
      innerSlots: innerSlots.map((s) => ({ ...s })),
      field: field ? { law: field.law.id, zone: field.zone.id, direction: field.direction } : null,
      modules: Object.entries(state.placedModules || {}).map(([socketId, placed]) => ({
        socketId, type: placed.type, hp: placed.hp
      })),
      topology: topologyConfig(state),
      series: {
        chainCondition: layers.chain.condition,
        chainValue: layers.chain.value,
        chainShield: layers.chain.shield,
        heatBand: state.heat >= 75 ? "danger" : state.heat >= 45 ? "risk" : "safe"
      },
      policy: {
        scale: { policy: layers.scale.policy, threshold: layers.scale.threshold,
          packSize: layers.scale.packSize, queueRemaining: layers.scale.queueRemaining },
        recursion: r.policy,
        automation: state.automation ? {
          unlocked: !!state.automation.unlocked, on: !!state.automation.on,
          heatCap: state.automation.heatCap, reserve: state.automation.reserve
        } : null
      },
      physics: {
        gravityScale: tableDepth === 1 ? 0.82 : 1,
        ballRadiusScale: tableDepth === 1 ? 0.78 : 1,
        slotCount: tableDepth === 1 ? 5 : 7
      }
    };
  }
  function createInnerPegs(blueprint) {
    const bp = blueprint || {};
    const rows = [150, 248, 346, 444, 540];
    const lawShift = 0;
    const pegs = [];
    rows.forEach((y, row) => {
      const offset = (row % 2 ? 30 : 0) + lawShift * (row % 2 ? -1 : 1);
      for (let x = 52 + offset; x <= 372; x += 62) {
        if (x < 34 || x > 386) continue;
        pegs.push({ x, y, r: 5 });
      }
    });
    return pegs;
  }
  function cloneForSampler(state, options) {
    const clone = JSON.parse(JSON.stringify(state));
    clone.activeContract = null;
    clone.heat = clamp(num(options.heat, state.heat || 0), 0, 100);
    ensureLayers(clone);
    clone.layers.recursion.pending = null;
    clone.layers.recursion.seal = 0;
    clone.layers.recursion.echo = 0;
    if (Object.prototype.hasOwnProperty.call(options, "field")) {
      if (!options.field) {
        clone.layers.fields.law = null;
      } else {
        clone.layers.fields.enabled = true;
        clone.layers.fields.law = (own(FIELD_LAWS,options.field.law)?FIELD_LAWS[options.field.law]:undefined) ? options.field.law : null;
        clone.layers.fields.zone = (own(FIELD_ZONES,options.field.zone)?FIELD_ZONES[options.field.zone]:undefined) ? options.field.zone : "center";
        clone.layers.fields.direction = options.field.direction === -1 ? -1 : 1;
      }
    }
    if (Object.prototype.hasOwnProperty.call(options, "topology")) {
      if (!options.topology) { clone.layers.topology.edges=[]; clone.layers.topology.membrane=null; clone.layers.topology.loads={}; }
      else {
        clone.layers.topology.enabled=true; clone.layers.topology.unlockedEver=true;
        clone.layers.topology.edges=[...new Set((options.topology.edges||[]).filter(id=>(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined)))].slice(0,5);
        clone.layers.topology.membrane=clone.layers.topology.edges.includes(options.topology.membrane)?options.topology.membrane:null;
        clone.layers.topology.membraneDir=options.topology.membraneDir===-1?-1:1;
        clone.layers.topology.loads={};
      }
    }
    return clone;
  }
  // Sampler rozkładów: fizyczne widma na kopii stanu/blueprintu.
  // Ten sam seed i te same wejścia dają ten sam rozkład; UI pokazuje
  // liczbę próbek, więc histogram jest prognozą, nie obietnicą.
  function sampleDistribution(state, options) {
    const opts = options || {};
    const depth = clamp(int(opts.depth, 0), 0, 1);
    const blueprint = opts.blueprint || tableBlueprint(state, depth);
    const samples = clamp(int(opts.samples, 160), 12, 400);
    const seed = int(opts.seed, 4242) || 4242;
    const rng = mulberry32(seed);
    const simState = cloneForSampler(state, opts);
    if (opts.field && depth === 1) {
      // Mini-stół dziedziczy prawo z blueprintu, ale strefę ma odwróconą:
      // gracz widzi, że wnętrze slotu nie jest kopią 1:1.
      simState.layers.fields.zone = simState.layers.fields.zone === "left" ? "right"
        : simState.layers.fields.zone === "right" ? "left" : "center";
    }
    const effectiveBlueprint = (Object.prototype.hasOwnProperty.call(opts,"topology") || Object.prototype.hasOwnProperty.call(opts,"field"))
      ? tableBlueprint(simState, depth) : blueprint;
    const board = createBoard(simState, effectiveBlueprint);
    const material = (own(MATERIALS,opts.material)?MATERIALS[opts.material]:undefined) ? opts.material : "standard";
    const aimX = clamp(num(opts.aimX, state.lastEmitterX || 210), 36, 384);
    const aimSpread = clamp(num(opts.aimSpread, depth === 1 ? 6 : 55), 0, 160);
    const power = clamp(num(opts.power, state.lastEmitterPower == null ? 0.35 : state.lastEmitterPower), 0, 1);
    const powerSpread = clamp(num(opts.powerSpread, depth === 1 ? 0.05 : 0.12), 0, 0.5);
    const slotCount = depth === 1 ? 5 : 7;
    const slots = new Array(slotCount).fill(0);
    const payouts = [];
    let crossings = 0, routeBalls = 0, topologyHits = 0, fieldCharge = 0, fieldTime = 0;
    for (let i = 0; i < samples; i++) {
      const ball = createBall(simState, {
        x: clamp(aimX + (rng() * 2 - 1) * aimSpread, 36, 384),
        material,
        power: clamp(power + (rng() * 2 - 1) * powerSpread, 0, 1),
        automated: false, countsForContract: false, rng,
        tableDepth: depth, blueprint: effectiveBlueprint
      });
      const runtime = { bubbles: {}, rng };
      // Fast sampler tylko depth0 (prognozy): mini-stół depth1 dt 1/60,
      // bo dt 1/30 biasował rozkład slotów (test P2 kandydata debug29).
      const samplerDt = depth === 1 ? 1 / 60 : 1 / 30;
      for (let step = 0; step < (depth === 1 ? 900 : 450) && !ball.settled; step++) {
        stepBall(simState, board, ball, samplerDt, runtime, depth === 1 ? undefined : { fastSampler: true });
      }
      if (!ball.settled) { ball.settled=true; ball.slotIndex=clamp(Math.floor((ball.x/BOARD.width)*slotCount),0,slotCount-1); }
      const slot = clamp(int(ball.slotIndex, Math.floor(slotCount / 2)), 0, slotCount - 1);
      slots[slot] += 1;
      crossings += ball.fieldCrossings || 0;
      topologyHits += ball.topologyHits || 0; fieldCharge += ball.fieldCharge || 0; fieldTime += ball.fieldTime || 0;
      if ((ball.topologyEdges || []).length >= 2) routeBalls++;
      const mirrorCost = depth === 1 && blueprint.field && blueprint.field.law === "mirror"
        ? Math.pow(0.84, Math.min(2, ball.fieldCrossings || 0)) : 1;
      payouts.push(depth === 1 ? blueprint.innerSlots[slot].mult * mirrorCost : payoutForBall(simState, ball));
    }
    payouts.sort((a, b) => a - b);
    const mean = payouts.reduce((a, b) => a + b, 0) / samples;
    const at = (q) => payouts[clamp(Math.floor(q * (samples - 1)), 0, samples - 1)];
    const probabilities = slots.map((n) => n / samples);
    return {
      samples, seed, depth, slots, probabilities,
      mean, median: at(0.5), p10: at(0.1), p90: at(0.9),
      meanPayout: depth === 0 ? mean : null,
      meanMult: depth === 1 ? mean : null,
      centerRate: probabilities[Math.floor(slotCount / 2)] || 0,
      edgeRate: (probabilities[0] || 0) + (probabilities[slotCount - 1] || 0),
      boundaryRate: crossings / samples,
      routeRate: routeBalls / samples, topologyHitsPerBall: topologyHits / samples, fieldChargePerBall: fieldCharge / samples, fieldTimePerBall: fieldTime / samples,
      blueprint: effectiveBlueprint
    };
  }
  function recursionLevel2Distribution(state, blueprint) {
    const bp = blueprint || tableBlueprint(state, 2);
    // Wagi skalibrowane do fizycznego mini-stołu i korygowane blueprintem:
    // prawo pola, ciepło i łańcuch zmieniają ryzyko, nie tylko EV.
    const weights = [0.32, 0.30, 0.22, 0.12, 0.04];
    if (bp.field && bp.field.law === "sticky") { weights[0] -= 0.04; weights[1] += 0.04; }
    if (bp.field && bp.field.law === "mirror") { weights[0] += 0.03; weights[3] += 0.03; weights[2] -= 0.06; }
    if (bp.field && bp.field.law === "well") { weights[0] -= 0.02; weights[2] += 0.03; weights[1] -= 0.01; }
    if (bp.heat >= 75) { weights[0] += 0.05; weights[4] += 0.02; weights[1] -= 0.04; weights[2] -= 0.03; }
    else if (bp.heat >= 45) { weights[3] += 0.02; weights[1] -= 0.02; }
    if (bp.series && bp.series.chainValue >= 6) { weights[0] -= 0.03; weights[2] += 0.03; }
    if (bp.deepSlot === 0 || bp.deepSlot === 6) { weights[0] += 0.02; weights[4] += 0.01; weights[1] -= 0.03; }
    let total = 0;
    for (let i = 0; i < weights.length; i++) { weights[i] = Math.max(0.005, weights[i]); total += weights[i]; }
    const outcomes = RECURSION_LEVEL2_SLOTS.map((slot, i) => ({
      ...slot, probability: weights[i] / total
    }));
    const ev = outcomes.reduce((a, o) => a + o.probability * o.mult, 0);
    let acc = 0, medianMult = outcomes[outcomes.length - 1].mult;
    for (const o of outcomes) { acc += o.probability; if (acc >= 0.5) { medianMult = o.mult; break; } }
    return { outcomes, ev, medianMult, blueprint: bp };
  }
  function chooseDeepSlot(state, slotIndex) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    if (!r.enabled) return { ok: false, reason: "Warstwa rekurencji jest wyłączona w prototypie." };
    if (!recursionUnlocked(state)) {
      return { ok: false, reason: "Rekurencja odblokuje się po pierwszym prestiżu albo przy 50 Iskrach." };
    }
    const slot = clamp(int(slotIndex, -1), 0, 6);
    if (slotIndex == null || slot < 0 || slot > 6) return { ok: false, reason: "Wybierz slot od 1 do 7." };
    if (r.pending) return { ok: false, reason: "Najpierw rozlicz wstrzymaną wypłatę z głębi." };
    if (r.slotChosen && r.deepSlot === slot) return { ok: false, reason: "Ten slot już jest głęboki." };
    const cost = r.slotChosen ? 3 : 0;
    if (r.depth < cost) {
      return { ok: false, reason: `Przeniesienie głębokiego slotu kosztuje 3 Głębie, masz ${r.depth}.` };
    }
    r.depth -= cost;
    r.deepSlot = slot;
    r.slotChosen = true;
    r.unlockedEver = true;
    r.seal = 0;
    emitEvent(state, "recursion.slot_chosen", "player",
      `Głęboki slot: ${slot + 1} (×${BOARD.slotMultipliers[slot]}).`);
    return { ok: true, deepSlot: slot, cost, depth: r.depth };
  }
  function setRecursionPolicy(state, policyId) {
    const layers = ensureLayers(state);
    if (!(own(RECURSION_POLICIES,policyId)?RECURSION_POLICIES[policyId]:undefined)) return { ok: false, reason: "Nieznana polityka rekurencji." };
    layers.recursion.policy = policyId;
    emitEvent(state, "policy.decision", "player",
      `Polityka rekurencji: ${(own(RECURSION_POLICIES,policyId)?RECURSION_POLICIES[policyId]:undefined).name}.`);
    return { ok: true, policy: (own(RECURSION_POLICIES,policyId)?RECURSION_POLICIES[policyId]:undefined) };
  }
  function spendDepth(state, actionId) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    if (!r.enabled || !recursionUnlocked(state)) return { ok: false, reason: "Rekurencja nie jest aktywna." };
    if (actionId === "echo") {
      if (r.depth < 4) return { ok: false, reason: `Echo Głębi kosztuje 4 Głębie, masz ${r.depth}.` };
      if (r.echo > 0) return { ok: false, reason: "Echo jest już gotowe na następną ręczną kulkę." };
      r.depth -= 4; r.echo = 1;
      emitEvent(state, "recursion.echo", "player", "Echo Głębi: następna ręczna kulka +18% wartości.");
      return { ok: true, action: "echo", cost: 4, depth: r.depth, detail: "Echo gotowe: następna ręczna kulka ma +18% wartości." };
    }
    if (actionId === "stabilize") {
      if (r.depth < 3) return { ok: false, reason: `Stabilizacja kosztuje 3 Głębie, masz ${r.depth}.` };
      r.depth -= 3;
      state.heat = Math.max(0, state.heat - 25);
      if (layers.chain.enabled) layers.chain.shield = true;
      emitEvent(state, "recursion.stabilize", "player", "Stabilizacja: -25% ciepła i tarcza łańcucha.");
      return { ok: true, action: "stabilize", cost: 3, depth: r.depth, detail: "Stabilizacja: -25% ciepła i tarcza łańcucha." };
    }
    return { ok: false, reason: "Nieznane wydanie Głębi." };
  }
  function setLayerEnabled(state, layerId, enabled) {
    const layers = ensureLayers(state);
    if (!layers[layerId] || (layerId !== "fields" && layerId !== "chain" && layerId !== "recursion" && layerId !== "topology" && layerId !== "scale" && layerId !== "liveTable" && layerId !== "evolution" && layerId !== "contractClauses" && layerId !== "factions" && layerId !== "factory" && layerId !== "dreams" && layerId !== "policyCompiler" && layerId !== "constitution" && layerId !== "time" && layerId !== "collapse" && layerId !== "atlas" && layerId !== "market" && layerId !== "weather" && layerId !== "orbits" && layerId !== "echoes" && layerId !== "universes" && layerId !== "bossRegulator")) {
      return { ok: false, reason: "Nieznana warstwa prototypu." };
    }
    const layer = layers[layerId];
    if (!!enabled === !!layer.enabled) return { ok: true, layerId, enabled: !!enabled, conversion: null };
    let conversion = null;
    if (!enabled && layerId === "fields") {
      const shards = layer.shards || 0;
      const parts = Math.floor(shards / 4);
      state.parts += parts;
      layer.archived = { law: layer.law, zone: layer.zone, direction: layer.direction };
      layer.shards = 0;
      conversion = { shards, parts, rate: "4 Odłamki Prawa = 1 część" };
      emitEvent(state, "layer.disabled", "prototype", `Pola wyłączone; ${shards} odłamków zamieniono na ${parts} części.`);
    } else if (!enabled && layerId === "chain") {
      layer.archivedValue = layer.value || 0;
      layer.value = 0;
      layer.shield = false;
      conversion = { archivedChain: layer.archivedValue };
      emitEvent(state, "layer.disabled", "prototype", "Łańcuch wyłączony; wartość serii zarchiwizowana.");
    } else if (!enabled && layerId === "recursion") {
      // Wstrzymana wypłata rozlicza się przed wyłączeniem: nic nie znika
      // w połowie decyzji. Głębia konwertuje stratnie 10:1 na Iskry,
      // reszta i konfiguracja slotu trafiają do archiwum bez duplikacji.
      let cashed = null;
      if (layer.pending) cashed = cashOutRecursion(state, "layer-disabled");
      const depth = layer.depth || 0;
      const sparks = Math.floor(depth / 10);
      state.sparks += sparks;
      layer.archivedDepth = depth % 10;
      layer.archived = { deepSlot: layer.deepSlot, slotChosen: layer.slotChosen,
        policy: layer.policy, seal: layer.seal, echo: layer.echo };
      layer.depth = 0;
      layer.seal = 0;
      layer.echo = 0;
      layer.pending = null;
      conversion = { depth, sparks, archivedDepth: layer.archivedDepth,
        rate: "10 Głębi = 1 Iskra, reszta do archiwum", cashedCoins: cashed ? cashed.coins : 0 };
      emitEvent(state, "layer.disabled", "prototype",
        `Rekurencja wyłączona; ${depth} Głębi zamieniono na ${sparks} Iskier, reszta zarchiwizowana.`);
    } else if (!enabled && layerId === "topology") {
      const binder=layer.binder||0, parts=Math.floor(binder/5);
      state.parts+=parts; layer.archivedBinder=binder%5;
      layer.archived={edges:[...layer.edges],membrane:layer.membrane,membraneDir:layer.membraneDir,
        blueprints:layer.blueprints.map(b=>b?{...b,edges:[...b.edges]}:null),
        route:layer.route?{...layer.route}:null};
      layer.binder=0; layer.edges=[]; layer.membrane=null; layer.loads={}; layer.route=null;
      conversion={binder,parts,archivedBinder:layer.archivedBinder,rate:"5 Spoiwa = 1 część, reszta i układ tras do archiwum"};
      emitEvent(state,"layer.disabled","prototype",`Topologia wyłączona; ${binder} Spoiwa zamieniono na ${parts} części, układ tras zarchiwizowany.`);
    } else if (enabled && layerId === "fields" && layer.archived) {
      layer.law = layer.archived.law;
      layer.zone = layer.archived.zone;
      layer.direction = layer.archived.direction;
      layer.archived = null;
      emitEvent(state, "layer.enabled", "prototype", "Pola włączone; przypisanie prawa wróciło z archiwum.");
    } else if (enabled && layerId === "chain") {
      layer.value = clamp(layer.archivedValue || 0, 0, 12);
      layer.archivedValue = 0;
      emitEvent(state, "layer.enabled", "prototype", "Łańcuch włączony; wartość serii wróciła z archiwum.");
    } else if (enabled && layerId === "recursion") {
      if (layer.archived) {
        layer.deepSlot = layer.archived.deepSlot;
        layer.slotChosen = layer.archived.slotChosen;
        layer.policy = layer.archived.policy;
        layer.seal = layer.archived.seal;
        layer.echo = layer.archived.echo;
        layer.archived = null;
      }
      layer.depth = clamp(layer.archivedDepth || 0, 0, 9);
      layer.archivedDepth = 0;
      emitEvent(state, "layer.enabled", "prototype", "Rekurencja włączona; głęboki slot i reszta Głębi wróciły z archiwum.");
    }
    else if (!enabled && layerId === "scale") {
      const cycles=layer.cycles||0, sparks=Math.floor(cycles/5);
      state.sparks+=sparks; layer.archivedCycles=cycles%5;
      layer.archived={policy:layer.policy,threshold:layer.threshold,packSize:layer.packSize,
        queueRemaining:layer.queueRemaining,queueTotal:layer.queueTotal,progress:layer.progress};
      layer.cycles=0;layer.queueRemaining=0;layer.queueTotal=0;layer.progress=0;
      conversion={cycles,sparks,archivedCycles:layer.archivedCycles,rate:"5 Cykli = 1 Iskra, reszta i paczka/polityka do archiwum"};
      emitEvent(state,"layer.disabled","prototype",`Skala prestiżu wyłączona; ${cycles} Cykli zamieniono na ${sparks} Iskier, paczka zarchiwizowana.`);
    } else if (enabled && layerId === "scale") {
      if(layer.archived){layer.policy=layer.archived.policy;layer.threshold=layer.archived.threshold;
        layer.packSize=layer.archived.packSize;layer.queueRemaining=layer.archived.queueRemaining;
        layer.queueTotal=layer.archived.queueTotal;layer.progress=layer.archived.progress;layer.archived=null;}
      layer.cycles=clamp(layer.archivedCycles||0,0,4);layer.archivedCycles=0;
      emitEvent(state,"layer.enabled","prototype","Skala prestiżu włączona; polityka, paczka i reszta Cykli wróciły z archiwum.");
    }
    else if (!enabled && layerId === "liveTable") {
      const bond=layer.bond||0,parts=Math.floor(bond/5);state.parts+=parts;layer.archivedBond=bond%5;
      layer.archived={stance:layer.stance,satiety:layer.satiety,burn:layer.burn,imprintSlot:layer.imprintSlot,
        imprintCount:layer.imprintCount,request:layer.request?{...layer.request}:null,
        dreamPlan:layer.dreamPlan?{...layer.dreamPlan}:null};
      layer.bond=0;layer.request=null;layer.anchorSlot=null;layer.anchorBalls=0;layer.dreamPlan=null;
      conversion={bond,parts,archivedBond:layer.archivedBond,rate:"5 Więzi = 1 część, reszta i pamięć stołu do archiwum"};
      emitEvent(state,"layer.disabled","prototype",`Żywy stół wyłączony; ${bond} Więzi zamieniono na ${parts} części, pamięć zarchiwizowana.`);
    } else if (enabled && layerId === "liveTable") {
      if(layer.archived){layer.stance=layer.archived.stance;layer.satiety=layer.archived.satiety;layer.burn=layer.archived.burn;
        layer.imprintSlot=layer.archived.imprintSlot;layer.imprintCount=layer.archived.imprintCount;
        layer.request=layer.archived.request;layer.dreamPlan=layer.archived.dreamPlan;layer.archived=null;}
      layer.bond=clamp(layer.archivedBond||0,0,4);layer.archivedBond=0;
      emitEvent(state,"layer.enabled","prototype","Żywy stół włączony; pamięć, prośba i reszta Więzi wróciły z archiwum.");
    }
    else if (!enabled && layerId === "evolution") {
      const biomass=layer.biomass||0,parts=Math.floor(biomass/5);state.parts+=parts;
      layer.archived={generation:layer.generation,traits:JSON.parse(JSON.stringify(layer.traits)),
        parents:layer.parents.slice(),pendingChoice:layer.pendingChoice?{...layer.pendingChoice}:null,
        evidence:{...layer.evidence},suppressed:{...layer.suppressed},archivedBiomass:biomass%5};
      layer.biomass=0;layer.traits={};layer.pendingChoice=null;layer.evidence={};
      conversion={biomass,parts,archivedBiomass:biomass%5,rate:"5 biomasy = 1 część, reszta, cechy i rodowód do archiwum"};
      emitEvent(state,"layer.disabled","prototype",`Ewolucja wyłączona; ${biomass} biomasy zamieniono na ${parts} części, populacja zarchiwizowana.`);
    } else if (enabled && layerId === "evolution") {
      if(layer.archived){layer.generation=layer.archived.generation;layer.traits=layer.archived.traits;
        layer.parents=layer.archived.parents||[];layer.pendingChoice=layer.archived.pendingChoice;
        layer.evidence=layer.archived.evidence||{};layer.suppressed=layer.archived.suppressed||{};
        layer.biomass=clamp(layer.archived.archivedBiomass||0,0,4);layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Ewolucja włączona; cechy, rodowód i reszta biomasy wróciły z archiwum.");
    }
    else if (!enabled && layerId === "contractClauses") {
      const precedent=layer.precedent||0,parts=Math.floor(precedent/5);state.parts+=parts;
      layer.archived={active:JSON.parse(JSON.stringify(layer.active)),offered:layer.offered.slice(),
        archivedPrecedent:precedent%5};
      layer.precedent=0;layer.active=[];layer.offered=[];layer.boundContractId=null;
      conversion={precedent,parts,archivedPrecedent:precedent%5,rate:"5 Precedensów = 1 część, reszta oraz aktywne/oferowane klauzule do archiwum; aktywny kontrakt dokańcza się na bazowych zasadach"};
      emitEvent(state,"layer.disabled","prototype",`Klauzule wyłączone; ${precedent} Precedensów zamieniono na ${parts} części, umowy zarchiwizowane.`);
    } else if (enabled && layerId === "contractClauses") {
      if(layer.archived){layer.active=layer.archived.active||[];layer.offered=layer.archived.offered||[];
        layer.precedent=clamp(layer.archived.archivedPrecedent||0,0,4);layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Klauzule włączone; aktywne umowy, oferta i reszta Precedensów wróciły z archiwum.");
    }
    else if (!enabled && layerId === "factions") {
      const standingTotal=Object.values(layer.standing).reduce((a,v)=>a+Math.max(0,v),0);
      // Limit konwersji: raz na 35 recznych kulek. Toggle w kolko nie
      // farmi czesci; bez konwersji caly Wplyw wraca z archiwum.
      const canConvert=(layer.manualBalls||0)-(layer.lastConversionManualBalls==null?-999:layer.lastConversionManualBalls)>=35;
      const parts=canConvert?Math.floor(standingTotal/5):0;state.parts+=parts;
      if(parts>0)layer.lastConversionManualBalls=layer.manualBalls||0;
      const archivedStanding=canConvert?{weavers:0,guardians:0,negotiators:0,archivists:0}:{...layer.standing};
      if(canConvert){archivedStanding.weavers=standingTotal%5;
        for(const fid of Object.keys(archivedStanding))if(layer.standing[fid]<0)archivedStanding[fid]=layer.standing[fid];}
      layer.archived={faction:layer.faction,standing:archivedStanding,
        reactor:layer.reactor?{...layer.reactor}:null,commitmentBalls:layer.commitmentBalls,
        archivedStanding:canConvert?standingTotal%5:standingTotal};
      layer.faction="neutral";layer.standing={weavers:0,guardians:0,negotiators:0,archivists:0};
      layer.reactor=null;layer.commitmentBalls=0;layer.gateBypass=false;
      conversion={standingTotal,parts,archivedStanding:canConvert?standingTotal%5:standingTotal,canConvert,
        rate:canConvert?"5 Wpływu = 1 część (raz na 35 ręcznych kulek), reszta, frakcja, zobowiązanie i reaktor do archiwum; terytorium neutralne":"konwersja Wpływu zablokowana limitem 35 ręcznych kulek: cały Wpływ do archiwum bez części"};
      emitEvent(state,"layer.disabled","prototype",`Frakcje wyłączone; ${standingTotal} Wpływu zamieniono na ${parts} części, zobowiązanie i reaktor zarchiwizowane.`);
    } else if (enabled && layerId === "factions") {
      if(layer.archived){layer.faction=layer.archived.faction;layer.standing=layer.archived.standing;
        layer.reactor=layer.archived.reactor;layer.commitmentBalls=layer.archived.commitmentBalls||0;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Frakcje włączone; zobowiązanie, Wpływ i reaktor wróciły z archiwum.");
    }
    else if (!enabled && layerId === "factory") {
      const brand=layer.brand||0,parts=Math.floor(brand/5);state.parts+=parts;
      layer.archived={blueprintId:layer.blueprintId,lines:layer.lines.map(l=>({...l})),
        batch:layer.batch?{...layer.batch,slots:[...layer.batch.slots]}:null,archivedBrand:brand%5};
      layer.brand=0;layer.batch=null;layer.hypothesis=null;
      conversion={brand,parts,archivedBrand:brand%5,
        rate:"5 Marki = 1 część, reszta, linia, blueprint i partia do archiwum; taśma stoi"};
      emitEvent(state,"layer.disabled","prototype",`Fabryka wyłączona; ${brand} Marki zamieniono na ${parts} części, partia zarchiwizowana.`);
    } else if (enabled && layerId === "factory") {
      if(layer.archived){layer.blueprintId=layer.archived.blueprintId;layer.lines=layer.archived.lines;
        layer.batch=layer.archived.batch;layer.brand=clamp(layer.archived.archivedBrand||0,0,4);layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Fabryka włączona; linia, blueprint, partia i reszta Marki wróciły z archiwum.");
    }
    else if (!enabled && layerId === "dreams") {
      const lucidity=layer.lucidity||0,parts=Math.floor(lucidity/5);state.parts+=parts;
      layer.archived={report:layer.report,proposals:layer.proposals.map(x=>({...x})),
        test:layer.test?{...layer.test,slots:[...layer.test.slots]}:null,archivedLucidity:lucidity%5};
      layer.lucidity=0;layer.report=null;layer.proposals=[];layer.test=null;
      conversion={lucidity,parts,archivedLucidity:lucidity%5,
        rate:"5 Świadomości snu = 1 część, reszta, raport, propozycje i test do archiwum; wglądy zostają trwałe"};
      emitEvent(state,"layer.disabled","prototype",`Sny wyłączone; ${lucidity} Świadomości zamieniono na ${parts} części, hipotezy zarchiwizowane.`);
    } else if (enabled && layerId === "dreams") {
      if(layer.archived){layer.report=layer.archived.report;layer.proposals=layer.archived.proposals||[];
        layer.test=layer.archived.test;layer.lucidity=clamp(layer.archived.archivedLucidity||0,0,4);layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Sny włączone; raport, propozycje, test i reszta Świadomości wróciły z archiwum.");
    }
    else if (!enabled && layerId === "policyCompiler") {
      layer.archived={rules:layer.rules.map(r=>({...r}))};
      const rules=layer.rules.length;layer.rules=[];
      conversion={rules,rate:"reguły z ładunkami do archiwum, bez konwersji walut; ręczna gra od razu"};
      emitEvent(state,"layer.disabled","prototype",`Kompilator wyłączony; ${rules} reguł zarchiwizowano z ładunkami.`);
    } else if (enabled && layerId === "policyCompiler") {
      if(layer.archived){layer.rules=layer.archived.rules||[];layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Kompilator włączony; reguły i ładunki wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "constitution") {
      const legitimacy=layer.legitimacy||0,parts=Math.floor(legitimacy/5);state.parts+=parts;
      layer.archived={rules:layer.rules.map(r=>({...r,slots:[...r.slots]})),archivedLegitimacy:legitimacy%5};
      layer.legitimacy=0;layer.rules=[];
      conversion={legitimacy,parts,archivedLegitimacy:legitimacy%5,
        rate:"5 Legitymacji = 1 część, reszta i artykuły do archiwum; świat bez konstytucji"};
      emitEvent(state,"layer.disabled","prototype",`Konstytucja wyłączona; ${legitimacy} Legitymacji zamieniono na ${parts} części, artykuły zarchiwizowane.`);
    } else if (enabled && layerId === "constitution") {
      if(layer.archived){layer.rules=layer.archived.rules||[];
        layer.legitimacy=clamp(layer.archived.archivedLegitimacy||0,0,4);layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Konstytucja włączona; artykuły i reszta Legitymacji wróciły z archiwum.");
    }
    else if (!enabled && layerId === "time") {
      layer.archived={mode:layer.mode,ballsLeft:layer.ballsLeft,rewindLeft:layer.rewindLeft};
      const mode=layer.mode;layer.mode="normal";layer.ballsLeft=0;layer.rewindLeft=0;
      conversion={mode,rate:"tryb czasu i pozostałe kulki do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Czas wyłączony; tryb ${mode} zarchiwizowany, seria zwykła.`);
    } else if (enabled && layerId === "time") {
      if(layer.archived){layer.mode=layer.archived.mode||"normal";
        layer.ballsLeft=layer.archived.ballsLeft||0;layer.rewindLeft=layer.archived.rewindLeft||0;layer.archived=null;
        if(layer.ballsLeft<=0)layer.mode="normal";}
      emitEvent(state,"layer.enabled","prototype","Czas włączony; tryb i pozostałe kulki wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "collapse") {
      layer.archived={active:layer.active?{...layer.active,slots:[...layer.active.slots]}:null};
      const active=layer.active?layer.active.id:null;layer.active=null;
      conversion={active,rate:"aktywny kolaps do archiwum, bez konwersji walut; atlas i build zostają"};
      emitEvent(state,"layer.disabled","prototype",`Kolaps wyłączony; aktywne prawo ${active||"brak"} zarchiwizowane.`);
    } else if (enabled && layerId === "collapse") {
      if(layer.archived){layer.active=layer.archived.active||null;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Kolaps włączony; aktywne prawo wróciło z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "atlas") {
      layer.archived={entries:[...new Set(layer.entries.filter(id=>own(ATLAS_ENTRIES,id)))],
        active:layer.active?{...layer.active,slots:[...layer.active.slots]}:null};
      const entries=layer.entries.length;layer.entries=[];layer.active=null;
      conversion={entries,rate:"wpisy i aktywny wpis atlasu do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Atlas wyłączony; ${entries} wpisów zarchiwizowano.`);
    } else if (enabled && layerId === "atlas") {
      if(layer.archived){layer.entries=layer.archived.entries||[];layer.active=layer.archived.active||null;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Atlas włączony; wpisy wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "market") {
      layer.archived={epoch:layer.epoch,ballsLeft:layer.ballsLeft,tradesLeft:layer.tradesLeft,
        hedge:layer.hedge?{...layer.hedge}:null};
      conversion={epoch:layer.epoch,rate:"epoka, transakcje i zabezpieczenie rynku do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Rynek wyłączony; epoka ${layer.epoch} zarchiwizowana.`);
    } else if (enabled && layerId === "market") {
      if(layer.archived){layer.epoch=layer.archived.epoch;layer.ballsLeft=layer.archived.ballsLeft;
        layer.tradesLeft=layer.archived.tradesLeft;layer.hedge=layer.archived.hedge;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Rynek włączony; epoka i zabezpieczenie wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "weather") {
      layer.archived={epoch:layer.epoch,ballsLeft:layer.ballsLeft,stance:layer.stance};
      const stance=layer.stance;layer.stance="none";
      conversion={stance,rate:"epoka i postawa pogodowa do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Pogoda wyłączona; postawa ${stance} zarchiwizowana.`);
    } else if (enabled && layerId === "weather") {
      if(layer.archived){layer.epoch=layer.archived.epoch;layer.ballsLeft=layer.archived.ballsLeft;
        layer.stance=layer.archived.stance;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Pogoda włączona; epoka i postawa wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && (layerId === "orbits" || layerId === "echoes")) {
      layer.archived={active:layer.active?{...layer.active,slots:[...layer.active.slots]}:null};
      const active=layer.active?layer.active.id:null;layer.active=null;
      conversion={active,rate:"aktywna seria do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Warstwa ${layerId} wyłączona; seria ${active||"brak"} zarchiwizowana.`);
    } else if (enabled && (layerId === "orbits" || layerId === "echoes")) {
      if(layer.archived){layer.active=layer.archived.active||null;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype",`Warstwa ${layerId} włączona; seria wróciła z archiwum bez duplikacji.`);
    }
    else if (!enabled && layerId === "universes") {
      layer.archived={active:layer.active,lastChangeManualBalls:layer.lastChangeManualBalls};
      const active=layer.active;layer.active="home";
      conversion={active,rate:"aktywny wszechświat do archiwum, bez konwersji walut; prawa domowe"};
      emitEvent(state,"layer.disabled","prototype",`Wszechświaty wyłączone; ${active} zarchiwizowany, prawa domowe.`);
    } else if (enabled && layerId === "universes") {
      if(layer.archived){layer.active=layer.archived.active||"home";
        layer.lastChangeManualBalls=layer.archived.lastChangeManualBalls;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Wszechświaty włączone; aktywne prawa wróciły z archiwum bez duplikacji.");
    }
    else if (!enabled && layerId === "bossRegulator") {
      layer.archived={active:layer.active?{...layer.active,slots:[...layer.active.slots]}:null,
        targetRelief:layer.targetRelief};
      const active=layer.active?layer.active.id:null;layer.active=null;
      conversion={active,rate:"aktywna seria Regulatora i ulga celu do archiwum, bez konwersji walut"};
      emitEvent(state,"layer.disabled","prototype",`Regulator wyłączony; seria ${active||"brak"} zarchiwizowana.`);
    } else if (enabled && layerId === "bossRegulator") {
      if(layer.archived){layer.active=layer.archived.active||null;
        layer.targetRelief=layer.archived.targetRelief||0;layer.archived=null;}
      emitEvent(state,"layer.enabled","prototype","Regulator włączony; seria i ulga celu wróciły z archiwum bez duplikacji.");
    }
    else if (enabled && layerId === "topology") {
      if (layer.archived) {
        layer.edges=[...layer.archived.edges]; layer.membrane=layer.archived.membrane;
        layer.membraneDir=layer.archived.membraneDir;
        layer.blueprints=layer.archived.blueprints.map(b=>b?{...b,edges:[...b.edges]}:null);
        layer.route=layer.archived.route?{...layer.archived.route}:null;
        layer.archived=null;
      }
      layer.binder=clamp(layer.archivedBinder||0,0,9); layer.archivedBinder=0;
      layer.loads={}; for (const id of layer.edges) layer.loads[id]=0;
      emitEvent(state,"layer.enabled","prototype","Topologia włączona; układ tras, blueprinty i reszta Spoiwa wróciły z archiwum.");
    }
    layer.enabled = !!enabled;
    return { ok: true, layerId, enabled: layer.enabled, conversion };
  }
  function chooseFieldLaw(state, lawId, zoneId) {
    const layers = ensureLayers(state);
    if (!layers.fields.enabled) return { ok: false, reason: "Warstwa pól jest wyłączona w prototypie." };
    if (!fieldsUnlocked(state)) return { ok: false, reason: "Pola lokalne odblokują się po drugim kontrakcie." };
    if (!(own(FIELD_LAWS,lawId)?FIELD_LAWS[lawId]:undefined)) return { ok: false, reason: "Nieznane prawo pola." };
    if (!(own(FIELD_ZONES,zoneId)?FIELD_ZONES[zoneId]:undefined)) return { ok: false, reason: "Nieznana strefa pola." };
    if (state.activeContract && state.activeContract.boss) {
      return { ok: false, reason: "Podczas bossa prawo zmienisz tylko interwencją łańcucha." };
    }
    const first = !layers.fields.law;
    const changingLaw = !first && layers.fields.law !== lawId;
    const moving = !first && layers.fields.zone !== zoneId;
    const cost = (changingLaw ? 8 : 0) + (moving ? 5 : 0);
    if (layers.fields.shards < cost) {
      return { ok: false, reason: `Brakuje Odłamków Prawa: potrzeba ${cost}, masz ${layers.fields.shards}. Zdobywaj je kontrolowanymi przekroczeniami granicy.` };
    }
    layers.fields.shards -= cost;
    layers.fields.law = lawId;
    layers.fields.zone = zoneId;
    if (layers.chain.condition === "opposite" && layers.chain.gained === 0) layers.chain.condition = "boundary";
    emitEvent(state, "field.assigned", "player", `${(own(FIELD_LAWS,lawId)?FIELD_LAWS[lawId]:undefined).name} → strefa ${(own(FIELD_ZONES,zoneId)?FIELD_ZONES[zoneId]:undefined).name}.`);
    return { ok: true, law: (own(FIELD_LAWS,lawId)?FIELD_LAWS[lawId]:undefined), zone: (own(FIELD_ZONES,zoneId)?FIELD_ZONES[zoneId]:undefined), cost, first };
  }
  function spendChain(state, interventionId, arg) {
    const layers = ensureLayers(state);
    const def = (own(CHAIN_INTERVENTIONS,interventionId)?CHAIN_INTERVENTIONS[interventionId]:undefined);
    if (!layers.chain.enabled) return { ok: false, reason: "Łańcuch Rezonansu jest wyłączony w prototypie." };
    if (!def) return { ok: false, reason: "Nieznana interwencja łańcucha." };
    if (!fieldsUnlocked(state)) return { ok: false, reason: "Łańcuch odblokuje się po drugim kontrakcie." };
    if (layers.chain.value < def.cost) {
      return { ok: false, reason: `Interwencja kosztuje ${def.cost} łańcucha, masz ${layers.chain.value}.` };
    }
    if ((interventionId === "rotate" || interventionId === "move") && !layers.fields.law) {
      return { ok: false, reason: "Najpierw wybierz prawo i strefę pola." };
    }
    if (!layers.fields.enabled && (interventionId === "rotate" || interventionId === "move")) {
      return { ok: false, reason: "Warstwa pól jest wyłączona w prototypie." };
    }
    if (interventionId === "reroute" && (!layers.topology.enabled || !layers.topology.membrane)) {
      return { ok: false, reason: "Najpierw postaw membranę topologii na aktywnej krawędzi." };
    }
    let detail = "";
    if (interventionId === "rotate") {
      layers.fields.direction *= -1;
      detail = `Kierunek pola odwrócony (${layers.fields.direction > 0 ? "zgodny" : "odwrotny"}).`;
    } else if (interventionId === "move") {
      const order = ["left", "center", "right"];
      const current = order.indexOf(layers.fields.zone);
      const target = (own(FIELD_ZONES,arg)?FIELD_ZONES[arg]:undefined) ? arg : order[clamp(current + (arg === "left" ? -1 : 1), 0, 2)];
      if (target === layers.fields.zone) return { ok: false, reason: "Pole jest już w tej strefie." };
      if (Math.abs(order.indexOf(target) - current) !== 1) return { ok: false, reason: "Łańcuchem przesuniesz pole tylko do sąsiedniej strefy." };
      layers.fields.zone = target;
      detail = `Pole przesunięte do strefy: ${(own(FIELD_ZONES,target)?FIELD_ZONES[target]:undefined).name}.`;
    } else if (interventionId === "shield") {
      if (layers.chain.shield) return { ok: false, reason: "Tarcza łańcucha jest już aktywna." };
      layers.chain.shield = true;
      detail = "Tarcza ochroni łańcuch przed jednym złamaniem warunku.";
    } else if (interventionId === "reroute") {
      layers.topology.membraneDir *= -1; layers.topology.decisions += 1;
      detail = `Membrana ${layers.topology.membrane} odwrócona w trakcie serii.`;
      layers.topology.lastOutcome = detail;
    } else if (interventionId === "condition") {
      const condition = nextChainCondition(state);
      detail = `Nowy warunek serii: ${condition.name}.`;
    }
    layers.chain.value -= def.cost;
    layers.chain.spent += def.cost;
    layers.chain.interventions += 1;
    layers.fields.interventions += interventionId === "rotate" || interventionId === "move" ? 1 : 0;
    layers.chain.lastReason = detail;
    emitEvent(state, "chain.spent", "player", `${def.name} za ${def.cost}. ${detail}`);
    if (interventionId === "rotate" || interventionId === "move") {
      emitEvent(state, interventionId === "reroute" ? "topology.membrane_flipped" : interventionId === "rotate" ? "field.rotated" : "field.moved", "chain", detail);
    }
    return { ok: true, intervention: def, cost: def.cost, chain: layers.chain.value, detail };
  }
  function evaluateChain(state, outcome) {
    const layers = ensureLayers(state);
    const chain = layers.chain;
    if (!chain.enabled || !fieldsUnlocked(state) || outcome.countsForContract === false) return null;
    const automated = !!outcome.automated;
    const condition = (own(CHAIN_CONDITIONS,chain.condition)?CHAIN_CONDITIONS[chain.condition]:undefined) || CHAIN_CONDITIONS.opposite;
    let result = "neutral";
    let reason = "";
    if (condition.id === "boundary") {
      if ((outcome.fieldCrossings || 0) > 0) { result = "success"; reason = "Kulka przekroczyła granicę pola."; }
      else if (layers.fields.law) { result = "break"; reason = "Kulka ominęła strefę pola."; }
      else reason = "Brak aktywnego pola, warunek granicy jest neutralny.";
    } else if (condition.id === "opposite") {
      const side = outcome.slotIndex <= 2 ? "left" : outcome.slotIndex >= 4 ? "right" : "center";
      const prevSide = chain.lastSlot == null ? null : chain.lastSlot <= 2 ? "left" : chain.lastSlot >= 4 ? "right" : "center";
      if (!prevSide || side === "center" || prevSide === "center") reason = "Środek albo pierwsza kulka nie łamie warunku przeciwnej strony.";
      else if (side !== prevSide) { result = "success"; reason = "Lądowanie po przeciwnej stronie niż poprzednia kulka."; }
      else { result = "break"; reason = "Ta sama strona co poprzednia kulka."; }
    } else if (condition.id === "heat") {
      const heat = num(outcome.heatAtSettle, state.heat || 0);
      if (heat >= 35 && heat <= 75) { result = "success"; reason = `Ciepło ${Math.round(heat)}% było w paśmie 35–75%.`; }
      else if (heat > 85) { result = "break"; reason = `Ciepło ${Math.round(heat)}% przekroczyło bezpieczne pasmo.`; }
      else reason = `Ciepło ${Math.round(heat)}% było poza pasmem, ale bez kary.`;
    } else if (condition.id === "modules") {
      const distinct = new Set((outcome.events || []).filter((ev) => (own(MODULES,ev)?MODULES[ev]:undefined))).size;
      if (distinct >= 2) { result = "success"; reason = `Kulka trafiła ${distinct} różne moduły.`; }
      else if (distinct === 0) { result = "break"; reason = "Kulka nie trafiła żadnego modułu."; }
      else reason = "Jeden moduł to za mało na +1, ale bez kary.";
    }
    const before = chain.value;
    let shieldUsed = false;
    if (result === "success") {
      const cap = automated ? 2 : 12;
      if (chain.value < cap) {
        chain.value += 1;
        chain.gained += 1;
        chain.peak = Math.max(chain.peak, chain.value);
      } else if (automated) {
        reason += " Automatyka utrzymuje maks. 2 łańcucha i nie buduje wyższego.";
      }
    } else if (result === "break" && !automated) {
      if (chain.shield) {
        chain.shield = false;
        shieldUsed = true;
        reason += " Tarcza uratowała łańcuch.";
      } else if (chain.value > 0) {
        chain.value = Math.floor(chain.value / 2);
        chain.broken += 1;
      }
    } else if (result === "break" && automated) {
      reason += " Automatyka nie łamie ręcznego łańcucha.";
      result = "neutral";
    }
    if (!automated) {
      chain.lastSlot = clamp(int(outcome.slotIndex, 3), 0, 6);
      chain.seriesBalls += 1;
      if (chain.seriesBalls >= 7) {
        chain.series += 1;
        const next = nextChainCondition(state);
        reason += ` Nowa seria, warunek: ${next.name}.`;
      }
    }
    chain.lastReason = reason;
    if (result === "success" && chain.value > before) {
      emitEvent(state, "chain.gained", automated ? "automation" : "player", reason);
    } else if (result === "break" && chain.value < before) {
      emitEvent(state, "chain.broken", "player", reason);
    }
    return { condition, result, before, after: chain.value, reason, shieldUsed, automated };
  }

  function defaultState(now) {
    const state = {
      version: SAVE_VERSION,
      coins: 42,
      parts: 4,
      balls: 6,
      regenTimer: 0,
      heat: 0,
      overheatLock: 0,
      stage: 1,
      signals: 0,
      highestStage: 1,
      runCoins: 0,
      lifetimeCoins: 0,
      contractsDone: 0,
      contractsFailed: 0,
      bossesDone: 0,
      drops: 0,
      runDrops: 0,
      centerHits: 0,
      overheats: 0,
      materials: { heavy: 2, light: 2, copper: 0 },
      ownedModules: { bumper: 1, bubble: 1, cooler: 1 },
      moduleHpPool: {}, // Debug12: HP zdjetych modulow (bez darmowej naprawy)
      placedModules: {
        s1: { type: "bumper", hp: MODULES.bumper.hp },
        s4: { type: "bubble", hp: MODULES.bubble.hp },
        s9: { type: "cooler", hp: MODULES.cooler.hp }
      },
      upgrades: {},
      doctrine: null,
      sparks: 0,
      cores: 0,
      prestiges: 0,
      galaxy: "none",
      galaxiesDone: [],
      automation: { unlocked: false, on: false, heatCap: 45, reserve: 2 },
      // Deterministyczny seed nowej gry z timestampu: identyczny stan startowy
      // dla tego samego `now` (powtarzalne symulacje/workery, bez Math.random).
      contractSeed: 1000 + (Math.imul((now || 0) | 0, 0x9e3779b1) >>> 0) % 100000,
      offers: [],
      activeContract: null,
      achievements: [],
      generators: {},
      idleCoinAcc: 0,
      idlePartAcc: 0,
      trees: { research: [], sparks: [], cores: [], challenges: [] },
      challengeTokens: 0,
      mastery: { modules: {}, materials: {} },
      doctrineRuns: {},
      researchData: 0,
      dutyMode: "safe",
      theme: "amoled",
      activeMutation: null,
      mutationOffers: [],
      permanentMutations: [],
      contractsSinceMutation: 0,
      seenUnlocks: ["contracts"],
      migratedFrom: null,
      // Pamięć krzywej offline: łączny czas offline od ostatniej aktywnej
      // serii. Samo odebranie raportu jej nie resetuje.
      offlineAgeSeconds: 0,
      // Debug29: cap offline na łączny okres nieobecności od ręcznego zrzutu.
      offlinePeriodSeconds: 0,
      coinSources: { ball: 0, autoBall: 0, contract: 0, idle: 0, offline: 0, factory: 0, market: 0, other: 0 },
      offlineCoinAcc: 0,
      offlineHistogramAcc: 0,
      offlineHistogramPeriodSamples: 0,
      offlineAnomalyAcc: 0,
      offlinePartAcc: 0,
      offlineDataAcc: 0,
      lastEmitterX: 210,
      lastEmitterPower: 0.35,
      lastMaterial: "standard",
      schemaVersion: 1,
      layers: defaultLayers(),
      rngStreams: { contracts: 1000, fields: 17, chain: 29, recursion: 41, topology: 53, scale: 67, liveTable: 79, evolution: 97, contractClauses: 109, factions: 127, factory: 139 },
      eventLog: [],
      lastSavedAt: now || Date.now(),
      createdAt: now || Date.now()
    };
    state.offers = generateOffers(state);
    return state;
  }

  function sanitizeState(raw, now) {
    const base = defaultState(now);
    if (!isObj(raw)) return base;
    const s = { ...base }; for (const k of Object.keys(raw)) { if (Object.hasOwn(base,k)) s[k]=raw[k]; } // Debug12: whitelist top-level, extra klucze = bloat/quota
    s.version = SAVE_VERSION;
    s.coins = clamp(int(s.coins, base.coins), 0, 1e15);
    s.parts = clamp(int(s.parts, base.parts), 0, 1e12);
    s.balls = clamp(int(s.balls, base.balls), 0, maxBalls(s));
    s.regenTimer = clamp(num(s.regenTimer, 0), 0, 30);
    s.heat = clamp(num(s.heat, 0), 0, 100);
    s.overheatLock = clamp(num(s.overheatLock, 0), 0, 30);
    s.stage = clamp(int(s.stage, 1), 1, 99);
    s.signals = clamp(int(s.signals, 0), 0, 3);
    s.highestStage = clamp(Math.max(s.stage, int(s.highestStage, s.stage)), 1, 999);
    // Debug8 (audyt historii P2-1): liczniki lifetime tez maja capy, import
    // wymaksowanego stanu nie moze dawac wartosci spoza bezpiecznych intow.
    s.runCoins = clamp(int(s.runCoins, 0), 0, 9e15);
    s.lifetimeCoins = clamp(int(s.lifetimeCoins, 0), 0, 9e15);
    s.contractsDone = clamp(int(s.contractsDone, 0), 0, 1e9);
    s.contractsFailed = clamp(int(s.contractsFailed, 0), 0, 1e9);
    s.bossesDone = clamp(int(s.bossesDone, 0), 0, 1e9);
    s.drops = clamp(int(s.drops, 0), 0, 1e12);
    s.runDrops = clamp(int(s.runDrops, 0), 0, 1e12);
    s.createdAt = clamp(int(s.createdAt, now || Date.now()), 0, (now || Date.now()) + 3600000);
    s.migratedFrom = LEGACY_KEYS.includes(s.migratedFrom) ? s.migratedFrom : null;
    s.centerHits = clamp(int(s.centerHits, 0), 0, 1e12);
    s.overheats = clamp(int(s.overheats, 0), 0, 1e9);
    s.materials = { heavy: 0, light: 0, copper: 0, ...(isObj(s.materials) ? s.materials : {}) };
    for (const k of Object.keys(s.materials)) { if (!["heavy","light","copper"].includes(k)) delete s.materials[k]; else s.materials[k] = clamp(int(s.materials[k], 0), 0, 999); }
    s.ownedModules = isObj(s.ownedModules) ? { ...s.ownedModules } : {};
    for (const k of Object.keys(s.ownedModules)) {
      if (!(own(MODULES,k)?MODULES[k]:undefined)) delete s.ownedModules[k];
      else s.ownedModules[k] = clamp(int(s.ownedModules[k], 0), 0, 99);
    }
    s.placedModules = isObj(s.placedModules) ? { ...s.placedModules } : {};
    for (const [socketId, placed] of Object.entries(s.placedModules)) {
      if (!SOCKETS.some((x) => x.id === socketId) || !isObj(placed) || !(own(MODULES,placed.type)?MODULES[placed.type]:undefined)) {
        delete s.placedModules[socketId];
      } else {
        s.placedModules[socketId] = { type: placed.type,
          hp: clamp(num(placed.hp, (own(MODULES,placed.type)?MODULES[placed.type]:undefined).hp), 0, moduleMaxHp(s, placed.type)) };
      }
    }
    s.moduleHpPool = isObj(s.moduleHpPool) ? { ...s.moduleHpPool } : {};
    for (const k of Object.keys(s.moduleHpPool)) {
      if (!(own(MODULES,k)?MODULES[k]:undefined) || !Array.isArray(s.moduleHpPool[k])) delete s.moduleHpPool[k];
      else s.moduleHpPool[k] = s.moduleHpPool[k].slice(0, 99).map((hp) => clamp(num(hp, MODULES[k].hp), 0, moduleMaxHp(s, k)));
    }
    s.upgrades = isObj(s.upgrades) ? { ...s.upgrades } : {};
    for (const pair of UPGRADE_PAIRS) {
      if (!pair.options.some((o) => o.id === s.upgrades[pair.id])) delete s.upgrades[pair.id];
    }
    if (!(own(DOCTRINES,s.doctrine)?DOCTRINES[s.doctrine]:undefined)) s.doctrine = null;
    s.sparks = clamp(int(s.sparks, 0), 0, 1000000000000);
    s.cores = clamp(int(s.cores, 0), 0, 1e9);
    s.prestiges = clamp(int(s.prestiges, 0), 0, 1000000000); // cel: miliony, nie biliony
    if (!(own(GALAXIES,s.galaxy)?GALAXIES[s.galaxy]:undefined)) s.galaxy = "none";
    s.galaxiesDone = Array.isArray(s.galaxiesDone) ? s.galaxiesDone.filter((g) => (own(GALAXIES,g)?GALAXIES[g]:undefined)) : [];
    s.automation = { unlocked: !!(isObj(s.automation) && s.automation.unlocked), on: !!(isObj(s.automation) && s.automation.on),
      heatCap: isObj(s.automation) ? s.automation.heatCap : 45, reserve: isObj(s.automation) ? s.automation.reserve : 2 };
    s.automation.heatCap = clamp(int(s.automation.heatCap, 45), 10, 90);
    s.automation.reserve = clamp(int(s.automation.reserve, 2), 0, 20);
    s.contractSeed = int(s.contractSeed, base.contractSeed);
    const validContract = (c) => {
      if (!isObj(c) || !["earn","precision","sequence","heat","material","bet"].includes(c.type)) return null;
      const out = {}; for (const k of ["type","id","boss","stage","stake","totalBalls","ballsLeft","inFlight","progress","target","edges","edgeLimit","rewardCoins","rewardParts","sequence","seqIndex","material","zone","title","desc","rule"]) if (k in c) out[k]=c[k];
      out.id = typeof c.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(c.id) ? c.id : "c_restored";
      out.boss = !!c.boss;
      out.stage = clamp(int(c.stage, 1), 1, 999);
      out.stake = clamp(int(c.stake, 0), 0, 1e9);
      out.totalBalls = clamp(int(c.totalBalls, 7), 1, 99);
      out.ballsLeft = clamp(int(c.ballsLeft, out.totalBalls), 0, out.totalBalls);
      out.inFlight = 0; // kulki w locie sa runtime: po reloadzie rezerwacja zostaje, lot nie
      out.progress = clamp(num(c.progress, 0), 0, clamp(num(c.target, 1), 1, 1e12));
      out.target = clamp(num(c.target, 1), 1, 1e12);
      out.edges = clamp(int(c.edges, 0), 0, 999);
      out.edgeLimit = clamp(int(c.edgeLimit, 3), 0, 999);
      out.rewardCoins = clamp(int(c.rewardCoins, 0), 0, Math.min(10000000, out.stake * 20 + 5000)); // Debug12: nagroda wiazana ze stawka
      out.rewardParts = clamp(int(c.rewardParts, 0), 0, 100);
      out.sequence = Array.isArray(c.sequence) ? c.sequence.filter((x) => x === "center" || (own(MODULES,x)?MODULES[x]:undefined)) : [];
      out.seqIndex = clamp(int(c.seqIndex, 0), 0, 99);
      out.material = (own(MATERIALS,c.material)?MATERIALS[c.material]:undefined) ? c.material : "standard";
      out.zone = ["left","center","right"].includes(c.zone) ? c.zone : null;
      out.title = typeof c.title === "string" ? c.title.slice(0, 120) : "Kontrakt";
      out.desc = typeof c.desc === "string" ? c.desc.slice(0, 300) : "";
      out.rule = typeof c.rule === "string" ? c.rule : null;
      return out;
    };
    s.offers = Array.isArray(s.offers) ? s.offers.slice(0, 3).map(validContract).filter(Boolean) : [];
    for (const o of s.offers) { o.progress = 0; o.ballsLeft = o.totalBalls; if ((s.signals || 0) < 3) o.boss = false; }
    s.activeContract = validContract(s.activeContract);
    if (s.activeContract) {
      if ((s.signals || 0) < 3 && s.activeContract.boss && !(s.bossesDone > 0)) s.activeContract.boss = false;
      s.activeContract.progress = Math.min(s.activeContract.progress, Math.max(0, s.activeContract.target - 1));
    }
    s.achievements = Array.isArray(s.achievements) ? [...new Set(s.achievements.filter((x) => typeof x === "string" && x.length <= 64))].slice(0, 64) : [];
    s.generators = isObj(s.generators) ? { ...s.generators } : {};
    for (const k of Object.keys(s.generators)) {
      if (!(own(GENERATORS,k)?GENERATORS[k]:undefined)) delete s.generators[k];
      else s.generators[k] = clamp(int(s.generators[k], 0), 0, 999);
    }
    s.idleCoinAcc = clamp(num(s.idleCoinAcc, 0), 0, 0.999999);
    s.idlePartAcc = clamp(num(s.idlePartAcc, 0), 0, 0.999999);
    s.trees = isObj(s.trees) ? Object.fromEntries(Object.keys(TREES).map((k) => [k, s.trees[k]])) : {};
    for (const treeId of Object.keys(TREES)) {
      const owned = Array.isArray(s.trees[treeId]) ? s.trees[treeId] : [];
      s.trees[treeId] = [...new Set(owned.filter((id) => (own(TREES,treeId)?TREES[treeId]:undefined).nodes.some((n) => n.id === id)))];
    }
    s.challengeTokens = clamp(int(s.challengeTokens, 0), 0, 1000000);
    s.mastery = isObj(s.mastery) ? { modules: s.mastery.modules, materials: s.mastery.materials } : {};
    s.mastery.modules = isObj(s.mastery.modules) ? { ...s.mastery.modules } : {};
    s.mastery.materials = isObj(s.mastery.materials) ? { ...s.mastery.materials } : {};
    for (const k of Object.keys(s.mastery.modules)) { if (!own(MODULES,k)) delete s.mastery.modules[k]; else s.mastery.modules[k] = clamp(int(s.mastery.modules[k], 0), 0, 1000000); }
    for (const k of Object.keys(s.mastery.materials)) { if (!own(MATERIALS,k)) delete s.mastery.materials[k]; else s.mastery.materials[k] = clamp(int(s.mastery.materials[k], 0), 0, 1000000); }
    s.doctrineRuns = isObj(s.doctrineRuns) ? { ...s.doctrineRuns } : {};
    for (const k of Object.keys(s.doctrineRuns)) { if (!own(DOCTRINES,k)) delete s.doctrineRuns[k]; else s.doctrineRuns[k] = clamp(int(s.doctrineRuns[k], 0), 0, 999); }
    s.researchData = clamp(int(s.researchData, 0), 0, 1000000);
    if (!(own(DUTY_MODES,s.dutyMode)?DUTY_MODES[s.dutyMode]:undefined)) s.dutyMode = "safe";
    s.theme = s.theme === "dark" ? "dark" : "amoled";
    if (!(own(MUTATIONS,s.activeMutation)?MUTATIONS[s.activeMutation]:undefined)) s.activeMutation = null;
    s.mutationOffers = Array.isArray(s.mutationOffers) ? [...new Set(s.mutationOffers.filter((id) => (own(MUTATIONS,id)?MUTATIONS[id]:undefined)))].slice(0,8) : [];
    s.permanentMutations = Array.isArray(s.permanentMutations) ? [...new Set(s.permanentMutations.filter((id) => (own(MUTATIONS,id)?MUTATIONS[id]:undefined)))].slice(0,64) : [];
    s.contractsSinceMutation = clamp(int(s.contractsSinceMutation, 0), 0, 99);
    // Stary zapis v8 bez seenUnlocks: obecne odblokowania uznaj za widziane,
    // żeby aktualizacja nie zasypała gracza toastami o dawnych warstwach.
    // Warstwy sanityzowane PRZED seenUnlocks: layerUnlocks chodzi po
    // s.layers, a surowy czesciowy zapis (namespace'y bez ksztaltu, np.
    // topology bez edges) crashowal sanitizeState i gubil postep.
    s.layers = sanitizeLayers(raw.layers);
    s.seenUnlocks = Array.isArray(raw.seenUnlocks)
      ? [...new Set(raw.seenUnlocks.filter((id) => LAYER_IDS.includes(id)))]
      : layerUnlocks(s).filter((l) => l.unlocked).map((l) => l.id);
    // Stary zapis v8 bez pól audytu 3: wiek offline zaczyna od zera,
    // emiter od środka planszy. Brak pól nie może dawać NaN ani crasha.
    s.offlineAgeSeconds = clamp(num(s.offlineAgeSeconds, 0), 0, 10 * 365 * 24 * 3600);
    s.offlinePeriodSeconds = clamp(num(s.offlinePeriodSeconds, 0), 0, 10 * 365 * 24 * 3600);
    s.coinSources = isObj(s.coinSources) ? s.coinSources : {};
    for (const k of ["ball", "autoBall", "contract", "idle", "offline", "factory", "market", "other"])
      s.coinSources[k] = clamp(int(s.coinSources[k], 0), 0, 9e15);
    for (const k of Object.keys(s.coinSources))
      if (!["ball", "autoBall", "contract", "idle", "offline", "factory", "market", "other"].includes(k)) delete s.coinSources[k];
    s.offlineCoinAcc = clamp(num(s.offlineCoinAcc, 0), 0, 0.999999);
    s.offlineHistogramAcc = clamp(num(s.offlineHistogramAcc, 0), 0, 0.999999);
    s.offlineHistogramPeriodSamples = clamp(int(s.offlineHistogramPeriodSamples, 0), 0, 180);
    s.offlineAnomalyAcc = clamp(num(s.offlineAnomalyAcc, 0), 0, 0.999999);
    s.offlinePartAcc = clamp(num(s.offlinePartAcc, 0), 0, 0.999999);
    s.offlineDataAcc = clamp(num(s.offlineDataAcc, 0), 0, 0.999999);
    s.schemaVersion = clamp(int(s.schemaVersion, 1), 1, 999);
    const RNG_KEYS=["contracts","fields","chain","recursion","topology","scale","liveTable","evolution","contractClauses","factions","factory","dreams","policyCompiler","constitution","time","collapse","atlas","market","weather","orbits","echoes","universes","bossRegulator"];
    s.rngStreams = { contracts: s.contractSeed, fields: 17, chain: 29, recursion: 41 };
    if (isObj(raw.rngStreams)) for (const k of RNG_KEYS) if (k in raw.rngStreams) s.rngStreams[k]=raw.rngStreams[k];
    for (const k of Object.keys(s.rngStreams)) s.rngStreams[k] = int(s.rngStreams[k], 1);
    s._settledBallIds = Array.isArray(raw._settledBallIds) ? [...new Set(raw._settledBallIds.filter((x) => typeof x === "string" && x.length <= 80))].slice(-64) : [];
    s.eventLog = Array.isArray(raw.eventLog) ? raw.eventLog.slice(-40).filter(isObj).map((e) => ({
      type: String(e.type || "event").slice(0, 64), cause: String(e.cause || "system").slice(0, 32),
      detail: String(e.detail || "").slice(0, 180), drop: clamp(int(e.drop, 0), 0, 1000000000)
    })) : [];
    s.lastEmitterX = clamp(num(s.lastEmitterX, 210), 36, 384);
    s.lastEmitterPower = clamp(num(s.lastEmitterPower, 0.35), 0, 1);
    if (!(own(MATERIALS,s.lastMaterial)?MATERIALS[s.lastMaterial]:undefined)) s.lastMaterial = "standard";
    s.lastSavedAt = Math.min(int(s.lastSavedAt, now || Date.now()), (now || Date.now()) + 3600000);
    if (!s.activeContract && s.offers.length < 3) s.offers = generateOffers(s);
    // Debug6 P1: znane warstwy szly przez spread, wiec extra pola rosly bez limitu.
    const prune=(v,d)=>{if(typeof v==="string")return v.slice(0,512);if(Array.isArray(v))return v.slice(0,128).map(x=>prune(x,d+1));if(isObj(v)){if(d>6)return{};const o={};for(const[k,x]of Object.entries(v).slice(0,128)){if(k==="__proto__"||k==="constructor"||k==="prototype")continue;o[k]=prune(x,d+1);}return o;}return v;};
    for(const k of Object.keys(s)) s[k]=prune(s[k],0); // Debug12: prune calego stanu, nie tylko layers
    if(s.layers.scale&&Array.isArray(s.layers.scale.gateEpisode))s.layers.scale.gateEpisode=s.layers.scale.gateEpisode.filter(x=>typeof x==="string"&&x.length<=64).slice(0,32);
    return s;
  }

  function migrateLegacy(raw, now, legacyKey) {
    if (!isObj(raw)) return defaultState(now);
    const s = defaultState(now);
    const oldCoins = Math.max(0, num(raw.coins, 0));
    const oldSparks = Math.max(0, int(raw.sparks, 0));
    const oldCores = Math.max(0, int(raw.cores, 0));
    const oldStage = Math.max(1, int(raw.highestStage || raw.stage, 1));
    const achievements = Array.isArray(raw.achievements) ? raw.achievements.length : 0;
    s.coins = 42 + Math.min(900, Math.floor(Math.log10(oldCoins + 10) * 90));
    s.parts = 4 + Math.min(30, achievements);
    s.sparks = oldSparks;
    s.cores = oldCores;
    s.stage = clamp(1 + Math.floor(Math.log2(oldStage)), 1, 6);
    s.highestStage = s.stage;
    s.balls = maxBalls(s);
    s.materials.heavy += Math.min(6, Math.floor(oldStage / 3));
    s.materials.light += Math.min(6, Math.floor(oldStage / 3));
    s.materials.copper += oldSparks >= 14 ? 3 : 0;
    s.theme = raw.theme === "dark" ? "dark" : "amoled";
    s.migratedFrom = LEGACY_KEYS.includes(legacyKey) ? legacyKey : "plinko_imperium_ad_v7";
    s.offers = generateOffers(s);
    return sanitizeState(s, now);
  }

  // Kompletny zapis v8: pola rdzenia + namespace'y warstw. Stary v8 bez
  // seenUnlocks/offline/nowszych warstw przechodzi (sanitize je uzupelni),
  // ale layers:{} / brak rdzenia to uszkodzenie, nie zapis do backupu.
  function isCompleteSave(v) {
    if (!isObj(v) || v.version !== SAVE_VERSION) return false;
    if (![v.coins, v.parts, v.stage, v.balls].every(Number.isFinite)) return false;
    if (!isObj(v.materials) || !isObj(v.ownedModules) || !isObj(v.placedModules)
      || !isObj(v.generators) || !isObj(v.trees) || !Array.isArray(v.offers)) return false;
    if (!isObj(v.layers) || !isObj(v.layers.fields) || !isObj(v.layers.chain)) return false;
    try { sanitizeState(v, Date.now()); return true; } catch (_) { return false; }
  }
  function parseSave(rawText, legacyText, now, legacyKey) {
    if (rawText) {
      try { const v = JSON.parse(rawText);
        if (isObj(v) && v.version === SAVE_VERSION && !isCompleteSave(v)) throw new Error("incomplete v8");
        return sanitizeState(v, now); } catch (_) { /* backup/legacy/nowa gra poniżej */ }
    }
    if (legacyText) {
      try { return migrateLegacy(JSON.parse(legacyText), now, legacyKey); } catch (_) { /* nowa gra poniżej */ }
    }
    return defaultState(now);
  }
  // Eksport/import zapisu: koperta z checksuma (FNV-1a) wykrywa uciety/
  // podmieniony tekst przed sanityzacja; import nigdy nie ufa polom.
  function saveChecksum(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  function exportSave(state, now) {
    const payload = JSON.stringify(sanitizeState(state, now || Date.now()));
    return JSON.stringify({ kind: "plinko-imperium-save", version: SAVE_VERSION,
      exportedAt: now || Date.now(), checksum: saveChecksum(payload), payload });
  }
  function importSave(text, now, currentState) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, reason: "Pusty tekst zapisu." };
    if (text.length > 2000000) return { ok: false, reason: "Zapis za duży (limit 2 MB)." };
    let raw, checksum = null;
    try { raw = JSON.parse(text); } catch (_) { return { ok: false, reason: "To nie jest poprawny JSON zapisu." }; }
    if (isObj(raw) && raw.kind === "plinko-imperium-save") {
      if (typeof raw.payload !== "string" || saveChecksum(raw.payload) !== raw.checksum)
        return { ok: false, reason: "Checksuma zapisu się nie zgadza: tekst ucięty albo podmieniony." };
      checksum = raw.checksum;
      try { raw = JSON.parse(raw.payload); } catch (_) { return { ok: false, reason: "Uszkodzony payload zapisu." }; }
    }
    if (!isObj(raw)) return { ok: false, reason: "Zapis nie jest obiektem stanu gry." };
    if (raw.version === SAVE_VERSION && (!isObj(raw.layers) || !isObj(raw.layers.fields) || !isObj(raw.layers.chain)))
      return { ok: false, reason: "Zapis jest niekompletny (brak warstw): import odrzucony, obecny postęp bez zmian." };
    try {
      const state = sanitizeState(raw, now || Date.now());
      // Idempotencja install-over: ten sam zapis co obecny stan = no-op,
      // UI nie nadpisuje slotu pre_import i nie pyta o potwierdzenie.
      if (currentState && checksum) {
        const norm = (x) => { const c = { ...x }; delete c.lastSavedAt; delete c.createdAt; return JSON.stringify(c); };
        if (norm(sanitizeState(sanitizeState(currentState, now || Date.now()), now || Date.now())) === norm(state))
          return { ok: true, already: true, checksum, state };
      }
      return { ok: true, checksum, state };
    }
    catch (_) { return { ok: false, reason: "Zapis ma uszkodzona strukture warstw." }; }
  }

  function maxBalls(state) {
    return 6 + (state.upgrades && state.upgrades.supply === "magazine" ? 3 : 0) +
      Math.min(4, Math.floor((state.prestiges || 0) / 2)) +
      (hasNode(state, "sparks", "big_magazine") ? 4 : 0) +
      (hasNode(state, "research", "ball_silo") ? 2 : 0);
  }
  function regenSeconds(state) {
    let sec = state.upgrades && state.upgrades.supply === "regen" ? 7 : 10;
    if (hasNode(state, "research", "fast_feeder")) sec *= 0.8;
    if (hasNode(state, "sparks", "eternal_feeder")) sec *= 0.85;
    return Math.max(3.5, sec);
  }
  function maxActiveBalls(state) {
    return 3 + Math.min(3, Math.floor((state.stage || 1) / 3)) + (state.automation && state.automation.unlocked ? 1 : 0);
  }
  function coolingRate(state) {
    let rate = 2.4;
    if (state.upgrades && state.upgrades.heat === "cooling") rate *= 1.7;
    if (state.upgrades && state.upgrades.heat === "radiator") rate *= 0.72;
    if (state.doctrine === "gambler") rate *= 0.85;
    if (state.doctrine === "controller") rate *= 1.15;
    if (hasNode(state, "research", "heat_pipes")) rate *= 1.35;
    if (hasNode(state, "research", "overclock")) rate *= 0.8;
    if (state.activeMutation === "cool_reactor") rate *= 1.8;
    if (masteryLevel(state, "modules", "cooler") >= 2) rate *= 1.15;
    return rate;
  }
  function heatPayoutMultiplier(state, heat) {
    let per = 0.0085;
    if (state.upgrades && state.upgrades.heat === "radiator") per *= 1.6;
    if (state.doctrine === "gambler") per *= 1.9;
    if (state.doctrine === "controller") per *= 0.55;
    if (hasNode(state, "challenges", "hot_blood")) per *= 1.25;
    if (state.activeMutation === "cool_reactor") per *= 0.25;
    return 1 + clamp(heat, 0, 100) * per;
  }
  function pegRestitutionMultiplier(state) {
    return state && state.activeMutation === "slick_pegs" ? 1.18 : 1;
  }
  function pegRestitution(state, material, galaxy) {
    const mat = (own(MATERIALS,material)?MATERIALS[material]:undefined) || MATERIALS.standard;
    const gal = galaxy || (own(GALAXIES,state && state.galaxy)?GALAXIES[state && state.galaxy]:undefined) || GALAXIES.none;
    return mat.restitution * gal.restitution * pegRestitutionMultiplier(state);
  }
  function spreadMultiplier(state) {
    let m = 1;
    if (state.upgrades && state.upgrades.aim === "sight") m *= 0.5;
    if (state.doctrine === "controller") m *= 0.45;
    if (state.doctrine === "gambler") m *= 1.35;
    if (hasNode(state, "research", "gyro")) m *= 0.75;
    if (state.activeMutation === "slick_pegs") m *= 1.25;
    return m * (1 + clamp(state.heat || 0, 0, 100) / 130);
  }
  function moduleMaxHp(state, type) {
    let hp = ((own(MODULES,type)?MODULES[type]:undefined)||{hp:1}).hp;
    if (state.upgrades && state.upgrades.workshop === "durability") hp *= 1.7;
    if (state.doctrine === "engineer") hp *= 1.6;
    if (hasNode(state, "research", "alloys")) hp *= 1.4;
    return Math.round(hp);
  }
  function moduleCostParts(state, type) {
    let cost = ((own(MODULES,type)?MODULES[type]:undefined)||{costParts:0}).costParts;
    if (state.doctrine === "engineer") cost = Math.max(1, Math.ceil(cost * 0.75));
    return cost;
  }
  function materialCraftCost(state, material) {
    let cost = ((own(MATERIALS,material)?MATERIALS[material]:undefined)||{craftParts:0}).craftParts;
    if (state.doctrine === "alchemist" && cost > 0) cost = Math.max(1, cost - 1);
    return cost;
  }
  function unlockedModuleTypes(state) {
    return Object.values(MODULES).filter((m) => state.stage >= m.unlockStage || state.highestStage >= m.unlockStage);
  }
  function placedCount(state, type) {
    return Object.values(state.placedModules || {}).filter((p) => p.type === type).length;
  }
  function availableModuleCount(state, type) {
    return Math.max(0, (own(state.ownedModules||{},type)&&Number.isFinite(state.ownedModules[type])?state.ownedModules[type]:0) - placedCount(state, type));
  }

  function contractReward(state, baseCoins, baseParts) {
    let coins = baseCoins;
    let parts = baseParts;
    if (state.upgrades && state.upgrades.contract === "negotiator") coins = Math.round(coins * 1.25);
    if (state.doctrine === "controller") coins = Math.round(coins * 1.1);
    if (hasNode(state, "sparks", "gold_contracts")) coins = Math.round(coins * 1.2);
    if (hasNode(state, "challenges", "boss_hunter")) parts += 1;
    if (state.activeMutation === "magnetic_drift") coins = Math.round(coins * 1.15);
    return { coins, parts };
  }

  function sequenceForState(state, rng) {
    const placed = [...new Set(Object.values(state.placedModules || {}).map((p) => p.type))];
    const pool = placed.filter((t) => ["bumper", "gate", "rotor", "pocket", "portal", "bubble"].includes(t));
    const first = pool.length ? pool[Math.floor(rng() * pool.length)] : "bumper";
    const secondPool = pool.filter((t) => t !== first);
    const second = secondPool.length ? secondPool[Math.floor(rng() * secondPool.length)] : null;
    return second ? [first, second, "center"] : [first, "center"];
  }

  function makeContract(state, rng, index, boss, forcedType) {
    const stage = state.stage || 1;
    const types = ["earn", "precision", "sequence", "heat", "material"];
    const type = forcedType || (boss && stage % 6 === 0 ? "sequence" : types[(index + Math.floor(rng() * types.length)) % types.length]);
    const stake = Math.round((boss ? 24 : 8) + stage * (boss ? 8 : 3) + rng() * 5);
    const balls = boss ? 9 : ((state.contractsDone || 0) < 2 ? 5 : 7);
    const reward = contractReward(
      state,
      Math.round(stake * (boss ? 2.4 : 1.9) + stage * 8),
      boss ? 5 + Math.floor(stage / 2) : 2 + Math.floor(rng() * 2)
    );
    const anomaly = !boss && rng() < (hasNode(state, "challenges", "contract_chain") ? 0.45 : 0.28)
      ? ["edge_tax", "hot_start", "narrow_center"][Math.floor(rng() * 3)]
      : null;
    if (anomaly) { reward.coins = Math.round(reward.coins * 1.45); reward.parts += 1; }
    const c = {
      id: "c" + state.contractSeed + "_" + index + "_" + Math.floor(rng() * 1e9),
      type, boss: !!boss, stage, stake, ballsLeft: balls, totalBalls: balls,
      progress: 0, edges: 0, edgeLimit: (boss ? 2 : 3) + (hasNode(state, "challenges", "edge_insurance") ? 1 : 0),
      target: 0, sequence: [], seqIndex: 0, material: "standard",
      heatLimit: 85, rewardCoins: reward.coins, rewardParts: reward.parts,
      anomaly, rule: boss ? BOSS_RULES[(stage - 1) % BOSS_RULES.length].id : anomaly,
      title: "", desc: ""
    };
    if (type === "earn") {
      c.target = Math.round((boss ? 58 : 34) * (1 + 0.16 * (stage - 1)) * Math.pow(1.02, stage - 1) * balls / 7);
      c.title = boss ? "Boss: kasa albo nic" : "Zarabiaj pod presją";
      c.desc = `Zdobądź ${c.target} monet w ${balls} kulkach.`;
    } else if (type === "precision") {
      c.target = boss ? 6 : (balls < 7 ? 3 : 4);
      c.title = boss ? "Boss: snajper środka" : "Środek albo wstyd";
      c.desc = `Zdobądź ${c.target} pkt precyzji: środek 2 pkt, sąsiedni slot 1 pkt. Maks. ${c.edgeLimit} krawędzie.`;
    } else if (type === "sequence") {
      c.sequence = sequenceForState(state, rng);
      c.target = c.sequence.length;
      c.title = boss ? "Boss: próba sekwencji" : "Sekwencja toru";
      c.desc = "W trakcie kontraktu, w kolejności: " + c.sequence.map((x) => x === "center" ? "środek" : (own(MODULES,x)?MODULES[x]:undefined).name.toLowerCase()).join(" → ") + ".";
    } else if (type === "heat") {
      c.target = Math.round((boss ? 40 : 24) * (1 + 0.16 * (stage - 1)) * Math.pow(1.02, stage - 1) * balls / 7);
      c.title = boss ? "Boss: gorący reaktor" : "Gra na granicy";
      c.desc = `Zdobądź ${c.target} monet, kończąc kulki przy cieple co najmniej 30%. Przegrzanie kończy kontrakt.`;
    } else if (type === "bet") {
      c.zone = ["left", "center", "right"][Math.floor(rng() * 3)];
      c.target = boss ? 4 : 3;
      c.title = boss ? "Boss: zakład na rozkład" : "Zakład na rozkład";
      c.desc = `Przewidujesz strefę: ${c.zone === "left" ? "lewa" : c.zone === "right" ? "prawa" : "środek"}. Traf ją ${c.target} razy w limicie kulek.`;
    } else {
      c.material = rng() < 0.5 ? "heavy" : "light";
      c.target = Math.round((boss ? 42 : 24) * (1 + 0.16 * (stage - 1)) * Math.pow(1.02, stage - 1) * balls / 7);
      c.title = boss ? "Boss: materiał" : "Test materiału";
      c.desc = `Zdobądź ${c.target} monet kulkami: ${(own(MATERIALS,c.material)?MATERIALS[c.material]:undefined).name.toLowerCase()}. Inne kulki nie liczą się do celu.`;
    }
    if (c.rule) {
      const rule = BOSS_RULES.find((r) => r.id === c.rule);
      if (rule) c.desc += " Reguła: " + rule.name + " — " + rule.desc;
    }
    return c;
  }

  function generateOffers(state) {
    const rng = mulberry32((state.contractSeed || 1) + (state.stage || 1) * 7919 + (state.contractsDone || 0) * 104729);
    const pool = (state.contractsDone || 0) >= 1 && (state.stage || 1) >= 2
      ? ["precision", "sequence", "heat", "material", "bet"]
      : ["precision", "sequence", "heat", "bet", "earn"];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const offers = [makeContract(state, rng, 0, false, "earn"),
      makeContract(state, rng, 1, false, pool[0]),
      makeContract(state, rng, 2, false, pool[1])];
    if ((state.signals || 0) >= 3) offers[0] = makeContract(state, rng, 0, true);
    return offers;
  }

  function refreshOffers(state) {
    state.contractSeed = (state.contractSeed || 1) + 1;
    state.offers = generateOffers(state);
    return state.offers;
  }

  function startContract(state, contractId) {
    if (ensureLayers(state).recursion.pending) {
      return { ok: false, reason: "Najpierw rozlicz decyzję głębi: wypłać albo nurkuj." };
    }
    if (state.activeContract) return { ok: false, reason: "Masz już aktywny kontrakt." };
    const c = (state.offers || []).find((x) => x.id === contractId);
    if (!c) return { ok: false, reason: "Ten kontrakt już zniknął." };
    if (state.coins < c.stake) return { ok: false, reason: "Brakuje monet na stawkę." };
    state.coins -= c.stake;
    state.activeContract = JSON.parse(JSON.stringify(c));
    state.offers = [];
    bindClausesToContract(state,state.activeContract);
    if (c.rule === "hot_start") state.heat = Math.max(state.heat, 55);
    return { ok: true, contract: state.activeContract };
  }

  function finalizeContract(state, outcome, reason) {
    const c = state.activeContract;
    if (!c) return null;
    const success = outcome === "success";
    const abandoned = outcome === "abandoned";
    state.activeContract = null;
    // Ukończony kontrakt (wygrana albo prawdziwa porażka) to rzeczywisty
    // postęp aktywnej gry: odbudowuje wydajność offline. Porzucenie nie.
    if (!abandoned) state.offlineAgeSeconds = Math.max(0,(state.offlineAgeSeconds||0)-(success?3600:900));
    let message = "";
    let stageAdvanced = false;
    let coreEarned = false;
    let researchDataGained = 0;
    if (success) {
      state.coins += c.rewardCoins; trackCoinSource(state, "contract", c.rewardCoins);
      state.parts += c.rewardParts;
      state.contractsDone += 1;
      if (c.boss) {
        state.bossesDone += 1;
        state.challengeTokens = (state.challengeTokens || 0) + 1;
        state.stage += 1;
        state.highestStage = Math.max(state.highestStage, state.stage);
        state.signals = 0;
        stageAdvanced = true;
        if (state.galaxy !== "none" && c.stage >= 5) {
          if (!state.galaxiesDone.includes(state.galaxy)) state.galaxiesDone.push(state.galaxy);
          state.cores += 1;
          coreEarned = true;
        }
        message = `✓ SUKCES — Boss pokonany. Etap ${state.stage} odblokowany. +${c.rewardCoins} monet, +${c.rewardParts} części.`;
      } else {
        state.signals = clamp(state.signals + 1, 0, 3);
        message = `✓ SUKCES — Kontrakt ukończony. +${c.rewardCoins} monet, +${c.rewardParts} części. Sygnały: ${state.signals}/3.`;
      }
    } else {
      state.contractsFailed += 1;
      if (abandoned) {
        // Dobrowolne porzucenie: stawka przepada, bez danych badawczych,
        // ubezpieczenia i pocieszenia. Milestone'y progresji działają tak samo.
        message = `Kontrakt porzucony. Stawka ${c.stake} monet przepada, bez danych badawczych, ubezpieczenia i pocieszenia.${c.boss ? " Sygnały zostają " + state.signals + "/3, stół i build odblokowane — możesz zmienić build i spróbować bossa ponownie za nową stawkę. Bez softlocka." : ""}`;
      } else {
        researchDataGained = 1;
        state.researchData = (state.researchData || 0) + researchDataGained;
        let refund = 0;
        if (state.upgrades && state.upgrades.contract === "insurance") {
          refund = Math.floor(c.stake / 2);
          state.coins += refund; trackCoinSource(state, "contract", refund);
        }
        let consolation = "";
        if (c.target > 0 && c.progress >= c.target * 0.7 && reason !== "przegrzanie") {
          // Cap laczny 75% stawki: celowe oblanie z ubezpieczeniem nie jest darmowe.
          const back = Math.max(0, Math.min(Math.floor(c.stake / 2), Math.floor(c.stake * 0.75) - refund));
          state.coins += back; trackCoinSource(state, "contract", back);
          state.parts += 1;
          consolation = ` Blisko celu: zwrot ${back} monet i +1 część.`;
        }
        message = `✗ PORAŻKA — Kontrakt oblany (${reason || "brak kulek"}). Stawka ${c.stake} monet przepada${refund ? `, ubezpieczenie zwraca ${refund}` : ""}. +1 dane badawcze.${consolation}${c.boss ? " Sygnały zostają " + state.signals + "/3, stół i build odblokowane — zmień build/mutacje i spróbuj bossa ponownie za nową stawkę. Bez softlocka." : " Sygnały zostają " + state.signals + "/3."}`;
      }
    }
    const clauseResult = settleContractClauses(state,c,success,abandoned);
    if (clauseResult && !abandoned) {
      const net = clauseResult.bonusCoins - clauseResult.penaltyCoins;
      state.coins = Math.max(0,state.coins + net); if (net > 0) trackCoinSource(state, "contract", net);
      state.parts += clauseResult.bonusParts;
      message += " " + clauseResult.detail;
    } else if (clauseResult && abandoned) {
      message += " " + clauseResult.detail;
    }
    const factionResult = factionContractSettled(state,c,success,abandoned,clauseResult);
    if (factionResult) message += " " + factionResult.detail;
    if (success) {
      state.contractsSinceMutation = (state.contractsSinceMutation || 0) + 1;
      if (state.activeMutation && !state.permanentMutations.includes(state.activeMutation)) {
        state.permanentMutations.push(state.activeMutation);
        message += " Mutacja przetestowana i odblokowana na stałe: " + (own(MUTATIONS,state.activeMutation)?MUTATIONS[state.activeMutation]:undefined).name + ".";
      }
    }
    const finishedContracts = (state.contractsDone || 0) + (state.contractsFailed || 0);
    const firstMutationDue = finishedContracts >= 2 && !state.activeMutation &&
      !(state.mutationOffers || []).length && !(state.permanentMutations || []).length;
    if (firstMutationDue || (success && (c.boss || state.contractsSinceMutation >= 3))) {
      state.contractsSinceMutation = 0;
      state.mutationOffers = generateMutationOffers(state);
      message += finishedContracts <= 2 && !c.boss
        ? " Pierwsza mutacja: wybierz 1 z 3 kart przed bossem."
        : " Przygotowano 3 karty mutacji do wyboru.";
    }
    emitEvent(state, "contract.finished", abandoned ? "player" : "contract",
      success ? "Kontrakt ukończony." : abandoned ? "Kontrakt porzucony." : "Kontrakt oblany.");
    refreshOffers(state);
    checkAchievements(state);
    return { ok: true, success, abandoned, lost: success ? 0 : c.stake,
      researchDataGained, message, stageAdvanced, coreEarned, contract: c, clauseResult, factionResult };
  }

  // Kill na ostatniej kulce kontraktu: rezerwacja zjada ballsLeft, lot
  // ginie przy reloadzie. Kontrakt konczy sie jako porazka (ubezpieczenie,
  // pocieszenie, dane), nie soft-lock z jedynym wyjsciem abandon.
  function settleExhaustedContract(state) {
    const c = state.activeContract;
    if (!c || (c.ballsLeft || 0) > 0 || (c.inFlight || 0) > 0) return null;
    if (ensureLayers(state).recursion.pending) return null;
    return finalizeContract(state, "failure", "ostatnia kulka przepadla przy zamknieciu aplikacji");
  }

  function abandonContract(state) {
    if (ensureLayers(state).recursion.pending) {
      return { ok: false, reason: "Najpierw rozlicz decyzję głębi: wypłać albo nurkuj." };
    }
    if (!state.activeContract) return { ok: false, reason: "Brak aktywnego kontraktu." };
    const exhausted = settleExhaustedContract(state);
    if (exhausted) return exhausted;
    return finalizeContract(state, "abandoned");
  }

  function finishContract(state, success, reason) {
    return finalizeContract(state, success ? "success" : "failure", reason);
  }

  function applySettledBall(state, outcome, coinsOverride) {
    const messages = [];
    const coins = Math.max(0, Math.round(coinsOverride == null ? outcome.coins || 0 : coinsOverride));
    state.coins += coins;
    state.runCoins += coins;
    state.lifetimeCoins += coins;
    trackCoinSource(state, outcome.automated ? "autoBall" : "ball", coins);
    if (outcome.slotIndex === 3) state.centerHits += 1;
    if (!state.mastery) state.mastery = { modules: {}, materials: {} };
    for (const ev of outcome.events || []) {
      if ((own(MODULES,ev)?MODULES[ev]:undefined)) state.mastery.modules[ev] = (state.mastery.modules[ev] || 0) + 1;
    }
    if (outcome.material) state.mastery.materials[outcome.material] = (state.mastery.materials[outcome.material] || 0) + 1;
    const layers = ensureLayers(state);
    let fieldResult = null;
    if (layers.fields.enabled && layers.fields.law && !outcome.automated &&
        outcome.countsForContract !== false && (outcome.fieldCrossings || 0) > 0) {
      layers.fields.crossings += outcome.fieldCrossings;
      const shardsBefore = layers.fields.shards;
      layers.fields.shards = clamp(layers.fields.shards + 1, 0, 999);
      fieldResult = { crossings: outcome.fieldCrossings, shardsGained: layers.fields.shards - shardsBefore,
        shards: layers.fields.shards };
      emitEvent(state, "field.boundary_crossed", "player",
        `Kontrolowane przekroczenie granicy: +${fieldResult.shardsGained} Odłamek Prawa.`);
    }
    let topologyResult=null;
    {
      const t=layers.topology;
      const edgeIds=[...new Set((outcome.topologyEdges||[]).filter(id=>(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined)))];
      const nodeIds=[...new Set((outcome.topologyNodes||[]).filter(id=>SOCKETS.some(x=>x.id===id)))];
      if (t.enabled && topologyUnlocked(state) && !outcome.automated && outcome.countsForContract!==false && !(state.activeContract && state.activeContract.boss)) {
        let binderGained=0;
        if (edgeIds.length>=2) {
          t.flowBalls=(t.flowBalls||0)+1;
          if (t.flowBalls%12===0) { binderGained=1; t.binder=clamp(t.binder+1,0,999); }
        }
        let routeResult=null;
        if (t.route) {
          const route=t.route, def=(own(TOPOLOGY_ROUTES,route.id)?TOPOLOGY_ROUTES[route.id]:undefined);
          const left=nodeIds.some(id=>SOCKETS.find(x=>x.id===id).x<180);
          const right=nodeIds.some(id=>SOCKETS.find(x=>x.id===id).x>240);
          const success=route.id==="center" ? edgeIds.length>=2 && outcome.slotIndex>=1 && outcome.slotIndex<=5
            : route.id==="edge" ? edgeIds.length>=1 && (outcome.slotIndex<=1||outcome.slotIndex>=5)
            : left&&right&&edgeIds.length>=1;
          if (success) route.progress+=1;
          if(!outcome.reserved)route.ballsLeft-=1;
          if (route.progress>=def.target) {
            const lawBonus=layers.fields.law && layers.fields.law!=="sticky" ? 1 : 0;
            const outerEdges=edgeIds.filter(id=>{const e=(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined);
              const a=SOCKETS.find(x=>x.id===e.from),b=SOCKETS.find(x=>x.id===e.to);
              return (a.x<150&&b.x<150)||(a.x>270&&b.x>270);}).length;
            const edgeBonus=route.id==="edge"&&outerEdges>=1?1:0;
            const rewardBinder=3+lawBonus+edgeBonus;
            t.binder=clamp(t.binder+rewardBinder,0,999); const routeParts=Math.max(0,2-Math.floor((t.routesDone||0)/5)); state.parts+=routeParts; t.routesDone+=1;
            if(route.id==="edge")state.heat=clamp(state.heat-4,0,100); // edges: Spoiwo/części/chłodzenie kosztem monet
            binderGained+=rewardBinder;
            routeResult={id:route.id,done:true,progress:route.progress,target:def.target,ballsLeft:route.ballsLeft,rewardBinder,rewardParts:routeParts,lawBonus,edgeBonus,outerEdges};
            t.lastOutcome=`${def.name} ukończony: +${rewardBinder} Spoiwa i +2 części${lawBonus?" (premia za prawo inne niż lepkie)":""}${edgeBonus?" (szyna brzegowa +1 Spoiwo)":""}${route.id==="edge"?" i -4% ciepła":""}.`;
            t.route=null; messages.push(t.lastOutcome);
            emitEvent(state,"topology.route_done","player",t.lastOutcome);
          } else if (route.ballsLeft<=0) {
            t.routesFailed+=1;
            routeResult={id:route.id,done:false,failed:true,progress:route.progress,target:def.target,ballsLeft:0};
            t.lastOutcome=`${def.name} nieukończony: ${route.progress}/${def.target}. Zmień blueprint albo celowanie; krawędzie zostają.`;
            t.route=null; messages.push(t.lastOutcome);
            emitEvent(state,"topology.route_failed","player",t.lastOutcome);
          } else {
            routeResult={id:route.id,done:false,progress:route.progress,target:def.target,ballsLeft:route.ballsLeft,success};
            t.lastOutcome=`${def.name}: ${route.progress}/${def.target}, zostało ${route.ballsLeft} kulek. ${success?"Trasa zaliczona.":"Ta kulka nie spełniła trasy."}`;
          }
        }
        if (edgeIds.length) {
          topologyResult={edges:edgeIds,nodes:nodeIds,hits:outcome.topologyHits||edgeIds.length,
            overloads:outcome.topologyOverloads||0,binderGained,binder:t.binder,route:routeResult};
          if (binderGained && !routeResult) messages.push(`Trasa ${edgeIds.join(" → ")}: kamień milowy przepływu, +${binderGained} Spoiwo.`);
          emitEvent(state,"topology.flow_measured","player",`Przepływ ${edgeIds.join(" → ")}; Spoiwo +${binderGained}.`);
        } else if (routeResult) topologyResult={edges:[],nodes:nodeIds,hits:0,overloads:0,binderGained,binder:t.binder,route:routeResult};
        for (const id of Object.keys(t.loads)) t.loads[id]=Math.max(0,t.loads[id]*0.84-0.04);
      }
    }
    const chainResult = evaluateChain(state, outcome);
    if (chainResult && chainResult.result === "break" && chainResult.after < chainResult.before) {
      messages.push(`Łańcuch ${chainResult.before} → ${chainResult.after}: ${chainResult.reason}`);
    } else if (chainResult && chainResult.result === "success" && chainResult.after > chainResult.before &&
        (chainResult.after === 2 || chainResult.after === 3)) {
      messages.push(`Łańcuch Rezonansu: ${chainResult.after}. ${chainResult.reason} Możesz wydać go na interwencję pola.`);
    }
    // Powrót z głębi zmienia następną decyzję: sukces dokłada łańcuch,
    // Pustka/Zapaść może go złamać, a pieczęć zmusza do innego celu.
    if (outcome.recursionEffect === "success" && layers.chain.enabled && fieldsUnlocked(state)) {
      if (layers.chain.value < 12) {
        layers.chain.value += 1;
        layers.chain.gained += 1;
        layers.chain.peak = Math.max(layers.chain.peak, layers.chain.value);
      }
      layers.chain.lastReason = "Powrót z głębi wzmocnił łańcuch.";
    } else if (outcome.recursionEffect === "failure" && layers.chain.enabled && fieldsUnlocked(state)) {
      if (layers.chain.shield) {
        layers.chain.shield = false;
        layers.chain.lastReason = "Tarcza uratowała łańcuch po porażce w głębi.";
      } else if (layers.chain.value > 0) {
        layers.chain.value = Math.floor(layers.chain.value / 2);
        layers.chain.broken += 1;
        layers.chain.lastReason = "Porażka w głębi złamała łańcuch o połowę.";
      }
    }
    if (!outcome.automated && outcome.countsForContract !== false &&
        !outcome.recursionReturn && !outcome.reserved && layers.recursion.seal > 0) {
      layers.recursion.seal -= 1;
    }
    const c = state.activeContract;
    const clauseUpdate = updateContractClauses(state,outcome,{chainResult});
    if (clauseUpdate && clauseUpdate.events.length) messages.push(clauseUpdate.detail);
    let contractResult = null;
    // Kulka zalicza się wyłącznie do kontraktu aktywnego w chwili zrzutu.
    // Brak contractId (kulka sprzed kontraktu / stary outcome) nigdy nie zalicza.
    const countsForContract = c && outcome.countsForContract !== false &&
      outcome.contractId != null && outcome.contractId === c.id;
    if (c && countsForContract) {
      if (!outcome.reserved) c.ballsLeft -= 1;
      else c.inFlight = Math.max(0, (c.inFlight || 0) - 1);
      const isEdge = outcome.slotIndex === 0 || outcome.slotIndex === 6;
      if (isEdge) c.edges += 1;
      if (c.type === "earn") c.progress += coins;
      if (c.type === "precision") c.progress += outcome.slotIndex === 3 ? 2 : (outcome.slotIndex === 2 || outcome.slotIndex === 4) ? 1 : 0;
      if (c.type === "heat" && (outcome.heatAtSettle || 0) >= 30) c.progress += coins;
      if (c.type === "material" && outcome.material === c.material) c.progress += coins;
      if (c.type === "bet") {
        const zone = outcome.slotIndex <= 1 ? "left" : outcome.slotIndex >= 5 ? "right" : "center";
        if (zone === c.zone) c.progress += 1;
      }
      if (c.type === "sequence") {
        const seq = [...(outcome.events || [])];
        if (outcome.slotIndex === 3) seq.push("center");
        let idx = c.seqIndex || 0;
        for (const ev of seq) if (ev === c.sequence[idx]) idx += 1;
        c.seqIndex = idx;
        c.progress = c.seqIndex;
      }
      if (c.rule === "edge_tax" && isEdge) {
        const tax = Math.min(state.coins, Math.ceil((8 + c.stage * 2) * (hasNode(state, "challenges", "edge_insurance") ? 0.5 : 1)));
        state.coins -= tax;
        if (c.type === "earn" || c.type === "heat" || c.type === "material") c.progress = Math.max(0, c.progress - tax);
        messages.push(`Podatek od krawędzi: -${tax} monet.`);
      }
      const targetMet = c.progress >= c.target;
      if (outcome.overheated) contractResult = finishContract(state, false, "przegrzanie");
      else if (targetMet) contractResult = finishContract(state, true);
      else if (c.edges > c.edgeLimit && c.type === "precision") contractResult = finishContract(state, false, "za dużo krawędzi");
      else if (c.ballsLeft <= 0 && (c.inFlight || 0) <= 0) contractResult = finishContract(state, false, "skończyły się kulki kontraktu");
    }
    const scaleResult=advancePrestigePack(state,{...outcome,
      topologyRouteDone:!!(topologyResult&&topologyResult.route&&topologyResult.route.done),
      contractDone:!!(contractResult&&contractResult.success),
      recursionReturn:!!outcome.recursionReturn});
    if(scaleResult&&(scaleResult.cycles||scaleResult.gate))messages.push(scaleResult.detail);
    const livingResult=updateLivingTable(state,outcome,{coins,
      chainSuccess:!!(chainResult&&chainResult.result==="success"),
      routeDone:!!(topologyResult&&topologyResult.route&&topologyResult.route.done),
      routeId:topologyResult&&topologyResult.route?topologyResult.route.id:null});
    if(livingResult&&(livingResult.request&&(livingResult.request.done||livingResult.request.failed)||livingResult.bonusCoins))
      messages.push(livingResult.detail+(livingResult.bonusCoins?` Kotwica odcisku: +${livingResult.bonusCoins} monet.`:""));
    const factionUpdate=updateFactions(state,outcome,{chainResult});
    const reactorResult=advanceStatisticalReactor(state,outcome);
    if(reactorResult&&(reactorResult.chunk||reactorResult.gate))messages.push(reactorResult.detail);
    const dreamResult=advanceDreams(state,outcome);
    if(dreamResult&&dreamResult.phase==="decision")messages.push(dreamResult.detail);
    const compilerResult=advancePolicyCompiler(state,outcome,{chainResult});
    if(compilerResult)messages.push(compilerResult.detail);
    const factoryResult=advanceFactory(state,outcome);
    if(factoryResult&&factoryResult.phase==="decision")messages.push(factoryResult.detail);
    const constitutionResult=advanceConstitutionTime(state,outcome,{chainResult});
    if(constitutionResult)messages.push(constitutionResult.detail);
    const collapseResult=advanceCollapseAtlas(state,outcome,{chainResult});
    if(collapseResult)messages.push(collapseResult.detail);
    const marketResult=advanceMarketWeather(state,outcome,{chainResult});
    if(marketResult)messages.push(marketResult.detail);
    const orbitsResult=advanceOrbitsEchoesUniverses(state,outcome,{chainResult});
    if(orbitsResult)messages.push(orbitsResult.detail);
    const bossResult=advanceBossRegulator(state,outcome,{chainResult});
    if(bossResult)messages.push(bossResult.detail);
    const evolutionResult=updateEvolution(state,outcome,{coins});
    if(evolutionResult&&(evolutionResult.pendingChoice&&evolutionResult.detail.includes("może się utrwalić")||evolutionResult.bonusCoins>0))
      messages.push(evolutionResult.detail);
    checkAchievements(state);
    return { coins:coins+(livingResult?livingResult.bonusCoins:0)+(evolutionResult?evolutionResult.bonusCoins:0), messages, contractResult, chainResult, fieldResult, topologyResult, scaleResult, livingResult, liveTableResult: livingResult, evolutionResult, clauseResult:contractResult?contractResult.clauseResult:null, clauseUpdate, factionUpdate, reactorResult, factoryResult, dreamResult, compilerResult, constitutionResult, collapseResult, marketResult, orbitsResult, bossResult };
  }

  function recursionEligible(state, outcome, coins) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    return r.enabled && recursionUnlocked(state) && r.slotChosen && !r.pending &&
      r.seal <= 0 && outcome.slotIndex === r.deepSlot && coins > 0 &&
      !outcome.automated && outcome.countsForContract !== false && !outcome.overheated &&
      !(state.activeContract && state.activeContract.boss);
  }
  function finishRecursion(state, pending, finalCoins, detail) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    const mult = pending.baseCoins > 0 ? finalCoins / pending.baseCoins : 1;
    const depthGain = clamp(int(detail.depthGain, 0), 0, 10);
    r.depth = clamp(r.depth + depthGain, 0, 999);
    r.returns += 1;
    r.bestMult = Math.max(r.bestMult || 1, mult);
    if (detail.failure) {
      r.failures += 1;
      r.awaitingRecovery = true;
      state.heat = clamp(state.heat + 8, 0, 100);
    } else if (r.awaitingRecovery && (detail.cashed || mult >= 1)) {
      r.recoveries += 1;
      r.awaitingRecovery = false;
    }
    if (pending.dived) {
      r.seal = 2;
      if (mult >= 1.45) r.echo = Math.max(r.echo, 1);
    } else {
      state.heat = Math.max(0, state.heat - 3);
    }
    r.lastOutcome = detail.message;
    r.pending = null;
    const outcome = {
      ...pending.outcome,
      recursionReturn: true,
      recursionEffect: detail.failure ? "failure" : mult >= 1.45 ? "success" : null
    };
    const result = applySettledBall(state, outcome, finalCoins);
    emitEvent(state, "recursion.returned", "player", detail.message);
    return {
      ...result,
      recursion: {
        cashed: !!detail.cashed, dived: !!pending.dived, deepDived: !!detail.deepDived,
        baseCoins: pending.baseCoins, finalCoins, mult, depthGain,
        depth: r.depth, seal: r.seal, echo: r.echo,
        innerSlotIndex: pending.innerSlotIndex, level2SlotIndex: detail.level2SlotIndex == null ? null : detail.level2SlotIndex,
        message: detail.message
      }
    };
  }
  function cashOutRecursion(state, cause) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    const pending = r.pending;
    if (!pending || (pending.phase !== "choice1" && pending.phase !== "choice2")) {
      return { ok: false, reason: "Brak wstrzymanej wypłaty do wypłacenia." };
    }
    r.cashes += 1;
    const depthGain = pending.phase === "choice1" ? 1 : pending.depthGain;
    const message = pending.phase === "choice1"
      ? `Wypłacono ${pending.heldCoins} monet z głębokiego slotu i +1 Głębia. Slot zostaje otwarty.`
      : `Wypłacono ${pending.heldCoins} monet po mini-stole. Głęboki slot zapieczętowany na 2 ręczne kulki.`;
    const result = finishRecursion(state, pending, pending.heldCoins, {
      cashed: true, depthGain, failure: false, message
    });
    return { ok: true, ...result, cause: cause || "player" };
  }
  function beginRecursionDive(state) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    const pending = r.pending;
    if (!pending || pending.phase !== "choice1") {
      return { ok: false, reason: "Brak decyzji o nurkowaniu do mini-stołu." };
    }
    pending.phase = "innerReady";
    pending.dived = true;
    r.dives += 1;
    state.heat = clamp(state.heat + 4, 0, 100);
    emitEvent(state, "recursion.entered", "player",
      `Nurkowanie do mini-stołu z wypłatą ${pending.heldCoins} monet.`);
    return { ok: true, pending, blueprint: tableBlueprint(state, 1) };
  }
  function createInnerBall(state, options) {
    const layers = ensureLayers(state);
    const pending = layers.recursion.pending;
    if (!pending || pending.phase !== "innerReady") return null;
    const opts = options || {};
    const blueprint = tableBlueprint(state, 1);
    pending.aimX = clamp(num(opts.aimX, pending.aimX || 210), 36, 384);
    pending.phase = "innerFlying"; pending.innerAttempts = clamp(int(pending.innerAttempts, 0) + 1, 0, 9);
    const ball = createBall(state, {
      x: pending.aimX,
      material: pending.outcome.material || "standard",
      power: clamp(num(opts.power, 0.32), 0, 1),
      automated: false, countsForContract: false,
      rng: opts.rng || Math.random,
      tableDepth: 1, blueprint
    });
    ball.inner = true;
    return ball;
  }
  function settleInnerBall(state, ball) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    const pending = r.pending;
    if (!pending || (pending.phase !== "innerFlying" && pending.phase !== "innerReady")) {
      return { ok: false, reason: "Mini-stół nie czeka na rozliczenie." };
    }
    const blueprint = tableBlueprint(state, 1);
    const slotIndex = clamp(int(ball && ball.slotIndex, 2), 0, 4);
    const slot = blueprint.innerSlots[slotIndex];
    pending.innerSlotIndex = slotIndex;
    const mirrorCost = blueprint.field && blueprint.field.law === "mirror"
      ? Math.pow(0.84, Math.min(2, int(ball && ball.fieldCrossings, 0))) : 1;
    pending.innerMult = slot.mult * mirrorCost;
    pending.depthGain = slot.depth;
    pending.heldCoins = Math.max(0, Math.floor(pending.baseCoins * pending.innerMult));
    pending.phase = "choice2";
    r.lastOutcome = `Mini-stół: ${slot.glyph} ${slot.name} ×${slot.mult}` +
      (mirrorCost < 1 ? `, koszt zwierciadła ×${mirrorCost.toFixed(2)}` : "") +
      `. Wstrzymano ${pending.heldCoins} monet.`;
    emitEvent(state, "recursion.inner_settled", "player", r.lastOutcome);
    if (r.policy === "dive2") {
      const deep = resolveRecursionLevel2(state);
      return { ok: true, autoDeep: true, slot, slotIndex, ...deep };
    }
    return { ok: true, slot, slotIndex, heldCoins: pending.heldCoins, pending };
  }
  function resolveRecursionLevel2(state, rngOverride) {
    const layers = ensureLayers(state);
    const r = layers.recursion;
    const pending = r.pending;
    if (!pending || pending.phase !== "choice2") {
      return { ok: false, reason: "Poziom 2 wymaga najpierw wyniku mini-stołu." };
    }
    const distribution = recursionLevel2Distribution(state, tableBlueprint(state, 2));
    let roll;
    if (typeof rngOverride === "function") roll = clamp(num(rngOverride(), 0.5), 0, 0.999999);
    else {
      const seed = int(state.rngStreams.recursion, 41) || 41;
      roll = mulberry32(seed)();
      state.rngStreams.recursion = (seed * 1664525 + 1013904223) >>> 0 || 41;
    }
    let acc = 0, slotIndex = distribution.outcomes.length - 1;
    for (let i = 0; i < distribution.outcomes.length; i++) {
      acc += distribution.outcomes[i].probability;
      if (roll < acc) { slotIndex = i; break; }
    }
    const slot = distribution.outcomes[slotIndex];
    const finalCoins = Math.max(0, Math.floor(pending.heldCoins * slot.mult));
    r.deepDives += 1;
    state.heat = clamp(state.heat + 6, 0, 100);
    const failure = slot.mult === 0 || pending.innerMult <= 0.1;
    const depthGain = pending.depthGain + slot.depth;
    const message = `Poziom 2: ${slot.glyph} ${slot.name} ×${slot.mult}. Powrót z ${finalCoins} monetami; głęboki slot zapieczętowany na 2 ręczne kulki.`;
    const result = finishRecursion(state, pending, finalCoins, {
      cashed: false, deepDived: true, depthGain, failure,
      level2SlotIndex: slotIndex, message
    });
    return { ok: true, ...result, distribution, level2Slot: slot, roll };
  }
  function settleBall(state, outcome) {
    // Idempotencja: ta sama kulka rozliczona drugi raz (spam klików,
    // podwójny event, kill/reload wyścig) nie płaci drugi raz.
    if (outcome && outcome.ballId != null) {
      if (!Array.isArray(state._settledBallIds)) state._settledBallIds = [];
      if (state._settledBallIds.includes(outcome.ballId)) {
        return { coins: 0, messages: [], contractResult: null, duplicate: true };
      }
      state._settledBallIds.push(outcome.ballId);
      if (state._settledBallIds.length > 64) state._settledBallIds.splice(0, state._settledBallIds.length - 64);
    }
    const coins = Math.max(0, Math.round(outcome.coins || 0));
    if (recursionEligible(state, outcome, coins)) {
      const layers = ensureLayers(state);
      const r = layers.recursion;
      r.unlockedEver = true;
      r.entries += 1;
      const smallThreshold = Math.max(25, (state.stage || 1) * 15);
      if (r.policy === "cash_small" && coins < smallThreshold) {
        r.cashes += 1;
        r.depth = clamp(r.depth + 1, 0, 999);
        r.returns += 1;
        if (r.awaitingRecovery) { r.recoveries += 1; r.awaitingRecovery = false; }
        state.heat = Math.max(0, state.heat - 3);
        r.lastOutcome = `Polityka wypłaciła małą wypłatę ${coins} monet i +1 Głębia.`;
        const result = applySettledBall(state, { ...outcome, recursionReturn: true }, coins);
        emitEvent(state, "recursion.returned", "policy", r.lastOutcome);
        return { ...result, recursion: { cashed: true, auto: true, baseCoins: coins,
          finalCoins: coins, mult: 1, depthGain: 1, depth: r.depth, seal: r.seal,
          echo: r.echo, message: r.lastOutcome } };
      }
      const pending = {
        phase: "choice1",
        slotIndex: outcome.slotIndex,
        baseCoins: coins,
        heldCoins: coins,
        dived: false,
        innerSlotIndex: null,
        innerMult: 1,
        depthGain: 0,
        aimX: clamp(num(state.lastEmitterX, 210), 36, 384),
        outcome: {
          slotIndex: outcome.slotIndex,
          events: Array.isArray(outcome.events) ? [...outcome.events] : [],
          material: outcome.material || "standard",
          heatAtSettle: num(outcome.heatAtSettle, state.heat || 0),
          overheated: !!outcome.overheated,
          contractId: outcome.contractId == null ? null : outcome.contractId,
          countsForContract: outcome.countsForContract !== false,
          automated: false, reserved: !!outcome.reserved,
          fieldCrossings: outcome.fieldCrossings || 0,
          topologyEdges: Array.isArray(outcome.topologyEdges)?[...outcome.topologyEdges]:[],
          topologyNodes: Array.isArray(outcome.topologyNodes)?[...outcome.topologyNodes]:[],
          topologyHits: outcome.topologyHits||0, topologyOverloads: outcome.topologyOverloads||0
        }
      };
      r.pending = pending;
      r.lastOutcome = `Głęboki slot wstrzymał ${coins} monet: wypłać albo nurkuj.`;
      emitEvent(state, "recursion.entered", "player", r.lastOutcome);
      if (r.policy === "dive1" || r.policy === "dive2") beginRecursionDive(state);
      return {
        coins: 0, messages: [r.lastOutcome], contractResult: null,
        chainResult: null, fieldResult: null, topologyResult: null,
        recursionPending: true, pending,
        recursion: { pending: true, baseCoins: coins, heldCoins: coins,
          deepSlot: r.deepSlot, policy: r.policy, message: r.lastOutcome }
      };
    }
    return applySettledBall(state, outcome, coins);
  }

  function checkAchievements(state) {
    const defs = [
      ["first_contract", state.contractsDone >= 1, "Pierwszy kontrakt"],
      ["first_boss", state.bossesDone >= 1, "Pierwszy boss"],
      ["stage3", state.highestStage >= 3, "Etap 3"],
      ["center10", state.centerHits >= 10, "10 trafień w środek"],
      ["hot", state.overheats >= 1, "Pierwsze przegrzanie"],
      ["prestige", state.prestiges >= 1, "Pierwszy prestiż"]
    ];
    const gained = [];
    for (const [id, cond, name] of defs) {
      if (cond && !state.achievements.includes(id)) {
        state.achievements.push(id);
        state.parts += 1;
        gained.push(name + " (+1 część)");
      }
    }
    return gained;
  }

  // Debug29: jedno miejsce liczenia zrodel monet. Kwoty brutto (przed
  // wydatkami), zeby idle share dalo sie mierzyc z zapisu, nie z symulacji.
  function trackCoinSource(state, source, amount) {
    const n = clamp(int(amount, 0), 0, 9e15);
    if (!n) return;
    if (!isObj(state.coinSources)) state.coinSources = { ball: 0, autoBall: 0, contract: 0, idle: 0, offline: 0, factory: 0, market: 0, other: 0 };
    if (!(source in state.coinSources)) source = "other";
    state.coinSources[source] = clamp((state.coinSources[source] || 0) + n, 0, 9e15);
  }
  function coinSourceShares(state) {
    const src = isObj(state.coinSources) ? state.coinSources : {};
    const total = ["ball", "autoBall", "contract", "idle", "offline", "factory", "market", "other"]
      .reduce((n, k) => n + clamp(int(src[k], 0), 0, 9e15), 0);
    const share = (k) => total > 0 ? clamp(int(src[k], 0), 0, 9e15) / total : 0;
    return { total, idle: share("idle"), offline: share("offline"),
      idlePlusOffline: share("idle") + share("offline"),
      ball: share("ball"), autoBall: share("autoBall"), contract: share("contract"),
      factory: share("factory"), market: share("market"), other: share("other") };
  }

  function tick(state, dt, options) {
    const events = [];
    if (!options || options.idle !== false) {
      const rates = idleRates(state);
      if (rates.coinsPerSec > 0) {
        state.idleCoinAcc = (state.idleCoinAcc || 0) + rates.coinsPerSec * dt;
        const whole = Math.floor(state.idleCoinAcc);
        if (whole > 0) {
          state.idleCoinAcc -= whole;
          state.coins += whole;
          state.runCoins += whole;
          state.lifetimeCoins += whole;
          trackCoinSource(state, "idle", whole);
        }
      }
      if (rates.partsPerMin > 0) {
        state.idlePartAcc = (state.idlePartAcc || 0) + (rates.partsPerMin / 60) * dt;
        const wholeParts = Math.floor(state.idlePartAcc);
        if (wholeParts > 0) {
          state.idlePartAcc -= wholeParts;
          state.parts += wholeParts;
        }
      }
    }
    const topo=ensureLayers(state).topology;
    if (topo.enabled) for (const id of Object.keys(topo.loads)) topo.loads[id]=Math.max(0,topo.loads[id]*Math.exp(-dt/45));
    if (state.overheatLock > 0) state.overheatLock = Math.max(0, state.overheatLock - dt);
    if (state.heat > 0) state.heat = Math.max(0, state.heat - coolingRate(state) * dt);
    if (state.balls < maxBalls(state)) {
      state.regenTimer += dt;
      const need = regenSeconds(state);
      while (state.regenTimer >= need && state.balls < maxBalls(state)) {
        state.regenTimer -= need;
        state.balls += 1;
        events.push("ball_regen");
      }
      if (state.balls >= maxBalls(state)) state.regenTimer = 0;
    } else state.regenTimer = 0;
    return events;
  }

  function offlineCapSeconds(state) {
    let cap = 6 * 3600;
    if (hasNode(state, "sparks", "long_offline")) cap = 9 * 3600;
    if (hasNode(state, "cores", "deep_offline")) cap = 12 * 3600;
    return cap;
  }
  function offlineEfficiency(state) {
    let eff = 0.18;
    if (hasNode(state, "research", "offline_lab")) eff = 0.28;
    if (hasNode(state, "sparks", "offline_crew")) eff = 0.4;
    if (hasNode(state, "cores", "deep_offline")) eff = 0.55;
    return eff;
  }
  // Krzywa spadku wydajności offline jako funkcja ŁĄCZNEGO wieku offline
  // od ostatniej aktywnej serii, nie długości pojedynczej nieobecności.
  // Pierwsza godzina pełna, potem liniowo do podłogi 30% przy 4,5 h wieku.
  function offlineDecayAt(ageSeconds) {
    const age = Math.max(0, num(ageSeconds, 0));
    if (age <= 3600) return 1;
    return Math.max(0.3, 1 - (age - 3600) / 18000);
  }
  // Całka krzywej: efektywne sekundy offline dla przedziału wieku
  // [ageStart, ageStart+duration]. Dzięki temu ten sam łączny czas offline
  // rozliczony co 31 min i co 12 h daje ten sam wynik (przy limicie >= 12 h):
  // samo odebranie raportu nie resetuje spadku.
  function offlineEffectiveSeconds(ageStart, duration) {
    const a = Math.max(0, num(ageStart, 0));
    const d = Math.max(0, num(duration, 0));
    if (d <= 0) return 0;
    const F = (t) => {
      if (t <= 3600) return t;
      if (t <= 16200) {
        const x = t - 3600;
        return 3600 + x - (x * x) / 36000;
      }
      return 3600 + 12600 - (12600 * 12600) / 36000 + 0.3 * (t - 16200);
    };
    return Math.max(0, F(a + d) - F(a));
  }
  // Cel serii kalibracyjnej z aktywnej gry, nie z dochodu dyżuru:
  // deterministyczna symulacja 12 serii po 5 kulek na kopii stanu,
  // wejścia wokół ostatniego emitera/mocy/materiału gracza, mediana sumy
  // przycięta do rozsądnego pasma wokół expectedPayout.
  function calibrationEstimate(state, seedBase) {
    const material = state.lastMaterial && (own(MATERIALS,state.lastMaterial)?MATERIALS[state.lastMaterial]:undefined) &&
      (state.lastMaterial === "standard" || (state.materials && state.materials[state.lastMaterial] > 0))
      ? state.lastMaterial : "standard";
    const power = clamp(num(state.lastEmitterPower, 0.35), 0, 1);
    const emitterX = clamp(num(state.lastEmitterX, 210), 36, 384);
    const expected = Math.max(1, expectedPayout(state, material, power) * 5);
    const rng = mulberry32((seedBase || 1) + (state.stage || 1) * 104729 + (state.drops || 0) * 31);
    const simState = JSON.parse(JSON.stringify(state));
    simState.activeContract = null;
    const simBoard = createBoard(simState);
    const simRuntime = { bubbles: {}, rng };
    const sums = [];
    for (let series = 0; series < 12; series++) {
      let sum = 0;
      for (let i = 0; i < 5; i++) {
        const ball = createBall(simState, {
          x: clamp(emitterX + (rng() * 2 - 1) * 70, 36, 384),
          material, power: clamp(power + (rng() * 2 - 1) * 0.15, 0, 1),
          automated: false, rng, countsForContract: false
        });
        let steps = 0;
        while (!ball.settled && steps++ < 900) stepBall(simState, simBoard, ball, 1 / 60, simRuntime);
        sum += payoutForBall(simState, ball);
      }
      sums.push(sum);
    }
    sums.sort((a, b) => a - b);
    const median = (sums[5] + sums[6]) / 2;
    const boundedMedian = clamp(median, expected * 0.4, expected * 2.2);
    const target = Math.max(18, Math.round(boundedMedian * 0.9));
    return {
      target,
      rewardCoins: Math.max(10, Math.round(target * 0.55)),
      expectedFive: expected,
      medianFive: median,
      material
    };
  }
  function applyOffline(state, now) {
    const nowMs = Number.isFinite(now) ? now : Date.now();
    const last = Number.isFinite(state.lastSavedAt) ? state.lastSavedAt : nowMs;
    const rawElapsed = Math.max(0, (nowMs - last) / 1000);
    // Debug29 P0: cap na łączny okres nieobecności od ręcznego zrzutu,
    // nie na rozliczenie (split 12h dawał +48,3% przy capie 6h).
    const periodCap = offlineCapSeconds(state);
    const periodBefore = clamp(num(state.offlinePeriodSeconds, 0), 0, 10 * 365 * 24 * 3600);
    const elapsed = Math.min(periodBefore + rawElapsed, periodCap) - Math.min(periodBefore, periodCap);
    const ballsBefore = state.balls;
    const heatBefore = state.heat;
    const mode = (own(DUTY_MODES,state.dutyMode)?DUTY_MODES[state.dutyMode]:undefined) || DUTY_MODES.safe;
    const ageBefore = clamp(num(state.offlineAgeSeconds, 0), 0, 10 * 365 * 24 * 3600);
    let coins = 0, parts = 0, researchData = 0;
    let histogram = [0, 0, 0, 0, 0, 0, 0];
    let anomaly = null;
    let bestSequence = null;
    let histogramSamples = 0;
    let effectiveSeconds = 0;
    let avgDecay = 1;
    let calibration = null;
    let livingSleep = null;
    let evolutionHypothesis = null;
    let factoryHypothesis = null;
    let dreamReport = null;
    if (rawElapsed > 5) {
      state.offlinePeriodSeconds = periodBefore + rawElapsed;
      state.offlineAgeSeconds = ageBefore + rawElapsed;
      tick(state, Math.min(rawElapsed, 12 * 3600), { idle: false });
    }
    if (elapsed > 5) {
      const rates = idleRates(state);
      const baseEff = offlineEfficiency(state);
      // Efektywne sekundy z całki krzywej wieku offline. Częste rozliczenia
      // nie resetują spadku; wiek rośnie o rozliczony czas i maleje tylko
      // przez aktywną grę (ręczne zrzuty, ukończone kontrakty, prestiż).
      effectiveSeconds = offlineEffectiveSeconds(ageBefore, elapsed);
      avgDecay = elapsed > 0 ? effectiveSeconds / elapsed : 1;
      let coinMult = 0.85, partMult = 0.8, dataRate = 0.8;
      let modeEffMult = 1;
      if (mode.id === "experimental") { coinMult = 0.4; partMult = 0.65; dataRate = 3.2; }
      if (mode.id === "risky") { coinMult = 0.55; partMult = 1.5; dataRate = 1.8; modeEffMult = 0.7; }
      const eff = baseEff * modeEffMult;
      // Akumulatory ułamkowe: rozliczenie co 31 min nie traci na zaokrągleniach
      // względem rozliczenia co 12 h.
      state.offlineCoinAcc = (state.offlineCoinAcc || 0) + rates.coinsPerSec * effectiveSeconds * eff * coinMult;
      coins = Math.floor(state.offlineCoinAcc);
      state.offlineCoinAcc -= coins;
      state.offlinePartAcc = (state.offlinePartAcc || 0) + (rates.partsPerMin / 60) * effectiveSeconds * eff * partMult;
      parts = Math.floor(state.offlinePartAcc);
      state.offlinePartAcc -= parts;
      state.offlineDataAcc = (state.offlineDataAcc || 0) +
        (effectiveSeconds / 3600) * dataRate * Math.sqrt(Math.max(eff, 0.01));
      researchData = Math.floor(state.offlineDataAcc);
      state.offlineDataAcc -= researchData;
      state.coins += coins;
      state.runCoins += coins;
      state.lifetimeCoins += coins;
      trackCoinSource(state, "offline", coins);
      state.parts += parts;
      state.researchData = (state.researchData || 0) + researchData;
      // Estymacja histogramu: uproszczona symulacja ostatniej konfiguracji
      // stołu na kopii stanu. Wejścia losowane wokół ostatniego emitera,
      // mocy i materiału gracza, ale to nadal estymacja, nie gwarancja
      // rozkładu aktywnej gry. Symulacja nie zużywa modułów ani reaktora.
      const rng = mulberry32(Math.floor(last / 1000) + (state.stage || 1) * 101);
      state.offlineHistogramAcc = (state.offlineHistogramAcc || 0) + elapsed / 240;
      const samples = clamp(Math.min(Math.floor(state.offlineHistogramAcc),
        180 - (state.offlineHistogramPeriodSamples || 0)), 0, 180);
      state.offlineHistogramAcc -= samples;
      state.offlineHistogramPeriodSamples = (state.offlineHistogramPeriodSamples || 0) + samples;
      const simState = JSON.parse(JSON.stringify(state));
      const simBoard = createBoard(simState);
      const simRuntime = { bubbles: {}, rng };
      const materialPool = ["standard", "standard", "standard"];
      for (const id of ["heavy", "light", "copper"]) {
        if ((state.materials && state.materials[id]) > 0) materialPool.push(id);
      }
      if (state.lastMaterial && (own(MATERIALS,state.lastMaterial)?MATERIALS[state.lastMaterial]:undefined) &&
          (state.lastMaterial === "standard" || (state.materials && state.materials[state.lastMaterial] > 0))) {
        materialPool.push(state.lastMaterial, state.lastMaterial);
      }
      const emitterX = clamp(num(state.lastEmitterX, 210), 36, 384);
      const emitterPower = clamp(num(state.lastEmitterPower, 0.35), 0, 1);
      let bestRun = 0, run = 0, lastSlot = -1;
      for (let i = 0; i < samples; i++) {
        const material = materialPool[Math.floor(rng() * materialPool.length)];
        const ball = createBall(simState, {
          x: clamp(emitterX + (rng() * 2 - 1) * 70, 36, 384),
          material, power: clamp(emitterPower + (rng() * 2 - 1) * 0.15, 0, 1),
          automated: true, rng, countsForContract: false
        });
        let steps = 0;
        while (!ball.settled && steps++ < 900) stepBall(simState, simBoard, ball, 1 / 60, simRuntime);
        const slot = clamp(Number.isFinite(ball.slotIndex) ? ball.slotIndex : Math.floor((ball.x / BOARD.width) * 7), 0, 6);
        histogram[slot]++;
        if (slot === lastSlot) run++; else { run = 1; lastSlot = slot; }
        if (run > bestRun) { bestRun = run; bestSequence = { slot, length: run }; }
      }
      histogramSamples = samples;
      // Anomalia skalowana efektywnym czasem, nie liczbą otwarć gry.
      // Akumulator zamiast rzutu per rozliczenie: split nie farmi anomalii.
      const anomalyRate = (mode.id === "experimental" ? 0.55 : mode.id === "risky" ? 0.4 : 0) / (8 * 3600);
      state.offlineAnomalyAcc = (state.offlineAnomalyAcc || 0) + anomalyRate * effectiveSeconds;
      if (state.offlineAnomalyAcc >= 1) {
        state.offlineAnomalyAcc -= 1;
        anomaly = ["dryf magnetyczny", "gorący środek", "kruche kołki", "echo podziału"][Math.floor(periodBefore / 1800) % 4];
        state.researchData += 2;
        researchData += 2;
      }
      const period = { before: periodBefore, cumulative: periodBefore + elapsed,
        crossed1800: periodBefore <= 1800 && periodBefore + elapsed > 1800 };
      livingSleep = applyLivingSleep(state, elapsed, period);
      evolutionHypothesis = applyEvolutionHypothesis(state, elapsed, period);
      factoryHypothesis = applyFactoryHypothesis(state, elapsed, period);
      dreamReport = applyDreamHypothesis(state, elapsed, histogram, period);
      if (period.crossed1800) {
        calibration = calibrationEstimate(state, Math.floor(last / 1000));
        if (!state.mutationOffers || state.mutationOffers.length === 0) {
          state.mutationOffers = generateMutationOffers(state);
        }
      }
    }
    state.lastSavedAt = Math.max(last, nowMs); // Debug13: cofniecie zegara nie farmi offline
    return {
      seconds: Math.floor(elapsed), rawSeconds: Math.floor(rawElapsed), capped: rawElapsed > elapsed,
      offlinePeriodSeconds: state.offlinePeriodSeconds || 0, periodCapSeconds: periodCap,
      coins, parts, researchData, balls: Math.max(0, state.balls - ballsBefore),
      heatCooled: Math.max(0, Math.round(heatBefore - state.heat)),
      efficiency: offlineEfficiency(state) * avgDecay * (mode.id === "risky" ? 0.7 : 1),
      baseEfficiency: offlineEfficiency(state), decay: avgDecay,
      effectiveSeconds, offlineAgeSeconds: state.offlineAgeSeconds || 0,
      mode: mode.id,
      histogram, histogramSamples, histogramSource: "simulation-estimate", bestSequence, anomaly,
      calibrationTarget: calibration ? calibration.target : 0,
      calibrationReward: calibration ? calibration.rewardCoins : 0,
      calibrationExpectedFive: calibration ? calibration.expectedFive : 0,
      calibrationMedianFive: calibration ? calibration.medianFive : 0,
      livingSleep, liveTableSleep: livingSleep, livingDreamShift: livingSleep ? livingSleep.shifted : null, liveTableDreamShift: livingSleep ? livingSleep.shifted : null,
      evolutionHypothesis, factoryHypothesis, dreamReport
    };
  }

  function canDrop(state, material) {
    if (!own(MATERIALS, material)) return { ok: false, reason: "Nieznany materiał kulki." };
    if (ensureLayers(state).recursion.pending) {
      return { ok: false, reason: "Najpierw rozlicz decyzję głębi: wypłać albo nurkuj." };
    }
    if (state.overheatLock > 0) return { ok: false, reason: "Reaktor jest zablokowany po przegrzaniu." };
    if (state.balls <= 0) return { ok: false, reason: "Brak kulek. Poczekaj na regenerację." };
    if (state.activeContract && (state.activeContract.ballsLeft || 0) <= 0) {
      return { ok: false, reason: "Kulki kontraktu w locie / limit wyczerpany. Poczekaj na rozliczenie albo porzuć kontrakt." };
    }
    if (material !== "standard" && (state.materials[material] || 0) <= 0) {
      return { ok: false, reason: "Brak kulek: " + (own(MATERIALS,material)?MATERIALS[material]:undefined).name + ". Wytwórz je za części." };
    }
    return { ok: true };
  }

  function consumeDrop(state, material, power, automated) {
    const check = canDrop(state, material);
    if (!check.ok) return check;
    state.balls -= 1;
    if (material !== "standard") state.materials[material] -= 1;
    state.drops += 1;
    state.runDrops = (state.runDrops || 0) + 1;
    if (!automated) {
      // Aktywna gra odbudowuje wydajność offline: ręczny zrzut cofa wiek
      // offline o 2 min (proporcjonalnie do aktywnej gry, audyt P8). Auto-zrzut i samo odebranie raportu nie.
      state.offlineAgeSeconds = Math.max(0, (state.offlineAgeSeconds || 0) - 120);
      state.offlinePeriodSeconds = 0; // Debug29: aktywna gra = nowy okres offline
      state.offlineHistogramPeriodSamples = 0;
      state.lastMaterial = (own(MATERIALS,material)?MATERIALS[material]:undefined) ? material : "standard";
      state.lastEmitterPower = clamp(power, 0, 1);
    }
    let heatGain = 5 + clamp(power, 0, 1) * 11;
    if (state.upgrades && state.upgrades.aim === "power") heatGain *= 1.25;
    if (state.galaxy === "twin") heatGain *= 1.25;
    if (automated) heatGain *= 0.8;
    state.heat = clamp(state.heat + heatGain, 0, 100);
    // Rezerwacja scarce licznikow serii przy zrzucie (kill-before-settle):
    // settle dopisuje wynik, nie zjada limitu drugi raz (flaga reserved).
    let reserved = false;
    if (!automated) {
      reserved = true;
      const layers = ensureLayers(state);
      if (state.activeContract) {
        state.activeContract.ballsLeft = Math.max(0, (state.activeContract.ballsLeft || 0) - 1);
        state.activeContract.inFlight = (state.activeContract.inFlight || 0) + 1;
        for (const e of layers.contractClauses.active || []) e.ballsSeen = (e.ballsSeen || 0) + 1;
      }
      if (layers.topology.route && layers.topology.route.ballsLeft > 0) layers.topology.route.ballsLeft -= 1;
      if (layers.liveTable.request && layers.liveTable.request.ballsLeft > 0) layers.liveTable.request.ballsLeft -= 1;
      for (const r of layers.policyCompiler.rules || []) if (r.ballsLeft > 0) r.ballsLeft -= 1;
      if (layers.time.mode !== "normal" && layers.time.ballsLeft > 0) layers.time.ballsLeft -= 1;
      if (layers.market.ballsLeft > 0) layers.market.ballsLeft -= 1;
      if (layers.weather.ballsLeft > 0) layers.weather.ballsLeft -= 1;
      if (layers.recursion.seal > 0) layers.recursion.seal -= 1;
      // Debug16: postep serii rezerwowany przy zrzucie - kill przed settle
      // nie pozwala cherry-pickowac tylko trafien (settle nie podwaja).
      for (const r of layers.constitution.rules || []) { r.progress = (r.progress || 0) + 1; r.inFlight = (r.inFlight || 0) + 1; }
      if (layers.collapse.active) { layers.collapse.active.progress = (layers.collapse.active.progress || 0) + 1; layers.collapse.active.inFlight = (layers.collapse.active.inFlight || 0) + 1; }
      if (layers.atlas.active) { layers.atlas.active.progress = (layers.atlas.active.progress || 0) + 1; layers.atlas.active.inFlight = (layers.atlas.active.inFlight || 0) + 1; }
      if (layers.orbits.active) { layers.orbits.active.progress = (layers.orbits.active.progress || 0) + 1; layers.orbits.active.inFlight = (layers.orbits.active.inFlight || 0) + 1; }
      if (layers.echoes.active) { layers.echoes.active.progress = (layers.echoes.active.progress || 0) + 1; layers.echoes.active.inFlight = (layers.echoes.active.inFlight || 0) + 1; }
      if (layers.bossRegulator.active) { layers.bossRegulator.active.progress = (layers.bossRegulator.active.progress || 0) + 1; layers.bossRegulator.active.inFlight = (layers.bossRegulator.active.inFlight || 0) + 1; }
      if (layers.factory.batch && layers.factory.batch.phase === "testing") { layers.factory.batch.progress = (layers.factory.batch.progress || 0) + 1; layers.factory.batch.perfBalls = (layers.factory.batch.perfBalls || 0) + 1; layers.factory.batch.inFlight = (layers.factory.batch.inFlight || 0) + 1; }
      if (layers.dreams.test && layers.dreams.test.phase === "testing") { layers.dreams.test.progress = (layers.dreams.test.progress || 0) + 1; layers.dreams.test.inFlight = (layers.dreams.test.inFlight || 0) + 1; }
      if (layers.factions.reactor) { layers.factions.reactor.progress = (layers.factions.reactor.progress || 0) + 1; layers.factions.reactor.perfBalls = (layers.factions.reactor.perfBalls || 0) + 1; layers.factions.reactor.inFlight = (layers.factions.reactor.inFlight || 0) + 1; }
    }
    return { ok: true, heatGain, overheated: state.heat >= 100, reserved,
      contractId: state.activeContract ? state.activeContract.id : null };
  }

  function triggerOverheat(state) {
    state.overheats += 1;
    state.heat = 72;
    state.overheatLock = state.upgrades && state.upgrades.heat === "cooling" ? 5 : 8;
    const damaged = [];
    if (!(state.upgrades && state.upgrades.contract === "insurance")) {
      for (const [socketId, placed] of Object.entries(state.placedModules)) {
        const dmg = state.doctrine === "gambler" ? 4 : 3;
        placed.hp = Math.max(0, placed.hp - dmg);
        damaged.push(socketId);
      }
    }
    return { damaged, lock: state.overheatLock };
  }

  function ventHeat(state) {
    if (state.balls <= 0) return { ok: false, reason: "Upust kosztuje 1 kulkę, a magazyn jest pusty." };
    if (state.heat < 12) return { ok: false, reason: "Reaktor jest już chłodny." };
    state.balls -= 1;
    const before = state.heat;
    state.heat = Math.max(0, state.heat - 38);
    return { ok: true, cooled: Math.round(before - state.heat) };
  }

  function craftMaterial(state, material) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół i build są zablokowane." };
    if (!(own(MATERIALS,material)?MATERIALS[material]:undefined) || material === "standard") return { ok: false, reason: "Tej kulki nie trzeba wytwarzać." };
    if (material === "copper" && state.stage < 2) return { ok: false, reason: "Miedziana kulka odblokowuje się na etapie 2." };
    const cost = materialCraftCost(state, material);
    if (state.parts < cost) return { ok: false, reason: "Brakuje części." };
    state.parts -= cost;
    state.materials[material] += 2;
    return { ok: true, amount: 2, cost };
  }

  function buyModule(state, type) {
    const def = own(MODULES,type) ? (own(MODULES,type)?MODULES[type]:undefined) : null;
    if (!def) return { ok: false, reason: "Nieznany moduł." };
    if (state.stage < def.unlockStage) return { ok: false, reason: `Moduł odblokowuje się na etapie ${def.unlockStage}.` };
    const cost = moduleCostParts(state, type);
    if (state.parts < cost) return { ok: false, reason: "Brakuje części." };
    state.parts -= cost;
    state.ownedModules[type] = (state.ownedModules[type] || 0) + 1;
    return { ok: true, cost };
  }

  function placeModule(state, socketId, type) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół jest zablokowany." };
    if (!SOCKETS.some((s) => s.id === socketId)) return { ok: false, reason: "Nieznane gniazdo." };
    if (state.placedModules[socketId]) return { ok: false, reason: "Gniazdo jest zajęte. Najpierw zdejmij moduł." };
    if (!own(MODULES,type)) return { ok: false, reason: "Nieznany moduł." };
    if (availableModuleCount(state, type) <= 0) return { ok: false, reason: "Nie masz wolnego modułu: " + (own(MODULES,type)?MODULES[type]:undefined).name + "." };
    if (!isObj(state.moduleHpPool)) state.moduleHpPool = {};
    const pool = Array.isArray(state.moduleHpPool[type]) ? state.moduleHpPool[type] : [];
    const hp = pool.length ? pool.shift() : moduleMaxHp(state, type); // Debug12: uszkodzony wraca uszkodzony
    state.moduleHpPool[type] = pool;
    state.placedModules[socketId] = { type, hp };
    return { ok: true };
  }

  function removeModule(state, socketId, scrap) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół jest zablokowany." };
    const placed = state.placedModules[socketId];
    if (!placed || !own(MODULES,placed.type)) return { ok: false, reason: "Gniazdo jest puste." };
    delete state.placedModules[socketId];
    if (!scrap) { // Debug12: zdjecie zachowuje HP w puli
      if (!isObj(state.moduleHpPool)) state.moduleHpPool = {};
      const pool = Array.isArray(state.moduleHpPool[placed.type]) ? state.moduleHpPool[placed.type] : [];
      pool.push(clamp(num(placed.hp, moduleMaxHp(state, placed.type)), 0, moduleMaxHp(state, placed.type)));
      state.moduleHpPool[placed.type] = pool.slice(0, 99);
    }
    let refund = 0;
    if (scrap) {
      state.ownedModules[placed.type] = Math.max(0, (state.ownedModules[placed.type] || 1) - 1);
      const ratio = state.upgrades && state.upgrades.workshop === "recycling" ? 0.75 : 0.45;
      refund = Math.max(1, Math.floor(moduleCostParts(state, placed.type) * ratio));
      state.parts += refund;
    }
    return { ok: true, refund, type: placed.type };
  }

  function repairCost(state, socketId) {
    const placed = state.placedModules[socketId];
    if (!placed) return 0;
    const maxHp = moduleMaxHp(state, placed.type);
    if (placed.hp >= maxHp) return 0;
    let cost = Math.max(2, Math.ceil((maxHp - placed.hp) * 1.4));
    if (state.doctrine === "engineer") cost = Math.ceil(cost * 0.6);
    if (state.upgrades && state.upgrades.workshop === "recycling") cost = Math.ceil(cost * 0.7);
    return cost;
  }

  function repairModule(state, socketId) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół i build są zablokowane." };
    const placed = state.placedModules[socketId];
    if (!placed) return { ok: false, reason: "Gniazdo jest puste." };
    const maxHp = moduleMaxHp(state, placed.type);
    if (placed.hp >= maxHp) return { ok: false, reason: "Moduł jest sprawny." };
    const cost = repairCost(state, socketId);
    if (state.coins < cost) return { ok: false, reason: "Brakuje monet na naprawę." };
    state.coins -= cost;
    placed.hp = maxHp;
    return { ok: true, cost };
  }

  function chooseUpgrade(state, pairId, optionId) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół i build są zablokowane." };
    if (!layerUnlocked(state, "build")) return { ok: false, reason: "Build odblokuje się po kilku kontraktach na etapie 2." };
    const pair = UPGRADE_PAIRS.find((p) => p.id === pairId);
    if (!pair) return { ok: false, reason: "Nieznana grupa ulepszeń." };
    const option = pair.options.find((o) => o.id === optionId);
    if (!option) return { ok: false, reason: "Nieznane ulepszenie." };
    const current = state.upgrades[pairId];
    if (current === optionId) return { ok: false, reason: "To ulepszenie jest już wybrane." };
    const cost = current ? Math.ceil(option.cost * 0.45) : option.cost;
    const partsCost = current ? 2 : 0;
    if (state.coins < cost) return { ok: false, reason: "Brakuje monet." };
    if (state.parts < partsCost) return { ok: false, reason: "Zmiana buildu kosztuje też 2 części." };
    state.coins -= cost;
    state.parts -= partsCost;
    state.upgrades[pairId] = optionId;
    state.balls = Math.min(state.balls, maxBalls(state));
    return { ok: true, cost, partsCost, switched: !!current };
  }

  function prestigeGain(state) {
    if (state.stage < 5 && state.runCoins < 20000) return 0;
    let gain = Math.max(1, Math.min(40, Math.floor((state.stage - 2) * 2 + state.contractsDone / 4 + Math.sqrt(state.runCoins) / 6)));
    if (hasNode(state, "sparks", "spark_magnet")) gain = Math.ceil(gain * 1.3);
    return gain;
  }

  function doPrestige(state, doctrineId) {
    const gain = prestigeGain(state);
    if (gain <= 0) return { ok: false, reason: "Prestiż wymaga etapu 5 albo 20000 monet w biegu." };
    if (!(own(DOCTRINES,doctrineId)?DOCTRINES[doctrineId]:undefined)) return { ok: false, reason: "Wybierz doktrynę na następny bieg." };
    if (state.activeContract) return { ok: false, reason: "Najpierw ukończ albo porzuć aktywny kontrakt." };
    // Debug12: wstrzymana wyplata rekurencji przechodzi do nowego biegu
    // (cashOut przed resetem byl nadpisywany coins:55, innerReady tracila pending).
    const pendingHeld = ensureLayers(state).recursion.pending
      ? clamp(int(ensureLayers(state).recursion.pending.heldCoins, 0), 0, 1000000000000) : 0;
    const keep = {
      sparks: state.sparks + gain,
      cores: state.cores,
      prestiges: state.prestiges + 1,
      highestStage: state.highestStage,
      galaxiesDone: state.galaxiesDone,
      achievements: state.achievements,
      lifetimeCoins: state.lifetimeCoins,
      coinSources: isObj(state.coinSources) ? { ...state.coinSources } : { ball: 0, autoBall: 0, contract: 0, idle: 0, offline: 0, factory: 0, market: 0, other: 0 },
      ownedModules: state.ownedModules,
      automation: { ...state.automation, on: false },
      trees: { research: [], sparks: (state.trees && state.trees.sparks) || [], cores: (state.trees && state.trees.cores) || [], challenges: (state.trees && state.trees.challenges) || [] },
      challengeTokens: state.challengeTokens || 0,
      mastery: state.mastery || { modules: {}, materials: {} },
      doctrineRuns: { ...(state.doctrineRuns || {}), [doctrineId]: ((state.doctrineRuns || {})[doctrineId] || 0) + 1 },
      researchData: state.researchData || 0,
      dutyMode: state.dutyMode || "safe",
      theme: state.theme === "amoled" ? "amoled" : "dark",
      permanentMutations: state.permanentMutations || [],
      seenUnlocks: state.seenUnlocks || ["contracts"],
      lastEmitterX: clamp(num(state.lastEmitterX, 210), 36, 384),
      lastEmitterPower: clamp(num(state.lastEmitterPower, 0.35), 0, 1),
      lastMaterial: (own(MATERIALS,state.lastMaterial)?MATERIALS[state.lastMaterial]:undefined) ? state.lastMaterial : "standard",
      activeMutation: null,
      schemaVersion: state.schemaVersion || 1,
      layers: (() => { const layers = JSON.parse(JSON.stringify(ensureLayers(state)));
        layers.chain.value = 0; layers.chain.seriesBalls = 0; layers.chain.lastSlot = null;
        layers.chain.shield = false;
        layers.recursion.unlockedEver = true;
        layers.recursion.pending = null; layers.recursion.seal = 0; layers.recursion.echo = 0;
        return layers; })(),
      rngStreams: state.rngStreams || { contracts: state.contractSeed, fields: 17, chain: 29, recursion: 41, topology: 53, scale: 67 },
      eventLog: (state.eventLog || []).slice(-20),
      mutationOffers: generateMutationOffers(state),
      migratedFrom: state.migratedFrom
    };
    const fresh = defaultState(Date.now());
    Object.assign(state, fresh, keep, {
      doctrine: doctrineId,
      coins: 55 + pendingHeld,
      parts: 6,
      materials: { heavy: 3, light: 3, copper: state.highestStage >= 2 ? 2 : 0 },
      placedModules: Object.fromEntries(Object.entries(fresh.placedModules).filter(([, placed]) => (state.ownedModules[placed.type] || 0) > 0)),
      contractSeed: state.contractSeed + 999
    });
    state.balls = maxBalls(state);
    refreshOffers(state);
    checkAchievements(state);
    return { ok: true, gain, doctrine: (own(DOCTRINES,doctrineId)?DOCTRINES[doctrineId]:undefined) };
  }

  function selectGalaxy(state, galaxyId) {
    if (!(own(GALAXIES,galaxyId)?GALAXIES[galaxyId]:undefined)) return { ok: false, reason: "Nieznana galaktyka." };
    if (galaxyId !== "none" && state.prestiges < 1) return { ok: false, reason: "Galaktyki odblokowują się po pierwszym prestiżu." };
    if (state.stage !== 1 || state.signals !== 0 || state.activeContract || (state.runDrops || 0) > 0) {
      return { ok: false, reason: "Galaktykę wybierasz na początku biegu, przed kontraktami." };
    }
    state.galaxy = galaxyId;
    refreshOffers(state);
    return { ok: true };
  }

  function unlockAutomation(state) {
    if (state.automation.unlocked) return { ok: false, reason: "Automatyzacja jest już odblokowana." };
    if (state.cores < 1) return { ok: false, reason: "Automatyzacja wymaga 1 Rdzenia z galaktyki." };
    state.cores -= 1;
    state.automation.unlocked = true;
    return { ok: true };
  }

  function createPegs(state) {
    const pegs = [];
    const rows = [118, 218, 326, 448, 548];
    rows.forEach((y, row) => {
      const offset = row % 2 ? 28 : 0;
      for (let x = 48 + offset; x <= 372; x += 56) {
        if (SOCKETS.some((s) => Math.hypot(s.x - x, s.y - y) < 42)) continue;
        pegs.push({ x, y, r: 5 });
      }
    });
    if ((state.stage || 1) >= 4) {
      pegs.push({ x: 126, y: 548, r: 6 }, { x: 294, y: 548, r: 6 });
    }
    return pegs;
  }

  function createBoard(state, blueprint) {
    if (blueprint && blueprint.depth === 1) {
      return { pegs: createInnerPegs(blueprint), sockets: [], modules: [], blueprint, inner: true };
    }
    return {
      pegs: createPegs(state),
      sockets: SOCKETS,
      modules: Object.entries(state.placedModules || {}).map(([socketId, placed]) => {
        const socket = SOCKETS.find((s) => s.id === socketId);
        return { socketId, type: placed.type, hp: placed.hp, x: socket.x, y: socket.y, r: (own(MODULES,placed.type)?MODULES[placed.type]:undefined).radius };
      }),
      blueprint: blueprint || null,
      topologyEdges: topologyEdgesFromConfig(blueprint && blueprint.topology ? blueprint.topology : topologyConfig(state)),
      inner: false
    };
  }

  function createBall(state, options) {
    const material = (own(MATERIALS,options.material)?MATERIALS[options.material]:undefined) || MATERIALS.standard;
    const rng = options.rng || Math.random;
    const power = clamp(options.power || 0, 0, 1);
    const spread = (options.automated ? 18 : options.tableDepth === 1 ? 20 : 7) *
      spreadMultiplier(state) * (0.55 + power);
    if (!options.automated && options.countsForContract !== false && Number.isFinite(options.x)) {
      state.lastEmitterX = clamp(options.x, 36, 384);
      state.lastEmitterPower = power;
      state.lastMaterial = material.id;
    }
    const angle = (rng() * 2 - 1) * (options.tableDepth === 1 ? 0.54 : 0.16) *
      spreadMultiplier(state) * (0.6 + power);
    const tableDepth = clamp(int(options.tableDepth, 0), 0, 1);
    const blueprint = options.blueprint || null;
    let echoMult = 1;
    if (tableDepth === 0 && !options.automated && options.countsForContract !== false) {
      const layers = ensureLayers(state);
      if (layers.recursion.enabled && layers.recursion.echo > 0) {
        layers.recursion.echo -= 1;
        echoMult = 1.18;
      }
    }
    return {
      id: "b" + Date.now().toString(36) + "_" + (createBall._seq = (createBall._seq || 0) + 1) + "_" + Math.floor(rng() * 1e12).toString(36),
      x: clamp(options.x || BOARD.width / 2, 24, BOARD.width - 24) + (rng() * 2 - 1) * spread,
      y: BOARD.emitterY,
      vx: Math.sin(angle) * (70 + power * 150),
      vy: 45 + power * 150,
      r: material.radius * (tableDepth === 1 ? 0.78 : 1),
      material: material.id,
      power,
      valueMult: material.value * echoMult,
      recursionEcho: echoMult > 1,
      tableDepth,
      blueprint,
      gravityScale: blueprint && blueprint.physics ? blueprint.physics.gravityScale : tableDepth === 1 ? 0.82 : 1,
      slotCount: tableDepth === 1 ? 5 : 7,
      bonusCoins: 0,
      events: [],
      hitCooldowns: {},
      age: 0,
      captured: 0,
      captureX: 0,
      splitDone: false,
      spawnChild: false,
      heatAtDrop: state.heat,
      automated: !!options.automated,
      fieldInside: false,
      fieldCrossings: 0,
      fieldCharge: 0,
      fieldTime: 0,
      fieldCooldown: 0,
      topologyEdges: [], topologyNodes: [], topologyHits: 0, topologyOverloads: 0, topologyCooldowns: {},
      contractId: state.activeContract ? state.activeContract.id : null,
      countsForContract: options.countsForContract !== false,
      settled: false,
      slotIndex: null
    };
  }

  function damageModule(state, socketId, amount) {
    const placed = state.placedModules[socketId];
    if (!placed) return;
    let dmg = amount;
    if (state.galaxy === "glass") dmg *= 1.45;
    if (state.activeMutation === "fragile_rich") dmg *= 2;
    placed.hp = Math.max(0, placed.hp - dmg);
  }

  function reflect(ball, nx, ny, restitution) {
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= (1 + restitution) * dot * nx;
      ball.vy -= (1 + restitution) * dot * ny;
    }
  }
  // Kontakt spoczynkowy: kulka balansująca na wierzchu kołka/modułu miała
  // prędkość normalną kasowaną co krok przez grawitację i zamierała do
  // timeoutu 18 s (zgłoszenie Kamila, screenshot 2.01.2027). Wolna kulka
  // na górnej półkuli dostaje ślizg styczny, więc zawsze zjeżdża na bok.
  function slideOffTop(ball, nx, ny) {
    if (ny > -0.55) return;
    const sp2 = ball.vx * ball.vx + ball.vy * ball.vy;
    if (sp2 > 3600) return;
    let side = nx > 0.04 ? 1 : nx < -0.04 ? -1 : (ball.x < BOARD.width / 2 ? -1 : 1);
    if (Math.abs(ball.vx) < 48) ball.vx = side * 48;
    if (ball.vy < 26) ball.vy = 26;
  }

  function stickyChargeDelta(ball, dt, heat) {
    // Diagnoza P3: sticky wygrywał tłumieniem + brakiem kosztu, średni ładunek
    // tylko ok. 4,4%, nie kap +18%. Ładunek maleje z czasem w strefie,
    // a gorący reaktor osłabia bezpieczne trzymanie toru.
    const charge=ball.fieldCharge||0;
    const cap=heat>=75?0.11:0.18;
    if (charge>=cap) return 0;
    let rate=charge<0.04?0.05:charge<0.1?0.02:0.008;
    if (heat>=75) rate*=0.45; else if (heat<35) rate*=1.15;
    if ((ball.fieldTime||0)>0.9) rate*=0.45;
    return Math.min(cap-charge,dt*rate);
  }
  function applyFieldPhysics(state, ball, dt, events) {
    let cfg = fieldConfig(state);
    if (ball.tableDepth === 1 && ball.blueprint && ball.blueprint.field) {
      const bpField = ball.blueprint.field;
      const zoneId = bpField.zone === "left" ? "right" : bpField.zone === "right" ? "left" : "center";
      cfg = { law: (own(FIELD_LAWS,bpField.law)?FIELD_LAWS[bpField.law]:undefined), zone: (own(FIELD_ZONES,zoneId)?FIELD_ZONES[zoneId]:undefined), direction: -bpField.direction };
    }
    if (!cfg) { ball.fieldInside = false; return; }
    const z = cfg.zone;
    const inside = ball.x >= z.x0 && ball.x <= z.x1 && ball.y >= z.y0 && ball.y <= z.y1;
    ball.fieldCooldown = Math.max(0, (ball.fieldCooldown || 0) - dt);
    if (inside && !ball.fieldInside && ball.fieldCooldown <= 0) {
      // Review Puszka: zwierciadło wygrywało głównie darmową korektą błędu
      // na granicy strefy bocznej. Słabsze odbicie/dryf i dłuższy cooldown
      // zostawiają trasę lewa-prawa, ale nie ratują każdego złego kąta.
      ball.fieldCooldown = 1.1;
      ball.fieldCrossings = (ball.fieldCrossings || 0) + 1;
      ball.events.push("field_boundary");
      events.push("field_boundary");
      if (cfg.law.id === "mirror") { ball.vx = -ball.vx * 0.62 + cfg.direction * 8; ball.valueMult *= 0.84; }
    }
    if (inside) {
      ball.fieldTime = (ball.fieldTime || 0) + dt;
      if (cfg.law.id === "sticky") {
        const hot=(state.heat||0)>=75, camped=(ball.fieldTime||0)>0.9;
        const dampX = Math.max(0.9, 1 - (hot?0.45:camped?0.45:1.2) * dt);
        const dampY = Math.max(0.94, 1 - (hot?0.35:camped?0.4:0.9) * dt);
        ball.vx *= dampX;
        ball.vy *= dampY;
        ball.vx += cfg.direction * (camped?-26:14) * dt;
        const charge = stickyChargeDelta(ball, dt, state.heat||0);
        if (charge > 0) { ball.fieldCharge = (ball.fieldCharge || 0) + charge; ball.valueMult += charge; }
      } else if (cfg.law.id === "well") {
        const centerX = (z.x0 + z.x1) / 2;
        ball.vx += (centerX - ball.x) * 4.0 * cfg.direction * dt;
        ball.vy += (353 - ball.y) * 0.35 * cfg.direction * dt;
      } else if (cfg.law.id === "mirror") {
        ball.vx += cfg.direction * 30 * dt;
      }
    }
    ball.fieldInside = inside;
  }

  function applyTopologyHit(state, board, ball, mod, events) {
    if (ball.tableDepth===1 || !board.topologyEdges || !board.topologyEdges.length || (ball.topologyHits||0)>=3) return;
    const layers=ensureLayers(state), t=layers.topology;
    if (!t.enabled) return;
    for (const edge of board.topologyEdges) {
      if (edge.from!==mod.socketId && edge.to!==mod.socketId) continue;
      if ((ball.topologyCooldowns[edge.id]||0)>ball.age) continue;
      const forward=edge.from===mod.socketId;
      const targetId=forward?edge.to:edge.from;
      const target=SOCKETS.find(x=>x.id===targetId); if (!target) continue;
      ball.topologyCooldowns[edge.id]=ball.age+1.4;
      const dx=target.x-mod.x, dy=target.y-mod.y, len=Math.hypot(dx,dy)||1;
      if (edge.membrane && ((edge.membraneDir>0)!==forward)) {
        const outerMembrane=(mod.x<150&&target.x<150)||(mod.x>270&&target.x>270);
        if(outerMembrane&&!ball.edgeValveUsed){
          ball.edgeValveUsed=true;ball.edgeCharge=(ball.edgeCharge||0)+1;
          ball.vx+=(mod.x<210?1:-1)*72;ball.vy=Math.max(ball.vy,120);
          ball.events.push("topology_edge_valve");events.push("topology_edge_valve");
        } else { ball.vx-=dx/len*95; ball.vy-=dy/len*45; }
        ball.events.push("topology_membrane"); events.push("topology_membrane");
        continue;
      }
      const load=clamp(num(t.loads[edge.id],0),0,20);
      const overloaded=load>=4;
      const outer=(mod.x<150&&target.x<150)||(mod.x>270&&target.x>270);
      const side=mod.x<210?-1:1;
      const impulse=(overloaded?20:outer?52:44)*(ball.material==="heavy"?0.78:ball.material==="light"?1.12:1);
      ball.vx+=dx/len*impulse; ball.vy+=dy/len*impulse*0.55+18;
      if(outer&&!overloaded){
        // Tożsamość edges: szyna brzegowa ładuje kulkę i odbija ją do środka,
        // zamiast tylko wypychać w niskie sloty. Przeciążenie kasuje odbicie.
        ball.edgeCharge=(ball.edgeCharge||0)+1;
        ball.vx+=-side*(16+Math.min(2,ball.edgeCharge)*8);
        
        ball.events.push("topology_edge_bank");events.push("topology_edge_bank");
      } else if ((ball.topologyHits||0)<3) ball.valueMult+=0.02;
      ball.topologyHits=(ball.topologyHits||0)+1;
      if (!ball.topologyEdges.includes(edge.id)) ball.topologyEdges.push(edge.id);
      for (const node of [edge.from,edge.to]) if (!ball.topologyNodes.includes(node)) ball.topologyNodes.push(node);
      t.loads[edge.id]=clamp(load+1,0,20); t.traversals+=1;
      ball.events.push("topology_edge"); events.push("topology_edge");
      if (overloaded) {
        ball.topologyOverloads=(ball.topologyOverloads||0)+1; t.overloads+=1;
        state.heat=clamp(state.heat+0.7,0,100);
        ball.events.push("topology_overload"); events.push("topology_overload");
        emitEvent(state,"node.overloaded","player",`Trasa ${edge.id} przeciążona: impuls słabszy i +0,7% ciepła. Zmień blueprint albo odciąż trasy Spoiwem.`);
      }
      break;
    }
  }
  function stepBall(state, board, ball, dt, runtime, options) {
    const events = [];
    if (ball.settled) return events;
    // CCD: szybka kulka (maks. moc / auto) nie przelatuje przez zderzaki
    // ani kołki między klatkami. Dzielimy krok tak, by przesunięcie na
    // substep było mniejsze niż promień kulki. Zewnętrzna integracja WASM
    // ma własny sweep segmentu poniżej (pozycja już przesunięta).
    if (!(options && options.externalIntegrate) && !ball._ccd && ball.captured <= 0 && dt > 0) {
      const _vx=ball.vx||0,_vy=ball.vy||0; const speed = Math.sqrt(_vx*_vx+_vy*_vy);
      const _disp = options && options.fastSampler ? Math.max(12, (ball.r || 10) * 1.2) : Math.max(4, (ball.r || 10) * 0.6);
      const steps = Math.min(96, Math.ceil((speed * dt) / _disp));
      if (steps > 1) {
        ball._ccd = true;
        for (let i = 0; i < steps && !ball.settled; i++) {
          for (const ev of stepBall(state, board, ball, dt / steps, runtime, options)) events.push(ev);
        }
        ball._ccd = false;
        return events;
      }
    }
    ball.age += dt;
    if (ball.captured > 0) {
      ball.captured -= dt;
      ball.x += (ball.captureX - ball.x) * Math.min(1, dt * 8);
      if (ball.captured <= 0) {
        const sock = SOCKETS.find((s) => s.id === ball.captureSocket);
        if (sock) ball.y = Math.max(ball.y, sock.y + 19 + ball.r + 2);
        ball.vx = (BOARD.width / 2 - ball.x) * 0.55;
        ball.vy = 130;
        if (ball.captureSocket) ball.hitCooldowns[ball.captureSocket] = ball.age + 1.2;
        events.push("pocket_eject");
      }
      return events;
    }
    const material = (own(MATERIALS,ball.material)?MATERIALS[ball.material]:undefined);
    const galaxy = (own(GALAXIES,state.galaxy)?GALAXIES[state.galaxy]:undefined) || GALAXIES.none;
    if (options && options.externalIntegrate) {
      // Natywny rdzeń WASM już policzył grawitację, ściany, kołki i pole lokalne.
      if (options.pegHits) ball.valueMult += options.pegHits * (ball.material === "light" ? 0.018 : 0.011) * (state.activeMutation === "slick_pegs" ? 1.8 : 1);
      if (options.fieldHits) {
        const cfg0 = fieldConfig(state);
        if (cfg0 && cfg0.law.id === "mirror") ball.valueMult *= Math.pow(0.84, options.fieldHits);
        ball.fieldCrossings = (ball.fieldCrossings || 0) + options.fieldHits;
        ball.events.push("field_boundary");
        events.push("field_boundary");
      }
      const cfg = fieldConfig(state);
      if (cfg && cfg.law.id === "sticky" && options.fieldTimeDelta > 0) {
        const charge = stickyChargeDelta(ball, options.fieldTimeDelta, state.heat||0);
        if (charge > 0) { ball.fieldCharge = (ball.fieldCharge || 0) + charge; ball.valueMult += charge; }
      }
    } else {
    applyFieldPhysics(state, ball, dt, events);
    let gravity = PHYSICS.gravity * material.gravity * galaxy.gravity * (ball.gravityScale || 1) *
      (1 + Math.max(0, ball.age - 3.5) * 0.55); // długa kulka opada coraz szybciej, nie lata 15 s
    if (state.activeMutation === "heavy_air_rich") gravity *= 1.25;
    if (state.activeContract && state.activeContract.rule === "heavy_air") gravity *= 1.3;
    ball.vy += gravity * dt;
    if (state.galaxy === "magnetic") ball.vx += ((state.stage % 2) ? 34 : -34) * dt;
    if (state.activeMutation === "magnetic_drift") ball.vx += 42 * dt;
    if (state.activeMutation === "gravity_well" && ball.y > 400) ball.vx += (BOARD.width / 2 - ball.x) * 1.1 * dt;
    if (ball.material === "light") ball.vx += Math.sin(ball.age * 5.1) * 18 * dt;
    ball.vx *= Math.pow(0.999, dt * 60);
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.x < ball.r + 8) { ball.x = ball.r + 8; ball.vx = Math.abs(ball.vx) * 0.72; }
    if (ball.x > BOARD.width - ball.r - 8) { ball.x = BOARD.width - ball.r - 8; ball.vx = -Math.abs(ball.vx) * 0.72; }
    if (ball.y < ball.r + 34) { ball.y = ball.r + 34; ball.vy = Math.abs(ball.vy) * 0.5; }

    for (const peg of board.pegs) {
      const dx = ball.x - peg.x, dy = ball.y - peg.y;
      const min = ball.r + peg.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < min * min) {
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        ball.x = peg.x + nx * min;
        ball.y = peg.y + ny * min;
        reflect(ball, nx, ny, pegRestitution(state, ball.material, galaxy));
        slideOffTop(ball, nx, ny);
        ball.valueMult += (ball.material === "light" ? 0.018 : 0.011) * (state.activeMutation === "slick_pegs" ? 1.8 : 1);
        events.push("peg");
      }
    }

    }
    if (ball.tableDepth !== 1 && hasNode(state, "cores", "gravity_lens") && ball.y > 420 && ball.captured <= 0) {
      ball.vx += (BOARD.width / 2 - ball.x) * 0.55 * dt;
    }
    // Sweep CCD dla integracji WASM: jeśli segment prev->now przeszedł przez
    // naprawiony moduł, a koniec jest już za nim, cofnij kulkę na powierzchnię
    // modułu, żeby kolizja poniżej ją odbiła zamiast przelotu.
    if (options && options.externalIntegrate && ball.tableDepth !== 1 &&
        Number.isFinite(ball._prevX) && Number.isFinite(ball._prevY)) {
      // Tylko moduły: kołki obsługuje WASM. Sweep po kołkach cofał kulkę
      // na powierzchnię kołka co krok, przyklejając ją na telefonie.
      for (const mod of [...board.modules, ...board.pegs]) {
        const placed0 = mod.socketId ? state.placedModules[mod.socketId] : null;
        if (mod.socketId && (!placed0 || placed0.hp <= 0)) continue;
        const sum = mod.r + ball.r;
        if (Math.hypot(ball.x - mod.x, ball.y - mod.y) < sum) continue;
        // Prev już na/w powierzchni modułu = kontakt, nie przelot.
        if (Math.hypot(ball._prevX - mod.x, ball._prevY - mod.y) < sum + 2) continue;
        const sx = ball.x - ball._prevX, sy = ball.y - ball._prevY;
        const len2 = sx * sx + sy * sy;
        if (len2 < 1) continue;
        const t = clamp(((mod.x - ball._prevX) * sx + (mod.y - ball._prevY) * sy) / len2, 0, 1);
        const cx = ball._prevX + sx * t, cy = ball._prevY + sy * t;
        const d = Math.hypot(cx - mod.x, cy - mod.y);
        if (d < sum) {
          const inv = d > 0.01 ? 1 / d : 0;
          const nx = inv ? (cx - mod.x) * inv : -sx / Math.sqrt(len2);
          const ny = inv ? (cy - mod.y) * inv : -sy / Math.sqrt(len2);
          ball.x = mod.x + nx * (sum - 0.5);
          ball.y = mod.y + ny * (sum - 0.5);
          break;
        }
      }
    }
    for (const mod of ball.tableDepth === 1 ? [] : board.modules) {
      const placed = state.placedModules[mod.socketId];
      if (!placed || placed.hp <= 0) continue;
      const dx = ball.x - mod.x, dy = ball.y - mod.y;
      if (dx > 92 || dx < -92 || dy > 92 || dy < -92) continue;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const cooldown = ball.hitCooldowns[mod.socketId] || 0;
      if (dist < mod.r + ball.r + 4) applyTopologyHit(state, board, ball, mod, events);
      // Cooldown bramkuje nagrodę/uszkodzenie, NIE fizykę: wcześniej kulka
      // przelatywała przez naprawiony zderzak przez 0,55 s po trafieniu.
      const onCooldown = cooldown > ball.age;

      // Aura chłodnicy/magnesu NIE zastępuje ciała fizycznego: wcześniej
      // `continue` pozwalało kulce wejść w środek modułu, a magnes trzymał
      // ją w równowadze z grawitacją (przyklejenie ze screenshotu Kamila).
      if (mod.type === "cooler" && dist < 72 && !(state.activeContract && state.activeContract.rule === "no_cooler")) {
        state.heat = Math.max(0, state.heat - 7.5 * dt);
        if (!onCooldown && dist < mod.r + ball.r + 8) {
          ball.hitCooldowns[mod.socketId] = ball.age + 0.8;
          ball.events.push("cooler");
          events.push("cooler");
          damageModule(state, mod.socketId, 0.25);
        }
      }
      if (mod.type === "magnet" && dist < 92 && dist > mod.r + ball.r) {
        const pull = (ball.material === "copper" ? 210 : 145) * dt;
        ball.vx += (-dx / dist) * pull;
        ball.vy += (-dy / dist) * pull * 0.55;
        if (!onCooldown && dist < mod.r + ball.r + 4) {
          ball.hitCooldowns[mod.socketId] = ball.age + 0.7;
          ball.events.push("magnet");
          events.push("magnet");
          ball.valueMult += 0.08;
          damageModule(state, mod.socketId, 0.35);
        }
      }
      if (dist >= mod.r + ball.r || dist === 0) continue;
      const nx = dx / dist, ny = dy / dist;
      if (mod.type === "cooler" || mod.type === "magnet") {
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        reflect(ball, nx, ny, 0.66);
        slideOffTop(ball, nx, ny);
        continue;
      }
      if (mod.type === "gate" && onCooldown) continue; // bramka przepuszcza, nie odbija na cooldownie
      if (onCooldown) {
        // Fizyczne odbicie bez nagrody: wypchnij na powierzchnię i odbij,
        // tylko jeśli kulka faktycznie leci w moduł.
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        if (ball.vx * nx + ball.vy * ny < 0) reflect(ball, nx, ny, 0.85);
        slideOffTop(ball, nx, ny);
        continue;
      }
      ball.hitCooldowns[mod.socketId] = ball.age + 0.55;
      ball.events.push(mod.type);
      events.push(mod.type);

      if (mod.type === "bumper") {
        ball.x = mod.x + nx * (mod.r + ball.r + 1);
        ball.y = mod.y + ny * (mod.r + ball.r + 1);
        reflect(ball, nx, ny, 0.92 * galaxy.restitution);
        ball.vx += nx * 105;
        ball.vy += ny * 105 - 28;
        ball.valueMult += (ball.material === "heavy" ? 0.18 : 0.34) * (1 + masteryLevel(state, "modules", "bumper") * 0.08);
        if (ball.material === "copper") ball.vx *= 0.62;
        state.heat = clamp(state.heat + 0.7, 0, 100);
        damageModule(state, mod.socketId, 1);
      } else if (mod.type === "bubble") {
        const rt = runtime.bubbles[mod.socketId] || 0;
        if (rt <= 0) {
          runtime.bubbles[mod.socketId] = 7;
          ball.bonusCoins += 4 + state.stage;
          ball.valueMult += 0.12;
          state.heat = Math.max(0, state.heat - 4);
          damageModule(state, mod.socketId, 1);
        }
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        reflect(ball, nx, ny, 0.62);
        slideOffTop(ball, nx, ny);
      } else if (mod.type === "gate") {
        if (Math.abs(ball.vx) < 85) {
          ball.valueMult += 0.28;
          ball.vx *= 0.35;
          ball.vy = Math.max(ball.vy, 190);
        } else {
          reflect(ball, nx, ny, 0.78);
          ball.vx += Math.sign(ball.vx || nx) * 55;
          ball.valueMult += 0.08;
        }
        damageModule(state, mod.socketId, 0.7);
      } else if (mod.type === "rotor") {
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        const tx = -ny, ty = nx;
        ball.vx += tx * 150;
        ball.vy += ty * 70 - 35;
        ball.valueMult += ball.material === "heavy" ? 0.1 : 0.3;
        reflect(ball, nx, ny, 0.7);
        slideOffTop(ball, nx, ny);
        damageModule(state, mod.socketId, 0.8);
      } else if (mod.type === "pocket" && (ball._captures = (ball._captures || 0) + 1) <= 2) {
        ball.captured = 0.85;
        ball.captureSocket = mod.socketId;
        ball.captureX = mod.x + (BOARD.width / 2 - mod.x) * 0.28;
        ball.vx = 0; ball.vy = 0;
        ball.valueMult += 0.38 * (1 + masteryLevel(state, "modules", "pocket") * 0.1);
        damageModule(state, mod.socketId, 1);
      } else if (mod.type === "portal" && (ball._portals = (ball._portals || 0) + 1) <= 3) {
        const portals = board.modules.filter((m) => m.type === "portal" && m.socketId !== mod.socketId && state.placedModules[m.socketId] && state.placedModules[m.socketId].hp > 0);
        if (portals.length) {
          const target = portals[0];
          ball.x = target.x;
          ball.y = target.y + target.r + ball.r + 3;
          ball.hitCooldowns[target.socketId] = ball.age + 0.8;
        } else {
          ball.y = Math.max(82, ball.y - 190);
          ball.x = clamp(ball.x + (runtime.rng() * 2 - 1) * 70, 35, BOARD.width - 35);
        }
        ball.vy = Math.max(80, Math.abs(ball.vy) * 0.45);
        ball.valueMult += 0.3;
        state.heat = clamp(state.heat + 1.2, 0, 100);
        damageModule(state, mod.socketId, 1);
      } else if (mod.type === "splitter") {
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        reflect(ball, nx, ny, 0.8);
        slideOffTop(ball, nx, ny);
        if (!ball.splitDone) {
          ball.splitDone = true;
          ball.spawnChild = true;
          ball.valueMult *= 0.72;
          state.heat = clamp(state.heat + 2.5, 0, 100);
        }
        damageModule(state, mod.socketId, 1.2);
      } else {
        ball.x = mod.x + nx * (mod.r + ball.r + 0.5);
        ball.y = mod.y + ny * (mod.r + ball.r + 0.5);
        reflect(ball, nx, ny, material.restitution);
        slideOffTop(ball, nx, ny);
      }
    }

    // Watchdog anty-zamrożenie (też ścieżka WASM): żadna kombinacja
    // modułów/pól/mutacji nie może trzymać kulki w miejscu. Po 0,35 s
    // stania impuls w bok+dół, po 5,5 s podłoga prędkości pionowej.
    if (ball.captured <= 0 && ball.age > 0.4) {
      if (ball.age > 4 && ball.vy < -115) ball.vy = -115;
      if (ball.age > 4.6 && ball.y < BOARD.settleY && ball.age > (ball._unstickGrace || 0)) {
        ball.vy = clamp(ball.vy, 230, 340);
        ball.vx *= Math.pow(0.02, dt);
      }
      const sp2 = ball.vx * ball.vx + ball.vy * ball.vy;
      ball._still = sp2 < 625 ? (ball._still || 0) + dt : 0;
      if (ball._still > 0.35) {
        ball._still = 0;
        ball.vx = (ball.x < BOARD.width / 2 ? 1 : -1) * 125;
        ball.vy = Math.max(ball.vy, 80);
        events.push("unstick");
      }
      // Dolina między dwoma kołkami / pionowa pętla bumpera: prędkość jest,
      // ale kulka siedzi w jednym miejscu. Kotwica: 1,4 s w promieniu 55 px
      // od punktu startu = wyskok w bok, każdy kolejny mocniejszy.
      // Watchdog postępu w dół: kulka odbijająca się w dolinie kołków ma
      // prędkość i amplitudę > promienia kotwicy, więc still/anchor jej
      // nie łapały (ścieżka WASM na telefonie, Kamil v2.45.3). Brak
      // zysku 18 px w dół przez 0,7 s = impuls w bok i W DÓŁ.
      if (ball._bestY === undefined || ball.y > ball._bestY + 18) {
        ball._bestY = ball.y; ball._bestYT = 0;
      } else if ((ball._bestYT = (ball._bestYT || 0) + dt) > 0.8 &&
                 ball.y < BOARD.settleY - 20 && ball.age > (ball._unstickGrace || 0)) {
        ball._bestYT = 0; ball._bestY = ball.y;
        const n = ball._unsticks = (ball._unsticks || 0) + 1;
        ball.vx = (ball.x < BOARD.width / 2 ? 1 : -1) * (170 + 55 * n);
        ball.vy = Math.max(ball.vy, 170);
        ball._unstickGrace = ball.age + 0.7;
        events.push("unstick");
      }
      const adx = ball.x - (ball._anchorX ?? ball.x), ady = ball.y - (ball._anchorY ?? ball.y);
      if (ball._anchorX === undefined || adx * adx + ady * ady > 900) {
        ball._anchorX = ball.x; ball._anchorY = ball.y; ball._anchorT = 0;
      } else if ((ball._anchorT = (ball._anchorT || 0) + dt) > 1.0 && ball.y < BOARD.settleY - 8) {
        ball._anchorT = 0; ball._anchorX = ball.x; ball._anchorY = ball.y;
        const n = ball._unsticks = (ball._unsticks || 0) + 1;
        ball.y -= 14;
        ball.vx = (ball.x < BOARD.width / 2 ? -1 : 1) * (160 + 55 * n);
        ball.vy = -(120 + 40 * n);
        ball._unstickGrace = ball.age + 0.7;
        events.push("unstick");
      }
    } else { ball._still = 0; ball._anchorT = 0; ball._anchorX = ball.x; ball._anchorY = ball.y; }
    const slotCount = ball.slotCount || (ball.tableDepth === 1 ? 5 : 7);
    if (ball.y >= BOARD.settleY) {
      ball.settled = true;
      ball.slotIndex = clamp(Math.floor((ball.x / BOARD.width) * slotCount), 0, slotCount - 1);
      events.push("slot");
    }
    if (ball.age > 18) {
      ball.settled = true;
      ball.slotIndex = clamp(Math.floor((ball.x / BOARD.width) * slotCount), 0, slotCount - 1);
      events.push("timeout_slot");
    }
    return events;
  }

  function payoutForBall(state, ball) {
    let slotMult = BOARD.slotMultipliers[ball.slotIndex];
    if (state.activeMutation === "edge_jackpot") {
      if (ball.slotIndex === 0 || ball.slotIndex === 6) slotMult = 1.15;
      if (ball.slotIndex === 3) slotMult *= 0.62;
    }
    if (state.activeMutation === "gravity_well") slotMult *= 0.88;
    if (state.activeMutation === "fragile_rich") slotMult *= 1.3;
    if (state.activeMutation === "heavy_air_rich") slotMult *= ball.material === "light" ? 0.85 : 1.18;
    const rule = state.activeContract && state.activeContract.rule;
    if (rule === "narrow_center") {
      if (ball.slotIndex === 3) slotMult *= 1.45;
      else if (ball.slotIndex === 2 || ball.slotIndex === 4) slotMult *= 0.62;
    }
    if ((ball.slotIndex===0||ball.slotIndex===6) && (ball.edgeCharge||0)>=2 && !ball.automated) {
      const topo=ensureLayers(state).topology;
      if ((topo.edgeFloorStreak||0)<3) { slotMult=Math.max(slotMult,0.55); topo.edgeFloorStreak=(topo.edgeFloorStreak||0)+1; ball.edgeFloor=true; }
    } else if (ball.slotIndex!==0&&ball.slotIndex!==6) {
      const topo=ensureLayers(state).topology; topo.edgeFloorStreak=0;
    }
    let value = ball.valueMult;
    if (state.doctrine === "alchemist") value *= ball.material === "standard" ? 0.82 : 1.28;
    if (state.galaxy === "heavy" && ball.material === "heavy") value *= 1.35;
    if (state.galaxy === "heavy" && ball.material === "light") value *= 0.78;
    if (state.upgrades && state.upgrades.aim === "power") value *= 1 + ball.power * 0.28;
    const heatMult = heatPayoutMultiplier(state, Math.max(ball.heatAtDrop, state.heat * 0.65));
    const automationMult = ball.automated ? 0.72 : 1;
    const stageMult = 1 + (state.stage - 1) * 0.16;
    const masteryMult = 1 + masteryLevel(state, "materials", ball.material) * 0.03;
    const coins = Math.round(5.2 * slotMult * value * heatMult * automationMult * stageMult * masteryMult + ball.bonusCoins);
    return Math.max(ball.slotIndex === 0 || ball.slotIndex === 6 ? 0 : 1, coins);
  }

  function expectedPayout(state, material, power) {
    const mat = (own(MATERIALS,material)?MATERIALS[material]:undefined) || MATERIALS.standard;
    const centerBias = material === "heavy" ? 0.24 : material === "light" ? 0.13 : 0.18;
    const slotAvg = 0.62 + centerBias * 1.15;
    let mult = 1;
    if (state.doctrine === "alchemist") mult *= material === "standard" ? 0.82 : 1.28;
    if (state.galaxy === "heavy" && material === "heavy") mult *= 1.35;
    if (state.galaxy === "heavy" && material === "light") mult *= 0.78;
    if (state.activeMutation === "fragile_rich") mult *= 1.3;
    if (state.activeMutation === "gravity_well") mult *= 0.88;
    if (state.activeMutation === "heavy_air_rich") mult *= material === "light" ? 0.85 : 1.18;
    if (state.upgrades && state.upgrades.aim === "power") mult *= 1 + clamp(power || 0, 0, 1) * 0.28;
    mult *= 1 + masteryLevel(state, "materials", material) * 0.03;
    mult *= 1 + Math.min(0.2, Object.keys(state.placedModules || {}).length * 0.02);
    const field = fieldConfig(state);
    if (field) mult *= field.law.id === "sticky" ? 1.025 : field.law.id === "mirror" ? 1.02 :
      field.zone.id === "center" ? 1.06 : 0.98;
    const topo=ensureLayers(state).topology;
    if (topo.enabled && topologyUnlocked(state) && topo.edges.length) {
      const avgLoad=topo.edges.reduce((a,id)=>a+(topo.loads[id]||0),0)/topo.edges.length;
      const outerCount=topo.edges.filter(id=>{const e=(own(TOPOLOGY_EDGE_BY_ID,id)?TOPOLOGY_EDGE_BY_ID[id]:undefined);const a=SOCKETS.find(x=>x.id===e.from),b=SOCKETS.find(x=>x.id===e.to);return(a.x<150&&b.x<150)||(a.x>270&&b.x>270);}).length;
      mult *= 1 + Math.min(0.08, topo.edges.length*0.016) + Math.min(0.05,outerCount*0.012) - Math.min(0.05, Math.max(0,avgLoad-3)*0.01);
    }
    return 5.2 * slotAvg * mat.value * (1.08 + clamp(power || 0, 0, 1) * 0.12) *
      heatPayoutMultiplier(state, state.heat || 0) * (1 + (state.stage - 1) * 0.16) * mult;
  }


  const MUTATIONS = Object.freeze({
    gravity_well: { id: "gravity_well", name: "Studnia grawitacyjna", icon: "🕳️", desc: "Dolna strefa przyciąga kulki do środka, ale wypłata -12%." },
    slick_pegs: { id: "slick_pegs", name: "Śliskie kołki", icon: "⚡", desc: "Odbicia mocniejsze, wartość z kołków rośnie szybciej, rozrzut większy." },
    fragile_rich: { id: "fragile_rich", name: "Kruche bogactwo", icon: "💎", desc: "Wypłata +30%, moduły zużywają się dwa razy szybciej." },
    magnetic_drift: { id: "magnetic_drift", name: "Dryf magnetyczny", icon: "🧲", desc: "Stały dryf boczny zmienia rozkład slotów. Kontrakty płacą +15%." },
    cool_reactor: { id: "cool_reactor", name: "Chłodny reaktor", icon: "❄️", desc: "Chłodzenie +80%, premia za ciepło prawie znika." },
    edge_jackpot: { id: "edge_jackpot", name: "Jackpot krawędzi", icon: "🎰", desc: "Krawędzie płacą jak sąsiednie sloty, środek płaci mniej." },
    heavy_air_rich: { id: "heavy_air_rich", name: "Ciężkie powietrze", icon: "🌫️", desc: "Grawitacja +25%, wypłata +18%, lekkie kulki cierpią." },
    splitter_echo: { id: "splitter_echo", name: "Echo podziału", icon: "🌿", desc: "Co piąta kulka dzieli się na słabszego bliźniaka, ciepło rośnie szybciej." }
  });

  const DUTY_MODES = Object.freeze({
    safe: { id: "safe", name: "Bezpieczny dyżur", icon: "🛡️", desc: "Stabilne, ale słabsze monety i estymacja rozkładu z symulacji stołu." },
    experimental: { id: "experimental", name: "Eksperymentalny", icon: "🔬", desc: "Mniej monet, dużo danych badawczych i szansa na anomalię." },
    risky: { id: "risky", name: "Ryzykowny", icon: "🎲", desc: "Więcej części i rzadkich próbek, ale część serii przepada." }
  });

  const GENERATORS = Object.freeze({
    feeder: { id: "feeder", name: "Podajnik", icon: "🎛️", baseCost: 60, growth: 1.18, coinsPerSec: 0.03, partsPerMin: 0, unlockStage: 2, desc: "Powoli zarabia monety bez zużywania kulek." },
    sorter: { id: "sorter", name: "Sortownia", icon: "🧲", baseCost: 160, growth: 1.19, coinsPerSec: 0.05, partsPerMin: 0, unlockStage: 2, desc: "Sortuje kulki i sprzedaje nadwyżki." },
    refinery: { id: "refinery", name: "Rafineria", icon: "🏭", baseCost: 420, growth: 1.2, coinsPerSec: 0.075, partsPerMin: 0.01, unlockStage: 3, desc: "Monety i rzadkie części z odpadów reaktora." },
    laboratory: { id: "laboratory", name: "Laboratorium", icon: "🔬", baseCost: 1100, growth: 1.21, coinsPerSec: 0.11, partsPerMin: 0.02, unlockStage: 4, desc: "Bada tor kulki i monetyzuje wyniki." },
    factory: { id: "factory", name: "Fabryka części", icon: "⚙️", baseCost: 2700, growth: 1.22, coinsPerSec: 0.155, partsPerMin: 0.035, unlockStage: 5, desc: "Stały dopływ części do budowy stołu." },
    aux_reactor: { id: "aux_reactor", name: "Reaktor pomocniczy", icon: "☢️", baseCost: 6500, growth: 1.23, coinsPerSec: 0.22, partsPerMin: 0.06, unlockStage: 6, desc: "Idle na poziomie imperium. Nadal nie robi bossów." }
  });

  const TREES = Object.freeze({
    research: {
      id: "research", name: "Badania", currency: "coins", currencyLabel: "monet", reset: "Reset przy prestiżu",
      nodes: [
        { id: "fast_feeder", branch: "Ekonomia", name: "Szybki podajnik", icon: "⏳", cost: 180, req: [], desc: "Regeneracja kulek o 20% szybciej." },
        { id: "ball_silo", branch: "Ekonomia", name: "Silos kulek", icon: "📦", cost: 380, req: ["fast_feeder"], desc: "+2 do magazynu kulek." },
        { id: "idle_synergy", branch: "Ekonomia", name: "Synergia linii", icon: "🔗", cost: 1200, req: ["ball_silo"], desc: "Generatory +35% produkcji." },
        { id: "offline_lab", branch: "Ekonomia", name: "Laboratorium offline", icon: "🌙", cost: 2600, req: ["idle_synergy"], desc: "Offline rośnie z 18% do 28% wydajności. Aktywne serie nadal płacą najlepiej." },
        { id: "gyro", branch: "Fizyka", name: "Żyroskop emitera", icon: "🧭", cost: 320, req: [], desc: "Rozrzut -25%." },
        { id: "alloys", branch: "Fizyka", name: "Stopy modułów", icon: "🧱", cost: 520, req: ["gyro"], desc: "Moduły +40% wytrzymałości." },
        { id: "auto_dropper", branch: "Fizyka", name: "Auto-zrzut", icon: "🤖", cost: 2100, req: ["alloys"], desc: "Odblokowuje wolny auto-zrzut z limitem ciepła. Wypłata -28%." },
        { id: "heat_pipes", branch: "Reaktor", name: "Rury cieplne", icon: "♨️", cost: 460, req: [], desc: "Chłodzenie +35%." },
        { id: "heat_battery", branch: "Reaktor", name: "Bateria cieplna", icon: "🔋", cost: 950, req: ["heat_pipes"], desc: "Generatory zarabiają więcej przy gorącym reaktorze." },
        { id: "overclock", branch: "Reaktor", name: "Podkręcenie", icon: "🚀", cost: 3200, req: ["heat_battery"], desc: "Idle +45%, ale ciepło spada wolniej w tle." }
      ]
    },
    sparks: {
      id: "sparks", name: "Drzewo Iskier", currency: "sparks", currencyLabel: "iskier", reset: "Trwałe",
      nodes: [
        { id: "big_magazine", branch: "Start", name: "Wielki magazyn", icon: "📦", cost: 3, req: [], desc: "+4 do magazynu kulek na stałe." },
        { id: "eternal_feeder", branch: "Start", name: "Wieczny podajnik", icon: "♾️", cost: 5, req: ["big_magazine"], desc: "Regeneracja o 15% szybciej na stałe." },
        { id: "gold_contracts", branch: "Kontrakty", name: "Złote kontrakty", icon: "📜", cost: 4, req: [], desc: "Nagrody monet z kontraktów +20%." },
        { id: "spark_magnet", branch: "Kontrakty", name: "Magnes iskier", icon: "🧲", cost: 8, req: ["gold_contracts"], desc: "Prestiż daje +30% Iskier." },
        { id: "offline_crew", branch: "Idle", name: "Nocna zmiana", icon: "🌙", cost: 6, req: [], desc: "Offline 40% wydajności." },
        { id: "long_offline", branch: "Idle", name: "Długa nieobecność", icon: "🗓️", cost: 9, req: ["offline_crew"], desc: "Limit offline rośnie do 9 h." },
        { id: "doctrine_mastery", branch: "Doktryny", name: "Mistrzostwo doktryn", icon: "🧭", cost: 10, req: ["spark_magnet"], desc: "Doktryny szybciej rosną w siłę z kolejnymi biegami." }
      ]
    },
    cores: {
      id: "cores", name: "Drzewo Rdzeni", currency: "cores", currencyLabel: "rdzeni", reset: "Trwałe, za galaktyki",
      nodes: [
        { id: "auto_core", branch: "Automatyzacja", name: "Rdzeń automatyzacji", icon: "🤖", cost: 1, req: [], desc: "Odblokowuje automatyzację bez badań." },
        { id: "smart_auto", branch: "Automatyzacja", name: "Mądra polityka", icon: "🧠", cost: 2, req: ["auto_core"], desc: "Auto-zrzut celuje w strefę i respektuje rezerwę kulek." },
        { id: "deep_offline", branch: "Idle", name: "Głęboki offline", icon: "🌌", cost: 2, req: [], desc: "Offline 55% wydajności, limit 12 h. Bossów i sygnałów nadal nie robi." },
        { id: "twin_core", branch: "Fizyka", name: "Bliźniaczy rdzeń", icon: "♊", cost: 3, req: ["smart_auto"], desc: "Co czwarta kulka ma bliźniaka poza galaktyką Bliźniaczą." },
        { id: "gravity_lens", branch: "Fizyka", name: "Soczewka grawitacji", icon: "🕳️", cost: 3, req: [], desc: "Środek przyciąga słabo kulki w dolnej strefie." }
      ]
    },
    challenges: {
      id: "challenges", name: "Drzewo wyzwań", currency: "challengeTokens", currencyLabel: "żetonów bossów", reset: "Trwałe",
      nodes: [
        { id: "boss_hunter", branch: "Bossowie", name: "Łowca bossów", icon: "🏆", cost: 1, req: [], desc: "Kontrakty dają +1 część." },
        { id: "hot_blood", branch: "Ryzyko", name: "Gorąca krew", icon: "🔥", cost: 2, req: ["boss_hunter"], desc: "Premia za ciepło +25%." },
        { id: "edge_insurance", branch: "Ryzyko", name: "Ubezpieczenie krawędzi", icon: "🛡️", cost: 3, req: ["hot_blood"], desc: "Krawędź w kontrakcie nie boli tak mocno." },
        { id: "contract_chain", branch: "Bossowie", name: "Łańcuch kontraktów", icon: "⛓️", cost: 4, req: ["boss_hunter"], desc: "Po kontrakcie częściej pojawiają się anomalie z nagrodą." }
      ]
    }
  });


  function generateMutationOffers(state) {
    const rng = mulberry32((state.contractSeed || 1) + (state.contractsDone || 0) * 331 + (state.stage || 1) * 17);
    const ids = Object.keys(MUTATIONS).filter((id) => id !== state.activeMutation);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids.slice(0, 3);
  }
  function chooseMutation(state, mutationId) {
    if (!(own(MUTATIONS,mutationId)?MUTATIONS[mutationId]:undefined)) return { ok: false, reason: "Nieznana mutacja." };
    if (!(state.mutationOffers || []).includes(mutationId) && !(state.permanentMutations || []).includes(mutationId)) {
      return { ok: false, reason: "Ta mutacja nie jest teraz dostępna." };
    }
    state.activeMutation = mutationId;
    state.mutationOffers = [];
    return { ok: true, mutation: (own(MUTATIONS,mutationId)?MUTATIONS[mutationId]:undefined) };
  }
  function rerollMutations(state) {
    if ((state.researchData || 0) < 2) return { ok: false, reason: "Losowanie mutacji kosztuje 2 dane badawcze." };
    state.researchData -= 2;
    state.contractSeed = (state.contractSeed || 1) + 13;
    state.mutationOffers = generateMutationOffers(state);
    return { ok: true };
  }
  function exchangeResearchData(state) {
    if ((state.researchData || 0) < 3) return { ok: false, reason: "Wymiana kosztuje 3 dane badawcze." };
    state.researchData -= 3;
    state.parts += 2;
    return { ok: true, parts: 2 };
  }
  function setDutyMode(state, mode) {
    if (!(own(DUTY_MODES,mode)?DUTY_MODES[mode]:undefined)) return { ok: false, reason: "Nieznany tryb dyżuru." };
    if (!layerUnlocked(state, "duty")) return { ok: false, reason: "Dyżur offline odblokuje się po generatorach, w trakcie etapu 2." };
    state.dutyMode = mode;
    return { ok: true, mode: (own(DUTY_MODES,mode)?DUTY_MODES[mode]:undefined) };
  }

  function hasNode(state, treeId, nodeId) {
    return !!(state.trees && Array.isArray(state.trees[treeId]) && state.trees[treeId].includes(nodeId));
  }
  function masteryLevel(state, kind, id) {
    const xp = state.mastery && state.mastery[kind] ? (state.mastery[kind][id] || 0) : 0;
    if (xp >= 220) return 5;
    if (xp >= 120) return 4;
    if (xp >= 60) return 3;
    if (xp >= 25) return 2;
    if (xp >= 8) return 1;
    return 0;
  }
  function generatorCost(state, id) {
    const def = (own(GENERATORS,id)?GENERATORS[id]:undefined);
    const owned = state.generators[id] || 0;
    return Math.ceil(def.baseCost * Math.pow(def.growth, owned));
  }
  function generatorMilestoneMult(owned) {
    let m = 1;
    for (const threshold of [10, 25, 50, 100]) if (owned >= threshold) m *= 2;
    return m;
  }
  function generatorGlobalMult(state) {
    const stage = Math.max(1, num(state.stage, 1));
    let mult = 1 + (stage - 1) * 0.08;
    if (hasNode(state, "research", "idle_synergy")) mult *= 1.35;
    if (hasNode(state, "research", "overclock")) mult *= 1.45;
    if (hasNode(state, "research", "heat_battery")) mult *= 1 + clamp(state.heat || 0, 0, 100) / 320;
    if (state.doctrine === "engineer") mult *= 1.2 + (hasNode(state, "sparks", "doctrine_mastery") ? Math.min(0.3, ((state.doctrineRuns || {}).engineer || 0) * 0.05) : 0);
    return mult;
  }
  // Debug29 P0 idle dominance: cap idle zwiazany z aktywna wyplata kulki.
  // Dawniej cap 30+stage*20 bez granicy (etap 41 = 850/s, etap 96 = 1950/s)
  // przy kulce etapu 6 ~9,35 monet dawal idle 95,6% lifetime monet (seed 42)
  // i 84,1% mediany aktywnej sesji 80 seedow (simulate-debug29-economy).
  // Teraz: sufit legacy 30+20*min(stage,6) ORAZ 0,11 x oczekiwana wyplata
  // kulki (proxy bez ciepla/topologii, zeby cap nie skakal z heatem).
  // Czesci analogicznie 0,03 x wyplata/min. Zakup przy pelnym capie blokuje
  // buyGenerator (nextDelta 0 w breakdown), wiec martwy tier nie jest pulaapka.
  function activePayoutProxy(state) {
    const stage = Math.max(1, num(state.stage, 1));
    const placed = Math.min(0.2, Object.keys(state.placedModules || {}).length * 0.02);
    return 5.2 * (0.62 + 0.18 * 1.15) * (1.08 + 0.35 * 0.12) *
      (1 + (stage - 1) * 0.16) * (1 + placed);
  }
  function idleCaps(state) {
    const stage = Math.max(1, num(state.stage, 1));
    const cappedStage = Math.min(stage, 6);
    const proxy = activePayoutProxy(state);
    return {
      activePayoutProxy: proxy,
      legacyCapCoinsPerSec: 30 + cappedStage * 20,
      capCoinsPerSec: Math.min(30 + cappedStage * 20, Math.max(0.35, proxy * 0.11)),
      legacyCapPartsPerMin: 3 + cappedStage * 0.5,
      capPartsPerMin: Math.min(3 + cappedStage * 0.5, Math.max(0.1, proxy * 0.03))
    };
  }
  // Surowe (przed capem) sumy i capy dla danego zestawu generatorów.
  function generatorTotals(state, generators) {
    const stage = Math.max(1, num(state.stage, 1));
    const globalMult = generatorGlobalMult(state);
    let rawCoins = 0, rawParts = 0;
    for (const def of Object.values(GENERATORS)) {
      const owned = clamp(int(generators && generators[def.id], 0), 0, 9999);
      if (!owned) continue;
      const mult = generatorMilestoneMult(owned) * globalMult;
      rawCoins += owned * def.coinsPerSec * mult;
      rawParts += owned * def.partsPerMin * mult;
    }
    const caps = idleCaps(state);
    const capCoinsPerSec = caps.capCoinsPerSec;
    const capPartsPerMin = caps.capPartsPerMin;
    return {
      globalMult, rawCoinsPerSec: rawCoins, rawPartsPerMin: rawParts,
      capCoinsPerSec, capPartsPerMin,
      legacyCapCoinsPerSec: caps.legacyCapCoinsPerSec,
      legacyCapPartsPerMin: caps.legacyCapPartsPerMin,
      activePayoutProxy: caps.activePayoutProxy,
      capFactorCoins: rawCoins > 0 ? Math.min(1, capCoinsPerSec / rawCoins) : 1,
      capFactorParts: rawParts > 0 ? Math.min(1, capPartsPerMin / rawParts) : 1,
      coinsPerSec: Math.min(rawCoins, capCoinsPerSec),
      partsPerMin: Math.min(rawParts, capPartsPerMin)
    };
  }
  // Debug28: rozbicie idle na generatory. Ta sama kalkulacja zasila
  // idleRates, więc suma current* z wierszy == idleRates także przy capie
  // (cap rozdzielony proporcjonalnie przez capFactorCoins/Parts).
  // base* = owned * stawka jednostkowa (przed mnożnikami),
  // multiplier = milestone * globalny (przed capem),
  // current = base * multiplier * capFactor danego zasobu.
  // nextDelta = zmiana SUMY po dokupieniu 1 sztuki (milestone i cap
  // wliczone; przy pełnym capie 0, mimo wzrostu udziału wiersza).
  // Offline = current * offlineEfficiency (bez decay/mode: te dokłada
  // applyOffline zależnie od wieku offline i trybu dyżuru).
  function generatorBreakdown(state) {
    const generators = isObj(state.generators) ? state.generators : {};
    const totals = generatorTotals(state, generators);
    const eff = offlineEfficiency(state);
    const rows = Object.values(GENERATORS).map((def) => {
      const owned = clamp(int(generators[def.id], 0), 0, 9999);
      const milestoneMultiplier = generatorMilestoneMult(owned);
      const multiplier = milestoneMultiplier * totals.globalMult;
      const baseCoinsPerSec = owned * def.coinsPerSec;
      const basePartsPerMin = owned * def.partsPerMin;
      const currentCoinsPerSec = baseCoinsPerSec * multiplier * totals.capFactorCoins;
      const currentPartsPerMin = basePartsPerMin * multiplier * totals.capFactorParts;
      const next = generatorTotals(state, { ...generators, [def.id]: owned + 1 });
      const shareCoins = totals.coinsPerSec > 0 ? currentCoinsPerSec / totals.coinsPerSec : 0;
      const shareParts = totals.partsPerMin > 0 ? currentPartsPerMin / totals.partsPerMin : 0;
      return {
        id: def.id, owned,
        baseCoinsPerSec, basePartsPerMin,
        unitCoinsPerSec: def.coinsPerSec, unitPartsPerMin: def.partsPerMin,
        milestoneMultiplier, globalMultiplier: totals.globalMult, multiplier,
        capFactorCoins: totals.capFactorCoins, capFactorParts: totals.capFactorParts,
        currentCoinsPerSec, currentPartsPerMin,
        offlineCoinsPerSec: currentCoinsPerSec * eff,
        offlinePartsPerMin: currentPartsPerMin * eff,
        share: totals.coinsPerSec > 0 ? shareCoins : shareParts,
        shareCoins, shareParts,
        nextDeltaCoinsPerSec: Math.max(0, next.coinsPerSec - totals.coinsPerSec),
        nextDeltaPartsPerMin: Math.max(0, next.partsPerMin - totals.partsPerMin),
        cost: generatorCost(state, def.id)
      };
    });
    return {
      coinsPerSec: totals.coinsPerSec, partsPerMin: totals.partsPerMin,
      offlineCoinsPerSec: totals.coinsPerSec * eff,
      offlinePartsPerMin: totals.partsPerMin * eff,
      offlineEfficiency: eff,
      globalMultiplier: totals.globalMult,
      rawCoinsPerSec: totals.rawCoinsPerSec, rawPartsPerMin: totals.rawPartsPerMin,
      capCoinsPerSec: totals.capCoinsPerSec, capPartsPerMin: totals.capPartsPerMin,
      legacyCapCoinsPerSec: totals.legacyCapCoinsPerSec,
      legacyCapPartsPerMin: totals.legacyCapPartsPerMin,
      activePayoutProxy: totals.activePayoutProxy,
      capFactorCoins: totals.capFactorCoins, capFactorParts: totals.capFactorParts,
      rows
    };
  }
  function idleRates(state) {
    const totals = generatorTotals(state, isObj(state.generators) ? state.generators : {});
    return { coinsPerSec: totals.coinsPerSec, partsPerMin: totals.partsPerMin };
  }
  // Zgodność API z branchem debug28-p0-muse, ale cap-aware: liczby pochodzą
  // z generatorBreakdown, więc suma per-generator == idleRates także przy
  // capie (wersja branchowa liczyła bez capu i zawyżała dochód).
  function generatorIncome(state, id) {
    const row = generatorBreakdown(state).rows.find((r) => r.id === id);
    if (!row) return { coinsPerSec: 0, partsPerMin: 0, perUnitCoins: 0, perUnitParts: 0, mult: 1 };
    return {
      coinsPerSec: row.currentCoinsPerSec,
      partsPerMin: row.currentPartsPerMin,
      perUnitCoins: row.unitCoinsPerSec * row.multiplier * row.capFactorCoins,
      perUnitParts: row.unitPartsPerMin * row.multiplier * row.capFactorParts,
      mult: row.multiplier
    };
  }
  function buyGenerator(state, id) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół i build są zablokowane." };
    const def = (own(GENERATORS,id)?GENERATORS[id]:undefined);
    if (!def) return { ok: false, reason: "Nieznany generator." };
    if (!layerUnlocked(state, "idle")) return { ok: false, reason: "Generatory odblokują się po pierwszym kontrakcie na etapie 2." };
    if (state.stage < def.unlockStage) return { ok: false, reason: `Generator odblokowuje się na etapie ${def.unlockStage}.` };
    const cost = generatorCost(state, id);
    if (state.coins < cost) return { ok: false, reason: "Brakuje monet." };
    const _before = idleRates(state);
    const _after = idleRates({ ...state, generators: { ...state.generators, [id]: (state.generators[id] || 0) + 1 } });
    if (_after.coinsPerSec <= _before.coinsPerSec && _after.partsPerMin <= _before.partsPerMin)
      return { ok: false, reason: "Limit idle osiagniety (" + _before.coinsPerSec.toFixed(2) + " monet/s, " + _before.partsPerMin.toFixed(2) + " czesci/min): kolejny generator nic nie da. Monety wydaj na aktywna gre." };
    state.coins -= cost;
    state.generators[id] = (state.generators[id] || 0) + 1;
    return { ok: true, cost, owned: state.generators[id] };
  }
  function buyTreeNode(state, treeId, nodeId) {
    if (state.activeContract && state.activeContract.boss) return { ok: false, reason: "Podczas bossa stół i build są zablokowane." };
    const tree = (own(TREES,treeId)?TREES[treeId]:undefined);
    if (!tree) return { ok: false, reason: "Nieznane drzewo." };
    const node = tree.nodes.find((n) => n.id === nodeId);
    if (!node) return { ok: false, reason: "Nieznany węzeł." };
    const layerForTree = { research: "research", sparks: "sparksTree", cores: "coresTree", challenges: "challenges" }[treeId];
    if (layerForTree && !layerUnlocked(state, layerForTree) && !(state.trees && (state.trees[treeId] || []).length))
      return { ok: false, reason: "To drzewo nie jest jeszcze odblokowane." };
    if (!state.trees) state.trees = { research: [], sparks: [], cores: [], challenges: [] };
    if (!Array.isArray(state.trees[treeId])) state.trees[treeId] = [];
    if (hasNode(state, treeId, nodeId)) return { ok: false, reason: "Ten węzeł jest już kupiony." };
    for (const req of node.req) {
      if (!hasNode(state, treeId, req)) {
        const reqNode = tree.nodes.find((n) => n.id === req);
        return { ok: false, reason: "Najpierw kup: " + (reqNode ? reqNode.name : req) + "." };
      }
    }
    const currency = tree.currency;
    if ((state[currency] || 0) < node.cost) return { ok: false, reason: `Brakuje waluty: ${tree.currencyLabel}.` };
    state[currency] -= node.cost;
    state.trees[treeId].push(nodeId);
    if (nodeId === "auto_dropper" || nodeId === "auto_core") state.automation.unlocked = true;
    return { ok: true, node };
  }


  // ---------- Stopniowe odblokowywanie warstw ----------
  // Jedno źródło prawdy dla UI, celu bieżącego i komunikatów o odblokowaniu.
  const LAYER_IDS = ["contracts","table","materials","mutations","fields","chain","boss","idle","duty",
    "challenges","build","research","prestige","doctrines","sparksTree","galaxies","recursion","topology","scale","liveTable","evolution","contractClauses","factions","factory","dreams","policyCompiler","constitution","time","collapse","atlas","market","weather","orbits","echoes","universes","bossRegulator","coresTree",
    "automation","mastery"];
  function layerUnlocks(state) {
    const done = (state.contractsDone || 0) + (state.contractsFailed || 0);
    const wins = state.contractsDone || 0;
    const highest = Math.max(state.stage || 1, state.highestStage || 1);
    const masteryXp = [...Object.values((state.mastery || {}).modules || {}),
      ...Object.values((state.mastery || {}).materials || {})].reduce((a, b) => a + b, 0);
    const defs = [
      ["contracts", "Kontrakty", true, "Dostępne od startu."],
      ["table", "Budowa stołu", done >= 1 || highest >= 2, "Odblokuje się, gdy ukończysz pierwszy kontrakt."],
      ["materials", "Kulki specjalne", done >= 1 || highest >= 2, "Odblokuje się, gdy ukończysz pierwszy kontrakt. Miedziana dodatkowo wymaga etapu 2."],
      ["mutations", "Mutacje", done >= 2 || (state.mutationOffers || []).length > 0 || !!state.activeMutation || (state.permanentMutations || []).length > 0, "Odblokuje się po drugim kontrakcie, przed bossem: wybierzesz 1 z 3 kart."],
      ["fields", "Pola lokalne", fieldsUnlocked(state), "Odblokuje się po drugim kontrakcie: wybierzesz prawo fizyki i strefę stołu."],
      ["chain", "Łańcuch Rezonansu", fieldsUnlocked(state), "Odblokuje się z polami: ręczne serie budują łańcuch na interwencje."],
      ["boss", "Boss etapu", (state.signals || 0) >= 3 || (state.bossesDone || 0) >= 1, "Odblokuje się, gdy zdobędziesz 3 sygnały z wygranych kontraktów."],
      ["idle", "Generatory idle", (state.prestiges || 0) >= 1 || (highest >= 2 && wins >= 4), "Odblokuje się po bossie etapu 1 i pierwszym kontrakcie na etapie 2."],
      ["duty", "Dyżur offline", (state.prestiges || 0) >= 1 || (highest >= 2 && wins >= 5), "Odblokuje się po generatorach i kolejnym kontrakcie na etapie 2."],
      ["challenges", "Drzewo wyzwań", (state.prestiges || 0) >= 1 || ((state.bossesDone || 0) >= 1 && wins >= 5) || (state.challengeTokens || 0) > 1 || ((state.trees || {}).challenges || []).length > 0, "Odblokuje się po bossie i kilku kontraktach na etapie 2, gdy żeton wyzwań będzie miał sens."],
      ["build", "Build", (state.prestiges || 0) >= 1 || (highest >= 2 && wins >= 6), "Odblokuje się później na etapie 2, po kilku kontraktach i poznaniu stołu."],
      ["research", "Badania", (state.prestiges || 0) >= 1 || highest >= 3 || (highest >= 2 && wins >= 8), "Odblokuje się pod koniec etapu 2 albo na etapie 3, po buildzie."],
      ["prestige", "Prestiż", highest >= 3 || (state.prestiges || 0) >= 1 || prestigeGain(state) > 0, "Podgląd odblokuje się na etapie 3. Sam prestiż wymaga etapu 5 albo 20000 monet zdobytych w biegu."],
      ["doctrines", "Doktryny", prestigeGain(state) > 0 || (state.prestiges || 0) >= 1, "Odblokuje się, gdy prestiż będzie dostępny: etap 5 albo 20000 monet w biegu."],
      ["sparksTree", "Drzewo Iskier", (state.prestiges || 0) >= 1 || (state.sparks || 0) > 0 || ((state.trees || {}).sparks || []).length > 0, "Odblokuje się po pierwszym prestiżu, gdy zdobędziesz Iskry."],
      ["galaxies", "Galaktyki", (state.prestiges || 0) >= 1, "Odblokuje się po pierwszym prestiżu. Galaktykę wybierasz na początku biegu."],
      ["recursion", "Rekurencja lite", recursionUnlocked(state), "Odblokuje się po pierwszym prestiżu albo przy 50 Iskrach. Jeden slot otworzy się do mini-stołu: wypłać albo nurkuj głębiej."],
      ["topology", "Topologia stołu", topologyUnlocked(state), "Odblokuje się po 3 wejściach w głęboki slot albo przy 100 Iskrach. Moduły staną się węzłami sieci, a krawędzie i membrana poprowadzą przepływ kulek."],
      ["scale", "Skala prestiżu i polityki", scaleUnlocked(state), "Odblokuje się po 2 prestiżach, przy 150 Iskrach albo po 3 kontraktach tras. Paczki cykli rozwiązują się aktywną serią, a polityka zatrzymuje automat na bramkach."],
      ["liveTable", "Żywy stół lite", livingUnlocked(state), "Odblokuje się po 2 prestiżach, przy 200 Iskrach, po 2 kontraktach tras albo 10 cyklach skali. Stół ma nastrój z jawnych przyczyn, prośbę i Więź; sen przestawia moduł tylko po zapowiedzi i zgodzie."],
      ["evolution", "Ewolucja lite", evolutionUnlocked(state), "Odblokuje się po 3 prestiżach, przy 300 Iskrach, po 3 prośbach żywego stołu albo 25 cyklach skali. Cechy kulek dziedziczą się jawnie: rodzic, przyczyna i szansa przed wyborem."],
      ["factions", "Frakcje i reaktory", factionsUnlocked(state), "Odblokuje się przy 6 Precedensach, po 6 spełnionych klauzulach, po 5 prestiżach, przy 600 Iskrach albo 100 cyklach skali. Kontrakty staną się terytorium frakcji, a reaktory statystyczne rozwiąże aktywna seria."],
      ["contractClauses", "Klauzule kontraktów", contractClausesUnlocked(state), "Odblokuje się po 3 generacjach ewolucji, 12 kontraktach, przy 400 Iskrach albo po 4 prestiżach. Kontrakt stanie się umową o regułach: maks. 3 klauzule, jawna nagroda/kara i odmowa jako strategia."],
      ["factory", "Fabryka stołów lite", factoryUnlocked(state), "Odblokuje się po 100 cyklach reaktora, 2 paczkach reaktora, po 6 prestiżach, przy 900 Iskrach albo 36 kontraktach. Twój blueprint ląduje na taśmie: profil linii, test widmowy aktywną serią, wysyłka/złom/przeróbka z przyczyną wady."],
      ["dreams", "Sny i hipotezy", dreamsUnlocked(state), "Odblokuje się po pierwszej partii fabryki, przy 2 Marki, po 7 prestiżach, przy 1200 Iskrach albo 42 kontraktach. Offline daje raport i hipotezy; trwały wgląd potwierdza aktywna seria, odmowa bez kary."],
      ["policyCompiler", "Kompilator polityk", policyCompilerUnlocked(state), "Odblokuje się po pierwszym potwierdzonym śnie, 3 wysyłkach fabryki, po 8 prestiżach albo przy 1500 Iskrach. Piszesz reguły z warunkiem, akcją, kosztem i prognozą; ładunki działają tylko na ręcznych kulkach."],
      ["constitution", "Konstytucja", constitutionUnlocked(state), "Odblokuje się po potwierdzonym śnie, regule Kompilatora, po 9 prestiżach albo przy 2000 Iskrach. Artykuł to zobowiązanie na serię z warunkiem, naruszeniem i prognozą; odmowa bez kary."],
      ["time", "Czas lite", timeUnlocked(state), "Odblokuje się z konstytucją. Spowolnienie, przyspieszenie albo cofnięcie zmieniają ryzyko serii, nie tylko animację; offline nie farmi czasu."],
      ["collapse", "Kolaps", collapseUnlocked(state), "Odblokuje się po spełnionym artykule, przy 3 Legitymacji, po 10 prestiżach albo przy 2600 Iskrach. Świadoma zmiana praw świata na serię; prognoza pokazuje, co zostaje i co znika, odmowa bez kary."],
      ["atlas", "Atlas", atlasUnlocked(state), "Odblokuje się z kolapsem. Odkrycia i blueprinty wracają jako wybory na serię, nie automatyczna premia."],
      ["market", "Rynek", marketUnlocked(state), "Odblokuje się po kolapsie, wpisie atlasu, po 11 prestiżach albo przy 3200 Iskrach. Ceny epoki i następnej zobaczysz przed serią; offline daje raport, nie transakcje."],
      ["weather", "Pogoda", weatherUnlocked(state), "Odblokuje się z rynkiem. Prognoza epoki i następnej przed serią; postawa zmienia ryzyko i fizykę serii, odmowa bez kary."],
      ["orbits", "Orbity", orbitsUnlocked(state), "Odblokują się po transakcji rynku, 2 decyzjach pogody, po 12 prestiżach albo przy 4000 Iskrach. Orbita zmienia ryzyko serii na 35 ręcznych kulek."],
      ["echoes", "Echa", echoesUnlocked(state), "Odblokują się z orbitami. Echo nagradza powtarzalność, różnorodność, łańcuch albo chłód serii; odmowa bez kary."],
      ["universes", "Wszechświaty", universesUnlocked(state), "Odblokują się z orbitami. Prawa wszechświata zmieniają fizykę i ryzyko, nie tylko liczby; obecny wszechświat jest strategią."],
      ["bossRegulator", "Boss Regulatora", bossRegulatorUnlocked(state), "Odblokuje się po zmianie wszechświata, ukończonej orbicie, po 13 prestiżach albo przy 5000 Iskrach. Reguła, cel, koszt i nagroda jawne przed serią; odmowa bez kary."],
      ["coresTree", "Drzewo Rdzeni", (state.cores || 0) > 0 || (state.galaxiesDone || []).length > 0 || ((state.trees || {}).cores || []).length > 0, "Odblokuje się, gdy pokonasz bossa etapu 5 w galaktyce i zdobędziesz Rdzeń."],
      ["automation", "Automatyzacja", !!(state.automation && state.automation.unlocked), "Odblokuje się przez badanie Auto-zrzut albo węzeł Rdzeń automatyzacji."],
      ["mastery", "Mistrzostwo", masteryXp > 0, "Odblokuje się, gdy kulka trafi moduł albo rozliczysz kulkę specjalną."]
    ];
    return defs.map(([id, name, unlocked, condition]) => ({ id, name, unlocked: !!unlocked, condition }));
  }
  function layerUnlocked(state, id) {
    const layer = layerUnlocks(state).find((l) => l.id === id);
    return !!(layer && layer.unlocked);
  }
  function nextLockedLayer(state) {
    return layerUnlocks(state).find((l) => !l.unlocked && l.id !== "automation") || null;
  }
  function currentGoal(state) {
    const next = nextLockedLayer(state);
    const nextText = next ? `Następne odblokowanie: ${next.name}. ${next.condition}` : "Wszystkie główne warstwy są odblokowane.";
    const done = (state.contractsDone || 0) + (state.contractsFailed || 0);
    const goal = (kicker, title, desc, current, target, unit, tab, actionLabel) => ({
      kicker, title, desc, next: nextText,
      progress: { current, target, unit, percent: target > 0 ? clamp(Math.round(current / target * 100), 0, 100) : 100 },
      action: { tab, label: actionLabel }
    });
    const drops=state.drops||0;
    if(!state.activeContract && drops===0 && done===0 && !(state.prestiges>0)) return goal("Start · cel 1","Upuść pierwszą kulkę","Przeciągnij po planszy, przytrzymaj przycisk i puść. Kontrakt jest opcjonalny na później; najpierw poznaj tor kulki.",0,1,"kulka","contracts","Zobacz cele");
    if(!state.activeContract && drops<5 && done===0 && !(state.prestiges>0)) return goal("Start · drobny cel","Upuść 5 kulek","Zbieraj monety bez presji kontraktu. Celuj raz w środek, raz bliżej krawędzi i zobacz różnicę wypłat.",drops,5,"kulek","contracts","Zobacz cele");
    const recursion = ensureLayers(state).recursion;
    if (recursion.pending) {
      const p = recursion.pending;
      return goal("Rekurencja lite", p.phase === "choice1" ? "Wypłać czy nurkuj?" : p.phase === "choice2" ? "Wypłać czy poziom 2?" : "Celuj w mini-stole",
        p.phase === "choice1"
          ? `Głęboki slot wstrzymał ${p.heldCoins} monet. Wypłata daje +1 Głębia i slot zostaje otwarty. Nurkowanie otwiera mini-stół, ale potem slot jest zapieczętowany na 2 ręczne kulki.`
          : p.phase === "choice2"
            ? `Po mini-stole wstrzymano ${p.heldCoins} monet. Wypłać teraz albo ryzykuj statystyczny poziom 2.`
            : "Wybierz lewą, środek albo prawą stronę mini-stołu i upuść kulkę w głąb.",
        p.heldCoins, p.heldCoins, "monet", "table", "Otwórz decyzję głębi");
    }
    if (state.activeContract) {
      const c = state.activeContract;
      const firstGuide = done === 0 && !c.boss
        ? " Krok 2/3: przeciągnij po planszy, żeby celować. krok 3/3: przytrzymaj przycisk zrzutu i puść, żeby ustawić moc."
        : "";
      return goal(c.boss ? "Cel: boss" : done === 0 ? "Pierwszy kontrakt · krok 2/3" : "Cel bieżący", c.title,
        `${c.desc} Stawka ${c.stake} monet jest już zapłacona; porażka ją zabiera.${firstGuide}`,
        Math.floor(c.progress || 0), c.target || 1, c.type === "earn" || c.type === "heat" || c.type === "material" ? "monet" : "punktów",
        "contracts", "Zobacz aktywny kontrakt");
    }
    if ((state.prestiges || 0) >= 1 && state.galaxy === "none" && (state.runDrops || 0) === 0 && (state.signals || 0) === 0) {
      return goal("Początek biegu", "Wybierz galaktykę albo graj bez niej",
        "Galaktyka zmienia fizykę całego biegu. Boss etapu 5 w galaktyce daje Rdzeń; po pierwszym zrzucie wyboru nie zmienisz.",
        0, 1, "wybór", "prestige", "Otwórz Prestiż i galaktyki");
    }
    if ((state.mutationOffers || []).length) {
      return goal(done <= 2 && (state.bossesDone || 0) === 0 ? "Pierwsza mutacja" : "Cel bieżący",
        "Wybierz mutację 1 z 3",
        "Mutacja zmieni fizykę od razu, bez dodatkowego potwierdzenia. Na stałe odblokuje się dopiero po wygraniu kontraktu z aktywną mutacją.",
        0, 1, "wybór", "contracts", "Wybierz mutację");
    }
    if ((state.signals || 0) >= 3) {
      return goal(`Cel etapu ${state.stage}`, "Pokonaj bossa",
        "Boss jest w kontraktach. Na czas bossa stół i build są zablokowane, a porażka zabiera stawkę. Boss wymaga potwierdzenia, bo blokuje stół.",
        state.signals || 0, 3, "sygnałów", "contracts", "Otwórz boss-kontrakt");
    }
    if (fieldsUnlocked(state) && ensureLayers(state).fields.enabled && !ensureLayers(state).fields.law) {
      return goal("Pola lokalne", "Wybierz prawo i strefę pola",
        "Pierwsze pole jest darmowe: lepki ładunek kontroluje tor, zwierciadło odwraca prędkość poziomą, studnia przyciąga do środka strefy. Potem ręczne przekroczenia granicy budują Łańcuch Rezonansu.",
        0, 1, "wybór", "contracts", "Wybierz pole");
    }
    if (recursionUnlocked(state) && recursion.enabled && !recursion.slotChosen) {
      return goal("Rekurencja lite", "Wybierz głęboki slot",
        "Jeden slot przestanie być tylko wypłatą. Ręczna kulka w tym slocie wstrzyma monety: wypłacisz bezpiecznie z +1 Głębią albo zanurkujesz do mini-stołu. Pierwszy wybór slotu jest darmowy.",
        0, 1, "wybór", "table", "Wybierz głęboki slot");
    }
    const topology = ensureLayers(state).topology;
    if (topologyUnlocked(state) && topology.enabled && !topology.edges.length) {
      return goal("Topologia stołu", "Ułóż pierwszą trasę przepływu",
        "Wybierz blueprint Lejek środka, Trasy krawędzi albo Zygzak. Krawędzie między modułami dają impuls wzdłuż trasy, membrana działa jednokierunkowo, a powtarzanie tej samej trasy ją przeciąża.",
        0, 1, "blueprint", "table", "Otwórz topologię");
    }
    if (topology.route) {
      const def=(own(TOPOLOGY_ROUTES,topology.route.id)?TOPOLOGY_ROUTES[topology.route.id]:undefined);
      return goal("Kontrakt trasy", def.name,
        `${def.desc} Postęp ${topology.route.progress}/${def.target}, zostało ${topology.route.ballsLeft} ręcznych kulek. Nagroda: Spoiwo i części.`,
        topology.route.progress, def.target, "tras", "table", "Zobacz trasę");
    }
    const clauses=ensureLayers(state).contractClauses;
    if(contractClausesUnlocked(state)&&clauses.enabled&&clauses.decisions===0&&!state.activeContract){
      return goal("Klauzule kontraktów","Negocjuj pierwszą umowę albo odmów",
        "W zakładce Kontrakty zobaczysz oferty klauzul z warunkiem, nagrodą, karą, czasem i prognozą. Maks. 3 aktywne różnych typów; odmowa bez kary jest realną strategią.",
        0,1,"decyzja","contracts","Zobacz klauzule");
    }
    const factory=ensureLayers(state).factory;
    if(factoryUnlocked(state)&&factory.enabled&&factory.batch&&factory.batch.phase==="decision"){
      return goal("Fabryka stołów",factory.batch.defect?"Partia ma wadę: wysyłka, złom czy przeróbka?":"Partia czysta: wysłać po Markę?",
        factory.lastOutcome,Math.round(factory.batch.quality||0),100,"jakości","contracts","Zobacz partię fabryki");
    }
    if(factoryUnlocked(state)&&factory.enabled&&factory.decisions===0&&!state.activeContract){
      return goal("Fabryka stołów lite","Ustaw linię albo odmów fabryki",
        "W Kontraktach zobaczysz profile linii i prognozę partii z twojego blueprintu. Test widmowy rozwiązuje aktywna seria; odmowa i ręczna gra są realną strategią.",
        0,1,"decyzja","contracts","Zobacz fabrykę");
    }
    const dreams=ensureLayers(state).dreams;
    if(dreamsUnlocked(state)&&dreams.enabled&&dreams.test&&dreams.test.phase==="decision"){
      return goal("Sny",dreams.test.hits>=dreams.test.target?"Sen potwierdzony: odbierz wgląd":"Sen słaby: reinterpretuj albo porzuć",
        dreams.lastOutcome,dreams.test.hits,dreams.test.target,"trafień","contracts","Zobacz sen");
    }
    if(dreamsUnlocked(state)&&dreams.enabled&&dreams.proposals.length&&!state.activeContract){
      return goal("Sny i hipotezy","Wybierz hipotezę snu albo odmów",
        dreams.lastOutcome,0,1,"decyzja","contracts","Zobacz propozycje snu");
    }
    const compiler=ensureLayers(state).policyCompiler;
    if(policyCompilerUnlocked(state)&&compiler.enabled&&compiler.decisions===0&&!state.activeContract){
      return goal("Kompilator polityk","Napisz pierwszą regułę albo graj ręcznie",
        "W Kontraktach zobaczysz reguły z warunkiem, akcją, kosztem i prognozą. Ładunki działają tylko na ręcznych kulkach; brak reguły jest strategią.",
        0,1,"decyzja","contracts","Zobacz Kompilator");
    }
    const constitution=ensureLayers(state).constitution;
    if(constitutionUnlocked(state)&&constitution.enabled&&constitution.decisions===0&&!state.activeContract){
      return goal("Konstytucja","Uchwal pierwszy artykuł albo graj bez zasad",
        "W Kontraktach zobaczysz artykuły z warunkiem, naruszeniem, kosztem i prognozą na serię 35 ręcznych kulek. Czas lite zmienia ryzyko serii; odmowa bez kary.",
        0,1,"decyzja","contracts","Zobacz konstytucję i czas");
    }
    const collapse=ensureLayers(state).collapse;
    if(collapseUnlocked(state)&&collapse.enabled&&collapse.decisions===0&&!state.activeContract){
      return goal("Kolaps i atlas","Zmień prawa świata albo zostań przy obecnym",
        "W Kontraktach zobaczysz prawa kolapsu z prognozą: co zostaje, co znika i jaki wpis atlasu odkryjesz. Brak kolapsu jest strategią.",
        0,1,"decyzja","contracts","Zobacz kolaps i atlas");
    }
    const market=ensureLayers(state).market;
    if(marketUnlocked(state)&&market.enabled&&market.decisions===0&&!state.activeContract){
      const pv=previewMarket(state),wv=previewWeather(state);
      return goal("Rynek i pogoda","Sprzedaj, trzymaj, zabezpiecz albo zmień postawę",
        (pv.ok?pv.detail+" ":"")+(wv.ok?wv.detail:""),
        0,1,"decyzja","contracts","Zobacz rynek i pogodę");
    }
    const orbits=ensureLayers(state).orbits;
    if(orbitsUnlocked(state)&&orbits.enabled&&orbits.decisions===0&&!state.activeContract){
      return goal("Orbity, echa i wszechświaty","Wybierz prawa serii albo zostań w domowym świecie",
        "W Kontraktach zobaczysz orbity, echa i wszechświaty z prawem, kosztem i prognozą na 35 ręcznych kulek. Odmowa i domowy wszechświat są strategią.",
        0,1,"decyzja","contracts","Zobacz orbity i wszechświaty");
    }
    const bossRegulator=ensureLayers(state).bossRegulator;
    if(bossRegulatorUnlocked(state)&&bossRegulator.enabled&&bossRegulator.active){
      const a=bossRegulator.active,def=(own(REGULATOR_RULES,a.id)?REGULATOR_RULES[a.id]:undefined);
      return goal("Boss Regulatora",def.name,
        `${def.condition}. Postęp ${a.progress}/35 ręcznych kulek, trafienia ${a.hits}/${a.target}. Interwencje w Kontraktach: wentylacja, kotwica, skupienie.`,
        a.hits,a.target,"trafień","contracts","Zobacz Regulatora");
    }
    if(bossRegulatorUnlocked(state)&&bossRegulator.enabled&&bossRegulator.decisions===0&&!state.activeContract){
      return goal("Boss Regulatora","Przyjmij regułę Regulatora albo odmów",
        "W Kontraktach zobaczysz reguły z celem, kosztem, nagrodą i prognozą. Odmowa bez kary, powrót później.",
        0,1,"decyzja","contracts","Zobacz Regulatora");
    }
    const evolution=ensureLayers(state).evolution;
    if(evolutionUnlocked(state)&&evolution.enabled&&evolution.pendingChoice){
      const p=evolution.pendingChoice,def=(own(EVOLUTION_TRAITS,p.trait)?EVOLUTION_TRAITS[p.trait]:undefined);
      return goal("Ewolucja lite",`Generacja ${p.generation}: ${def.name}?`,
        `${evolution.lastOutcome} Hodowla ${p.chance}%, stabilizacja za 2 biomasę na pewno, ryzyko skoku albo odrzucenie z przerwą. Wybór w zakładce Stół.`,
        p.evidence,3,"dowodów","table","Zobacz rodowód");
    }
    const living=ensureLayers(state).liveTable;
    if(livingUnlocked(state)&&living.enabled&&living.request){
      const def=(own(LIVING_STANCES,living.request.stance)?LIVING_STANCES[living.request.stance]:undefined),m=livingMood(state);
      return goal("Żywy stół",`Nastrój: ${m.mood.name}. ${def.request}`,
        `${living.lastOutcome} Przyczyny: ${m.causes.join("; ")}. ${m.prediction} Postawę zmienisz w zakładce Stół; ignorowanie prośby nie karze.`,
        living.request.progress,living.request.target,"sukcesów","table","Zobacz żywy stół");
    }
    const scale=ensureLayers(state).scale;
    if(scaleUnlocked(state)&&scale.enabled&&scale.queueRemaining>0&&scale.lastGate){
      return goal("Skala prestiżu: bramka",scale.lastGate,
        "Paczka stoi z widoczną przyczyną. Rozwiąż bramkę albo świadomie zmień politykę/próg w panelu Prestiż; offline nie ruszy paczki.",
        scale.queueTotal-scale.queueRemaining,scale.queueTotal,"cykli","prestige","Zobacz politykę paczki");
    }
    if(scaleUnlocked(state)&&scale.enabled&&scale.cyclesDone===0&&scale.queueRemaining===0){
      return goal("Skala prestiżu i polityki","Wybierz politykę i uruchom pierwszą paczkę",
        "Polityka zmienia bramki, rekurencję i automatykę, a paczka 1/10/100 cykli rozwiązuje się ręcznymi kulkami. To tysiące prestiży bez klikania resetów, ale nie bez aktywnej gry.",
        0,1,"paczka","prestige","Otwórz skalę prestiżu");
    }
    if (done === 0 && (state.drops || 0) === 0 && (state.prestiges || 0) === 0) {
      return goal("Pierwszy kontrakt · krok 1/3", "Wybierz kontrakt",
        "Otwórz kontrakty i porównaj stawkę, limit kulek, nagrodę oraz warunek porażki. Zwykły kontrakt przyjmiesz jednym kliknięciem, bez dodatkowego potwierdzenia.",
        0, 1, "kontrakt", "contracts", "Krok 1: wybierz kontrakt");
    }
    if (done === 1 && (state.bossesDone || 0) === 0) {
      return goal("Cel bieżący", "Ukończ drugi kontrakt",
        "Po drugim kontrakcie dostaniesz pierwszą mutację 1 z 3, jeszcze przed bossem. Stół i kulki specjalne są już odblokowane.",
        done, 2, "kontraktów", "contracts", "Otwórz kontrakty");
    }
    if (prestigeGain(state) > 0 && (state.stage || 1) >= 6) {
      return goal("Cel bieżący", `Zrób prestiż: +${prestigeGain(state)} Iskier`,
        "W panelu Prestiż wybierz doktrynę. Potwierdzenie pokaże dokładnie, co resetujesz i co zostaje.",
        prestigeGain(state), prestigeGain(state), "Iskier", "prestige", "Otwórz Prestiż");
    }
    if (state.galaxy !== "none" && (state.stage || 1) < 5) {
      return goal(`Galaktyka: ${((own(GALAXIES,state.galaxy)?GALAXIES[state.galaxy]:undefined) || {}).name || state.galaxy}`, "Dojdź do bossa etapu 5",
        `Etap ${state.stage}/5, sygnały ${state.signals || 0}/3. Wygrana z bossem etapu 5 daje Rdzeń.`,
        state.stage || 1, 5, "etapu", "contracts", "Otwórz kontrakty");
    }
    if ((state.stage || 1) >= 5 && prestigeGain(state) <= 0) {
      return goal("Cel bieżący", "Odblokuj prestiż",
        `Masz etap ${state.stage} i ${state.runCoins || 0}/20000 monet biegu. Prestiż wymaga etapu 5 albo 20000 monet w biegu.`,
        Math.min(state.runCoins || 0, 20000), 20000, "monet biegu", "prestige", "Zobacz warunek prestiżu");
    }
    return goal(`Cel etapu ${state.stage}`, `Zdobądź sygnały ${state.signals || 0}/3`,
      "Wygrywaj kontrakty, żeby odblokować bossa. Każda wygrana daje sygnał, części i monety; porażka zabiera stawkę.",
      state.signals || 0, 3, "sygnałów", "contracts", "Otwórz kontrakty");
  }

  const api = {
    SAVE_VERSION, SAVE_KEY, LEGACY_KEYS, BOARD, PHYSICS, SOCKETS, MATERIALS, MODULES,
    DOCTRINES, GALAXIES, UPGRADE_PAIRS, BOSS_RULES, GENERATORS, TREES, MUTATIONS, DUTY_MODES,
    FIELD_LAWS, FIELD_ZONES, CHAIN_CONDITIONS, CHAIN_INTERVENTIONS,
    RECURSION_INNER_SLOTS, RECURSION_LEVEL2_SLOTS, RECURSION_POLICIES, TOPOLOGY_EDGES, TOPOLOGY_PRESETS, TOPOLOGY_ROUTES,
    SCALE_POLICIES, SCALE_PACKS, SCALE_THRESHOLDS, LIVING_STANCES, LIVING_MOODS, EVOLUTION_TRAITS, EVOLUTION_TRAIT_IDS, CONTRACT_CLAUSES, CONTRACT_CLAUSE_IDS, FACTIONS, FACTION_IDS, REACTOR_SIZES, REACTOR_RISKS, FACTORY_PROFILES, FACTORY_PROFILE_IDS, FACTORY_BATCH_SIZES, DREAM_KINDS, DREAM_KIND_IDS, POLICY_RULES, POLICY_RULE_IDS, CONSTITUTION_RULES, CONSTITUTION_RULE_IDS, TIME_MODES, TIME_MODE_IDS, COLLAPSE_LAWS, COLLAPSE_LAW_IDS, ATLAS_ENTRIES, ATLAS_ENTRY_IDS, WEATHER_KINDS, WEATHER_KIND_IDS, WEATHER_STANCES, WEATHER_STANCE_IDS, ORBITS, ORBIT_IDS, ECHOES, ECHO_IDS, UNIVERSES, UNIVERSE_IDS, REGULATOR_RULES, REGULATOR_RULE_IDS, DECISION_DEFINITION, decisionRate,
    clamp, mulberry32, defaultState, sanitizeState, migrateLegacy, isCompleteSave, parseSave, saveChecksum, exportSave, importSave,
    maxBalls, regenSeconds, maxActiveBalls, coolingRate, heatPayoutMultiplier,
    spreadMultiplier, pegRestitutionMultiplier, pegRestitution, moduleMaxHp, moduleCostParts, materialCraftCost,
    unlockedModuleTypes, placedCount, availableModuleCount,
    generateOffers, refreshOffers, startContract, abandonContract, settleExhaustedContract, finishContract, finalizeContract,
    settleBall, checkAchievements, tick, applyOffline, canDrop, consumeDrop,
    triggerOverheat, ventHeat, craftMaterial, buyModule, placeModule,
    removeModule, repairCost, repairModule, chooseUpgrade, prestigeGain, doPrestige,
    selectGalaxy, unlockAutomation, hasNode, masteryLevel, generatorCost, generatorMilestoneMult, generatorBreakdown, idleRates, idleCaps, activePayoutProxy, coinSourceShares, generatorIncome, buyGenerator, buyTreeNode, offlineCapSeconds, offlineEfficiency, offlineDecayAt, offlineEffectiveSeconds, calibrationEstimate, generateMutationOffers, chooseMutation, rerollMutations, exchangeResearchData, setDutyMode, layerUnlocks, layerUnlocked, nextLockedLayer, currentGoal, createPegs, createBoard, createBall,
    stepBall, payoutForBall, expectedPayout,
    defaultLayers, sanitizeLayers, ensureLayers, emitEvent, bigParts, formatBigNumber,
    fieldsUnlocked, fieldConfig, setLayerEnabled, chooseFieldLaw, spendChain,
    evaluateChain, nextChainCondition,
    recursionUnlocked, recursionConfig, tableBlueprint, createInnerPegs,
    sampleDistribution, recursionLevel2Distribution, chooseDeepSlot,
    setRecursionPolicy, spendDepth, cashOutRecursion, beginRecursionDive,
    createInnerBall, settleInnerBall, resolveRecursionLevel2,
    topologyUnlocked, topologyConfig, setTopologyPreset, toggleTopologyEdge,
    scaleUnlocked, scaleConfig, scaleGate, scaleModel, simulatePrestigePack,
    applyScalePolicy, setScaleThreshold, startPrestigePack, advancePrestigePack,
    livingUnlocked, livingConfig, livingMood, chooseLivingStance, spendBond,
    computeLivingDreamPlan, setLivingDreamAllowed, updateLivingTable, applyLivingSleep,
    liveTableUnlocked, liveTableConfig, previewLiveTableChange, applyLiveTableChange,
    evolutionUnlocked, evolutionConfig, previewEvolution, applyEvolutionChoice, updateEvolution, applyEvolutionHypothesis, evolutionStabilizeCost,
    contractClausesUnlocked, contractClausesConfig, previewContractClause, applyContractClause, updateContractClauses, settleContractClauses,
    factionsUnlocked, factionsConfig, previewFaction, applyFaction, previewStatisticalReactor, applyStatisticalReactor, advanceStatisticalReactor, updateFactions,
    factoryUnlocked, factoryConfig, previewFactory, applyFactoryChoice, advanceFactory, applyFactoryHypothesis, factoryBlueprintId,
    dreamsUnlocked, dreamsConfig, previewDream, applyDreamChoice, advanceDreams, applyDreamHypothesis,
    policyCompilerUnlocked, policyCompilerConfig, previewPolicyRule, applyPolicyRule, advancePolicyCompiler, policyMaxRules,
    constitutionUnlocked, constitutionConfig, previewConstitutionRule, applyConstitutionRule,
    timeUnlocked, timeConfig, previewTimeChange, applyTimeChange, advanceConstitutionTime,
    collapseUnlocked, collapseConfig, previewCollapse, applyCollapse,
    atlasUnlocked, atlasConfig, previewAtlasEntry, applyAtlasEntry, advanceCollapseAtlas,
    marketUnlocked, marketConfig, previewMarket, applyMarketChoice,
    weatherUnlocked, weatherConfig, previewWeather, applyWeatherChoice, advanceMarketWeather,
    orbitsUnlocked, orbitsConfig, previewOrbit, applyOrbit,
    echoesUnlocked, echoesConfig, previewEcho, applyEcho,
    universesUnlocked, universesConfig, previewUniverse, applyUniverse, advanceOrbitsEchoesUniverses,
    bossRegulatorUnlocked, bossRegulatorConfig, previewBossRegulator, applyBossRegulator, advanceBossRegulator,
    setTopologyMembrane, saveTopologyBlueprint, applyTopologyBlueprint,
    startTopologyRoute, abandonTopologyRoute, spendBinder, stickyChargeDelta
  };
  global.PlinkoCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
