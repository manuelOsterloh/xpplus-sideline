# MIDFIELD

Mit MIDFIELD erfasst ein Stats-Team American Football direkt an der Sideline. Die Tablet-App berechnet den nächsten Spielstand, aktualisiert die Analyse nach jedem Spielzug und funktioniert nach der Einrichtung auch ohne Netz. Sie läuft auf Nuxt **4.7.1**, Vue 3 und TypeScript.

Beim ersten Öffnen startet ein synthetisches Demospiel. Über **DE / EN** wechselst du zwischen Deutsch und Englisch. Die Auswahl bleibt auf dem Gerät. Namen, eigene Playcalls und Notizen bleiben so erhalten, wie du sie eingegeben hast.

Über das Profilsymbol oben kannst du ein lokales Profil erstellen und dich anmelden. Dein Name steht dann bei neu erfassten Spielzügen im Verlauf und im CSV. Die Anmeldung gilt bis zum Abmelden oder Neuladen. Alle am Gerät arbeiten am selben Spiel, auch ohne Anmeldung. Die Zugangsdaten gehören nicht zur Spielsicherung.

## Vor dem Spiel

1. **Tablet einrichten.** Die produktiv gebaute App einmal über HTTPS öffnen. Auf dem [iPad in Safari](https://support.apple.com/de-at/guide/ipad/ipad8f1f7a29/ipados) über „Teilen“ zum Home-Bildschirm hinzufügen und „Als Web-App öffnen“ aktivieren. Auf [Android in Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=de) im Menü die Installation wählen.
2. **Offline testen.** Die App vom neuen Symbol aus online öffnen. Auf die Offline-Anzeige tippen und **Paket prüfen** wählen. „Offline bereit“ abwarten. Anschließend ohne Netz schließen und wieder öffnen. Für Spiel und Sicherungen immer dieselbe installierte Ansicht verwenden.
3. **Club vorbereiten.** In den Einstellungen Clubnamen, Kürzel, Logo und drei Farben festlegen. Im **Kader** per CSV, Nummer oder Einladung Spieler ergänzen. Unter **Playbook** Begriffe einfügen und vorbereitete Kombinationen als **Vorlagen** speichern. Die ersten vier Vorlagen jeder Seite stehen direkt über der Begriffsauswahl.
4. **Spiel anlegen.** Unter **Spiel → Neues Spiel** Gegner, Datum, Saison, Quarterlänge und kickendes Team wählen. Beispielspieler lassen sich abwählen. Die Demo bleibt außerhalb der Saisonbilanz.

## An der Sideline

| Aufgabe | Schnellster Weg |
| --- | --- |
| Lauf oder Pass | Spieltyp antippen, Nummer und Ergebnis wählen, Yards eingeben und speichern. Die untere Leiste zeigt den aktuellen und den voraussichtlichen nächsten Down. |
| Nummer fehlt | Über **Alle** die Nummer eingeben, den Namen später im Kader ergänzen. Bei einem Nummernwechsel den bestehenden Eintrag bearbeiten. |
| Ballposition statt Yards | **Spot** wählen. Nach dem Speichern die nächste Position aus Sicht der bisherigen Offense bestätigen. Erst dann fließt der Spielzug in die Bilanz ein. |
| Feld drehen | Unter **Spielfeld** die Richtung des Teams wählen. Die Ansicht folgt Ballbesitz und Seitenwechseln bis zum Ende der Halbzeit. Für die nächste Hälfte und jede Overtime die Richtung neu wählen. |
| Zeit erfassen | Unter **Tablet** Stoppuhr oder Endzeit wählen. Die Stoppuhr schätzt die Dauer. Für die Stadionuhr genügen drei oder vier Ziffern, etwa `412` für 04:12. Eine bestätigte Null ist eine gemessene Zeit. |
| Calls erfassen | Eine **Vorlage** oder **Letzter Call** setzt nur die Begriffe der gewählten Seite. Bei eigener Defense zuerst den eigenen Call erfassen. Eine neue Kombination über **Als Vorlage** merken. |
| Snap wählen | Neben **Personnel** zwischen Shotgun, Under Center und Wildcat wählen. Die Formation bleibt separat editierbar. |
| Call diktieren | **Call diktieren → Aufnahme starten** wählen. Einen Vorlagennamen oder Begriffe wie „11 Shotgun Trips Right Jet“ sagen. Erkannte Begriffe prüfen und übernehmen. Je nach Browser benötigt die Spracherkennung Netz. Die Texteingabe funktioniert auch offline. |
| Audible erfassen | Neben **Speichern** auf **Audible** tippen und den neuen Call übernehmen. Der ursprüngliche Call bleibt im Verlauf erhalten. Erst **Speichern** schließt den Spielzug ab. |
| Eingabe prüfen | Die Kurzfassung über der Speicherleiste antippen, um auch längere Calls vollständig zu lesen. |
| Details ergänzen | Kicks und Sacks liegen unter **Mehr**, individuelle Credits unter **Details**. Nach einem Touchdown kann der Try direkt oder getrennt erfasst werden. |
| Fehler beheben | **Rückgängig** nimmt das letzte Ereignis zurück. **Wiederholen** ist in derselben Sitzung bis zur nächsten Änderung möglich. Ältere Spielzüge im **Verlauf** prüfen. Vor einer Korrektur zeigt die App die betroffenen Folgeplays. |
| Werte erklären | In **Analyse** Zeitraum und Seite wählen. Ein Tipp auf eine Kennzahl öffnet die zugehörigen Spielzüge. Der **Drive** in der Erfassung vergleicht ähnliche Situationen. |

## Nach dem Spiel

- **Verlauf → Prüfliste** zeigt noch offene Nummern, Return-Details, Zeiten und Spots. **Korrigieren und weiter** öffnet die nächste Lücke im gewählten Filter. **Überspringen** lässt den Eintrag unverändert. Die Filter in Verlauf und Analyse bleiben beim Tabwechsel innerhalb eines Spiels erhalten.
- Über den **Spielbericht** lässt sich eine kompakte Zusammenfassung drucken. In echten Spielen bleiben Spielernamen zunächst ausgeblendet.
- **Saison** zeigt die Bilanz der beendeten Spiele. Unterbrochene Begegnungen lassen sich mit Kader, Playbook und Entwurf fortsetzen. Beim Wechsel bleibt auch ein vorbereiteter erster Kickoff im Archiv. Eine unberührte Partie wird beim Start einer neuen ausgelassen.
- **Saison → Spieler** summiert die Werte deines Teams. Übernommene Profile bleiben bei Nummernwechseln verbunden. Nummern ohne Profil sowie ältere Einträge ohne gemeinsame Kennung erscheinen pro Spiel. Tippe auf einen Spieler und einen Gegner, um die zugehörigen Spielzüge zu sehen. Der CSV-Knopf in diesem Reiter exportiert den gesamten ausgewerteten Kader.
- **Daten → JSON sichern** exportiert den vollständigen Spielstand einschließlich Archiv, Entwurf, Einstellungen und Kadern. Die Meldung bestätigt den Downloadstart. **Datei wählen** liest die Sicherung zur Kontrolle ein. Ein Ersatz des Gerätestands erfordert eine separate Bestätigung.
- **Daten → Daten retten** erscheint bei teilweise beschädigten Daten. Sichere zuerst das Original. Prüfe die separate Kopie vor dem Übernehmen. Sind nur Archivspiele lesbar, kannst du sie als Archiv sichern und später unter **Saison → Übertragen** laden.
- **Saison → Übertragen** übernimmt ausgewählte Spiele aus einer Sicherung, ohne das laufende Spiel zu ersetzen. Für die Tabellenkalkulation gibt es Spiel-, Spieler- und Saison-CSV.
- **Saison → Auslagern** speichert ausgewählte Archivspiele in einer separaten Datei. Lies die heruntergeladene Datei zur Prüfung wieder ein. Erst die abschließende Bestätigung entfernt die ausgewählten Spiele vom Gerät. Die Datei enthält Kader und Notizen. Bewahre sie sicher auf und lade sie bei Bedarf über **Übertragen** zurück.

Spielstände bleiben im Browserprofil. Ein zweiter Tab desselben Profils kann die Analyse verfolgen. Für die Eingabe einen Tab verwenden. Konflikte und Speicherfehler werden angezeigt. Vor einem Wechsel oder dem Löschen von Browserdaten eine geprüfte JSON-Sicherung außerhalb des Geräts aufbewahren. Profile, Einladungsantworten und Exporte können personenbezogene Daten enthalten. Es gibt keine automatische Cloud-Sicherung.

## Entwicklung

Lokal geprüft mit Node 22.23.1. Die Entwicklungsversion bindet nur an die lokale Schnittstelle. Der Service Worker läuft im Produktionsbuild.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

Die [lokale Produktionsvorschau](http://127.0.0.1:3002/#live) läuft standardmäßig auf Port 3002. Für einen anderen Port die Variable `PORT` setzen. Die Vorschau ist nur auf diesem Rechner erreichbar.

Die Browserprüfungen benötigen den erzeugten statischen Build und eigene Playwright-Browser. Jeder Test verwendet einen lokalen Server mit eigener Adresse. Für Offline-Tests wird dieser Server tatsächlich gestoppt.

```sh
npx playwright install chromium webkit
npm run test:browser
MIDFIELD_LONG_GAME=1 npm run test:browser -- gameday.spec --trace off
```

Der lange Durchlauf erfasst 188 Ereignisse inklusive drei Overtimes. Für einen Dauertest mit 52 Sekunden Pause zwischen Eingaben und 15 Minuten geschlossenem Spieltab zur Halbzeit gibt es eine gesonderte Variante. Sie dauert mit zwei Browsern parallel ungefähr drei Stunden.

```sh
MIDFIELD_GAME_SOAK=1 npm run test:browser -- gameday.spec --workers=2 --trace off
```

### Build und Speicher

- `nuxt.config.ts` ruft nach dem Nitro-Build `scripts/build-sw.mjs` mit dem tatsächlichen Ausgabeverzeichnis auf. Lokal ist das `.output/public`, mit dem Amplify-Preset `.amplify-hosting/static`. Der Worker und der versionierte App-Code gehören zur selben Veröffentlichung. Alle sechs verwendeten Schriftschnitte liegen im Stylesheet. Ihre Lizenzen stehen in [font-licenses.txt](public/font-licenses.txt).
- `shared/game.ts` berechnet Spielzüge und Teamwerte. `shared/review.ts` prüft Korrekturen und Folgeereignisse. `app/composables/useGame.ts` verwaltet die Transaktionen und die lokale Speicherung.
- `shared/device-storage.ts` komprimiert große Archive auf dem Gerät. Die exportierte JSON-Datei bleibt lesbar. Import und Wiederherstellung validieren die Struktur, können fachliche Fehler in Fremddaten aber nicht erkennen.
- Der Browser kann App-Daten entfernen. Auch ein gewährter [Speicherschutz](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) ersetzt eine externe Sicherung nicht. Ein Update in einer Spielpause gezielt über **Update laden** aktivieren.

[Statistikmodell, Regeln und Grenzen](docs/STATISTICS-AND-UX.md) · [Prüfprotokoll](docs/VALIDATION.md) · [Produktqualität](docs/PRODUCT-QUALITY.md) · [Designentwicklung](docs/design/DESIGN.md)
