import { expect, test, type Page } from "@playwright/test";
import { login, noHorizontalOverflow, watchErrors } from "./helpers";

// New modules: private notes with images, file uploads (homework + messages), gallery with photo
// consent, AI documents with semantic search, parental consent, error monitoring, study plan, library shelf.
// Runs after the other suites (file name order) and changes demo data, so keep it serial.
test.describe.configure({ mode: "serial" });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

async function imageLoaded(page: Page, alt: string) {
  const img = page.getByAltText(alt).first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
}

test("student keeps private notes: folder, formula, image, search, favourites; parents cannot open them", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "student");
  await page.goto("/portal/notes");
  await page.getByRole("link", { name: "New note" }).first().click();
  await page.getByLabel("Title").fill("Pythagoras theorem");
  await page.getByLabel("Folder").fill("Geometry");
  await page.getByLabel("Note text").fill("For right triangles: $a^2+b^2=c^2$");
  await page.locator('input[type=file][accept^="image"]').setInputFiles({ name: "triangle.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByLabel("Note text")).toHaveValue(/personal:/);
  await page.getByRole("tab", { name: "Preview" }).click();
  await imageLoaded(page, "triangle.png");
  await expect(page.locator(".katex").first()).toBeVisible();
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page).toHaveURL(/\/portal\/notes\/[0-9a-f-]{36}\?saved=1/);
  await expect(page.getByText("Note saved.")).toBeVisible();
  const noteUrl = page.url().split("?")[0];
  await page.getByRole("button", { name: "Add to favourites" }).click();
  await expect(page.getByRole("button", { name: "Remove from favourites" })).toBeVisible();
  await page.getByRole("tab", { name: "Preview" }).click();
  await imageLoaded(page, "triangle.png");                     // image survives reload via a fresh private link

  await page.goto("/portal/notes?q=Pythagoras");
  await expect(page.getByRole("link", { name: /Pythagoras theorem/ })).toBeVisible();
  await page.goto("/portal/notes?q=photosynthesis");
  await expect(page.getByText("No notes match")).toBeVisible();
  await page.goto("/portal/notes");
  const folders = page.getByRole("navigation", { name: "Folders" });
  await folders.getByRole("link", { name: "Geometry" }).click();
  await expect(page.getByRole("link", { name: /Pythagoras theorem/ })).toBeVisible();
  await folders.getByRole("link", { name: "Favourites" }).click();
  await expect(page.getByRole("link", { name: /Pythagoras theorem/ })).toBeVisible();
  w.assertClean();

  await login(page, "parent");
  await page.goto(noteUrl);
  await expect(page.getByText("Pythagoras theorem")).toHaveCount(0);

  await login(page, "student");
  await page.goto(noteUrl);
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/portal\/notes$/);
  await expect(page.getByText("Pythagoras theorem")).toHaveCount(0);
});

