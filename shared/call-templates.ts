import { createId } from "./id";
import { snapOptions, categories, termKey, type CallSide, type CallTags } from "./playbook";

export interface CallTemplate {
  id: string;
  name: string;
  side: CallSide;
  tags: CallTags;
}
export const TEMPLATE_LIMIT = 100;
export const TEMPLATE_NAME = 28;

/** Freeze the chosen terms. Subsequent catalog edits must never silently
 * change a prepared call, a game in progress or a completed play. */
export function callTags(source: CallTags, side: CallSide) {
  const tags: CallTags = {};
  for (const { id, side: unit } of categories) {
    if (side !== unit) continue;
    const value = source[id];
    if (value && value !== "Nicht erfasst") tags[id] = value;
  }
  if (tags.coverage && (source.coverageType === "Man" || source.coverageType === "Zone"))
    tags.coverageType = source.coverageType;
  return tags;
}
function identity(template: Pick<CallTemplate, "side" | "tags">) {
  return JSON.stringify(callTags(template.tags, template.side));
}

export function validTemplates(value: unknown): value is CallTemplate[] {
  if (!Array.isArray(value) || value.length > TEMPLATE_LIMIT) return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  const calls = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
      !["offense", "defense"].includes(item.side) ||
      typeof item.id !== "string" || !item.id || item.id.length > 100 ||
      typeof item.name !== "string" || !item.name.trim() || item.name.length > TEMPLATE_NAME ||
      !item.tags || Array.isArray(item.tags) || typeof item.tags !== "object" ||
      !Object.keys(item.tags).length ||
      !Object.values(item.tags).every((part) => typeof part === "string" && part.trim() && part.length <= 200))
      return false;
    if (item.tags.snap && !snapOptions.some(option => option === item.tags.snap)) return false;
    const clean = callTags(item.tags, item.side);
    if (Object.keys(item.tags).length !== Object.keys(clean).length) return false;
    const name = item.side + ":" + termKey(item.name);
    const call = identity(item);
    if (ids.has(item.id) || names.has(name) || calls.has(call)) return false;
    ids.add(item.id);
    names.add(name);
    calls.add(call);
  }
  return true;
}

export function selectedTemplate(templates: CallTemplate[], source: CallTags, side: CallSide) {
  const key = identity({ tags: source, side });
  return templates.find((item) => item.side === side && identity(item) === key);
}

export function editTemplate(
  templates: CallTemplate[], original: CallTemplate, action: "first" | "remove" | "save",
  change?: { name: string; tags: CallTags },
) {
  const current = templates.find((item) => item.id === original.id);
  if (!current || current.side !== original.side || current.name !== original.name || identity(current) !== identity(original))
    throw new Error("Vorlage wurde geändert. Bitte erneut öffnen.");
  const others = templates.filter((item) => item.id !== original.id);
  if (action === "remove") return others;
  if (action === "first" && !change) return [current, ...others];
  if (!change) throw new Error("Vorlage prüfen.");
  const next = makeTemplate(others, original.side, change.name, change.tags, original.id);
  if (action === "first") return [next, ...others];
  return templates.map((item) => item.id === original.id ? next : item);
}

export function makeTemplate(templates: CallTemplate[], side: CallSide, label: string, source: CallTags, id = createId()) {
  const name = label.trim();
  if (templates.length >= TEMPLATE_LIMIT) throw new Error("Das Playbook hat bereits 100 Vorlagen.");
  if (!name || name.length > TEMPLATE_NAME) throw new Error("Kurzen Vorlagennamen eingeben.");
  const tags = callTags(source, side);
  if (!Object.keys(tags).length) throw new Error("Mindestens einen Begriff auswählen.");
  if (templates.some((item) => item.side === side && termKey(item.name) === termKey(name)))
    throw new Error("Diesen Vorlagennamen gibt es bereits.");
  if (selectedTemplate(templates, tags, side))
    throw new Error("Diese Kombination ist bereits gespeichert.");
  const result = { id, side, name, tags };
  if (!validTemplates([result])) throw new Error("Vorlage prüfen.");
  return result;
}
