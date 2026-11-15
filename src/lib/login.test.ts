import { describe, expect, it } from "vitest";
import { generatePassword, isLoginEmail, suggestLogin, toAuthEmail } from "./login";

describe("login names", () => {
  it("turns a login into the internal sign-in address and keeps real e-mails", () => {
    expect(toAuthEmail("  Aziza.Karimova ")).toBe("aziza.karimova@spetion.internal");
    expect(toAuthEmail("Admin@Gmail.com")).toBe("admin@gmail.com");
    expect(isLoginEmail("aziza.karimova@spetion.internal")).toBe(true);
    expect(isLoginEmail("admin@gmail.com")).toBe(false);
  });
  it("rejects invalid logins", () => {
    for (const bad of ["ab", "-start", "has space", "x".repeat(33), "bad/char", "name@", ""]) expect(toAuthEmail(bad)).toBeNull();
  });
  it("suggests logins from Uzbek (Latin and Cyrillic) and Russian names", () => {
    expect(suggestLogin("Aziza Karimova")).toBe("aziza.karimova");
    expect(suggestLogin("O‘tkir G‘ulomov")).toBe("otkir.gulomov");
    expect(suggestLogin("Шоҳруҳ Қодиров")).toBe("shohruh.qodirov");
    expect(suggestLogin("Мария Ивановна Петрова")).toBe("mariya.ivanovna");
  });
  it("generates readable passwords without look-alike characters", () => {
    const p = generatePassword(12);
    expect(p).toHaveLength(12);
    expect(p).not.toMatch(/[0O1lI]/);
  });
});
