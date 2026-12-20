import type { Play, PlayInput, State } from "./game";

/** Both spots are measured from the offense's goal. When the ball goes out
 * between the goal lines, recoveredAt is the point where it crossed the sideline. */
export interface KeptFumble {
  kind: "teammate" | "out";
  spot: number;
  recoveredAt: number;
}

export function validFumble(value: unknown): value is KeptFumble {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { kind, spot, recoveredAt } = value as KeptFumble;
  return (kind === "teammate" || kind === "out") &&
    Number.isInteger(spot) && spot >= 0 && spot < 100 &&
    Number.isInteger(recoveredAt) && (kind === "out" ? recoveredAt > 0 && recoveredAt < 100
      : recoveredAt >= 0 && recoveredAt <= 100);
}

export function fumbler(p: PlayInput) {
  return p.laterals?.at(-1)?.player ?? (p.kind === "pass" ? p.target : p.player);
}

export function sameFumbler(p: PlayInput) {
  return p.keptFumble?.kind === "teammate" && !!p.recoveredBy && !!fumbler(p) &&
    Number(p.recoveredBy) === Number(fumbler(p));
}

/** Rules 7-2-2-a and 7-2-4-b. Only an offensive fumble before a change of
 * possession, never a fumble by the return team. */
export function deadBallSpot(state: State, f?: KeptFumble) {
  if (!f) return;
  if (f.kind === "out" || state.down === 4) return Math.min(f.spot, f.recoveredAt);
  if (f.recoveredAt === 100) return 100;
}

/** New lost-fumble captures link the advance to the first opponent
 * recovery. A later return, exchange or penalty is a separate segment. */
export function recoverySpot(p: PlayInput) {
  const first = p.returns?.[0];
  if (p.result === "fumble" && p.recoveryAtEnd && first?.type === "fumble" && p.creditedYards == null)
    return 100 - first.from;
}

export function resolveFumble(p: PlayInput, before: State) {
  const recoveredAt = recoverySpot(p);
  if (recoveredAt !== undefined) p.yards = recoveredAt - before.ball;
  const f = p.keptFumble;
  if (f === undefined) return;
  if (!validFumble(f) || p.result !== "fumble-kept" || !["pass", "run", "sack"].includes(p.kind))
    throw new Error("Fumble und Recovery prüfen.");
  if (sameFumbler(p)) throw new Error("Für die Recovery einen anderen Spieler wählen.");
  if (f.kind === "out") p.recoveredBy = "";
  const stop = deadBallSpot(before, f);
  if (stop !== undefined) {
    p.yards = stop - before.ball;
    p.creditedYards = null;
  }
}

/** Statistics Manual §13. No second attempt or reception. For a recovery
 * behind the line, only the gain beyond the line or an additional loss
 * belongs to the teammate. The fumbler takes the balance. */
export function recoveryYards(play: Pick<Play, "before" | "yards" | "keptFumble">) {
  const f = play.keptFumble;
  if (f?.kind !== "teammate" || play.before.down === 4) return 0;
  const at = f.recoveredAt - play.before.ball;
  if (at > 0 || play.yards < at) return play.yards - at;
  return Math.max(0, play.yards);
}
