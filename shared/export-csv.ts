import { clockLabel, teamStats, type Play } from "./game";
import { translate, type MidfieldLocale } from "./i18n";

const columns = {
  de: "Quarter,Uhr,Team,Down,Distanz,Ballposition,Spieltyp,Yards,Spieler,Zielspieler,Ergebnis,Formation,Richtung,Air Yards,Tackler,Assist,Notiz,Personnel,Motion,Tag,Konzept,Alignment,Coverage,Coverage-Typ,Blitz,Stunt,Zeit geschätzt,Interceptor,Fumble erzwungen von,Ball gesichert von,Pass abgewehrt von,Overtime,Returns,Laterals,Strafen,Zählt für Statistik,Throwaway,Hashmark,Erfasste Play Clock (Sek.)",
  en: "Quarter,Clock,Team,Down,Distance,Spot,Type,Yards,Player,Target,Result,Formation,Direction,AirYards,Tackler,Assist,Note,Personnel,Motion,Tag,Concept,Alignment,Coverage,CoverageType,Blitz,Stunt,TimeEstimated,Interceptor,ForcedBy,RecoveredBy,Breakup,Overtime,Returns,Laterals,Penalties,CountsStats,Throwaway,Hash,Recorded Play Clock (sec.)",
};

function csvCell(value: unknown) {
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
          p.yards,
          p.player,
          p.target,
          p.result,
          p.formation,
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
          p.countsStats !== false,
          !!p.throwaway,
          p.before.hash ?? "",
          p.before.playClock ?? "",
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
      [translate(locale, "Turnovers"), home.turnovers, away.turnovers],
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\n");
  return content;
}
