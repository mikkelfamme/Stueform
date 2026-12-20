# Test af StueForm 1.3

**Dato:** 21. december 2026  
**Leverance:** Den komplette statiske app til manuel upload til GitHub.  
**Resultat:** 41 automatiske kontroller bestået: 21 kernetests, 15 funktionelle UI-tests og 5 kontroller af offlinekoden i et simuleret miljø.

## Gennemført

| Område | Kontrol | Resultat |
|---|---|---|
| Faste programmer | Samlet tid er præcis 600, 900 og 1.200 sekunder. Højre/venstre roning er separate trin med samme tid. | Bestået |
| Timer | Manuel pause, genoptagelse, længere afbrydelse, tidlig afslutning og fastlåst afslutningstid. | Bestået |
| Ekstra træning | 10 + 5 = ét pas på 15 minutter; to beskrevne øvelser tælles ikke oven i tiden. | Bestået |
| Redigering | Rettelse af tillæg fra 5 til 7 minutter giver 17 minutter; samme id bevares. | Bestået |
| Præcision | 5,25 ekstra minutter forbliver 5,25 ved en senere noterettelse. | Bestået |
| Ukendte værdier | Øvelser kan gemmes med ukendt tid/antal uden opdigtede værdier. Negative minutter afvises. | Bestået |
| Lagring | Indtastninger bevares ved lagringsfejl. Et efterfølgende gem skaber ikke dubletter. | Bestået |
| Migrering | Historik, enheder, målinger, indstillinger og tidligere 30-minutters pas bevares. | Bestået |
| Backup | Import gennem filinput af version 1. Ugyldig datastruktur afvises før overskrivning. | Bestået |
| Vægt | Vægt gemmes pr. øvelse. Nye øvelser arver ikke den gamle standard på 14 kg. | Bestået |
| Egne pas | Gentagelsesøvelser afsluttes manuelt; indtastet antal bevares ved pause. | Bestået |
| Øvelsesskift | Skift fem sekunder inde i et interval bevarer det udførte segment og forlænger ikke 10-minutters programmet. | Bestået |
| Bibliotek | 14 unikke øvelser med instruktioner samt gyldige henvisninger til billeder og guides. | Bestået |
| Offlinekode | Den faktiske service worker cachesimuleres med pakkens faktiske filer; navigation og alle nye PNG'er kan hentes uden simuleret netværk. | Bestået i simulation |
| Fejl ved offlineinstallation | En manglende illustration får installationen til at fejle før aktivering. Tidligere cache bevares. | Bestået i simulation |
| Cacheafgrænsning | Kun ældre StueForm-caches slettes. POST, andre domæner og andre scopes ignoreres. | Bestået i simulation |

JavaScript-filerne er desuden syntakskontrolleret. Pakkens filhenvisninger er kontrolleret. Alle syv nye illustrationer er visuelt sammenholdt med de tilhørende øvelsesbeskrivelser. De oprindelige billedfiler er bevaret.

## Testmiljø og begrænsninger

Kernetestene kører de faktiske data- og timerfunktioner i Node. UI-testene kører appens faktiske HTML og JavaScript med klik, formularer, filinput og lokal lagring i **Happy DOM**. Offlinekontrollerne kører den faktiske `sw.js` i Node med simulerede service worker-, cache- og fetch-API'er og læser de faktiske filer.

**Dette er ikke en gennemført grafisk browser-, fysisk mobil- eller installeret PWA-test.** En browserbinær var ikke tilgængelig i arbejdsmiljøet, og download fra den officielle Playwright-distribution blev blokeret af miljøets netværk med HTTP 403. Derfor påstås der ikke en verificeret visuel gengivelse, iOS-installation eller faktisk browsercache.

Et Playwright-script til disse kontroller følger med som `tests/ui.spec.py`. Det er forberedt, men ikke kørt i en rigtig browser. Efter upload bør appen åbnes på den telefon/browser, hvor den skal bruges; kontrollér version, billeder, historik og offline-status.

Billedkontrollen er en kontrol af sammenhængen mellem illustration og instruktion, ikke en klinisk vurdering af træningsteknik.

## Gentag testene

Fra projektmappen, med Node.js 20 eller nyere:

```bash
npm install --ignore-scripts
npm test
```

Appen kræver hverken npm-installation eller bygning for at virke på GitHub Pages. Testafhængigheder er kun til udvikling. Testdata er fiktive.

