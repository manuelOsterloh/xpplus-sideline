import { recoveryYards } from "./fumbles";
import { lossYards, tackleLoss } from "./defense";
import { defensiveAttempt } from "./conversions";
import { creditedReturns, distanceUnknown, rushAfterBlock } from "./kicks";
import { gamePlayers, type PlayerStats } from "./player-lines";
import type { SeasonPlayer } from "./season-players";
import type { SeasonStats } from "./season";
import type { StoredPlayer } from "./storage";
import { clockLabel, teamStats, timeRecorded, type Play } from "./game";
import { translate, type MidfieldLocale } from "./i18n";

const columns = {
  de: "Quarter,Uhr,Team,Down,Distanz,Ballposition,Spieltyp,Yards,Spieler,Zielspieler,Ergebnis,Formation,Richtung,Air Yards,Tackler,Assist,Notiz,Personnel,Motion,Tag,Konzept,Alignment,Coverage,Coverage-Typ,Blitz,Stunt,Zeit geschätzt,Interceptor,Fumble erzwungen von,Ball gesichert von,Pass abgewehrt von,Overtime,Returns,Laterals,Strafen,Zählt für Statistik,Throwaway,Hashmark,Erfasste Play Clock (Sek.),QB Hurry,Block durch,Spielzeit (Sek.),Ballposition offen,Fair Catch Kick,Fangposition,Recovery-Team,Folgespot,Muff durch,Erste Berührung,Muff ohne Return,Blocktyp,Lauf nach Block ab,Lauf nach Block (Yds),Gewertete Returns,2P-Typ,Try-Return,Try-Return durch,Try-Return (Yds),Team-Kick,Zweiter Pass Breakup,Grounding erzwungen,TFL-Yards Tackler,TFL-Yards Assist,Fumble-Sicherung,Fumble bei,Sicherung oder Aus bei,Mitspieler-Yards,Kickoff ins Aus,Snap,Audible vorher,Erfasst von",
  en: "Quarter,Clock,Team,Down,Distance,Spot,Type,Yards,Player,Target,Result,Formation,Direction,AirYards,Tackler,Assist,Note,Personnel,Motion,Tag,Concept,Alignment,Coverage,CoverageType,Blitz,Stunt,TimeEstimated,Interceptor,ForcedBy,RecoveredBy,Breakup,Overtime,Returns,Laterals,Penalties,CountsStats,Throwaway,Hash,Recorded Play Clock (sec.),QB Hurry,BlockedBy,Elapsed (sec.),SpotPending,FairCatchKick,CatchSpot,RecoveryTeam,ReturnSpot,MuffedBy,FirstTouch,MuffNoReturn,BlockType,RushAfterBlockFrom,RushAfterBlockYards,CreditedReturns,TwoPointType,DefensiveTry,TryReturner,TryReturnYards,TeamKick,SecondBreakup,ForcedGrounding,TackleLossYards,AssistLossYards,FumbleRetention,FumbleSpot,RecoveryOrOutSpot,TeammateYards,KickoffOut,Snap,AudibleFrom,RecordedBy",
};

