# Diagnoza polityk P4 (baza aad71b7)

## Obserwacja

Polityki w personach: sprinter 66/120 wygranych seedów (55%),
kartograf 41, strażnik 13, archiwista 0/120. Średnie wszystkie
w 130% optimum. Archiwista nie jest więc słaby średnio, tylko nigdy
nie wygrywa w badanym horyzoncie 105 kulek.

## Dlaczego score premiuje sprintera

Stary score dominacji:
`sparksFromPacks + cyclesDone*2 + coinsPerBall*10 - gateStops*8`.

- Sprinter: próg 8, progressNeed 6, batch 2, sparkFactor 0.56,
  bramki tylko boss. W 105 kulkach kończy najwięcej cykli i paczek,
  więc zbiera punkty za cykle i Iskry szybko.
- Archiwista: próg 28, progressNeed 9, batch 1, sparkFactor 1.45,
  variance 0.30, cycleEvery 5, bramki boss/mutation/galaxy,
  reserve 3. Płaci później i rzadziej, a bramki są karane -8 każda,
  mimo że bramka jest decyzją gracza, nie czystą stratą.
- Score nie wycenia mediany, rozrzutu, rezerwy automatyki ani
  bezpieczeństwa. To dokładnie osie, na których archiwista mógłby
  mieć tożsamość.

## Metoda

`scripts/simulate-policy-diagnosis.mjs` porównuje polityki w tych
samych warunkach kontrolowanych w horyzontach 35/120/500/2000 kulek,
przeliczonych na cykle przez progressNeed. Raport Pareto: Iskry,
mediana, Iskry/100 kulek, bramki/100, rozrzut p90-p10 i stary score.

Jedna definicja decyzji: świadomy wybór zmieniający konfigurację,
ryzyko albo następną kulkę. Rzut, losowy aim, automatyka i fizyka
się nie liczą. Raport decyzji na 100 kulek, rekurencja osobno.

## Kryteria werdyktu

- Archiwista ma tożsamość, jeśli wygrywa co najmniej jedną oś Pareto
  (mediana, bramki/100, rozrzut, Iskry/100 w długim horyzoncie)
  przy 500 albo 2000 kulkach.
- Archiwista jest martwy, jeśli nie wygrywa żadnej osi nawet przy
  2000 kulek. Wtedy nie buffować sparkFactor w ciemno, tylko dać mu
  decyzję: np. archiwum cykli zamieniane ręcznie na bramkę pominiętą
  albo rezerwę automatyki widoczną w score.
- Sprinter dominuje, jeśli wygrywa Iskry/100 i stary score w każdym
  horyzoncie. Jeśli wygrywa tylko krótki horyzont, to tożsamość
  szybkości, nie dominacja.
- Bramki raportować jako decyzje i koszt osobno. Kara -8 w score
  ukrywa, czy bramka była ciekawym wyborem, czy zmęczeniem.
  Przy 418 przejściach bramek w pełnej progresji to rozróżnienie
  jest kluczowe przed final product.
