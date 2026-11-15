# QA report — full platform (updated 15 November 2026)

Date: 14 November 2026 · Build: Next.js 15.5 production build · Database: PostgreSQL 16

## How it was tested

The app was run in production mode against a **real** Supabase Auth server (GoTrue v2.177) and PostgREST v12.2, on PostgreSQL 16 with all 7 migrations and the demo seed applied (`scripts/local-stack.sh`). Browser tests used Google Chrome via Playwright and signed in as each of the five demo accounts. The final run used a freshly created database.

| Layer | Tool | Result |
|---|---|---|
| Type checking | `tsc --noEmit` (strict) | ✅ 0 errors |
| Lint | ESLint (next config) | ✅ 0 errors, 0 warnings |
| Unit tests | Vitest — lesson clock, timezone, formatting, widget layout, translation completeness and every key used in code, exam builder, AI prompt rules, study-plan rules, error-report cleaning, document chunking | ✅ 47 / 47 |
| Component tests | React Testing Library — exam answers, private-note rendering (no HTML/script injection), attachment picker, study-plan suggestions, UI kit accessibility | ✅ 15 / 15 |
| Database security | SQL suite impersonating real users (`npm run test:db`) | ✅ 137 / 137 |
| End-to-end | Playwright, all five roles, all modules, real file uploads/downloads | ✅ 60 / 60 |
| Accessibility | axe-core, WCAG 2.1 A/AA, 26 key pages, fail on serious/critical | ✅ 26 / 26 |
| Production build | `next build` | ✅ |

## What the tests cover

**Permissions (database, 137 checks)** — everything from milestone 1 (students only see their own marks/attendance/work; parents only their children; teachers only their subjects; director monitors but cannot enter marks; safeguarding reports hidden from supervisors; storage folders), plus:
- **Exams:** students can never read answer keys (nor can other teachers); questions stay hidden until the student starts and the exam opens; restarting resumes the same attempt; students of other classes cannot take it; students cannot see others' attempts, mark their own answers, or change answers after submitting; automatic marking scores every objective type correctly; written answers wait for the teacher; only the exam's teacher publishes results, which then appear in the journal and notify parents.
- **Messaging:** students cannot message other students or parents, only their own staff; non-members cannot read or post; the safeguarding lead can review conversations with students and every review is recorded in the audit log; the administrator and others cannot; recipients are notified.
- **Whiteboards:** a shared board is visible only to that class and read-only for students; students' notes are private.
- **AI assistant:** conversations are private, and nobody can write into another person's chat.
- **Lost & found and meetings:** students cannot change other people's reports; invited parents receive the invitation and can reply; others cannot see their reply.
- **Library shelf, AI documents, safety:** bookmarks and reading progress are private; nobody can bookmark material they may not see; unreviewed AI documents are invisible to students and never used by the assistant; reviewers are recorded; Help Centre requests, messages, lost & found, contact form and error reports are rate limited in the database; only administrators read the error log.
- **Semantic search:** meaning search finds approved documents and published notes without shared keywords; never returns unapproved material; students cannot overwrite vectors; outdated note vectors are ignored after an edit; keyword search still works without vectors.
- **Gallery:** photos showing students cannot be published without confirmed parental consent; visitors cannot see or open unpublished photos; only leadership can add to the gallery.
- **Attachments and private files:** only conversation members can see and open message attachments and can upload only into their own folder; personal-note images are private even from parents and staff.
- **Consent:** parents record consent only for their own children; students cannot see consent records; leadership can; every change is audited.

**Workflows (browser, 60 tests)** — all milestone 1 flows, plus: private notes with folder, formula, image upload, search and favourites (and parents cannot open them); homework submitted with a PDF that the teacher downloads; messages with PDF and image attachments in both directions (non-members cannot open them); gallery photo blocked until consent is confirmed, then shown to visitors while unpublished photos stay hidden; AI document uploaded → approved → found by the assistant by meaning; parental consent and the leadership overview; error reports reaching the admin log without query strings, and the 404 page; optional study-plan suggestions; library shelf and reading progress; teacher builds an 8-question exam and publishes it → student takes it with timer and autosave → automatic score → teacher marks the open answer → results published to the journal; parent ⇄ teacher message thread with replies; whiteboard drawing, saving, versions and sharing; AI assistant question and feedback; library upload and filters, FAQ, lost & found, topic tracker; teacher drafts a study note → director publishes it; director creates a project and a parent meeting → parent replies; administrator adds a subject, saves the timetable, edits website content (shown on the public site); gradebook / ranking Excel exports and the printable student report; new pages on a 375 px phone screen. No browser console errors or server 5xx responses on the checked flows.