test("homework with an uploaded file: student attaches a PDF, teacher downloads it", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/homework/30000000-0000-4000-a000-000000000001");   // already submitted as text earlier: resubmit with a file
  await page.locator('input[type=file]').setInputFiles({ name: "fractions-work.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText("fractions-work.pdf")).toBeVisible();
  await page.getByRole("button", { name: /Submit/ }).click();
  await expect(page.getByText("Your work has been submitted.")).toBeVisible();

  await login(page, "teacher");
  await page.goto("/portal/teaching/homework/30000000-0000-4000-a000-000000000001");
  const link = page.getByRole("link", { name: /fractions-work\.pdf/ }).first();
  await expect(link).toBeVisible();
  const res = await page.request.get((await link.getAttribute("href"))!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/pdf");
});

test("messages with attachments: parent sends a file, the teacher opens it, others cannot", async ({ page }) => {
  await login(page, "parent");
  await page.goto("/portal/messages/new");
  await page.getByLabel("To").selectOption({ label: "Rustam Demo-Saidov" });
  await page.getByLabel("Subject").fill("E2E: medical certificate");
  await page.getByLabel("Message").fill("Please find the certificate attached.");
  await page.locator('input[type=file]').setInputFiles([{ name: "certificate.pdf", mimeType: "application/pdf", buffer: PDF }, { name: "scan.png", mimeType: "image/png", buffer: PNG }]);
  await expect(page.getByText("certificate.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/portal\/messages\/[0-9a-f-]{36}$/);
  const convUrl = page.url();
  await expect(page.getByRole("link", { name: /certificate\.pdf/ })).toBeVisible();
  await imageLoaded(page, "scan.png");

  await login(page, "teacher");
  await page.goto(convUrl);
  const link = page.getByRole("link", { name: /certificate\.pdf/ });
  await expect(link).toBeVisible();
  expect((await page.request.get((await link.getAttribute("href"))!)).status()).toBe(200);
  // the teacher replies with a file too
  await page.getByLabel("Message", { exact: true }).fill("Thank you, received.");
  await page.locator('input[type=file]').setInputFiles({ name: "reply-note.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("link", { name: /reply-note\.pdf/ })).toBeVisible();

  await login(page, "student");                                   // not a member of this conversation
  await page.goto(convUrl);
  await expect(page.getByRole("link", { name: /certificate\.pdf/ })).toHaveCount(0);
});

test("gallery: photos of students need consent before publishing; visitors see only published photos", async ({ page, browser }) => {
  const w = watchErrors(page);
  await login(page, "director");
  await page.goto("/portal/admin/gallery");
  await page.locator("#g-f").setInputFiles({ name: "fair.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("Caption (English)").fill("Science fair");
  await page.getByLabel("Students can be recognised in this photo or video").check();
  await page.getByLabel("Publish on the website now").check();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Confirm parental consent before publishing")).toBeVisible();
  // nothing the director typed is lost after the error
  await expect(page.getByLabel("Caption (English)")).toHaveValue("Science fair");
  await expect(page.getByLabel("Students can be recognised in this photo or video")).toBeChecked();
  await expect(page.getByLabel("Publish on the website now")).toBeChecked();

  await page.getByLabel(/I confirm that the parents/).check();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added to the gallery.")).toBeVisible();
  await expect(page.getByLabel("Caption (English)")).toHaveValue("");          // cleared only after success

  await page.locator("#g-f").setInputFiles({ name: "draft.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("Caption (English)").fill("Not yet public");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added to the gallery.")).toBeVisible();
  await expect(page.getByText("Hidden").first()).toBeVisible();
  w.assertClean();

  const visitor = await browser.newContext();
  await visitor.addCookies([{ name: "spetion_locale", value: "en", url: "http://localhost:3000" }]);
  const v = await visitor.newPage();
  await v.goto("/#gallery");
  await imageLoaded(v, "Science fair");
  await expect(v.getByAltText("Not yet public")).toHaveCount(0);
  await visitor.close();
});

test("AI sources: teacher uploads, director approves, the assistant finds it by meaning", async ({ page }) => {
  await login(page, "teacher");
  await page.goto("/portal/assistant/documents");
  await page.getByLabel("Title").fill("Cell powerhouse handout");
  await page.locator("#d-g").selectOption("5");
  await page.locator("#d-l").selectOption("en");
  await page.getByLabel("…or paste the text").fill("Mitochondria: the powerhouse.");
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByText(/Uploaded and split into 1 parts/)).toBeVisible();
  const row = page.locator("li").filter({ hasText: "Cell powerhouse handout" });
  await expect(row.getByText("Waiting for review")).toBeVisible();
  await expect(row.getByText("Smart search")).toBeVisible();      // meaning vectors were stored

  await login(page, "student");                                   // unreviewed material is never used
  await page.goto("/portal/assistant");
  await page.getByLabel(/Ask a question/).fill("mitochondrial powerhouses");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/I could not find an answer|Related school materials/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Cell powerhouse handout/ })).toHaveCount(0);

  await login(page, "director");
  await page.goto("/portal/assistant/documents");
  await page.locator("li").filter({ hasText: "Cell powerhouse handout" }).getByRole("button", { name: "Approve" }).click();
  await expect(page.locator("li").filter({ hasText: "Cell powerhouse handout" }).getByText("Approved")).toBeVisible();

  // no shared keywords ("mitochondrial powerhouses" vs "Mitochondria … powerhouse"), found by meaning
  await login(page, "student");
  await page.goto("/portal/assistant");
  await page.getByLabel(/Ask a question/).fill("mitochondrial powerhouses");
  await page.getByRole("button", { name: "Send" }).click();
  const src = page.getByRole("link", { name: /Cell powerhouse handout/ });
  await expect(src).toBeVisible();
  await src.click();
  await expect(page.getByText("Mitochondria: the powerhouse.")).toBeVisible();
});

test("parental consent: parent decides per child; leadership sees the overview", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "parent");
  await page.goto("/portal/consent");
  await expect(page.getByText("Privacy notice")).toBeVisible();
  const photos = page.locator("li").filter({ hasText: "Photos on the website" }).first();
  await photos.getByRole("button", { name: "I agree" }).click();
  await expect(photos.getByText(/Agreed ·/)).toBeVisible();
  const ai = page.locator("li").filter({ hasText: "AI study assistant" }).first();
  await ai.getByRole("button", { name: "I do not agree" }).click();
  await expect(ai.getByText(/Not agreed ·/)).toBeVisible();
  w.assertClean();

  await login(page, "director");
  await page.goto("/portal/admin/consents");
  await expect(page.getByText("Photos on the website").first()).toBeVisible();
  await expect(page.getByRole("img", { name: "Agreed" }).first()).toBeVisible();
  await expect(page.getByRole("img", { name: "Not agreed" }).first()).toBeVisible();
});

test("error monitoring: reports reach the admin error log without query strings; 404 page", async ({ page }) => {
  const res = await page.request.post("/api/report-error", { data: { message: "E2E synthetic error", path: "/portal/children/00000000-0000-4000-a000-000000000001?token=secret" } });
  expect(res.ok()).toBe(true);
  await login(page, "admin");
  await page.goto("/portal/admin/errors");
  const row = page.locator("tr").filter({ hasText: "E2E synthetic error" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("/portal/children/:id");
  await expect(page.getByText("secret")).toHaveCount(0);

  await login(page, "director");                                  // directors cannot read technical logs
  await page.goto("/portal/admin/errors");
  await expect(page.getByText("E2E synthetic error")).toHaveCount(0);

  const r404 = await page.goto("/this-page-does-not-exist");
  expect(r404?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("study planner: optional suggestions from upcoming exams; only chosen ones are added", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "student");
  await page.goto("/portal/planner");
  const before = await page.locator("ul.divide-y > li").count();
  await page.getByRole("button", { name: "Suggest a plan" }).click();
  const first = page.getByText(/Mathematics monthly test/).first();
  await expect(first).toBeVisible();
  expect(await page.locator("ul.divide-y > li").count()).toBe(before);      // nothing saved yet
  const suggestions = page.getByRole("list", { name: "Suggested study plan" });
  await suggestions.getByRole("listitem").filter({ hasText: /Mathematics monthly test/ }).first().getByRole("button", { name: "Add", exact: true }).click();
  await expect(suggestions.getByText("Added", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("ul.divide-y > li")).toHaveCount(before + 1);
  w.assertClean();
});

test("library shelf: save a book, track reading progress", async ({ page }) => {
  await login(page, "student");
  await page.goto("/portal/library");
  const card = page.locator("li").filter({ has: page.getByRole("button", { name: "Save" }) }).first();
  const title = (await card.locator("p.font-semibold").first().textContent())!.trim();
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("li").filter({ hasText: title }).getByRole("button", { name: "Saved" })).toBeVisible();
  await page.locator("li").filter({ hasText: title }).getByLabel("Read").selectOption("50");
  await page.getByRole("tab", { name: /My shelf/ }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.reload();
  await expect(page.locator("li").filter({ hasText: title }).getByLabel("Read")).toHaveValue("50");
});

test("AI settings: administrator sees the connection, models and a working connection test", async ({ page }) => {
  const w = watchErrors(page);
  await login(page, "admin");
  await page.goto("/portal/admin/ai");
  await expect(page.getByText("Not connected — the assistant only guides to pages")).toBeVisible();   // no AI in the test stack
  await expect(page.getByText("anthropic/claude-haiku-5.5").or(page.getByText("claude-haiku-5-5")).first()).toBeVisible();
  await page.getByRole("button", { name: "Test connection" }).first().click();
  await expect(page.getByText("No AI connection is set up yet.")).toBeVisible();
  w.assertClean();
  await login(page, "director");
  await page.goto("/portal/admin/ai");
  await expect(page.getByText("Test connection")).toHaveCount(0);
});

test("new pages fit a 375px phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const [role, paths] of [
    ["student", ["/portal/notes", "/portal/notes/new", "/portal/planner"]],
    ["parent", ["/portal/consent"]],
    ["director", ["/portal/admin/gallery", "/portal/admin/consents", "/portal/assistant/documents"]],
    ["admin", ["/portal/admin/errors", "/portal/admin/ai"]],
  ] as const) {
    await login(page, role);
    for (const p of paths) { await page.goto(p); await noHorizontalOverflow(page); }
  }
});
