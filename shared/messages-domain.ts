// Keep stored values and the rule engine's messages stable across language changes.
// Translate them at the UI boundary, including errors raised while reading older backups.
export const domainMessages: Record<string, string> = {
  "Angaben zum Zusatzversuch prüfen.": "Check the conversion details.",
  "Team-Kick nur bei erfolglosem Kick.": "Only unsuccessful kicks can be charged to the team.",
  "Recovery nach Block prüfen.": "Check who recovered the blocked kick.",
  "Lauf nach Block muss an oder hinter der Line beginnen.": "The run after a block must start at or behind the line of scrimmage.",
  "Fair Catch Kick nur direkt nach einem Fair Catch möglich.": "A Fair Catch Kick is only available immediately after a fair catch.",
  "Fair Catch Kick erst ab der Saison 2026 möglich.": "Fair Catch Kicks are available from the 2026 season.",
  "Spielzug oder Spielsituation prüfen.": "Check the play and game situation.",
  "Dieser Spielzug wurde in einem anderen Tab geändert. Review erneut öffnen.": "Another tab changed this play. Reopen the review.",
  Entwurf: "Draft",
  Lauf: "Run",
  Strafe: "Penalty",
  Extrapunkt: "Extra point",
  Links: "Left",
  Mitte: "Middle",
  Rechts: "Right",
  "Nicht erfasst": "Not recorded",
  Konzept: "Concept",

  "Overtime erst nach Q4 bei Gleichstand starten. Offene Conversion oder Verlängerung beenden.":
    "Start overtime when the score is tied at the end of Q4. Complete any pending try or untimed down first.",
  "Kein Timeout verfügbar.": "No timeouts remaining.",
  "Offenen Spielzug beenden. Nach Q4 bei Gleichstand Overtime wählen.":
    "Complete the pending play. If the score is tied after Q4, select overtime.",
  "Das Spiel ist beendet.": "The game has ended.",
  "Ganze Zahlen eingeben.": "Enter whole numbers.",
  "Conversions laufen ohne Spieluhr.":
    "The game clock does not run during a try.",
  "Zeit oder Ballspot prüfen.": "Check the time or ball spot.",
  "Bitte zuerst das nächste Quarter starten.": "Start the next quarter first.",
  "Play passt nicht zur Phase. Ab OT2 ist ein 2-Point-Try Pflicht.":
    "This play is unavailable in the current phase. A two-point try is required from the second overtime.",
  "Hier sind nur Verlust oder null Yards möglich.":
    "Enter a loss or zero yards for this play.",
  "Ergebnis passt nicht zum Playtyp.":
    "Choose a result that matches the play type.",
  "Air Yards prüfen.": "Check the air yards.",
  "Statistik-Yards prüfen.": "Check the credited yards.",
  "Endpunkt außerhalb des Feldes.": "The end spot is outside the field.",
  "Distanz prüfen.": "Check the distance.",
  "Laterals benötigen einen Lauf oder vollständigen Pass.":
    "Record laterals on a run or a completed pass.",
  "Lateral-Spieler und Yards ergänzen.":
    "Enter the player and yards for the lateral.",
  "Muff: Erste Berührung jenseits der Line erfassen.": "Muff: record first contact beyond the line of scrimmage.",
  "Beim Muff erste Berührung und Endpunkt verwenden.": "For a muff, use the first touch and end spot.",
  "Erste Berührung prüfen.": "Check the spot of the first touch.",
  "Recovery-Team auswählen.": "Select the team that recovered the ball.",
  "Onside-Recovery zuordnen.":
    "Select the team that recovered the onside kick.",
  "Muff: Recovery des kickenden Teams jenseits der Line erfassen.":
    "For a muff, record the kicking team's recovery beyond the line of scrimmage.",
  "Fair-Catch-Spot prüfen.": "Check the fair catch spot.",
  "Return passt nicht zum Ergebnis.":
    "Choose a return that matches the play result.",
  "Return-Spots müssen zwischen 0 und 100 liegen.":
    "Return spots must be between 0 and 100.",
  "Nach einem Score ist kein Return möglich.":
    "A return cannot continue after a score.",
  "Ein weiterer Ballwechsel benötigt einen Fumble.":
    "Record a fumble for another change of possession.",
  "Die Return-Spots müssen aneinander anschließen.":
    "Start each return at the previous return's end spot.",
  "Weitergabe als Lateral markieren.": "Mark the transfer as a lateral.",
  "Ersten Return dem empfangenden Team und passenden Typ zuordnen.":
    "Assign the first return to the receiving team and choose the matching return type.",
  "Recovery nach dem letzten Fumble ergänzen.":
    "Record the recovery after the last fumble.",
  "Foul nach Ballwechsel benötigt einen Return oder Turnover.":
    "Record a return or turnover before adding a foul after a change of possession.",
  "Straf-Yards oder Enforcement-Spot prüfen.":
    "Check the penalty yardage or enforcement spot.",
  "Strafe endet an einer Goalline. Half-Distance oder Safety wählen.":
    "The penalty reaches a goal line. Choose half the distance or a safety.",
  "OT-Strafe: Half Distance prüfen.":
    "Check half-distance enforcement for the overtime penalty.",
  "Play nicht gefunden.": "Play not found.",
  "Zuerst nachfolgende Plays zurücknehmen.": "Undo subsequent plays first.",
  "Spiel erst nach Q4 beenden. Offene Plays abschließen; bei Gleichstand Overtime starten.":
    "Finish the game after Q4. Complete any pending plays and start overtime if the score is tied.",
  "Review-Grund ergänzen.": "Enter a reason for the correction.",
  "Spielsituation prüfen: Ballspot 1–99, Down 1–4, gültige Distanz und Quarterzeit.":
    "Check the game situation. Enter a ball spot from 1–99, a down from 1–4, a valid distance and a valid quarter time.",
  "Raumgewinn für diesen Spielzug direkt eingeben.": "Enter the yardage for this play directly.",

  "Lokal gespeichert": "Saved on this device",
  "Nicht gespeichert": "Not saved",
  "Speicher prüfen": "Check storage",
  "Der Browser konnte die Änderungen nicht speichern. JSON sichern, Speicherplatz prüfen und erneut versuchen. Diese Ansicht enthält weiterhin deine Änderungen.":
    "Your browser could not save these changes. Back up the game as JSON, check available storage and try again. Your changes are still available here.",
  "Wiederherstellen fehlgeschlagen. Der bisherige Spielstand bleibt erhalten. Speicherplatz prüfen und erneut versuchen.":
    "Restore failed. Your current game is still available. Check available storage and try again.",
  "Gespeicherte Daten sind nicht lesbar. Sie bleiben unverändert erhalten. Original sichern und eine gültige Sicherung laden oder ein neues Spiel starten.":
    "The saved data could not be read. The original data is intact. Save a copy of the original, then load a valid backup or start a new game.",
  "Sicherung ist kein lesbares JSON. Die vorhandenen Daten bleiben erhalten.":
    "The backup is not valid JSON. Your current data is unchanged.",

  "Offline · bereit": "Offline · ready",
  "Offline · ungesichert": "Offline · not ready",
  "Offline bereit": "Offline ready",
  "Update bereit": "Update available",
  Entwicklung: "Development",
  "Offline laden…": "Preparing offline mode…",
  "Update fehlgeschlagen. Erneut versuchen.": "Update failed. Try again.",
  "Offline nicht verfügbar": "Offline mode unavailable",
  Vollständig: "Complete",
  Unvollständig: "Incomplete",
  "Offline-Paket unvollständig": "Offline files incomplete",
  "Offline-Setup fehlgeschlagen": "Offline setup failed",
  "App-Paket anfordern": "Requesting app files",
  "App-Paket laden": "Downloading app files",
  "App-Paket prüfen": "Checking app files",
  Initialisierung: "Initializing",
};

