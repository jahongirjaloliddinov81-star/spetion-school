import { expect, test } from "@playwright/test";
import { noHorizontalOverflow, watchErrors } from "./helpers";

test("public website renders, switches language and protects the portal", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  for (const id of ["about", "programmes", "teachers", "news", "gallery", "contact"]) await expect(page.locator(`#${id}`)).toBeAttached();
  await page.getByRole("combobox", { name: /language|til|язык/i }).first().selectOption("ru");
  await expect(page.locator("h1")).toHaveText("Создаём знания. Формируем будущее.");
  await page.getByRole("combobox").first().selectOption("en");
  await expect(page.locator("h1")).toHaveText("Building Knowledge. Creating Futures.");
  await page.goto("/portal/journal");
  await expect(page).toHaveURL(/\/login\?next=/);
  w.assertClean();
});

test("contact form stores a message", async ({ page }) => {
  await page.goto("/#contact");
  await page.getByLabel("Your name").fill("E2E Visitor");
  await page.getByLabel("Phone or email").fill("+998 90 000 00 00");
  await page.getByLabel("Message").fill("Hello from the automated test.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Thank you! The school will contact you.")).toBeVisible();
});

for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
  test(`home and login have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await noHorizontalOverflow(page);
    await page.goto("/login");
    await noHorizontalOverflow(page);
  });
}
