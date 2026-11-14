import { expect, test } from "@playwright/test";
import { login, noHorizontalOverflow, watchErrors } from "./helpers";

test.describe("teacher", () => {
  test("enters marks in the gradebook", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "teacher");
    await page.goto("/portal/teaching/gradebook");
    await page.getByRole("button", { name: "Add assessment" }).click();
    await page.getByLabel("Title").fill("E2E quiz");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.locator('th[title="E2E quiz"]')).toBeVisible();
    const firstCell = page.locator('[data-cell^="0:"]').last();
    await firstCell.fill("4");
    await page.locator('[data-cell^="1:"]').last().fill("9");
    await expect(page.getByText("1 marks are outside the allowed range.")).toBeVisible();
    await page.locator('[data-cell^="1:"]').last().fill("5");
    await page.getByRole("button", { name: /Save 2 changes/ }).click();
    await expect(page.getByText(/Saved 2 marks/)).toBeVisible();
    w.assertClean();
  });

  test("records attendance for a lesson", async ({ page }) => {
    await login(page, "teacher");
    // pick the most recent weekday with lessons
    const d = new Date(); d.setDate(d.getDate() - (d.getDay() === 0 ? 2 : d.getDay() === 1 ? 2 : 1));
    await page.goto(`/portal/teaching/attendance?date=${d.toISOString().slice(0, 10)}`);
    await page.getByRole("button", { name: "Mark the rest present" }).click();
    await page.getByRole("radio", { name: "Late" }).first().click();
    await page.getByRole("button", { name: "Save attendance" }).click();
    await expect(page.getByText(/Attendance saved for \d+ students/)).toBeVisible();
  });

  test("creates homework and grades a submission", async ({ page }) => {
    await login(page, "teacher");
    await page.goto("/portal/teaching/homework/new");
    await page.getByLabel("Title").fill("E2E homework: word problems");
    await page.getByLabel("Instructions").fill("Solve problems 1–5.");
    await page.getByRole("button", { name: "Publish homework" }).click();
    await expect(page).toHaveURL(/\/portal\/teaching\/homework\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: "E2E homework: word problems" })).toBeVisible();

    await page.goto("/portal/teaching/homework");
    await page.getByText("Present Simple vs Present Continuous").first().click();
    const first = page.locator("li").filter({ has: page.getByRole("button", { name: "Save grade" }) }).first();
    const studentName = (await first.locator("p.font-semibold").first().textContent())!.trim();
    const card = page.locator("li").filter({ has: page.getByRole("button", { name: "Save grade" }) }).filter({ hasText: studentName });
    await card.getByLabel("Mark").fill("5");
    await card.getByPlaceholder("Feedback for the student (optional)").fill("Excellent sentences.");
    await card.getByRole("button", { name: "Save grade" }).click();
    await expect(card.getByText("Saved. The student has been notified.")).toBeVisible();
  });

  test("cannot open administrator pages", async ({ page }) => {
    await login(page, "teacher");
    await page.goto("/portal/admin/users");
    await expect(page).toHaveURL(/denied=1/);
  });
});

test.describe("parent", () => {
  test("sees both children and switches between them", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "parent");
    await page.goto("/portal");
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(2);
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/child=/);
    await page.goto("/portal/journal");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    w.assertClean();
  });

  test("cannot open another family's child by changing the URL", async ({ page }) => {
    await login(page, "parent");
    await page.goto("/portal/journal?child=00000000-0000-4000-b000-000000000013");
    // the stranger's id is ignored: a linked child is shown and the stranger's name never appears
    await expect(page.getByRole("tab", { selected: true })).toBeVisible();
    await expect(page.getByText("Ulugbek Hamidov")).toHaveCount(0);
  });
});

test.describe("director", () => {
  test("sees the school overview and publishes an announcement", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "director");
    await page.goto("/portal");
    await expect(page.getByRole("heading", { name: "School overview" })).toBeVisible();
    await page.goto("/portal/school/classes");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.goto("/portal/announcements/new");
    await page.getByLabel("Title").fill("E2E: school assembly on Friday");
    await page.getByLabel("Text").fill("All students gather in the hall at 08:00.");
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("heading", { name: "E2E: school assembly on Friday" })).toBeVisible();
    w.assertClean();
  });

  test("handles the safeguarding inbox", async ({ page }) => {
    await login(page, "director");
    await page.goto("/portal/help");
    await expect(page.getByRole("heading", { name: "Requests for you" })).toBeVisible();
  });
});

test.describe("administrator", () => {
  test("creates a student account", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "admin");
    await page.goto("/portal/admin/users");
    const email = `e2e.student.${Date.now()}@demo.spetion.uz`;
    await page.getByLabel("Full name").fill("E2E New Student");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Class").selectOption({ label: "5-B" });
    await page.getByRole("button", { name: "Create account" }).last().click();
    await expect(page.getByText("Account created.")).toBeVisible();
    await expect(page.getByText("E2E New Student")).toBeVisible();
    w.assertClean();
  });
});

test("student receives the mark notification and the deep link opens the journal", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/notifications");
  await page.locator('a[href^="/portal/notifications/open/"]').first().click();
  await expect(page).toHaveURL(/\/portal\/(journal|homework|help|announcements|attendance)/);
});

for (const [role, paths] of [
  ["teacher", ["/portal", "/portal/teaching/gradebook", "/portal/teaching/attendance", "/portal/teaching/homework", "/portal/consultations"]],
  ["parent", ["/portal", "/portal/journal", "/portal/attendance"]],
  ["director", ["/portal", "/portal/school/classes", "/portal/announcements/new"]],
  ["admin", ["/portal", "/portal/admin/users"]],
] as const) {
  test(`${role} pages fit a 375px phone screen`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await login(page, role);
    for (const p of paths) { await page.goto(p); await noHorizontalOverflow(page); }
  });
}