**Responsive** — no horizontal overflow at 320–1920 px for the public site and login, at 320/375/768/1280 px for student pages, and at 375 px for teacher, parent, director, admin and all new module pages.

## Defects found and fixed during testing

| # | Severity | Defect | Fix |
|---|---|---|---|
| 1 | **Critical** | Administrator could not create any account (provisioning trigger order). | Provision on insert and on role update. |
| 2 | **Critical** | Exam safety check ran with elevated rights, so a student could have marked their own answers. | Check now runs as the signed-in user; DB tests prove students are blocked. |
| 3 | High | Exam answers were not saved during a test (database permissions on the save). | Dedicated save function that also checks the question belongs to the exam. |
| 4 | High | Gradebook could put typed marks in the wrong column after adding one. | Grid resets when the columns change. |
| 5 | High | Study notes could not be saved from the editor (the chosen button wasn't sent with the form). | Editor now records the chosen action in the form itself. |
| 6 | High | Timetable editor refused to save for some teachers (ID check too strict for imported IDs). | ID checks accept any well-formed ID across all forms. |
| 7 | High | AI assistant page crashed after the first answer in Chrome. | Fixed the scrolling effect and page address update. |
| 8 | Medium | Message replies did not appear until the page was reloaded. | Page refreshes after sending; realtime keeps it live. |
| 9 | Medium | Exam editor page failed on the server (client-only code used on the server). | Shared exam helpers moved to a common module. |
| 10 | Medium | Website-content editor gave no confirmation after saving. | "Saved" / error banner added. |
| 11 | Medium | Phones (320–430 px): header and cards wider than the screen; logo missing; Uzbek dates wrong in Chrome. | Layout, logo and date fixes. |
| 12 | Medium | Accessibility: low-contrast badges, unlabeled ranking-visibility selector, mismatched icon labels. | New colour tokens and proper labels. |
| 13 | High | Several new pages showed raw text keys instead of words (library shelf, AI sources, certificates). | Translations added in all three languages, plus a new automated test that every text used in the code exists. |
| 14 | High | After an error, new forms (gallery, notes, messages, AI documents) cleared what the person had typed; on the gallery form the second attempt saved without the caption and with the wrong "shows students" value. | Forms keep their contents on errors and clear only after success; consent is checked before uploading. |
| 15 | Medium | A gallery photo uploaded before a failed save stayed in storage. | The server removes the uploaded photo whenever the entry is not saved. |
| 16 | Medium | Menu links pointed to pages that did not exist yet (consent, consent records, error log). | Pages built and tested. |
| 17 | Low | Accessibility: the note editor's tab group contained non-tab buttons. | Tabs and tools separated. |

## Not tested / known limitations (honest list)

- **File uploads** are now tested end to end against a local storage stand-in that applies the real storage rules from the database (homework, messages, gallery, note images). It does not check file-size/type limits — on Supabase the buckets enforce those.
- **Realtime** (live notification counter, live message threads) — needs Supabase Realtime; not available in the test stack. The pages also refresh on their own after each action.
- **AI assistant with a real model** — tested without an API key (site-guide mode) and with unit tests of the prompt rules. Add your key and try it before showing it to students.
- **Semantic search** uses the `embed` Edge Function (Supabase's built-in gte-small model). In tests it was replaced by a deterministic stand-in; the real function is deployed but was not called with a real user during testing. gte-small understands English best; for Uzbek and Russian the keyword part of the search does most of the work. If the function is unavailable, the assistant falls back to keyword search automatically.
- **Password-reset emails** — need SMTP configured in Supabase.
- Translations have **not been reviewed by a native Uzbek or Russian speaker**.
- Abandoned exams close when a teacher opens results; for automatic closing every minute, add the optional Supabase Cron job (`WINDOWS_GUIDE.md`).
- **Deployed** at https://spetion-school.vercel.app (Supabase project *spetion-production*, Seoul). No custom domain yet.
- Not load-tested.
