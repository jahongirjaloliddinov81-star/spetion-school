import { expect, test } from "@playwright/test";
import { login, noHorizontalOverflow, watchErrors } from "./helpers";

test.describe.configure({ mode: "serial" });

test("student takes the online exam (autosave + submit)", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "student");
  await page.goto("/portal/exams");
  await page.getByText("Fractions quiz").click();
  await page.getByRole("button", { name: "Start the exam" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  // questions are shuffled per student, so find each one by its text
  const card = (text: string) => page.locator("li").filter({ hasText: text });
  await card("What is").getByText("3/4", { exact: true }).click();                         // single choice
  await card("greater than").getByRole("radio", { name: "True" }).click();                 // true/false
  await card("as a decimal").getByLabel("Your answer").fill("0.75");                       // numeric
  await card("bottom number").getByLabel("Your answer").fill("denominator");               // short answer
  await card("in your own words").getByLabel("Your answer").fill("Use 12 as a common denominator: 8/12 + 3/12 = 11/12.");
  await expect(card("in your own words").getByLabel("Saved")).toBeVisible();
  await page.reload();                                                                      // answers survive a refresh
  await expect(card("as a decimal").getByLabel("Your answer")).toHaveValue("0.75");
  await page.getByRole("button", { name: "Finish" }).click();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("Your answers were submitted")).toBeVisible();
  w.assertClean();
});

test("teacher marks the written answer and publishes results to the journal", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/exams");
  await page.getByText("Fractions quiz").click();
  await page.getByRole("link", { name: "Results" }).click();
  await page.getByLabel("Score").first().fill("2");
  await page.getByRole("button", { name: "Save mark" }).first().click();
  await expect(page.getByText("Saved").first()).toBeVisible();
  await page.getByRole("button", { name: "Publish results" }).click();
  await expect(page.getByText("Results published and written to the journal.")).toBeVisible();
});

test("student sees the result with per-question review", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/exams");
  await page.getByText("Fractions quiz").click();
  await expect(page.getByText(/Your score: \d/)).toBeVisible();
  await expect(page.getByText(/of \d+ points/).first()).toBeVisible();
});

test("teacher builds and publishes a new exam", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/teaching/exams/new");
  await page.getByLabel("Title").fill("E2E: decimals check");
  await page.getByRole("button", { name: "Create exam" }).click();
  await expect(page).toHaveURL(/\/portal\/teaching\/exams\/[0-9a-f-]{36}/);
  await page.getByLabel("Question text").fill("What is 0.5 + 0.25?");
  await page.getByPlaceholder("Option A").fill("0.75");
  await page.getByPlaceholder("Option B").fill("0.30");
  await page.getByRole("button", { name: "Save questions" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Publish to students" }).click();
  await expect(page.getByText(/Published\. Students and parents/)).toBeVisible();
});

test("messaging: student writes to a teacher, teacher replies", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/messages/new");
  const options = await page.getByLabel("To").locator("option").allTextContents();
  expect(options.join(" ")).not.toMatch(/Ulugbek|Lola Demo/);   // no students, no parents
  await page.getByLabel("To").selectOption({ label: "Rustam Demo-Saidov" });
  await page.getByLabel("Subject").fill("E2E: homework question");
  await page.getByLabel("Message").fill("Can I submit the fractions homework tomorrow?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/portal\/messages\/[0-9a-f-]{36}/);
  await login(page, "teacher");
  await page.goto("/portal/messages");
  await page.getByText("E2E: homework question").first().click();
  await page.waitForLoadState("networkidle");   // wait until the reply box is interactive
  await page.getByLabel("Message").fill("Yes, tomorrow is fine.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Yes, tomorrow is fine.")).toBeVisible();
});

test("whiteboard: teacher draws and saves, student views read-only", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/whiteboards");
  await page.getByText("Common denominators").click();
  await page.getByRole("button", { name: "Rectangle" }).click();
  const board = page.locator("svg[role=img]");
  const box = (await board.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.7, { steps: 5 }); await page.mouse.up();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(page.getByText(/^v2 ·/)).toBeVisible({ timeout: 10000 }).catch(async () => { await page.reload(); await expect(page.getByText(/^v2 ·/)).toBeVisible(); });
  await login(page, "student");
  await page.goto("/portal/whiteboards");
  await page.getByText("Common denominators").click();
  await expect(page.getByRole("button", { name: "Rectangle" })).toHaveCount(0);
  await expect(page.locator("svg[role=img] rect[fill=none]").first()).toBeAttached();
  await page.getByLabel("My private notes").fill("LCM first!");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

test("AI assistant without a key still guides to the right page", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/assistant");
  await expect(page.getByText(/AI service is not connected yet/)).toBeVisible();
  await page.getByLabel(/Ask a question/).fill("Where can I find my marks?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("link", { name: /Open: Academic journal/ })).toBeVisible();
  await page.getByLabel(/Ask a question/).fill("common denominator fractions");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("link", { name: /Adding fractions with different denominators/ })).toBeVisible();
});

