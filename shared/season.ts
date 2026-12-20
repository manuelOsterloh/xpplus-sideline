import type { ArchivedGame, GameSnapshot } from "./storage";
import { teamStats } from "./game";

export type SeasonGame = Pick<GameSnapshot, "plays" | "club" | "playedOn" | "isDemo" | "override"> &
  Partial<Pick<GameSnapshot, "roster">>;
type Match = { game: SeasonGame };

export function gameScore(game: Pick<GameSnapshot, "plays" | "override">) {
  const last = game.plays.at(-1);
  return last?.autoYardsPending ? last.before : game.override ?? last?.after;
}

// A saved half or an interrupted game is useful for review, but it does not
// belong in the win/loss record or the points for completed games.
export function seasonRecord(games: Match[]) {
  const record = { final: 0, wins: 0, losses: 0, draws: 0, pointsFor: 0, pointsAgainst: 0 };
  for (const { game } of games) {
    const score = gameScore(game);
    if (!score?.ended || game.isDemo) continue;
    record.final++;
    if (score.home === score.away) record.draws++;
    else if (score.home > score.away) record.wins++;
    else record.losses++;
    record.pointsFor += score.home;
    record.pointsAgainst += score.away;
  }
  return record;
}

export function archiveFilename(item: ArchivedGame) {
  const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 20);
  const { short, opponentShort } = item.game.club;
  return ["midfield", item.season, safe(short), safe(opponentShort),
    safe(item.game.playedOn ?? item.archivedAt.slice(0, 10)), safe(item.id.slice(0, 8))].filter(Boolean).join("-") + ".csv";
}

const statKeys = [
  "yards", "plays", "passYards", "rushYards", "attempts", "completions", "rushAttempts",
  "firstDowns", "turnovers", "explosive", "penaltyCount", "penaltyYards",
  "thirdMade", "thirdAttempts", "fourthMade", "fourthAttempts", "redzone", "redzoneScored",
] as const;
type Total = Record<(typeof statKeys)[number], number>;
function emptyTotals(): Total {
  return Object.fromEntries(statKeys.map((key) => [key, 0])) as Total;
}

/** Calculate drives within each game. A new match starts its drive numbering at one. */
export function seasonStats(matches: Match[]) {
  const sums = { home: emptyTotals(), away: emptyTotals() };
  const games = matches.flatMap(({ game }) => {
    const score = gameScore(game);
    if (!score?.ended || game.isDemo) return [];
    const result = {
      date: game.playedOn, club: game.club, score,
      home: teamStats(game.plays, "home"), away: teamStats(game.plays, "away"),
    };
    for (const key of statKeys) {
      sums.home[key] += result.home[key];
      sums.away[key] += result.away[key];
    }
    return [result];
  });
  return { games, sums };
}
export type SeasonStats = ReturnType<typeof seasonStats>;