const backupFields: Record<string, string> = {
  "Datei ist zu groß": "file is too large",
  "Dateiformat oder Version": "file format or version",
  "Spiel-ID": "game ID",
  Entwurf: "draft",
  Spieldatum: "game date",
  Spielzüge: "plays",
  "Demo-Kennzeichnung": "demo flag",
  Spielsituation: "game situation",
  Club: "club",
  Clubnamen: "club names",
  Clubfarben: "club colors",
  Clublogo: "club logo",
  Kader: "roster",
  "doppelte Spielerkennung": "duplicate player identity",
  "doppelte Trikotnummern": "duplicate jersey numbers",
  Einstellungen: "settings",
  Playbook: "playbook",
  Spielkorrekturen: "game adjustments",
  "Review-Verlauf": "review history",
  "offene Ballposition": "pending ball spot",
  Saison: "season",
  Spielarchiv: "game archive",
  Archivspiel: "archived game",
  "doppelte Archivspiele": "duplicate archived games",
  Teamprofile: "team profiles",
};

export function translateDomain(source: string, messages = domainMessages): string {
  if (Object.hasOwn(messages, source)) return messages[source]!;
  const backup =
    /^Sicherung ungültig: (.+)\. Die vorhandenen Daten bleiben erhalten\.$/.exec(
      source,
    );
  if (backup && Object.hasOwn(backupFields, backup[1]!))
    return `Invalid backup: ${backupFields[backup[1]!]}. Your current data is unchanged.`;

  const possession =
    /^Review verändert Ballbesitz vor Play (\d+)\. Folgeplays zuerst prüfen\.$/.exec(
      source,
    );
  if (possession)
    return `This correction changes possession before play ${possession[1]}. Review subsequent plays first.`;
  const review = /^Review bei Play (\d+): (.+)$/.exec(source);
  if (review)
    return `Review at play ${review[1]}: ${Object.hasOwn(messages, review[2]!) ? messages[review[2]!] : review[2]}`;
  return source;
}