test("library, FAQ, lost & found and topics", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/library");
  await page.getByLabel("Title", { exact: true }).fill("E2E fractions video");
  await page.getByLabel("Link").fill("https://example.org/fractions");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Material added.")).toBeVisible();
  await login(page, "student");
  await page.goto("/portal/library");
  await expect(page.getByText("E2E fractions video")).toBeVisible();
  await page.goto("/portal/faq");
  await page.getByText("How do I submit homework?").click();
  await expect(page.getByText(/Open Homework, choose the task/)).toBeVisible();
  await page.goto("/portal/lost-found");
  await page.getByLabel("What is it?").fill("Red pencil case");
  await page.getByRole("button", { name: "Report" }).click();
  await expect(page.getByText("Red pencil case")).toBeVisible();
  await page.goto("/portal/topics");
  await page.getByRole("radio", { name: "Need practice" }).first().click();
  await expect(page.getByRole("radio", { name: "Need practice" }).first()).toHaveAttribute("aria-checked", "true");
});

test("study note: teacher drafts, director (reviewer) publishes", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/study-notes/new");
  await page.getByLabel("Topic").fill("E2E: Decimals and place value");
  await page.getByLabel("Short introduction").fill("Tenths and hundredths.");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page).toHaveURL(/edit\?saved=1/);
  const url = page.url();
  await page.getByRole("button", { name: "Publish" }).count().then((n) => expect(n).toBe(0));   // teachers cannot publish
  await login(page, "director");
  await page.goto(url.replace(/\?.*$/, ""));
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

test("director: project, meeting with parent invitations; parent replies", async ({ page }) => {
  await login(page, "director");
  await page.goto("/portal/school/projects");
  await page.getByLabel("Project name").fill("E2E reading week");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("E2E reading week")).toBeVisible();
  await page.goto("/portal/calendar/new");
  await page.getByLabel("Title").fill("E2E parents meeting");
  await page.getByLabel("Type").selectOption("meeting");
  await page.getByLabel("For").selectOption({ label: "5-A" });
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page.getByText(/Invited \(\d+\)/)).toBeVisible();
  await login(page, "parent");
  await page.goto("/portal/calendar?view=week");
  await page.goto("/portal/notifications");
  await page.getByText("E2E parents meeting").first().click();
  await page.getByRole("button", { name: "Will attend" }).click();
  await expect(page.getByText("Your answer: Will attend")).toBeVisible();
});

test("admin: school setup, timetable editor, permissions, website content, exports", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "admin");
  await page.goto("/portal/admin/school?tab=subjects");
  await page.getByLabel("Code").last().fill("music");
  await page.getByLabel("uz").last().fill("Musiqa"); await page.getByLabel("ru").last().fill("Музыка"); await page.getByLabel("en").last().fill("Music");
  await page.getByRole("button", { name: "Add" }).last().click();
  await expect(page.getByLabel("Code").filter({ hasText: "" }).nth(0)).toBeVisible();
  await expect(page.locator('input[value="music"]')).toBeVisible();
  await page.goto("/portal/admin/timetable");
  await page.getByRole("button", { name: "Save timetable" }).click();
  await expect(page.getByText(/Timetable saved \(0 changes\)/)).toBeVisible();
  await page.goto("/portal/admin/permissions");
  await expect(page.getByRole("switch").first()).toBeVisible();
  await page.goto("/portal/admin/content");
  await page.getByLabel("about.history uz").fill("Maktab tarixi maktab tomonidan tasdiqlangan holda shu yerga yoziladi.");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Saved").first()).toBeVisible();
  await page.context().addCookies([{ name: "spetion_locale", value: "uz", url: "http://localhost:3000" }]);
  await page.goto("/");
  await expect(page.getByText("Maktab tarixi maktab tomonidan")).toBeVisible();
  await page.context().addCookies([{ name: "spetion_locale", value: "en", url: "http://localhost:3000" }]);
  const res = await page.request.get("/portal/export/ranking?class=20000000-0000-4000-a000-000000000001");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("spreadsheetml");
  w.assertClean();
});

test("teacher exports the gradebook; student opens the printable report", async ({ page }) => {
  await login(page, "teacher");
  const res = await page.request.get("/portal/export/gradebook?cs=20000000-0000-4000-a000-000000000001:" + (await (await page.request.get("/portal/teaching/gradebook")).text()).match(/value="20000000-0000-4000-a000-000000000001:([0-9a-f-]{36})"/)![1]);
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 2).toString()).toBe("PK");   // a real .xlsx (zip) file
  await login(page, "student");
  await page.goto("/portal/reports/student");
  await expect(page.getByRole("heading", { name: "Academic report" })).toBeVisible();
});

test("new module pages fit a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await login(page, "student");
  for (const p of ["/portal/exams", "/portal/messages", "/portal/assistant", "/portal/library", "/portal/whiteboards", "/portal/topics", "/portal/faq", "/portal/lost-found", "/portal/calendar?view=week"]) {
    await page.goto(p); await noHorizontalOverflow(page);
  }
});
