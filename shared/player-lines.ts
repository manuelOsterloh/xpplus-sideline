import { defenseBox, kickingBox, offenseBox, recoveryBox, returnBox } from "./analysis";
import { conversionBox } from "./conversions";
import type { Play, Team } from "./game";
import type { StoredPlayer } from "./storage";

export type Unit = "offense" | "defense" | "special";
const byNumber = <T extends { number: string }>(rows: T[]) =>
  new Map(rows.map((p) => [p.number, p]));

/** The same set of single-game credits feeds both player exports and season totals.
 * Keep plays per unit. A returner can also catch a pass on the same game day. */
export function gamePlayers(plays: Play[], roster: StoredPlayer[], team: Team) {
  const offense = byNumber(offenseBox(plays, roster, team));
  const defense = byNumber(defenseBox(plays, roster, team));
  const returns = returnBox(plays).filter((r) => r.team === team);
  const kicks = byNumber(kickingBox(plays, team));
  const conversions = byNumber(conversionBox(plays, team).players);
  const recoveries = byNumber(recoveryBox(plays, team));
  const numbers = new Set([...offense.keys(), ...defense.keys(), ...kicks.keys(),
    ...recoveries.keys(), ...conversions.keys(), ...returns.map((r) => r.number)]);
  const order = new Map(plays.map((p, index) => [p, index]));

  return [...numbers].sort((a, b) => Number(a) - Number(b)).flatMap((number) => {
    const o = offense.get(number);
    const d = defense.get(number);
    const runs = returns.filter((r) => r.number === number);
    const k = kicks.get(number);
    const recovery = recoveries.get(number);
    const c = conversions.get(number);
    if (!o?.group.length && !d?.group.length && !runs.length && !k && !recovery && !c) return [];
    const player = o || d;
    const special = new Set([...(k?.group ?? []), ...(c?.group ?? []), ...(recovery?.group ?? []),
      ...runs.flatMap((r) => r.group)]);
    const groups = {
      offense: o?.group ?? [],
      defense: d?.group ?? [],
      special: [...special].sort((a, b) => order.get(a)! - order.get(b)!),
    };
    const stats = {
      completions: o?.completions ?? 0, attempts: o?.attempts ?? 0, passYards: o?.passYards ?? 0,
      rushAtt: o?.rushAtt ?? 0, rushYards: o?.rushYards ?? 0, receptions: o?.receptions ?? 0, recYards: o?.recYards ?? 0,
      passTD: o?.passTD ?? 0, intercepted: o?.intercepted ?? 0, rushTD: o?.rushTD ?? 0,
      targets: o?.targets ?? 0, recTD: o?.recTD ?? 0,
      solo: d?.solo ?? 0, assists: d?.assists ?? 0, sacks: d?.sacks ?? 0, tfl: d?.tfl ?? 0,
      interceptions: d?.interceptions ?? 0, forced: d?.forced ?? 0, recoveries: d?.recoveries ?? 0,
      breakups: d?.breakups ?? 0, hurries: d?.hurries ?? 0, blocks: d?.blocks ?? 0,
      sackYards: d?.sackYards ?? 0, tflYards: d?.tflYards ?? 0,
      returns: runs.reduce((n, r) => n + r.attempts, 0), returnYards: runs.reduce((n, r) => n + r.yards, 0),
      returnTD: runs.reduce((n, r) => n + r.td, 0),
      fg: k?.fg ?? 0, fgAtt: k?.fgAtt ?? 0, longest: k?.longest ?? null,
      pat: k?.pat ?? 0, patAtt: k?.patAtt ?? 0, punts: k?.punts ?? 0, puntYards: k ? k.puntYards : 0,
      inside20: k?.inside20 ?? 0, kickoffs: k?.kickoffs ?? 0, touchbacks: k?.touchbacks ?? 0,
      two: c?.two ?? 0, twoAtt: c?.twoAtt ?? 0, run: c?.run ?? 0, runAtt: c?.runAtt ?? 0,
      pass: c?.pass ?? 0, passAtt: c?.passAtt ?? 0, catches: c?.catches ?? 0,
      defKick: c?.defKick ?? 0, defKickAtt: c?.defKickAtt ?? 0,
      defTurnover: c?.defTurnover ?? 0, defTurnoverAtt: c?.defTurnoverAtt ?? 0, points: c?.points ?? 0,
      muffs: recovery?.muffs ?? 0, lost: recovery?.lost ?? 0, kickRecoveries: recovery?.recoveries ?? 0,
      kickBlocks: recovery?.blocks ?? 0,
      patBlocks: recovery?.group.filter((p) => p.kind === "pat" && p.blockedBy === number).length ?? 0,
    };
    return [{
      number, team, playerId: player?.playerId, name: player?.name ?? "", position: player?.position ?? "",
      groups, stats,
    }];
  });
}

export type PlayerLine = ReturnType<typeof gamePlayers>[number];
export type PlayerStats = PlayerLine["stats"];
