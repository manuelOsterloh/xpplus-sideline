import { blankInput, captureKinds, editableInput, fairCatchDistance, initialState, type Play, type PlayInput, type State, type TryChoice } from "./game";
import { validPlayInput } from "./validation";
import type { GameSnapshot } from "./storage";

export const DRAFT_KEY = "sideline-draft";

export interface DraftAnchor {
  anchor: State;
  gameId: string | null;
  playId: string | null;
  pendingId: string | null;
}

export function draftAnchor(state: State, gameId: string | undefined, last?: Play): DraftAnchor {
  return {
    anchor: state,
    gameId: gameId ?? null,
    playId: last?.id ?? null,
    pendingId: last?.autoYardsPending ? last.id : null,
  };
}

export interface SavedDraft extends DraftAnchor {
  input: PlayInput;
  conversion: TryChoice | null;
  pendingSpot: number;
}

function readConversion(value: unknown, twoOnly: boolean): TryChoice | null {
  if (!value || typeof value !== "object") return null;
  const { kind, result, player, target, tryType } = value as Partial<TryChoice>;
  if ((kind !== "pat" && kind !== "two") || (kind === "pat" && twoOnly) ||
    (result !== "good" && result !== "missed")) return null;
  const choice: TryChoice = { kind, result };
  if (typeof player === "string" && /^\d{1,2}$/.test(player)) choice.player = player;
  if (kind === "two" && (tryType === "run" || tryType === "pass")) {
    choice.tryType = tryType;
    if (tryType === "pass" && typeof target === "string" && /^\d{1,2}$/.test(target)) choice.target = target;
  }
  return choice;
}

// A timeout, undo or fresh game can have the same field position and clock.
// Only restore input belonging to this exact snap. Older drafts predate IDs.
export function readDraft(raw: string | null, current: DraftAnchor): SavedDraft | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (!saved || JSON.stringify(saved.anchor) !== JSON.stringify(current.anchor)) return null;
    if ("gameId" in saved) {
      if (saved.gameId !== current.gameId || saved.playId !== current.playId ||
        saved.pendingId !== current.pendingId) return null;
    } else if (current.gameId || current.pendingId) return null;
    if (!saved.input || typeof saved.input !== "object" || Array.isArray(saved.input)) return null;
    const input = editableInput(saved.input);
    if (!validPlayInput(input) || !captureKinds(current.anchor).includes(input.kind)) return null;
    if (input.fairCatchKick && fairCatchDistance(current.anchor) === undefined) return null;
    const conversion = readConversion(saved.conversion, (current.anchor.overtime?.round || 0) >= 2);
    const pendingSpot = current.pendingId && Number.isInteger(saved.pendingSpot) &&
      saved.pendingSpot >= 1 && saved.pendingSpot <= 99 ? saved.pendingSpot : current.anchor.ball;
    return { ...current, input, pendingSpot, conversion };
  } catch {
    return null;
  }
}

/** A new game always has a draft, even before anyone touches the tablet.
 * Only archive that empty game if the scorer started entering a play. */
export function hasOpeningInput(input: PlayInput, anchor: State) {
  const opening = blankInput();
  if (anchor.phase === "kickoff") opening.kind = "kickoff";
  opening.penaltyTeam = anchor.possession;
  return (Object.keys(opening) as (keyof PlayInput)[])
    .some((key) => JSON.stringify(opening[key]) !== JSON.stringify(input[key]));
}

/** A backup can carry a draft only for its next snap, never a different game. */
export function draftForGame(game: GameSnapshot, raw: string | undefined) {
  if (!raw) return null;
  const last = game.plays.at(-1);
  const state = last?.autoYardsPending ? last.before : game.override ?? last?.after ?? initialState();
  if (state.ended) return null;
  return readDraft(raw, draftAnchor(state, game.gameId, last));
}
