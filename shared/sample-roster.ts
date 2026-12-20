import type { StoredPlayer } from "./storage";

const samples: StoredPlayer[] = [
  { number: "12", name: "Max Weber", position: "QB", team: "home" },
  { number: "22", name: "Leon Fischer", position: "RB", team: "home" },
  { number: "81", name: "Tom Schneider", position: "WR", team: "home" },
  { number: "11", name: "Ben Wagner", position: "WR", team: "home" },
  { number: "3", name: "Jan Becker", position: "K", team: "home" },
  { number: "54", name: "Paul Hoffmann", position: "LB", team: "home" },
  { number: "7", name: "Tim Müller", position: "QB", team: "away" },
  { number: "24", name: "Jonas Klein", position: "RB", team: "away" },
  { number: "10", name: "Luca Wolf", position: "WR", team: "away" },
  { number: "18", name: "Felix Braun", position: "WR", team: "away" },
  { number: "9", name: "Finn Koch", position: "K", team: "away" },
  { number: "44", name: "Noah Hartmann", position: "LB", team: "away" },
];

export function sampleRoster(): StoredPlayer[] {
  return samples.map((player) => ({ ...player }));
}

/** Used only inside a demo. Keep new, edited or renumbered profiles. */
export function isSample(player: StoredPlayer) {
  return !player.bio && samples.some((sample) =>
    sample.team === player.team && sample.name === player.name &&
    sample.number === player.number && sample.position === player.position);
}
