import { gamePlayers, type PlayerLine, type PlayerStats, type Unit } from "./player-lines";
import { gameScore, type SeasonGame } from "./season";

interface Appearance {
  game: SeasonGame;
  line: PlayerLine;
}

function totals(records: Appearance[]) {
  const values = records.map(({ line }) => line.stats);
  const sum = { ...values[0]! };
  for (const key of Object.keys(sum) as (keyof PlayerStats)[]) {
    if (key === "longest") {
      const made = values.filter((stats) => stats.fg);
      sum.longest = !made.length || made.some((stats) => stats.longest === null)
        ? null : Math.max(...made.map((stats) => stats.longest!));
    } else if (key === "puntYards" && values.some((stats) => stats.puntYards === null)) {
      sum.puntYards = null;
    } else {
      sum[key] = values.reduce((n, stats) => n + (stats[key] ?? 0), 0);
    }
  }
  return sum;
}

/** Never identify a person by a name or jersey. A roster entry that was
 * removed and recreated is distinct, even if its display values are identical. */
export function seasonPlayers(matches: { game: SeasonGame }[]) {
  const cohorts = new Map<string, Appearance[]>();
  const final = matches.filter(({ game }) => !game.isDemo && gameScore(game)?.ended)
    .sort((a, b) => (b.game.playedOn ?? "").localeCompare(a.game.playedOn ?? ""));
  for (const [index, { game }] of final.entries()) {
    for (const line of gamePlayers(game.plays, game.roster ?? [], "home")) {
      // Unassigned actions and team-only credits are not individual records.
      if (!/^\d{1,3}$/.test(line.number)) continue;
      const key = line.playerId ?? index + ":" + line.number;
      const records = cohorts.get(key) ?? [];
      records.push({ game, line });
      cohorts.set(key, records);
    }
  }
  return [...cohorts.values()].map((records, index) => {
    const { line } = records[0]!;
    return {
      key: String(index),
      name: line.name, team: line.team, position: line.position, number: line.number,
      numbers: [...new Set(records.map((r) => r.line.number))],
      linked: !!line.playerId, stats: totals(records), records,
    };
  });
}
export type SeasonPlayer = ReturnType<typeof seasonPlayers>[number];

export function unitRows(players: SeasonPlayer[], unit: Unit) {
  return players.flatMap((p) => {
    const matches = p.records.filter(({ line }) => line.groups[unit].length);
    if (!matches.length) return [];
    return [{
      ...p.stats, number: p.number, position: p.position, name: p.name, team: p.team,
      statKey: p.key, appearances: matches.length,
      group: matches.flatMap(({ line }) => line.groups[unit]),
    }];
  }).sort((a, b) => b.group.length - a.group.length || Number(a.number) - Number(b.number));
}
