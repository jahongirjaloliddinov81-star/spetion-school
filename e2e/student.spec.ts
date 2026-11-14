import { expect, test } from "@playwright/test";
import { login, noHorizontalOverflow, watchErrors } from "./helpers";

test.describe("student", () => {
  test("dashboard, journal, timetable and attendance show real data", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "student");
    await page.goto("/portal");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Aziza");
    await expect(page.getByText("Class 5-A")).toBeVisible();
    await expect(page.getByText("Tashkent time")).toBeVisible();
    await page.goto("/portal/journal");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByText("Average by subject")).toBeVisible();
    await page.goto("/portal/timetable");
    await expect(page.getByText("Mathematics").first()).toBeVisible();
    await page.goto("/portal/attendance");
    await expect(page.getByText("Absences and late arrivals")).toBeVisible();
    w.assertClean();
  });

  test("submits homework and sees it as submitted", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/homework");
    await page.getByText("Adding and subtracting fractions").click();
    await page.getByLabel("Write your answer").fill("3/4 + 5/6 = 9/12 + 10/12 = 19/12");
    await page.getByRole("button", { name: /^Submit/ }).click();
    await expect(page.getByText("Your work has been submitted.")).toBeVisible();
    await page.goto("/portal/homework?tab=submitted");
    await expect(page.getByText("Adding and subtracting fractions")).toBeVisible();
  });

  test("opens a Help Centre request and gets a tracking number", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/help/new?category=facilities");
    await page.getByLabel("Short title").fill("Projector in room 201 does not turn on");
    await page.getByLabel("Describe the problem").fill("Since Monday the projector shows no picture.");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText(/Request SP-\d+ was sent/)).toBeVisible();
    await page.getByPlaceholder("Write a reply…").fill("It also makes a clicking noise.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("It also makes a clicking noise.")).toBeVisible();
  });

  test("study planner: add, complete and delete a goal", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/planner");
    await page.getByRole("textbox", { name: "Goal" }).fill("E2E goal: revise decimals");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const row = page.locator("li", { hasText: "E2E goal: revise decimals" });
    await row.getByRole("button", { name: "Mark as done" }).click();
    await expect(row.getByRole("button", { name: "Mark as not done" })).toBeVisible();
    await row.getByRole("button", { name: "Delete goal" }).click();
    await expect(page.getByText("E2E goal: revise decimals")).toHaveCount(0);
  });

  test("books and cancels a consultation", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/consultations");
    await page.getByRole("button", { name: "Book" }).first().click();
    await expect(page.getByRole("heading", { name: "My bookings" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel booking" }).first().click();
    await expect(page.getByRole("heading", { name: "My bookings" })).toHaveCount(0);
  });

  test("study notes default to the student's grade and render formulas", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/study-notes");
    await expect(page.getByRole("link", { name: "Grade 5", exact: true })).toHaveClass(/bg-primary-soft/);
    await expect(page.getByText("Newton's laws of motion")).toHaveCount(0); // grade 9 note hidden by default
    await page.getByText("Adding fractions with different denominators").click();
    await expect(page.locator(".katex").first()).toBeVisible();
  });

  test("appearance settings persist across reloads (stored in the database)", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/settings");
    await page.getByLabel("Interface language").selectOption("en");
    await page.getByRole("radio", { name: "Dark" }).click();
    await page.getByRole("radio", { name: "Violet" }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");
    await page.getByRole("radio", { name: "System" }).click();
    await page.getByRole("radio", { name: "Spetion Blue" }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();
  });

  test("cannot open teacher or admin pages", async ({ page }) => {
    await login(page, "student");
    await page.goto("/portal/teaching/gradebook");
    await expect(page).toHaveURL(/denied=1/);
    await page.goto("/portal/admin/users");
    await expect(page).toHaveURL(/denied=1/);
  });

  for (const width of [320, 375, 768, 1280]) {
    test(`portal pages fit the screen at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, "student");
      for (const path of ["/portal", "/portal/journal", "/portal/homework", "/portal/timetable", "/portal/help", "/portal/settings", "/portal/calendar"]) {
        await page.goto(path);
        await noHorizontalOverflow(page);
      }
    });
  }
});
