# Test af StueForm 1.3

Testfilerne er til udvikling. De skal ikke køres for at bruge appen eller uploade den til GitHub Pages.

## Hvad der er kontrolleret

- Kernetests dækker tidsplaner, migrering, enheder, pauser, efterregistrering, redigering, validering og baggrundsafbrydelser.
- DOM-tests åbner appens faktiske HTML og JavaScript i Happy DOM og bruger klik, formularer, filinput og lokal lagring. De dækker blandt andet 10 + 5 = 15 minutter, redigering til 17 minutter, genindlæsning, import af en tidligere backup, lagringsfejl og timerens pauseadfærd.
- De seks nye øvelsesillustrationer og den korrigerede illustration af skuldertap er visuelt sammenholdt med de skriftlige instruktioner. Det er en konsistenskontrol, ikke en klinisk vurdering.

Den konkrete liste over beståede DOM-tests findes i `ui-dom-results.json`. Filen opdateres, hver gang DOM-testen køres.

## Kør kernetests og funktionelle DOM-tests

Kør fra projektmappen med Node.js 20 eller nyere:

```bash
npm install --ignore-scripts
node --test tests/core.test.cjs
node --test tests/offline.test.cjs
node tests/ui.dom.test.mjs
```

DOM-testen bruger `happy-dom` version 21.0.4 som udviklingsafhængighed. Appen selv bruger ingen npm-pakker og har intet byggetrin.

Hvis testfilerne ligger uden for projektmappen, kan `STUEFORM_APP_DIR` angive mappen med `index.html`, `app.js`, `core.js` og `exercises.js`. `STUEFORM_DOM_MODULE` kan pege på en særskilt installation af Happy DOM. I den normale ZIP-struktur er de to indstillinger ikke nødvendige.

## Offlinekode i simulation

`offline.test.cjs` kører den faktiske service worker i Node med simulerede cache- og fetch-API’er og de faktiske appfiler. Det dækker installation, manglende filer, offline-navigation, billedfiler og afgrænsning af cacheoprydning. Det er ikke en browser-/PWA-test.

## Browser- og mobilkontrol

`ui.spec.py` er en separat Playwright-test til en rigtig Chromium-browser. Den kontrollerer blandt andet vandret overflow ved 320, 390, 768 og 1280 pixels, indlæsning af billeder og genindlæsning uden netværk gennem service workeren.

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/ui.spec.py
```

Der kunne ikke køres en rigtig browser i det miljø, hvor denne opdatering blev udarbejdet: browserbinarien manglede, og den officielle Playwright-download blev afvist af miljøets netværk med HTTP 403. Der er derfor **ikke** påstået en bestået grafisk, mobil- eller service worker-test i en browser.

Happy DOM har ingen grafisk gengivelse. Funktionelle DOM-tests kan ikke dokumentere pixelplacering, billedbeskæring, fysisk mobilbetjening, iOS-installation eller den faktiske browsercache. De områder kan efterprøves med Playwright-scriptet eller manuelt på den uploadede app.

## Lokalt webmiljø

Hvis appen skal prøves manuelt på en computer, kan den serveres fra projektmappen:

```bash
python -m http.server 8000
```

Åbn derefter `http://localhost:8000`. Brug en separat browserprofil eller en backup af eksisterende data, hvis du vil afprøve import eller sletning. Appens testdata er fiktive.

