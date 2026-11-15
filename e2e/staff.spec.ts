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
  test("creates a student account with a login; the student signs in with it", async ({ page }) => {
    const w = watchErrors(page);
    await login(page, "admin");
    await page.goto("/portal/admin/users");
    await page.getByLabel("Full name").fill("Jasur To‘xtayev");
    await expect(page.getByLabel("Login", { exact: true })).toHaveValue("jasur.toxtayev");     // suggested from the name
    await page.getByLabel("Password", { exact: true }).fill("Maktab2026!");
    await page.getByLabel("Class").selectOption({ label: "5-B" });
    await page.getByRole("button", { name: "Create account" }).last().click();
    await expect(page.getByText("Account created.")).toBeVisible();
    const card = page.getByTestId("credentials");
    await expect(card).toContainText("jasur.toxtayev");
    await expect(card).toContainText("Maktab2026!");
    await expect(page.getByRole("cell", { name: /Jasur To‘xtayev/ })).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveValue("");                               // cleared after success
    // the same login cannot be given twice
    await page.getByLabel("Full name").fill("Jasur To‘xtayev");
    await page.getByRole("button", { name: "Create account" }).last().click();
    await expect(page.getByText("This login is already taken")).toBeVisible();
    w.assertClean();

    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Login or email").fill("jasur.toxtayev");
    await page.getByLabel("Password", { exact: true }).fill("Maktab2026!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/portal/);
    await expect(page.getByText("Jasur").first()).toBeVisible();
    // forgotten password: login accounts are sent to the administrator, no e-mail is attempted
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByRole("button", { name: /Forgot/ }).click();
    await page.getByLabel("Login or email").fill("jasur.toxtayev");
    await page.getByRole("button", { name: /link/i }).click();
    await expect(page.getByText(/ask the school administrator for a new password/i)).toBeVisible();
  });

  test("creates a homeroom teacher and gives a new password", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/portal/admin/users");
    await page.getByLabel("Full name").fill("Nodira Homeroom");
    await page.locator("#u-r").selectOption("teacher");
    await page.getByLabel(/Homeroom teacher of/).selectOption({ label: "9-A" });
    await page.getByRole("button", { name: "Create account" }).last().click();
    const first = await page.getByTestId("credentials").locator("dd").nth(1).textContent();
    expect(first).toMatch(/^[A-Za-z2-9]{10}$/);                                               // generated password
    page.once("dialog", (d) => d.accept());
    await page.getByRole("row", { name: /Nodira Homeroom/ }).getByRole("button", { name: "New password" }).click();
    const second = await page.getByRole("row", { name: /Nodira Homeroom/ }).getByTestId("credentials").locator("dd").nth(1).textContent();
    expect(second).not.toBe(first);

    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Login or email").fill("nodira.homeroom");
    await page.getByLabel("Password", { exact: true }).fill(second!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/portal/);
    await expect(page.getByText(/9-A/).first()).toBeVisible();                                  // dashboard: homeroom teacher of 9-A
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

test("student login pool: admin creates and hands out a login, the student completes the profile on first sign-in", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "admin");
  await page.goto("/portal/admin/logins");
  await expect(page.getByRole("heading", { name: "Student logins" })).toBeVisible();
  // create 3 ready-made accounts for 9-A
  await page.locator("#cp-class").selectOption({ label: "9-A" });
  await page.locator("#cp-count").fill("3");
  await page.getByRole("button", { name: "Create accounts" }).click();
  await expect(page.getByTestId("created-logins")).toContainText("3 accounts created");
  await expect(page.getByTestId("created-logins")).toContainText("9a-01");
  // hand one out
  await page.locator("#tf-class").selectOption({ label: "9-A" });
  await page.getByRole("button", { name: "Give me a free login" }).click();
  const card = page.getByTestId("credentials");
  await expect(card).toBeVisible();
  const [loginName, password] = await card.locator("dd").allTextContents();
  expect(loginName).toMatch(/^9a-0[1-3]$/);
  expect(password).toMatch(/^[A-Za-z0-9]{10}$/);
  // the class list shows it as given; the password can be revealed again later
  await page.goto("/portal/admin/logins?class=" + new URL(page.url()).searchParams.get("class"));
  await page.getByRole("link", { name: "9-A" }).click();
  const row = page.locator("tr", { hasText: loginName });
  await expect(row).toContainText("Given out");
  await row.getByRole("button", { name: "Show" }).click();
  await expect(row.getByTestId("revealed")).toHaveText(password);
  w.assertClean();

  // the student signs in with the handed-out login and must complete the profile first
  await page.context().clearCookies();
  await page.context().addCookies([{ name: "spetion_locale", value: "en", url: "http://localhost:3000" }]);
  await page.goto("/login");
  await page.getByLabel("Login or email").fill(loginName);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/welcome/);
  await page.goto("/portal/homework");                    // every portal page sends them back to the form
  await page.waitForURL(/\/welcome/);
  await expect(page.locator("#w-class")).toHaveValue(/.+/); // their class is preselected
  await page.locator("#w-first").fill("Bekzod");
  await page.locator("#w-last").fill("Nurmatov");
  await page.locator("input[name=gender][value=male]").check();   // new accounts start in Uzbek
  await page.locator("#w-birth").fill("2012-04-18");
  await page.locator("#w-phone").fill("+998 90 111 22 33");
  await page.locator("form button[type=submit], form button:not([type])").last().click();
  await page.waitForURL(/\/portal$/);
  await expect(page.getByText("Bekzod Nurmatov").first()).toBeVisible();
  w.assertClean();

  // the administrator now sees the real name and the filled profile
  await login(page, "admin");
  await page.goto("/portal/admin/logins");
  await page.getByRole("link", { name: "9-A" }).click();
  await expect(page.locator("tr", { hasText: loginName })).toContainText("Bekzod Nurmatov");
  await expect(page.locator("tr", { hasText: loginName })).toContainText("Profile filled");
});

