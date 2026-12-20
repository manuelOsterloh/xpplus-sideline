import type { Play, PlayInput, Team } from "./game";

export const snapOptions = ["Shotgun", "Under Center", "Wildcat"] as const;

export type Category =
  | "snap"
  | "personnel"
  | "formation"
  | "motion"
  | "tag"
  | "concept"
  | "alignment"
  | "coverage"
  | "blitz"
  | "stunt";
export interface CallEntry {
  id: string;
  category: Category;
  name: string;
  coverageType?: "Man" | "Zone";
}
export const categories: {
  id: Category;
  name: string;
  side: "offense" | "defense";
}[] = [
  { id: "personnel", name: "Personnel", side: "offense" },
  { id: "snap", name: "Snap", side: "offense" },
  { id: "formation", name: "Formation", side: "offense" },
  { id: "motion", name: "Motion", side: "offense" },
  { id: "concept", name: "Konzept", side: "offense" },
  { id: "tag", name: "Tag", side: "offense" },
  { id: "alignment", name: "Front / Alignment", side: "defense" },
  { id: "coverage", name: "Coverage", side: "defense" },
  { id: "blitz", name: "Blitz", side: "defense" },
  { id: "stunt", name: "D-Line Stunt", side: "defense" },
];
export type CallTags = Partial<Pick<PlayInput, Category | "coverageType">>;
export function describeCall(play: CallTags, side: "offense" | "defense") {
  return categories
    .filter((category) => category.side === side)
    .map((category) => play[category.id])
    .filter((value) => value && value !== "Nicht erfasst")
    .filter((value, i, terms) => !(value === "Shotgun" && play.snap === value && i !== terms.indexOf(value)))
    .join(" · ");
}

export const defaultPlaybook = (): CallEntry[] =>
  Object.entries({
    personnel: ["10", "11", "12", "21", "22"],
    formation: [
      "Shotgun",
      "Trips Right",
      "Trips Left",
      "Pistol",
      "I-Formation",
      "Empty",
    ],
    motion: ["Zac", "Zip", "Jet", "Orbit"],
    tag: ["X Out", "Z Fade", "H Slant", "RPO"],
    concept: [
      "Inside Zone",
      "Outside Zone",
      "Power",
      "Counter",
      "Mesh",
      "Four Verticals",
      "Flood",
      "Stick",
    ],
    alignment: ["3–3", "3–4", "4–3", "4–2–5", "Bear"],
    coverage: [
      "Cover 0",
      "Cover 1",
      "Cover 2",
      "Cover 3",
      "Cover 4",
      "Cover 6",
    ],
    blitz: ["Mike", "Will", "Sam", "Double A", "Corner", "Safety"],
    stunt: ["Texas", "TEX", "EX", "Nose Loop", "Tackle Twist", "Pirate"],
  }).flatMap(([category, names]) =>
    names.map((name, index) => ({
      id: `${category}-${index}`,
      category: category as Category,
      name,
      ...(category === "coverage"
        ? { coverageType: index < 2 ? ("Man" as const) : ("Zone" as const) }
        : {}),
    })),
  );

export type CallSide = (typeof categories)[number]["side"];
export const MAX_PLAYBOOK_ENTRIES = 2000;
export const MAX_CALL_NAME = 50;
export const QUICK_CALLS = 8;

/** Copy only tags from this unit. Never reuse a result, player, direction or time. */
export function applyCall(draft: PlayInput, side: CallSide, previous?: CallTags) {
  for (const { id, side: unit } of categories) {
    if (unit !== side) continue;
    const value = previous?.[id];
    draft[id] = value && value !== "Nicht erfasst" ? value : "";
  }
  if (side === "defense") draft.coverageType = draft.coverage ? previous?.coverageType ?? "" : "";
}

export function latestCall(plays: Play[], possession: Team, side: CallSide) {
  for (let i = plays.length - 1; i >= 0; --i) {
    const play = plays[i]!;
    if (play.before.possession === possession && !play.autoYardsPending &&
      play.countsStats !== false && ["run", "pass", "sack"].includes(play.kind) &&
      describeCall(play, side)) return play;
  }
}

export function termKey(text: string) {
  return text.toLowerCase().trim().replace(/\s+/g, " ").normalize("NFC");
}
function searchKey(value: string) {
  return termKey(value).normalize("NFD").replace(/\p{M}/gu, "").replace(/[-–—\s]/g, "");
}
export function findCalls(entries: CallEntry[], query: string) {
  const match = searchKey(query);
  if (!match) return entries;
  return entries.filter((entry) => searchKey(entry.name).includes(match) ||
    (entry.coverageType && searchKey(entry.coverageType).includes(match)));
}

// Show a selected historical tag even after a rename, deletion or a long list.
// It can still be deselected without silently changing the pending play.
export function quickCalls(entries: CallEntry[], selected: string) {
  const shortlist = entries.slice(0, QUICK_CALLS);
  const extra = !!selected && selected !== "Nicht erfasst" &&
    !shortlist.some((item) => item.name === selected);
  if (extra && shortlist.length === QUICK_CALLS) shortlist.pop();
  return { shortlist, extra };
}

export function planCallNames(entries: CallEntry[], category: Category, text: string, editing?: string) {
  const seen = new Set(entries.filter((item) => item.category === category && item.id !== editing)
    .map((item) => termKey(item.name)));
  const names: string[] = [];
  let duplicates = 0;
  let error = "";
  for (const line of text.split(/\r\n?|\n/)) {
    const name = line.trim();
    if (!name) continue;
    if (name.length > MAX_CALL_NAME) { error = "Ein Begriff darf höchstens 50 Zeichen haben."; break; }
    if (termKey(name) === "nicht erfasst") { error = "Dieser Begriff ist für fehlende Angaben reserviert."; break; }
    const key = termKey(name);
    if (seen.has(key)) { duplicates++; continue; }
    names.push(name);
    seen.add(key);
  }
  if (!error && !names.length) error = duplicates ? "Dieser Begriff existiert bereits." : "Bitte einen Begriff eingeben.";
  if (!error && entries.length + names.length - (editing ? 1 : 0) > MAX_PLAYBOOK_ENTRIES)
    error = "Das Playbook ist voll. Entferne zuerst ungenutzte Begriffe.";
  return { names, duplicates, error };
}

export type CallEdit = "remove" | "first" | CallEntry;
export function editCall(entries: CallEntry[], original: CallEntry, edit: CallEdit) {
  const index = entries.findIndex((entry) => entry.id === original.id && entry.category === original.category &&
    entry.name === original.name && entry.coverageType === original.coverageType);
  if (index < 0) throw new Error("Der Begriff wurde inzwischen geändert. Öffne ihn erneut.");
  const next = entries.slice();
  if (edit === "first") {
    const first = next.findIndex((entry) => entry.category === original.category);
    next.splice(first, 0, ...next.splice(index, 1));
  } else if (edit === "remove") next.splice(index, 1);
  else next[index] = edit;
  return next;
}