export function csvCell(value: unknown) {
  const text = String(value);
  const protectedText =
    typeof value === "string" && /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + protectedText.replace(/"/g, '""') + '"';
}

// Keep enum codes and nested ruling records stable for analysis tools.
export function buildGameCsv(
  plays: Play[],
  club: { short: string; opponentShort: string },
  locale: MidfieldLocale,
) {
  let content =
    columns[locale] +
    "\n" +
    plays
      .map((p) =>
        [
          p.before.quarter,
          clockLabel(p.before.clock),
          p.before.possession,
          p.before.down,
          p.before.distance,
          p.before.ball,
          p.kind,
          p.autoYardsPending || distanceUnknown(p) ? "" : p.yards,
          p.player,
          p.target,
          p.result,
          p.formation === "Nicht erfasst" ? "" : p.formation,
          translate(locale, p.direction),
          p.airYards ?? "",
          p.tackler,
          p.assist,
          p.note,
          p.personnel || "",
          p.motion || "",
          p.tag || "",
          p.concept || "",
          p.alignment || "",
          p.coverage || "",
          p.coverageType || "",
          p.blitz || "",
          p.stunt || "",
          p.timeEstimated || false,
          p.interceptor || "",
          p.forcedBy || "",
          p.recoveredBy || "",
          p.breakup || "",
          p.before.overtime?.round || "",
          JSON.stringify(p.returns || []),
          JSON.stringify(p.laterals || []),
          JSON.stringify(p.penalties || []),
          !p.autoYardsPending && p.countsStats !== false,
          !!p.throwaway,
          p.before.hash ?? "",
          p.before.playClock ?? "",
          p.hurry || "",
          p.blockedBy || "",
          timeRecorded(p) ? p.elapsed : "",
          !!p.autoYardsPending,
          !!p.fairCatchKick,
          p.result === "faircatch" ? p.fairCatchSpot ?? p.returnSpot : "",
          p.recoveryTeam ?? "",
          ["blocked", "onside", "muff"].includes(p.result) ? p.returnSpot : "",
          p.muffedBy ?? "",
          p.muffSpot ?? "",
          p.result === "muff" ? !!p.muffNoReturn : "",
          p.blockType ?? "",
          p.blockRunFrom ?? "",
          rushAfterBlock(p) ?? "",
          JSON.stringify(p.countsStats === false ? [] : creditedReturns(p)),
          p.tryType ?? "", defensiveAttempt(p) ?? "", p.tryReturner ?? "", p.tryReturnYards ?? "",
          p.teamKick ? true : "",
          p.secondBreakup ?? "", p.pressureGrounding ? true : "",
          p.countsStats !== false && tackleLoss(p) ? lossYards(p, p.tackler) : "",
          p.countsStats !== false && tackleLoss(p) && p.assist ? lossYards(p, p.assist) : "",
          p.keptFumble?.kind ?? "", p.keptFumble?.spot ?? "", p.keptFumble?.recoveredAt ?? "",
          p.countsStats !== false && p.keptFumble?.kind === "teammate" ? recoveryYards(p) : "",
          p.kickOut ?? "", p.snap ?? "", p.audibleFrom ?? "", p.recordedBy ?? "",
        ]
          .map(csvCell)
          .join(","),
      )
      .join("\n");
  const home = teamStats(plays, "home"),
    away = teamStats(plays, "away");
  content +=
    "\n\n" +
    (locale === "de" ? "Statistik" : "Statistic") +
    "," +
    csvCell(club.short) +
    "," +
    csvCell(club.opponentShort) +
    "\n" +
    [
      [
        locale === "de" ? "Yards gesamt" : "Total Yards",
        home.yards,
        away.yards,
      ],
      ["Passing Yards", home.passYards, away.passYards],
      ["Rushing Yards", home.rushYards, away.rushYards],
      [
        locale === "de" ? "Yards pro Spielzug" : "Yards per Play",
        home.ypp,
        away.ypp,
      ],
      [translate(locale, "Success Rate"), home.success, away.success],
      ["First Downs", home.firstDowns, away.firstDowns],
      ["First Downs " + translate(locale, "durch Lauf"), home.rushingFirstDowns, away.rushingFirstDowns],
      ["First Downs " + translate(locale, "durch Pass"), home.passingFirstDowns, away.passingFirstDowns],
      ["First Downs " + translate(locale, "durch Strafe"), home.penaltyFirstDowns, away.penaltyFirstDowns],
      [translate(locale, "Turnovers"), home.turnovers, away.turnovers],
      ["3rd Down", home.thirdMade + "/" + home.thirdAttempts, away.thirdMade + "/" + away.thirdAttempts],
      ["4th Down", home.fourthMade + "/" + home.fourthAttempts, away.fourthMade + "/" + away.fourthAttempts],
      ["Red Zone", home.redzoneScored + "/" + home.redzone, away.redzoneScored + "/" + away.redzone],
      [translate(locale, "Strafen / Yards"), home.penaltyCount + "/" + home.penaltyYards, away.penaltyCount + "/" + away.penaltyYards],
      [translate(locale, "Erfasste Possession-Zeit"), home.timeRecorded ? clockLabel(home.possession) : "", away.timeRecorded ? clockLabel(away.possession) : ""],
      [translate(locale, "Zeiten erfasst"), home.timeRecorded + "/" + home.timePlays, away.timeRecorded + "/" + away.timePlays],
      [translate(locale, "Zeiten geschätzt"), home.timeEstimated, away.timeEstimated],
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\n");
  return content;
}

function playerColumns(locale: MidfieldLocale) {
  return locale === "de"
    ? ["Team", "Nummer", "Name", "Position", "Pässe komplett", "Passversuche", "Pass-Yards", "Läufe", "Lauf-Yards", "Fänge", "Receiving Yards", "Solo", "Assists", "Defense Sacks", "TFL", "INT", "FF", "FR", "PBU", "Hurries", "Blocks", "Returns", "Return-Yards", "Return-TD",
      "Pass-TD", "INT geworfen", "Lauf-TD", "Targets", "Receiving TD", "FG erzielt", "FG-Versuche", "Längstes FG",
      "PAT erzielt", "PAT-Versuche", "Punts", "Punt-Yards", "Inside 20", "Kickoffs", "Kickoff-Touchbacks",
      "2P erzielt", "2P-Versuche", "2P per Lauf", "2P-Läufe", "2P per Pass", "2P-Pässe", "2P-Fänge",
      "Def. Try nach Kick erzielt", "Def. Try nach Kick", "Def. Try nach Ballverlust erzielt", "Def. Try nach Ballverlust", "Zusatzpunkte",
      "Muffs", "Muffs verloren", "Kick gesichert", "Sack-Yards", "TFL-Yards", "Verteidigte Pässe"]
    : ["Team", "Number", "Name", "Position", "Completions", "Pass attempts", "Passing yards", "Carries", "Rushing yards", "Receptions", "Receiving yards", "Solo", "Assists", "Defensive sacks", "TFL", "INT", "FF", "FR", "PBU", "Hurries", "Blocks", "Returns", "Return yards", "Return TD",
      "Passing TD", "INT thrown", "Rushing TD", "Targets", "Receiving TD", "FG made", "FG attempts", "Longest FG",
      "PAT made", "PAT attempts", "Punts", "Punt yards", "Inside 20", "Kickoffs", "Kickoff touchbacks",
      "2P made", "2P attempts", "2P runs made", "2P run attempts", "2P passes made", "2P pass attempts", "2P catches",
      "Defensive kick returns made", "Defensive kick try attempts", "Defensive turnover returns made", "Defensive turnover try attempts", "Extra points scored",
      "Muffs", "Lost muffs", "Kick recoveries", "Sack yards", "TFL yards", "Passes defended"];
}

function playerValues(p: PlayerStats) {
  return [
    p.completions, p.attempts, p.passYards, p.rushAtt, p.rushYards, p.receptions, p.recYards,
    p.solo, p.assists, p.sacks, p.tfl, p.interceptions, p.forced, p.recoveries, p.breakups, p.hurries,
    p.blocks + p.patBlocks, p.returns, p.returnYards, p.returnTD, p.passTD, p.intercepted, p.rushTD, p.targets, p.recTD,
    p.fg, p.fgAtt, p.longest ?? "", p.pat, p.patAtt, p.punts, p.puntYards ?? "", p.inside20, p.kickoffs, p.touchbacks,
    p.two, p.twoAtt, p.run, p.runAtt, p.pass, p.passAtt, p.catches, p.defKick, p.defKickAtt, p.defTurnover, p.defTurnoverAtt,
    p.points, p.muffs, p.lost, p.kickRecoveries, p.sackYards, p.tflYards, p.interceptions + p.breakups,
  ];
}

/** A single flat table for spreadsheet analysis. Both teams use the same period. */
export function buildPlayerCsv(
  plays: Play[], roster: StoredPlayer[], club: { short: string; opponentShort: string },
  locale: MidfieldLocale,
) {
  const rows: (string | number)[][] = [playerColumns(locale)];
  for (const team of ["home", "away"] as const) {
    for (const p of gamePlayers(plays, roster, team)) {
      rows.push([team === "home" ? club.short : club.opponentShort, p.number, p.name, p.position, ...playerValues(p.stats)]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

/** No internal IDs, profile bios or private notes leave the stats report. */
export function buildSeasonPlayerCsv(year: string, players: SeasonPlayer[], locale: MidfieldLocale) {
  const intro = locale === "de"
    ? ["Saison", "Spiele mit Werten", "Trikotnummern", "Einzelspiel", "Spieldatum", "Gegner"]
    : ["Season", "Games with stats", "Jersey numbers", "Single game only", "Game date", "Opponent"];
  const rows: (string | number)[][] = [[...intro, ...playerColumns(locale)]];
  for (const p of players) {
    const game = p.records[0]!.game;
    rows.push([year, p.records.length, p.numbers.map((number) => "#" + number).join(" / "),
      Number(!p.linked), p.records.length === 1 ? game.playedOn ?? "" : "",
      p.records.length === 1 ? game.club.opponent : "",
      game.club.short, p.number, p.name, p.position, ...playerValues(p.stats)]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

/** One row per team per completed match. Keep attempts for weighted season rates. */
export function buildSeasonCsv(year: string, report: SeasonStats, locale: MidfieldLocale) {
  const rows: (string | number)[][] = [locale === "de"
    ? ["Saison", "Spiel", "Spieldatum", "Team", "Gegner", "Punkte", "Gegenpunkte", "OT", "Spielzüge", "Yards",
      "Passversuche", "Pässe komplett", "Pass-Yards", "Läufe", "Lauf-Yards", "First Downs", "Ballverluste",
      "3. Down erfolgreich", "3. Down gesamt", "4. Down erfolgreich", "4. Down gesamt",
      "Red Zone mit Punkten", "Red Zone gesamt", "Explosive Plays", "Strafen", "Straf-Yards"]
    : ["Season", "Game", "Game date", "Team", "Opponent", "Points", "Points allowed", "OT", "Plays", "Yards",
      "Pass attempts", "Completions", "Passing yards", "Carries", "Rushing yards", "First downs", "Turnovers",
      "Third downs converted", "Third down attempts", "Fourth downs converted", "Fourth down attempts",
      "Red zone scores", "Red zone trips", "Explosive plays", "Penalties", "Penalty yards"]];
  for (const [index, game] of report.games.entries()) {
    for (const side of ["home", "away"] as const) {
      const stats = game[side];
      const { name, opponent } = game.club;
      rows.push([
        year, index + 1, game.date ?? "", side === "home" ? name : opponent, side === "home" ? opponent : name,
        game.score[side], game.score[side === "home" ? "away" : "home"], game.score.overtime?.round ?? 0,
        stats.plays, stats.yards, stats.attempts, stats.completions, stats.passYards, stats.rushAttempts, stats.rushYards,
        stats.firstDowns, stats.turnovers, stats.thirdMade, stats.thirdAttempts, stats.fourthMade, stats.fourthAttempts,
        stats.redzoneScored, stats.redzone, stats.explosive, stats.penaltyCount, stats.penaltyYards,
      ]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