test("only the administrator can open student logins", async ({ page }) => {
  await login(page, "director");
  await page.goto("/portal/admin/logins");
  await expect(page.getByRole("heading", { name: "Student logins" })).toHaveCount(0);
});

test("administrator deletes a student account and a whole class (with confirmation)", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "admin");
  await page.goto("/portal/admin/logins");
  await page.locator("#cp-class").selectOption({ label: "5-B" });
  await page.locator("#cp-count").fill("2");
  await page.getByRole("button", { name: "Create accounts" }).click();
  await expect(page.getByTestId("created-logins")).toContainText("2 accounts created");
  await page.getByRole("link", { name: "5-B" }).click();
  // delete one account
  const row = page.locator("tr", { hasText: "5b-01" });
  await row.getByRole("button", { name: /Delete the account of/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(page.locator("tr", { hasText: "5b-01" })).toHaveCount(0);
  // a teacher with marks cannot be deleted
  await page.goto("/portal/admin/users?role=teacher");
  await page.locator("tr", { hasText: "Rustam Demo-Saidov" }).getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("dialog")).toContainText("has school records");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  // delete class 5-B: the button stays disabled until the name is typed
  await page.goto("/portal/admin/logins");
  await page.getByRole("link", { name: "5-B" }).click();
  await page.getByRole("button", { name: "Delete 5-B" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Delete for good" })).toBeDisabled();
  await dialog.getByLabel("Type 5-B to confirm").fill("5-b");
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("link", { name: "5-B" })).toHaveCount(0);
  w.assertClean();
});

test("the account card sits at the bottom of the side menu", async ({ page }) => {
  await login(page, "director");
  const card = page.locator("aside").getByRole("button", { name: /Director \(Demo\)/ });
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box!.y).toBeGreaterThan(500);
  await card.click();
  await expect(page.getByRole("menuitem")).toHaveCount(2);   // settings + sign out (any language)
});

test("saving shows a green confirmation", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/portal/admin/school?tab=classes");
  await page.locator("li form").first().locator("button").first().click();   // class supervisor "Save"
  await expect(page.getByTestId("toast")).toBeVisible();
  await expect(page.getByTestId("toast")).toHaveText(/Saved|Saqlandi|Сохранено/);
  // a form that shows its own error message does not also say "Saved"
  await page.goto("/portal/admin/logins");
  await page.locator("#tf-class").selectOption({ index: 1 });
  await page.getByRole("button", { name: /free login|Bo‘sh login|свободный/ }).click();
  await expect(page.locator('[data-tone="warning"]')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByTestId("toast")).toHaveCount(0);
});
