import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { backupName, exportReceipt, readReceipt } from "../shared/backup-receipt";

test("backup receipts use the actual UTF-8 bytes and do not store names or notes", async () => {
  const data = '{"name":"Müller","note":"Coach 🏈"}';
  const at = Date.now();
  const receipt = await exportReceipt(data, at);
  assert.deepEqual(receipt, {
    at, bytes: Buffer.byteLength(data), digest: createHash("sha256").update(data).digest("hex"),
  });
  assert.deepEqual(readReceipt(JSON.stringify({ ...receipt, name: "Müller" })), receipt);
  assert.notEqual((await exportReceipt(data + "\n", at)).digest, receipt.digest);
});

test("receipt parsing tolerates unavailable hashes but rejects corrupt data", () => {
  const valid = { at: 123, bytes: 42 };
  assert.deepEqual(readReceipt(JSON.stringify(valid)), { ...valid, digest: undefined });
  for (const raw of [null, "{", "null", "[]", ...[
    { at: 0 }, { at: 9e15 }, { bytes: 0 }, { bytes: 1.2 }, { digest: "x" }, { digest: null },
  ].map(patch => JSON.stringify({ ...valid, ...patch }))]) assert.equal(readReceipt(raw), null);
});

test("game backups get short local filenames even when a club enters a path", () => {
  const date = new Date(2026, 9, 1, 5, 6, 7);
  assert.equal(backupName("../HBG", date), "midfield-hbg-2026-10-01-050607.json");
  assert.equal(backupName("*", date), "midfield-2026-10-01-050607.json");
});
