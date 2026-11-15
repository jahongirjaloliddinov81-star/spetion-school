import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { login, type DemoRole } from "./helpers";

// WCAG 2.1 A/AA automated scan. Fails on "serious" or "critical" issues.
const pages: [DemoRole | null, string][] = [
  [null, "/"], [null, "/login"],
  ["student", "/portal"], ["student", "/portal/journal"], ["student", "/portal/homework"], ["student", "/portal/help/new"], ["student", "/portal/settings"],
  ["teacher", "/portal/teaching/gradebook"], ["teacher", "/portal/teaching/attendance"],
  ["director", "/portal"], ["admin", "/portal/admin/users"],
  ["student", "/portal/exams"], ["student", "/portal/assistant"], ["student", "/portal/messages/new"], ["student", "/portal/library"],
  ["teacher", "/portal/whiteboards/52000000-0000-4000-a000-000000000001"], ["admin", "/portal/admin/timetable"], ["admin", "/portal/admin/school?tab=settings"],
  ["student", "/portal/notes/new"], ["student", "/portal/planner"], ["parent", "/portal/consent"], ["director", "/portal/admin/gallery"],
  ["director", "/portal/admin/consents"], ["director", "/portal/assistant/documents"], ["admin", "/portal/admin/errors"], ["admin", "/portal/admin/ai"], [null, "/this-page-does-not-exist"],
];

for (const [role, path] of pages) {
  test(`a11y: ${role ?? "visitor"} ${path}`, async ({ page }) => {
    if (role) await login(page, role);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  });
}
