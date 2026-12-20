# MIDFIELD — Statistikmodell und Bedienkonzept

Stand 13. Dezember 2026. Alle Funktionen stehen gemeinsam zur Verfügung.

## Recherche und Quellen

Die fachliche Referenz ist das von der NCAA aktuell verlinkte [Football Statisticians’ Manual](https://s3.amazonaws.com/fs.ncaa.org/Docs/stats/Stats_Manuals/Football.pdf), zugänglich über die [NCAA-Statistikseite](https://www.ncaa.org/championships/statistics-and-records/football/). Das PDF nennt kein eindeutig sichtbares aktuelles Ausgabejahr; es wird deshalb nicht als „2026-Regelbuch“ bezeichnet.

Für die Umsetzung besonders relevant:

- Sacks gehören zur Rushing-Bilanz. Kneeldowns und Spikes werden dem Team zugerechnet.
- Passing Yards enthalten den Raumgewinn nach dem Fang; derselbe Gewinn wird dem Receiver zugeschrieben.
- Straf-Yards sind die tatsächliche Distanz, einschließlich Half-the-distance. Strafen sind keine pauschalen Laufverluste.
- Third-Down-Effizienz berücksichtigt besondere Strafsituationen; ein allein durch Strafe erzieltes First Down ist kein Conversion-Versuch.
- Red-Zone-Chancen werden pro Ballbesitz gezählt. Ein späterer Raumverlust entfernt eine bereits erreichte Chance nicht.
- NCAA Pass Efficiency: `(8.4 × Yards + 100 × Completions + 330 × TD − 200 × INT) / Attempts`.
- First Downs und Touchdowns sind bei Goal-to-go sowie Ballverlust differenziert zu behandeln.

Die [ESPN-Teamstatistik](https://www.espn.com/college-football/team/stats/_/type/team/id/2) dient als Referenz für Team-Boxscores, insbesondere Passing, Rushing, First Downs und Possession. ESPNs interner Erfassungsprozess ist damit **nicht** belegt; die App behauptet weder ESPN-Kompatibilität noch eine ESPN-Datenanbindung.

[iScore Football](https://iscoresports.com/football/) beschreibt visuelle Spielzugerfassung, Quick Play, nachträgliche Ergänzungen, Undo/Redo und Exporte. Daraus folgt für unseren Entwurf: Spielzugtyp → Beteiligte → Ergebnis/Endpunkt, mit Korrektur ohne erneute Gesamterfassung. [Hudl](https://www.hudl.com/blog/five-reasons-accurate-game-stats-are-vital-to-football-coaches) dient als visuelle Referenz für situationsbezogene Tablet-Erfassung. [Live Score](https://www.live-score-app.com/userguide/ipad) zeigt große, getrennte Steuerflächen.

Der bereitgestellte [v0-Chat](https://v0.app/xpplus/chat/sideline-platform-design-libyRTpcHmx) wurde nach Öffnung durch den Nutzer im angemeldeten Chrome-Browser gelesen, einschließlich der Anhänge „Pasted 9 lines“ und „Pasted 5 lines“. Einbezogen wurden die dortigen Nutzerprompts zu Offense/Defense, eigenen Playbooks, Personnel, Formation/Motion/Tags/Konzepten, Front/Coverage/Blitz/Stunts, Roster, manueller Scoreboard-Korrektur, Quarterlängen 8/10/12/15 Minuten, Tag-/Nachtmodus, Hexfarben/Farbwähler/Logo sowie Halbzeitvergleich. Der Chat entscheidet ausdrücklich **On-device only**; daher gehört geräteübergreifende Cloud-Synchronisierung nicht zum aktuellen Scope. Aussagen des früheren v0-Assistenten wurden nicht als Nachweis unserer Implementierung übernommen.

## Tatsächlich implementiert

| Bereich       | Erfassung                                                                                  | Automatische Auswertung                                                              |
| ------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Spielkontext  | Quarter, Uhr-Differenz, Down, Distanz, Ballspot, Ballbesitz                                | Folgezustand, Drive, Score; Quarterwechsel bei 00:00                                 |
| Rushing       | Läufer, Netto-Yards, Sack, Fumble mit eigener oder fremder Recovery                                         | Versuche, Yards, Yards/Play, First Downs                                             |
| Passing       | Passer, Receiver, Completion, Incomplete, INT, Air Yards                                  | C/A, Pass-Yards, Receiver-Yards, NCAA Efficiency                                     |
| Scoring       | TD aus Goalline-Endpunkt, PAT, 2-Point, FG, Safety                                         | Punkte, Conversion-/Kickoff-Phase                                                    |
| Defense       | Tackler, Assist, Sack, INT, FF, FR, PBU                                                         | Solo/Assist, geteilte Sacks/TFL, INT/FF/FR/PBU-Credits                                             |
| Special Teams | Punt-Distanz, FG-Distanz/Erfolg, Kickoff, Touchback, Folgespot                             | Punt-Brutto/Netto, Inside-20, Return- und Kickerwerte                                                   |
| Strafen       | Eigenständiger No-Play-Strafdatensatz, tatsächliche Yards, Team, Repeat/First/Loss of Down | Ballspot, Distanz, Strafzahl/-Yards; kein Offense-Yardage                            |
| Coaching      | Personnel, Formation, Motion, Tag, Konzept; Front/Coverage/Blitz/Stunt; Air Yards                                                   | Playcall-Splits nach Begriff/Down/Distanz, Richtungen, Success/Stops, Explosives, YAC |
| Spielverlauf  | Zeitgestempelter Vorher-/Nachher-Zustand pro Play                                          | Review, Revisionen, Rücknahme und Wiederholen, Zeitabdeckung, Prüfliste                |
| Daten         | Gerätespeicher, CSV, JSON, Saisonarchiv und Druckbericht                                                         | Sofortige Neuberechnung; BroadcastChannel zwischen Tabs derselben Origin             |

Playcall-Tags sind optional; ohne Auswahl bleiben sie leer oder „Nicht erfasst“. Demo-Plays sind synthetisch, Spielernamen ebenfalls. Auswertungen rechnen ausschließlich mit dem Ereignisprotokoll, nicht mit fest eingeblendeten Zahlen.

Unsere Coaching-Definitionen sind explizit konfigurierbare Produktentscheidungen für eine spätere Version: Success = mindestens 50/70/100 Prozent der benötigten Distanz bei Down 1/2/3–4; Explosive = mindestens 10 Lauf- oder 20 Pass-Yards. Der Prototyp verwendet diese Schwellen fest. EPA, Win Probability und Total QBR werden nicht ohne belastbares Modell dargestellt.

## Bedienung am Tablet

1. **Erfassen** zeigt den Spielstand mit Ball und Ziel, dann Lauf, Pass, Richtung und die häufigsten Nummern. Weitere Spieltypen liegen unter **Mehr**. Kneel, Spike, Throwaway und Bad Snap bleiben in älteren Aufzeichnungen lesbar. Die Schnellerfassung bietet sie nicht mehr separat an.
2. **Yards** erfasst den Raumgewinn direkt. Die große Feldansicht zeigt beim Ziehen eine Vorschau und übernimmt sie beim Loslassen. Eine vertikale Scrollgeste oder ein abgebrochener Kontakt verwirft die Vorschau. Die Feldrichtung ändert nur die Darstellung. Links und rechts beziehen sich bei Spielzug und Hashmark weiterhin auf die Offense. Nach [Regel 3-1](https://www.sdcfoa.org/ncaa/rule-3-periods-time-factors-and-substitutions-1) wechseln die Enden innerhalb der Halbzeit. In einer [OT-Runde](https://www.sdcfoa.org/ncaa/rule-3-periods-time-factors-and-substitutions-1/college-3-1-3) greifen beide Teams auf dieselbe Endzone an.
3. **Spot** hält einen normalen Lauf, vollständigen Pass oder Sack bis zur Bestätigung des Endpunkts offen. Das vermeidet einen vorzeitigen Ballwechsel am vierten Down. Das Spielfeld kann den Endpunkt vorgeben. Turnover, Strafen, Laterals und Scores werden explizit erfasst.
4. **Details** ergänzt individuelle Credits und Spielzeit. Die Stoppuhr funktioniert per Tap oder Halten und kennzeichnet ihre Messung als Schätzung. Die Endzeit-Tastatur verwendet die Differenz zur Stadionuhr. Fehlende Zeiten bleiben von bestätigten null Sekunden unterscheidbar. Kickoffs zählen zur Ballbesitzzeit des empfangenden Teams. Trys, OT, untimed Downs und Fouls vor dem Snap laufen ohne Spielzeit.
5. Die **Prüfliste** filtert fehlende Angaben. Bei mehreren Treffern führt **Korrigieren und weiter** in der Reihenfolge des aktuellen Filters durch die Spielzüge. Der Durchlauf verwendet nach jeder Korrektur den neu berechneten Spielstand. **Überspringen** lässt den Eintrag unverändert. Eine Korrektur zeigt die Folgen vorab und wird mit Begründung gespeichert. Führt sie vor einem späteren Spielzug zu einem widersprüchlichen Ballbesitz, bleibt die gesamte Folge unverändert.
6. **Kader** unterstützt Nummern ohne Namen, CSV-Import, Einladung und Antwort per Link oder QR. Eine Nummernänderung aktualisiert die Referenzen im laufenden Spiel und seinen Revisionen. Beim Entfernen eines Profils bleiben die Nummern im Spiel erhalten.
7. **Saison** zählt ausschließlich beendete echte Spiele in der Bilanz. Unterbrochene Spiele sind separat fortsetzbar. Die Einzelspielansicht nutzt die damaligen Daten. Ein Spielwechsel hält eine lokale Rückfallkopie vor.
8. Tag- und Nachtmodus, Primär-, Sekundär- und Akzentfarbe sind einstellbar. Schaltflächen und Dialoge unterstützen Tastaturbedienung. Im Verlauf und in der Analyse bleiben Suchbegriffe, Sortierung und Filter beim Wechsel der Ansicht erhalten. Die nächste Partie startet ohne diese Filter. Die Navigation sitzt je nach Breite oben oder unten. Auf kleinen Displays liegen die Nebenansichten unter **Mehr**.

## Ergänzte NCAA-Sonderfälle und Overtime

- **Strafen:** Accepted/Declined/Offsetting, Live-/Dead-Ball, Previous/End/Foul Spot, Half Distance, automatisches First Down, Loss of Down, Safety, Übertrag zum Kickoff sowie explizite Untimed-Down-Entscheidung. Statistik-Yards und Enforcement werden getrennt erfasst. Annullierte Plays erzeugen keine Versuche/Yards.
- **Returns** erfassen Start, Ende und Spieler für Kicks, Punts, Interceptions, Fumbles und Field Goals. Zusätzliche Ballwechsel brauchen zusammenhängende Spots. Bei einer Interception in der eigenen Endzone führt **Touchback** zur eigenen 20 mit null Return-Yards. Zwischen der eigenen Goal Line und der 5 kann bei entsprechender Entscheidung der Officials die [Momentum-Ausnahme aus 8-5-1](https://www.sdcfoa.org/ncaa/rule-8-scoring/college-8-5-1-exception) ausgewählt werden. Die App setzt den Ball an die Stelle des Ballgewinns. Ein freiwilliger Rückzug in die Endzone mit anschließendem Safety bleibt getrennt erfassbar.
- **Fumble** öffnet die Optionen **Mitspieler** und **Ins Aus**. Beim [vierten Down vor einem Ballwechsel](https://www.sdcfoa.org/ncaa/rule-7-snapping-and-passing-the-ball/college-7-2-2a-exceptions) darf nur der Fumbler selbst weiterlaufen. Bei einer Recovery durch einen Mitspieler gilt der weiter hinten liegende Spot. Das gilt auch für [Fumbles ins Seitenaus zwischen den Endzonen](https://www.sdcfoa.org/ncaa/rule-7-snapping-and-passing-the-ball/college-7-2-4). Bei erlaubter Fortsetzung nach eigener Recovery teilt MIDFIELD die Yards nach [Statistikhandbuch, Abschnitt 13](https://s3.amazonaws.com/fs.ncaa.org/Docs/stats/Stats_Manuals/Football.pdf#page=15) auf. Ein Mitspieler erhält dabei keinen zweiten Laufversuch oder Fang. Bei **Fumble verloren** mit erfasstem Return endet der Raumgewinn am ersten gegnerischen Recovery-Spot. Ältere Spielzüge mit manuell eingetragenem Raumgewinn behalten diesen.
- **Laterals** teilen den Raumgewinn eines Laufes oder vollständigen Passes auf. Das Abspiel erzeugt keinen weiteren Versuch oder Catch. Bei einem Touchdown erhält der letzte Ballträger den Score.
- **Defense** weist Solo-Tackles und Assists getrennt aus. Zwei beteiligte Tackler erhalten beim geteilten Sack oder Tackle for Loss je 0,5. Bei ungeradem Verlust lässt sich das zusätzliche Yard zuordnen. Ein abgelenkter und von einem zweiten Spieler abgefangener Pass kann einen Pass Breakup und eine Interception ergeben.
- **Erzwungenes Intentional Grounding** lässt sich bei einem Sack unter Details eintragen. Das ergibt QB-Raumverlust, einen Sack für den verantwortlichen Verteidiger und eine Strafe über null Statistik-Yards. Ältere Team-Groundings bleiben als solche erhalten. Ein Sack braucht Raumverlust.
- **Special Teams** umfasst Fair Catch, Kickoff-Touchback, Safety Free Kick, Onside-Recovery, Muff und geblockte Kicks. Beim Muff zählt der Weg von der ersten Berührung bis zur Recovery aus Sicht des Return-Teams, auch bei negativen Yards. Bei geblockten Punts und Field Goals werden Block, Recovery, Lauf nach eigener Recovery und Return unterschieden. Ohne Return wird ein verfehltes Field Goal am Previous Spot bzw. an der eigenen 20 fortgesetzt. Fehlende Distanzen bleiben markiert.
- **Conversions** erfassen Kicker, Lauf oder Pass, defensive Returns und Ein-Punkt-Safetys. Es entstehen keine regulären Offense-Yards oder Versuche. Return-Yards aus einem Try bleiben im Ereignisprotokoll. Fouls können eine Wiederholung oder ein Ende durch Loss of Down auslösen. Bei einem Touchdown mit abgelaufener Uhr regelt [8-3-2a](https://www.sdcfoa.org/ncaa/rule-8-scoring/college-8-3-2a), ob ein Try erforderlich, optional oder entbehrlich ist.
- **Ab Saison 2026** gelten die neuen Optionen für Fair Catch Kick, Offensive Pass Interference und Replay-Challenges. Nach gültigem Fair Catch lässt sich der Kick vom gültigen Spot ausführen, am Ende von Q2 und Q4 auch ohne Uhr. Eine erfolgreiche Challenge führt zur manuellen Korrektur. Ein nicht prüfbarer Antrag kostet nur ein Timeout. Siehe [NCAA-Änderungen 2026](https://ncaaorg.s3.amazonaws.com/championships/sports/football/rules/2026PRMFB_2026RuleChanges.pdf) und [Replay-Fallbeispiele](https://www.sdcfoa.org/ncaa-instant-replay-case-book/coach-s-challenge).
- **OT:** Start nur nach beendetem Q4 bei Gleichstand. Erste zwei OT-Runden mit Serien an OPP25, ab OT2 verpflichtender 2-Point-Try, ab OT3 je ein Try an OPP3. Wahl der nächsten ersten Offense überschreibbar. Eine Auszeit pro Team in OT1 und OT2; ab OT3 ein gemeinsames Kontingent für alle restlichen Runden. Kein Kickoff und keine Spieluhr. Defensive Scores außerhalb des Try sowie entscheidende zweite Serien beenden das Spiel. Defensive Try-Punkte der ersten Serie lassen den gegnerischen Try bestehen.
- **OT-Strafen nach Ballwechsel:** „Nach Ballwechsel“ erfasst 3-1-3g; gewöhnliche Fouls werden per Regel abgelehnt, eigene Live-Ball-Fouls annullieren den Score. Qualifizierende Überträge werden am Start der nächsten Serie bzw. des nächsten Plays vollzogen. Das konkrete Foul und die Übertragsentscheidung kommen von den Officials.

Regelquellen: [NCAA Football-Regelportal](https://www.ncaa.org/championships/playing-rules/football-playing-rules/), [NCAA Rule 3-1-3 mit Approved Rulings bei SDCFOA](https://www.sdcfoa.org/ncaa/rule-3-periods-time-factors-and-substitutions-1/college-3-1-3), [NCAA zu den Timeoutänderungen 2025](https://www.ncaa.org/news/media-center-changes-to-injury-timeouts-approved-in-football/) und das oben verlinkte NCAA Statistics Manual. Die App ersetzt keine Officials-Entscheidung.

## Verbleibende Grenzen

- Keine Behauptung vollständiger NCAA-Zertifizierung. Seltene Kombinationen wie erneuter Kick oder Pass nach einem Block innerhalb desselben Downs haben noch kein vollständiges mehrstufiges Statistikmodell. Die App fragt die Wertung von Momentum und Fumble ab. Den Ausschlag geben die Officials. Kick-Interference, mehrere Fumbles mit zwischenzeitlicher neuer Impulsgebung und komplexe Strafwahlrechte brauchen weiterhin eine manuelle Entscheidung und den legalen Endspot.
- Die Auswertung hängt von den eingegebenen Spielern, Spots und Zeiten ab. Die Prüfliste ergänzt keine Daten. Beim Übertragen eines fremden Spiels ist zu prüfen, ob der Club zum eigenen Saisonbestand gehört.
- Ein HTTPS-Deployment und Test auf physischen iPads/Android-Tablets stehen aus. Der Produktionsbuild unterstützt bereits Offline-Neustart über einen versionierten Service Worker. Browserdaten können vom Nutzer/System entfernt werden.
- Nur bei späterer Erweiterung des On-device-Modells: Serverpersistenz, Authentifizierung, Rollen und geräteübergreifende Synchronisierung.

Ein Browserprofil bildet einen lokalen Arbeitsbereich. Storage-Ereignisse und BroadcastChannel aktualisieren weitere Tabs. Erkennt die App einen neueren Stand oder Entwurf, verhindert sie ein Überschreiben und bietet Export und Neuladen an. Gleichzeitige Eingaben sind kein unterstützter Mehrbenutzerbetrieb. Für die Erfassung einen Tab verwenden.

## Halbzeit- und Playcall-Analyse

Die Ansicht **Drive** vergleicht Spielzüge desselben Teams nach Down, Distanzbereich und optional Formation. Bei der Betrachtung nach Spielzug zählen Sacks und Grounding zu den Passspielzügen. Die NCAA-Statistik rechnet sie der Rushing-Bilanz zu.

Der Halbzeitfilter verwendet für Teamwerte, Tabellen und Charts denselben gefilterten Ereignissatz. Q1/Q2 bilden Halbzeit 1, Q3/Q4 Halbzeit 2. Overtime hat einen separaten Filter und fließt nicht in die zweite Halbzeit ein. Das explizite Halftime-Panel zeigt immer beide Hälften nebeneinander. Leere Abschnitte erzeugen keine 100-Prozent-Stop-Rate. Offense zeigt eigene Werte, Defense die zugelassenen gegnerischen Werte und zusätzlich eigene Defense-Credits. Playcall-Tabellen können nach Formation, Konzept, Personnel, Motion, Tag, Front, Coverage, Blitz oder Stunt sowie Down und Distanz gefiltert werden. Der CSV-Export enthält das vollständige Ereignisprotokoll inklusive Call-Tags und anschließend eine kompakte Teamstatistik, unabhängig vom sichtbaren Halbzeitfilter.

## Saison und Playbook

- Nur beendete Spiele außerhalb der Demo gehen in die Saisonstatistik ein. Spiele zählen nach der gewählten Saison, auch wenn sie in einem anderen Kalenderjahr gespielt wurden. „Eigenes Team“ bezieht sich in jedem Archivspiel auf die damals als eigener Club erfasste Seite. Die Spielauswahl bei einer Übertragung ist daher wichtig.
- Die Teamstatistik summiert die Versuche und Erfolge einzelner Spiele, bevor Quoten gebildet werden. Jeder Drive bleibt seiner Partie zugeordnet. In der Spielertabelle zählt „Sp.“ nur Partien mit erfassten Aktionen im jeweiligen Bereich. Die höchste erfolgreiche Field-Goal-Distanz ist ein Maximum. Fehlt bei einem Treffer die Distanz, bleibt die Angabe offen. Bei fehlender Punt-Distanz bleibt ebenso die Summe der Punt-Yards offen.
- Eigene Kaderprofile erhalten eine zufällige Kennung. Sie wird beim Wechsel in das nächste Spiel übernommen. Ein Profil ohne Kennung erhält diese beim nächsten Spielwechsel in beiden beteiligten Spielen. Frühere Archivspiele bleiben unverändert. Identische Namen oder Nummern reichen für eine Verknüpfung nicht aus. Die CSV enthält keine internen Kennungen und keine Kurzprofile.
- Die Auswahl eines Spielers öffnet seine einzelnen Spiele mit den damaligen Trikotnummern. Ein Tipp auf den Gegner zeigt die konkreten Spielzüge dieser Einheit. Im Archiv bleibt die Erfassung schreibgeschützt.
- Playbook-Vorlagen speichern eine Kopie der Begriffe für Offense oder Defense mit dem gewählten Coverage-Typ. Der Aufruf lässt Gegenseite, Spieler, Uhr, Ergebnis, Richtung und Notiz unverändert. Neue Spielzüge und die spätere Bearbeitung des Begriffskatalogs verändern frühere Einträge nicht.
- „Auslagern“ nimmt nur gewählte Archivspiele auf. Vor dem Entfernen vergleicht die App die wieder eingelesene Datei mit der erwarteten Auswahl und dem aktuellen Archiv. Bei Fehlern bleiben die Daten erhalten. Eine Archivdatei lässt sich über „Übertragen“ wieder einlesen. Nur die vollständige JSON-Sicherung ersetzt den gesamten Arbeitsbereich.

## Optionale spätere Serverarchitektur

`clubs → teams → rosters → games → drives → play_events → player_credits`

Ein serverseitig validiertes Ereignis trägt `event_id`, `game_id`, `revision`, `ruleset_version`, `actor_id`, `device_id`, `recorded_at`, `game_clock`, `before`, `payload` und `after`. Die Statistikprojektion wird deterministisch daraus berechnet. Korrekturen referenzieren ein Originalereignis, statt es unbemerkt zu überschreiben. Der Offline-Client hält eine Outbox; der Server quittiert eindeutige Ereignisse und löst Versionskonflikte explizit auf. Dashboard-Abonnenten erhalten nur bestätigte Projektionen und separat markierte lokale Änderungen.

## Ergänzung vom 22. Oktober 2026

JSON-Sicherungen können mit Vorschau importiert werden. Daten werden strukturell validiert; vor dem Ersetzen bleibt der aktuelle Stand lokal als vorherige Sicherung erhalten. Die Validierung bestätigt keine fachliche NCAA-Richtigkeit fremder Statistiken. Demo und neues Spiel sind bewusst getrennte Aktionen. Details: [Produktqualität](PRODUCT-QUALITY.md).
