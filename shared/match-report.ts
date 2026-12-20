import { defenseBox, offenseBox } from "./analysis";
import { scoringSummary } from "./drives";
import { clockLabel, statisticalPlays, teamStats, type Play, type Team } from "./game";
import { translate, type MidfieldLocale } from "./i18n";
import { periodText } from "./play-report";
import { gameScore, type SeasonGame } from "./season";
import type { GameSnapshot, StoredPlayer } from "./storage";

type Source = SeasonGame & Pick<GameSnapshot, "roster">;
type Leader = Pick<StoredPlayer, "name" | "number"> & { line: string };
type Row = [string, string | number];

function leaders(plays: Play[], roster: StoredPlayer[], team: Team) {
  const offense = offenseBox(plays, roster, team);
  const defense = defenseBox(plays, roster, team);
  // Only rank participants with an actual recorded contribution. An unused
  // player with zero yards must not beat a ball carrier with negative yards.
  function best<P extends Pick<StoredPlayer, "name" | "number">>(
    players: P[], value: (player: P) => number, line: (player: P) => string,
  ): Leader | null {
    const player = players.filter((p) => p.number).sort((a, b) =>
      value(b) - value(a) || Number(a.number) - Number(b.number))[0];
    return player ? { name: player.name, number: player.number, line: line(player) } : null;
  }
  return [
    best(offense.filter((p) => p.attempts), (p) => p.passYards,
      (p) => p.completions + "/" + p.attempts + " · " + p.passYards + " Yds · " + p.passTD + " TD"),
    best(offense.filter((p) => p.rushAtt || p.rushYards || p.rushTD), (p) => p.rushYards,
      (p) => p.rushAtt + " Att · " + p.rushYards + " Yds · " + p.rushTD + " TD"),
    best(offense.filter((p) => p.receptions || p.recYards || p.recTD), (p) => p.recYards,
      (p) => p.receptions + " Rec · " + p.recYards + " Yds · " + p.recTD + " TD"),
    best(defense.filter((p) => p.solo || p.assists), (p) => p.solo + p.assists,
      (p) => p.solo + " Solo · " + p.assists + " Ast"),
  ];
}

// Produce a point-in-time sheet. Later changes in another tab cannot mix a
// new score into an older box score, and notes, play calls and bios stay out.
export function matchReport(game: Source, season: string, locale: MidfieldLocale) {
  const { plays, club, roster } = game;
  const state = gameScore(game);
  const t = (source: string) => translate(locale, source);
  const score = scoringSummary(plays, state);
  const columns = score.columns.slice(0, 4).map(({ label, started, home, away }) =>
    ({ label, home: started ? String(home) : "-", away: started ? String(away) : "-" }));
  const overtime = score.columns.slice(4);
  if (overtime.length) {
    const points = (team: Team) => overtime.reduce((n, period) => n + period[team], 0);
    columns.push({ label: "OT", home: String(points("home")), away: String(points("away")) });
  }
  const { home, away } = score.adjustment;
  if (home || away) {
    const signed = (n: number) => n > 0 ? "+" + n : String(n);
    columns.push({ label: "+/-", home: signed(home), away: signed(away) });
  }
  const decimals = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ratio = (value: number, tries: number) => tries ? value + " / " + tries : "-";
  const values = (team: Team) => {
    const s = teamStats(plays, team);
    const kicks = statisticalPlays(plays).filter((p) => p.before.possession === team && p.kind === "fieldgoal");
    const offense: Row[] = [
      ["Total Yards", s.yards], ["Spielzüge", s.plays],
      ["Yards pro Spielzug", s.plays ? decimals.format(Number(s.ypp)) : "-"],
      ["First Downs", s.firstDowns], ["Rushing Yards", s.rushYards], ["Läufe", s.rushAttempts],
      ["Passing Yards", s.passYards], ["Cmp / Att / INT", [s.completions, s.attempts, s.interceptions].join(" / ")],
      ["Explosive Plays", s.explosive], ["Turnovers", s.turnovers],
    ];
    const situations: Row[] = [
      ["3rd Down", ratio(s.thirdMade, s.thirdAttempts)], ["4th Down", ratio(s.fourthMade, s.fourthAttempts)],
      ["Red Zone", ratio(s.redzoneScored, s.redzone)], ["Strafen / Yards", s.penaltyCount + " / " + s.penaltyYards],
      ["Field Goals", ratio(kicks.filter((p) => p.result === "good").length, kicks.length)],
      ["Punts / Yards", s.punts ? s.punts + " / " + (s.unmeasuredPunts ? "?" : s.puntYards) : "-"],
      ["Kick Return Yards", s.kickReturnYards], ["Punt Return Yards", s.puntReturnYards],
      ["Ballbesitzzeit", s.timeRecorded ? (s.timeEstimated ? "≈ " : "") + clockLabel(s.possession) : "-"],
      ["Zeiten erfasst", ratio(s.timeRecorded, s.timePlays)],
    ];
    return { offense, situations, leaders: leaders(plays, roster, team), stats: s };
  };
  const a = values("home");
  const b = values("away");
  const comparison = (first: Row[], second: Row[]) =>
    first.map(([name, value], i) => ({ label: t(name), home: value, away: second[i]![1] }));
  const notes: string[] = [];
  if (plays.at(-1)?.autoYardsPending)
    notes.push(t("Der letzte Spielzug wartet auf den Spot und ist noch nicht gewertet."));
  if (home || away) notes.push(t("+/- zeigt Punkte aus manuellen Änderungen am Spielstand."));
  if (overtime.length > 1) notes.push(translate(locale, "OT fasst {count} Verlängerungen zusammen.", { count: overtime.length }));
  if ([a, b].some(({ stats }) => stats.timeRecorded < stats.timePlays))
    notes.push(t("Ballbesitzzeit nur für Spielzüge mit Zeitangabe."));
  if (a.stats.timeEstimated || b.stats.timeEstimated) notes.push(t("≈ enthält geschätzte Zeiten."));
  if (a.stats.unmeasuredPunts || b.stats.unmeasuredPunts) notes.push(t("? zeigt eine fehlende Punt-Distanz."));
  const status = [
    game.isDemo ? t("Demospiel") : "",
    t(state?.ended ? "Endstand" : "Zwischenstand"),
    state && !state.ended ? periodText(state) : "",
    state && !state.ended && !state.overtime ? clockLabel(state.clock) : "",
  ].filter(Boolean).join(" · ");
  return {
    season, locale, status, demo: game.isDemo, notes,
    date: game.playedOn && !game.isDemo ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" })
      .format(new Date(game.playedOn + "T12:00:00Z")) : "",
    club: { ...club }, columns, total: score.total,
    tables: [
      { title: t("Offense"), rows: comparison(a.offense, b.offense) },
      { title: t("Spielsituationen"), rows: comparison(a.situations, b.situations) },
    ],
    leaders: ["Passing", "Rushing", "Receiving", "Tackles"]
      .map((label, i) => ({ label: t(label), home: a.leaders[i], away: b.leaders[i] })),
  };
}
export type MatchReportData = ReturnType<typeof matchReport>;
