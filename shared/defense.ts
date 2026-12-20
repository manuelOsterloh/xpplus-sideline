import type { PlayInput } from "./game";

/** NCAA statistics manual, section 16. A completed pass can end behind
 * the line as well. A loss and an assigned tackler are both necessary. */
export function tackleLoss(play: PlayInput) {
  if (!play.tackler || play.yards >= 0 || play.autoYardsPending) return 0;
  if (play.kind === "run" || play.kind === "sack" ||
    (play.kind === "pass" && !play.throwaway && !["incomplete", "interception"].includes(play.result)))
    return -play.yards;
  return 0;
}

/** Two assisted tackles are worth half each. Loss yardage stays integral.
 * On an odd loss, the scorer chooses which player receives the extra yard. */
export function lossYards(play: PlayInput, number: string) {
  const yards = tackleLoss(play);
  if (!number || !yards || (play.tackler !== number && play.assist !== number)) return 0;
  if (!play.assist) return yards;
  const extra = play.lossExtraToAssist ? play.assist : play.tackler;
  return Math.floor(yards / 2) + (number === extra ? yards % 2 : 0);
}

export function passBreakup(play: PlayInput, number: string) {
  if (!number || play.kind !== "pass" || play.throwaway ||
    !["incomplete", "interception"].includes(play.result)) return false;
  if (play.result === "interception" && play.interceptor === number) return false;
  return play.breakup === number || play.secondBreakup === number;
}
