import {
  applyPlay,
  takeTimeout,
  type Play,
  type PlayInput,
  type State,
} from "./game";
import { locateAdjustments, type GameAdjustment } from "./play-log";

// Apply only the fields explicitly changed between two recorded situations.
export function carryAdjustments(
  current: State,
  originalAfter: State,
  nextBefore: State,
): State {
  const next = { ...current };
  for (const key of Object.keys({
    ...originalAfter,
    ...nextBefore,
  }) as (keyof State)[]) {
    if (
      JSON.stringify(originalAfter[key]) !== JSON.stringify(nextBefore[key])
    ) {
      if (Object.hasOwn(nextBefore, key)) {
        (next as unknown as Record<string, unknown>)[key] = nextBefore[key];
      } else {
        delete next[key];
      }
    }
  }
  return next;
}

export function reviseGame(
  plays: Play[],
  id: string,
  replacement: PlayInput,
  adjustments: GameAdjustment[],
  override: State | null,
) {
  const index = plays.findIndex((p) => p.id === id);
  if (index < 0) throw new Error("Play nicht gefunden.");
  const revised = plays.slice(0, index);
  const controls = locateAdjustments(plays, adjustments);
  const bySnap = new Map<number, number[]>();
  controls.forEach(({ playCount }, i) => {
    if (playCount === undefined || playCount <= index) return;
    const group = bySnap.get(playCount) ?? [];
    group.push(i);
    bySnap.set(playCount, group);
  });

  let state = plays[index]!.before;
  let originalState = state;
  for (let i = index; i < plays.length; i++) {
    const original = plays[i]!;
    state = carryAdjustments(state, originalState, original.before);
    // Never silently reassign an existing following play to the other team.
    if (i > index && state.possession !== original.before.possession)
      throw new Error(
        `Review verändert Ballbesitz vor Play ${i + 1}. Folgeplays zuerst prüfen.`,
      );
    try {
      const play = applyPlay(
        state,
        i === index ? replacement : original,
        original.id,
      );
      revised.push(play);
      state = play.after;
      originalState = original.after;
      for (const j of bySnap.get(i + 1) ?? []) {
        const control = controls[j]!;
        const before = carryAdjustments(state, originalState, control.before);
        const after = control.timeoutTeam
          ? takeTimeout(before, control.timeoutTeam)
          : carryAdjustments(before, control.before, control.after);
        controls[j] = { ...control, before, after };
        state = after;
        originalState = control.after;
      }
    } catch (e) {
      throw new Error(`Review bei Play ${i + 1}: ${(e as Error).message}`);
    }
  }
  return {
    plays: revised,
    adjustments: controls,
    override: override
      ? carryAdjustments(state, originalState, override)
      : null,
  };
}

export function revisePlay(
  plays: Play[],
  id: string,
  replacement: PlayInput,
): Play[] {
  return reviseGame(plays, id, replacement, [], null).plays;
}
