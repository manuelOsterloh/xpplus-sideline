import { editableInput, type Play, type PlayInput } from "./game";

/** Only ordinary scrimmage plays can be inferred from the next line of scrimmage.
 * Returns, penalties and scores need their own explicit rulings. */
export function canInferYardage(input: PlayInput): boolean {
  return ["run", "pass", "sack", "kneel"].includes(input.kind) &&
    input.result === "normal" && !input.throwaway &&
    !input.penalties?.length && !input.laterals?.length && !input.returns?.length;
}

export function inferYardage(play: Play, spot: number): PlayInput {
  if (!play.autoYardsPending || !canInferYardage(play)) throw new Error("Kein offener Raumgewinn vorhanden.");
  if (!Number.isInteger(spot) || spot < 1 || spot > 99) throw new Error("Ballposition prüfen.");
  const yards = spot - play.before.ball;
  if (["sack", "kneel"].includes(play.kind) && yards > 0) throw new Error("Hier sind nur Verlust oder null Yards möglich.");
  return { ...editableInput(play), yards, creditedYards: null, autoYardsPending: false };
}
