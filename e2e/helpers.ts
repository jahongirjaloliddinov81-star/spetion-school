import { expect, type Page } from "@playwright/test";

export const PASSWORD = "SpetionDemo#2026";
export type DemoRole = "student" | "teacher" | "parent" | "director" | "admin";

export async function login(page: Page, role: DemoRole) {
  await page.context().clearCookies();
  await page.context().addCookies([{ name: "spetion_locale", value: "en", url: page.url().startsWith("http") ? page.url() : "http://localhost:3000" }]);
  await page.goto("/login");
  await page.getByLabel("Login or email").fill(`${role}@demo.spetion.uz`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/portal/);
  // demo users default to Uzbek; force English for stable selectors
  await page.context().addCookies([{ name: "spetion_locale", value: "en", url: "http://localhost:3000" }]);
}

/** Collects browser console errors and failed (5xx) responses during a test. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    // Realtime websocket is not part of the local test stack
    if (/realtime|websocket|WebSocket/i.test(text)) return;
    errors.push(text);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  return { assertClean: () => expect(errors, errors.join("\n")).toEqual([]) };
}

export async function noHorizontalOverflow(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw, `page is ${sw}px wide in a ${iw}px viewport`).toBeLessThanOrEqual(iw + 1);
}
