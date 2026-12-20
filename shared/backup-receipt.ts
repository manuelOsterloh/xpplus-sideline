/** A receipt records the start of a download, not successful delivery. It
 * contains neither names nor game data. A comparison is local to this device. */
export interface ExportReceipt {
  at: number;
  bytes: number;
  digest?: string;
}

export const RECEIPT_KEY = "midfield-json-export";

export function readReceipt(raw: string | null): ExportReceipt | null {
  if (!raw) return null;
  try {
    const { at, bytes, digest } = JSON.parse(raw);
    if (!Number.isSafeInteger(at) || at < 1 || !Number.isFinite(new Date(at).getTime()) ||
      !Number.isSafeInteger(bytes) || bytes < 1 ||
      (digest !== undefined && (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)))) return null;
    return { at, bytes, digest };
  } catch {
    return null;
  }
}

export async function exportReceipt(text: string, at: number): Promise<ExportReceipt> {
  const data = new TextEncoder().encode(text);
  const receipt: ExportReceipt = { at, bytes: data.byteLength };
  try {
    if (globalThis.crypto?.subtle) {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
      receipt.digest = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // An insecure origin or a disabled Web Crypto API must not block export.
  }
  return receipt;
}

export function backupName(short: string, now: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  const clock = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join("");
  const team = short.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 12);
  return ["midfield", team, day, clock].filter(Boolean).join("-") + ".json";
}
