/**
 * Login names. The administrator signs in with a real e-mail; everyone else gets a
 * login (e.g. "aziza.karimova") and a password from the administrator. Supabase Auth
 * needs an e-mail, so a login is stored as an internal address that never receives mail.
 */
export const LOGIN_DOMAIN = "spetion.internal";
export const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

/** "Aziza" / "aziza.karimova" → auth e-mail; a real e-mail is returned as is (lower-case). Null when invalid. */
export function toAuthEmail(identifier: string): string | null {
  const v = identifier.trim().toLowerCase();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200 ? v : null;
  return LOGIN_RE.test(v) ? `${v}@${LOGIN_DOMAIN}` : null;
}

export function isLoginEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${LOGIN_DOMAIN}`);
}

const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", қ: "q", л: "l", м: "m",
  н: "n", о: "o", ў: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ҳ: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sh",
  ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya",
};

/** Suggests a login from a full name: "Aziza Karimova" → "aziza.karimova", "O‘tkir G‘ulomov" → "otkir.gulomov". */
export function suggestLogin(fullName: string): string {
  const latin = fullName.toLowerCase()
    .replace(/[ʻʼ‘’'`ʻʼ]/g, "")
    .split("").map((ch) => CYRILLIC[ch] ?? ch).join("")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const parts = latin.split(/[^a-z0-9]+/).filter(Boolean).slice(0, 2);
  return parts.join(".").slice(0, 32);
}

/** A strong, readable password (no 0/O, 1/l/I) that is easy to copy from a printout. */
export function generatePassword(length = 10): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
