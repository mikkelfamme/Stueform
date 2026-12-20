# StueForm 1.3 – upload til dit eksisterende GitHub-repository

Denne pakke er den komplette app. Du uploader selv til [mikkelfamme/Stueform](https://github.com/mikkelfamme/Stueform). Der er ikke foretaget ændringer på GitHub eller i den publicerede app.

## 1. Hent backup fra din nuværende app

Åbn den nuværende StueForm på den enhed/browser, hvor din historik ligger. Vælg **Indstillinger → Eksportér JSON** (i den nye version hedder det **Hent backup**). Gem filen på din computer eller i Filer.

Opdateringen bruger den samme lokale lagringsnøgle og migrerer tidligere data. Behold samme appadresse og browser/hjemmeskærmsapp. Historikken ligger på enheden og følger ikke automatisk med til en anden browser.

**Din personlige backup skal ikke uploades til det offentlige GitHub-repository.**

## 2. Upload den udpakkede app

1. Pak `StueForm-v1.3-GitHub-Pages.zip` ud.
2. Åbn [dit repository](https://github.com/mikkelfamme/Stueform), og gå til filoversigten på den branch, som din app udgives fra.
3. Vælg **Add file → Upload files**.
4. Træk **indholdet** af den udpakkede mappe ind: appfilerne, `assets` og de øvrige mapper. `index.html` og `app.js` skal ligge i roden, hvor de nuværende filer ligger. Upload ikke selve ZIP-filen eller en ekstra omsluttende mappe.
5. Skriv en commit-besked, fx `StueForm 1.3: tidsprogrammer og ekstra træning`, og gem ændringerne på den relevante branch. Hvis GitHub kræver en pull request, gennemfør den almindelige godkendelse/merge først.

GitHubs vejledning: [Tilføj filer til et repository](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository).

## 3. Kontrollér den opdaterede app

Vent på, at Pages-udrulningen er færdig under **Actions**. Det kan tage op til 10 minutter. Find din eksisterende adresse under **Settings → Pages → Visit site**, hvis du er i tvivl. Du behøver ikke oprette et nyt website eller ændre en fungerende Pages-opsætning.

Åbn appen med internet og kontrollér:

- Toppen viser **v1.3**.
- Forsiden har **10, 15 og 20 minutter**.
- Øvelsesbiblioteket har **14 øvelser** og illustrationer.
- Historik og eventuelle taljemål fra før opdateringen er bevaret.
- Under **Indstillinger → App og offline** står der **Klar til offlinebrug · v1.3**, når alle filer er installeret.

Kilde: [GitHub Pages – vis den publicerede side](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).

### Hvis der stadig står v1.2

Luk den installerede app eller fanen, åbn den igen med internet, og genindlæs. På en computer kan du prøve Ctrl+F5. Behold den samme appadresse. Undgå at slette browserens webstedsdata som første løsning: det vil også slette lokal træningshistorik, medmindre du har en backup.

## Hvad er nyt?

### Tre programmer med faste tidsbudgetter

| Program | Opvarmning | Runder | Arbejde/pause pr. station | Afslutning | I alt |
|---|---:|---:|---:|---:|---:|
| 10 min | 2:00 | 2 | 20 / 15 sek. | 1:00 | 10:00 |
| 15 min | 2:00 | 2 | 35 / 20 sek. | 2:00 | 15:00 |
| 20 min | 2:00 | 3 | 35 / 20 sek. | 1:30 | 20:00 |

Rækkefølgen er goblet squat, roning højre, roning venstre, deadlift, armbøjninger og dead bug. Reverse crunch kan vælges som maveøvelse. Swings er et bevidst tilvalg i stedet for deadlift.

Tiden inkluderer alle planlagte pauser og sideskift. Manuel pause tæller ikke. Forlænger du et trin, øges den faktiske varighed. Springer du et trin over, kan passet blive kortere. Et tidsfelt kræver ikke uafbrudte gentagelser.

Ved skift til en anden side i appen eller når appen skjules, sættes en igangværende timer på pause. Ved en længere uklar afbrydelse kræves genoptagelse. Det forhindrer, at appen opfinder gennemførte øvelser, mens den er suspenderet. Slå **Hold skærmen vågen** til, hvis din browser understøtter det.

### Ekstra træning efter et pas

På afslutningsskærmen: **Tilføj ekstra træning → ekstra minutter → eventuelle øvelser → Gem ekstra træning → Gem træningen**.

Eksempel: 10 minutters program og 5 minutter ekstra giver ét pas på 15 minutter. To øvelser tilføjet til det samme tillæg beskriver de fem minutter; de bliver ikke talt én gang til.

Tillæg kan tilføjes, rettes eller slettes senere i **Historik → Se detaljer**. Minutter uden øvelser er tilladt. En øvelse uden tid markeres som **Tid ikke registreret**. **Ret samlet tid** er en særskilt handling, hvis hele den registrerede varighed skal korrigeres.

### Vægt pr. øvelse

Vælg vægt under **Træning** eller **Indstillinger → Dine kettlebellvægte**. Feltet kan stå tomt. Nye øvelser får ikke automatisk den gamle standard på 14 kg. Du kan også ændre vægten under et pas; tidligere afsluttede intervaller beholder deres registrering.

### Egne og tidligere gemte pas

Åbn **Træning → Mine egne pas**. Tidligere programtilpasninger, herunder 30-minutters pas, findes i listen over gemte pas. Egne pas bruger gentagelser og manuelle afslutninger, så deres varighed er et estimat.

Hvis et pas var påbegyndt i den gamle app, kan den registrerede del gemmes, eller de resterende øvelser kan fortsættes. Tid fra den gamle version er fortsat et estimat.

### Illustrationer

Pakken indeholder alle oprindelige billedfiler samt syv nye illustrationer i samme grønne stil:

- Reverse crunch.
- Suitcase crunch.
- Suitcase squat.
- Around the world.
- Cross-body hammer curl.
- Stående triceps extension.
- Korrekt planke med skuldertap, som erstatter visningen af den gamle underarmsplanke.

De nye billeder kan åbnes i fuld størrelse fra øvelsesguiden. De er vejledende og skal læses sammen med de skriftlige trin.

## Filerne i pakken

| Fil/mappe | Funktion |
|---|---|
| `index.html` | Appens startside. |
| `app.js` | Skærme, betjening, registrering og lokal lagring. |
| `core.js` | Programmer, timer og datamigrering. |
| `exercises.js` | 14 øvelser med danske instruktioner og billedhenvisninger. |
| `icons.js` | Appens små brugerfladeikoner. |
| `styles.css` | Det eksisterende mørke/grønne design og nye skærme. |
| `sw.js` | Offlinecache for appen og illustrationerne. |
| `manifest.webmanifest` | Installation som hjemmeskærmsapp. |
| `assets/` | Illustrationer og appikoner. |
| `tests/` | Automatiske kontroller; ikke nødvendige for at bruge appen. |
| `TEST-RAPPORT.md` | Kontroller, resultater og afgrænsninger. |

## Privatliv og backup

Appen har ingen konto, analyseværktøjer eller server til træningsdata. Oplysninger gemmes lokalt i browseren. En kopi af data fra før v1.3 bevares lokalt, når lagringspladsen tillader det; den kan hentes fra Indstillinger. Dette erstatter ikke en backup, som du selv gemmer.

Nye backups har formatversion 2. Appen kan importere både version 1 og 2. Import kræver din bekræftelse og erstatter de aktuelle lokale data.

## Lokal afprøvning (valgfrit)

Ingen installation eller build er nødvendig for GitHub Pages. Til lokal udvikling kan du starte en almindelig statisk webserver i den udpakkede mappe, fx:

```bash
python -m http.server 8765
```

Åbn derefter `http://localhost:8765`. Brug HTTP/HTTPS til test af offlinefunktionen; et direkte `file://`-link kan ikke installere en service worker.
