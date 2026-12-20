# StueForm 1.3

En statisk, privat hjemmetræningsapp til kettlebells og kropsvægt. Den kan udgives direkte med GitHub Pages og installeres på hjemmeskærmen.

**[Start her: upload og brug](START-HER.md)** · **[Ændringer](CHANGELOG.md)** · **[Test og begrænsninger](TEST-RAPPORT.md)**

## Funktioner

- Programmer på 10, 15 og 20 minutter, inklusive opvarmning, pauser og sideskift.
- 14 øvelser med danske instruktioner og illustrationer.
- Vægt pr. øvelse og egne programmer med gentagelser.
- Ekstra minutter og øvelser på samme træningspas, også efter at det er gemt.
- Lokal historik, frivillige taljemål og JSON-backup.
- Import og migrering fra den tidligere StueForm-version.
- Offlinecache med alle illustrationer.

Appen har ingen konto, analyseværktøjer eller server til træningsdata. Et offentligt repository indeholder appkoden og illustrationerne; brugerens træningsdata gemmes i vedkommendes browser.

## Udvikling

Der er intet byggetrin. `index.html` kan serveres med en almindelig statisk webserver. `npm` bruges kun til tests:

```bash
npm install --ignore-scripts
npm test
```

Node.js 20 eller nyere kræves til den samlede testsuite. Se [tests/TESTS.md](tests/TESTS.md) for flere detaljer og den valgfrie Playwright-kontrol.

