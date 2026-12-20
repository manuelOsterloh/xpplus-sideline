import type { Team } from "./game";

export const playerPositions = [
  "QB",
  "RB",
  "WR",
  "TE",
  "OL",
  "DL",
  "LB",
  "CB",
  "S",
  "K",
  "P",
  "LS",
  "ATH",
] as const;
export interface PlayerProfile {
  name: string;
  number: string;
  position: string;
  bio: string;
}
export interface TeamProfile {
  city: string;
  league: string;
}
export interface PlayerInvite {
  id: string;
  team: Team;
}
export interface ProfileDirectory {
  teams: Partial<Record<Team, TeamProfile>>;
  invites: PlayerInvite[];
}
export const emptyProfileDirectory = (): ProfileDirectory => ({
  teams: {},
  invites: [],
});
export interface ProfileReply {
  kind: "player";
  id: string;
  player: PlayerProfile;
}
type IncomingProfile = { kind: "invite"; id: string; teamName: string } | ProfileReply;
const validInviteId = (id: unknown): id is string =>
  typeof id === "string" && /^[\da-f]{32}$/i.test(id);
const isText = (value: unknown, length: number): value is string =>
  typeof value === "string" && value.length <= length;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
export function validProfileDirectory(
  value: unknown,
): value is ProfileDirectory {
  if (
    !isRecord(value) ||
    !isRecord(value.teams) ||
    !Array.isArray(value.invites)
  )
    return false;
  return (
    Object.entries(value.teams).every(
      ([team, profile]) =>
        (team === "home" || team === "away") &&
        isRecord(profile) &&
        isText(profile.city, 80) &&
        isText(profile.league, 80),
    ) &&
    value.invites.length <= 500 &&
    value.invites.every(
      (invite) =>
        isRecord(invite) &&
        validInviteId(invite.id) &&
        (invite.team === "home" || invite.team === "away"),
    ) &&
    new Set(value.invites.map((i) => i.id)).size === value.invites.length
  );
}

export function validPlayerProfile(value: unknown): value is PlayerProfile {
  return (
    isRecord(value) &&
    isText(value.name, 60) &&
    !!value.name.trim() &&
    isText(value.number, 2) &&
    /^\d{1,2}$/.test(value.number) &&
    playerPositions.some((position) => position === value.position) &&
    isText(value.bio, 240)
  );
}
export function createInvite(team: Team): PlayerInvite {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  return { id, team };
}
export function profileLink(base: string, data: IncomingProfile): string {
  const url = new URL(base);
  url.search = "";
  const fields = new URLSearchParams();
  if (data.kind === "invite") {
    fields.set("midfield-invite", data.id);
    fields.set("team", data.teamName);
  } else {
    fields.set("midfield-player", data.id);
    for (const key of ["name", "number", "position", "bio"] as const)
      fields.set(key, data.player[key]);
  }
  url.hash = fields.toString();
  return url.href;
}
export function readProfileHash(hash: string): IncomingProfile | null {
  if (!/^#midfield-(?:invite|player)=/.test(hash)) return null;
  const invalid = () => new Error("Dieser Profillink ist ungültig.");
  if (hash.length > 8000) throw invalid();
  const fields = new URLSearchParams(hash.slice(1));
  if (fields.has("midfield-invite") && fields.has("midfield-player")) throw invalid();
  for (const field of ["midfield-invite", "midfield-player", "team", "name", "number", "position", "bio"])
    if (fields.getAll(field).length > 1) throw invalid();
  if (fields.has("midfield-invite")) {
    const id = fields.get("midfield-invite");
    const teamName = fields.get("team");
    if (!validInviteId(id) || !isText(teamName, 200) || !teamName.trim())
      throw invalid();
    return { kind: "invite", id, teamName };
  }
  const id = fields.get("midfield-player");
  const player = {
    name: fields.get("name"),
    number: fields.get("number"),
    position: fields.get("position"),
    bio: fields.get("bio"),
  };
  if (!validInviteId(id) || !validPlayerProfile(player)) throw invalid();
  return { kind: "player", id, player };
}
/** An installed app may have different storage from the browser that opened
 * a message. Read the reply locally without following the pasted URL. */
export function readProfileReply(value: string, appUrl: string, directory: ProfileDirectory, team: Team) {
  const invalid = () => new Error("Bitte den vollständigen Profillink des Spielers einfügen.");
  if (!value.trim() || value.length > 10000) throw invalid();
  let reply: IncomingProfile | null;
  try {
    const url = new URL(value.trim());
    const base = new URL(appUrl);
    if (url.origin !== base.origin || url.pathname !== base.pathname || url.username || url.password)
      throw invalid();
    reply = readProfileHash(url.hash);
  } catch {
    throw invalid();
  }
  if (reply?.kind !== "player") throw invalid();
  const id = reply.id;
  const invitation = directory.invites.find((invite) => invite.id === id);
  if (!invitation) throw new Error("Diese Einladung ist auf diesem Gerät nicht offen.");
  if (invitation.team !== team) throw new Error("Dieser Profillink gehört zum anderen Team.");
  return reply;
}

export function invitedRosterPlayer(
  directory: ProfileDirectory,
  roster: { team: Team; number: string }[],
  id: string,
  player: PlayerProfile,
) {
  const invite = directory.invites.find((i) => i.id === id);
  if (!invite)
    throw new Error("Diese Einladung ist auf diesem Gerät nicht offen.");
  if (!validPlayerProfile(player)) throw new Error("Spielerprofil prüfen.");
  if (roster.length >= 500) throw new Error("Der Kader ist voll.");
  if (
    roster.some(
      (p) =>
        p.team === invite.team && Number(p.number) === Number(player.number),
    )
  )
    throw new Error("Diese Trikotnummer ist bereits vergeben.");
  return {
    name: player.name.trim(),
    number: player.number,
    position: player.position,
    bio: player.bio.trim(),
    team: invite.team,
  };
}
