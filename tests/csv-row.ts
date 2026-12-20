import assert from "node:assert/strict";

/** Look up the exported play by column name. Adding a column must not hide a
 * shifted value, nor should it require rewriting unrelated positional tests. */
export function csvRow(csv: string, index = 0) {
  const [header, ...rows] = csv.split(/\n(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const keys = header!.split(",").map((key) => key.replace(/^"|"$/g, ""));
  const cells = [...rows[index]!.matchAll(/(?:^|,)"((?:[^"]|"")*)"(?=,|$)/g)];
  assert.equal(cells.length, keys.length);
  assert.equal(new Set(keys).size, keys.length);
  return Object.fromEntries(keys.map((key, i) => [key, cells[i]![1]!.replaceAll('""', '"')]));
}
