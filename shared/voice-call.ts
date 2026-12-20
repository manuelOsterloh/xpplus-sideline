import { categories, snapOptions, type CallEntry, type CallSide, type CallTags } from "./playbook";
import type { CallTemplate } from "./call-templates";

function words(text: string) {
  return text.toLowerCase().normalize("NFKC").replace(/[^\p{L}\d]+/gu, " ").trim()
    .replace(/\b(ten|zehn|eleven|elf|twelve|zwölf|twenty one|twenty two|einundzwanzig|zweiundzwanzig|one|two|three|four|zero|eins|zwei|drei|vier|null)\b/g,
      (word) => numbers[word]!);
}
const numbers: Record<string, string> = {
  ten: "10", zehn: "10", eleven: "11", elf: "11", twelve: "12", zwölf: "12",
  "twenty one": "21", einundzwanzig: "21", "twenty two": "22", zweiundzwanzig: "22",
  one: "1", eins: "1", two: "2", zwei: "2", three: "3", drei: "3", four: "4", vier: "4", zero: "0", null: "0",
};

// Only propose known calls. Consume longer names first so e.g. "Inside Zone"
// cannot also set a separate "Zone" term. An exact template name wins.
export function recognizeCall(text: string, side: CallSide, entries: CallEntry[], templates: CallTemplate[]) {
  const spoken = words(text);
  if (!spoken) return {};
  const preset = templates.find(item => item.side === side && words(item.name) === spoken);
  if (preset) return { ...preset.tags };
  const eligible = new Set(categories.filter(item => item.side === side).map(item => item.id));
  const options: Pick<CallEntry, "category" | "name" | "coverageType">[] =
    side === "offense" ? snapOptions.map(name => ({ category: "snap", name })) : [];
  options.push(...entries.filter(entry => eligible.has(entry.category)));
  const tags: CallTags = {};
  let remaining = " " + spoken + " ";
  for (const { entry, key } of options.map(entry => ({ entry, key: words(entry.name) }))
    .sort((a, b) => b.key.length - a.key.length)) {
    if (!key || !remaining.includes(" " + key + " ")) continue;
    remaining = remaining.replace(" " + key + " ", " ");
    if (tags[entry.category]) continue;
    tags[entry.category] = entry.name;
    if (entry.category === "coverage") tags.coverageType = entry.coverageType ?? "";
  }
  return tags;
}
