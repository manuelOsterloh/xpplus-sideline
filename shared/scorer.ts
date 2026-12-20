/** A scorer identifies their entries on a shared device. Credentials live
 * separately from game data and never travel with a game backup. */
export interface Scorer { name: string; club: string }
interface DeviceAccount extends Scorer { salt: string; verifier: string }
function key(name: string) {
  return "midfield-scorer-v1:" + name.trim().normalize("NFKC").toLowerCase();
}
async function verifier(password: string, salt: string) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 600000,
  }, material, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
export async function registerScorer(storage: Storage, profile: Scorer, password: string): Promise<Scorer> {
  const name = profile.name.trim();
  const club = profile.club.trim();
  if (!name || name.length > 48 || club.length > 60 || password.length < 8 || password.length > 128)
    throw new Error("Name und mindestens 8 Zeichen für das Passwort eingeben.");
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const account: DeviceAccount = { name, club, salt, verifier: await verifier(password, salt) };
  if (storage.getItem(key(name)) !== null) throw new Error("Dieser Profilname ist bereits vergeben.");
  storage.setItem(key(name), JSON.stringify(account));
  return { name, club };
}
export async function signInScorer(storage: Storage, name: string, password: string): Promise<Scorer> {
  const account: DeviceAccount | null = JSON.parse(storage.getItem(key(name)) ?? "null");
  if (!account || typeof account.name !== "string" || account.name.length > 48 ||
      key(name) !== key(account.name) || typeof account.club !== "string" || typeof account.salt !== "string" ||
      await verifier(password, account.salt) !== account.verifier) throw new Error("Name oder Passwort stimmt nicht.");
  return { name: account.name, club: account.club };
}
