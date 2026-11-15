# Spetion Private School — Implementation Plan & Status

This document is the architecture, the decisions behind it, and an honest checklist of what is built.

## 1. Research findings (Phase 1)

- No official website or verified public information for **Spetion Private School** was found online. The only public listing found is a business directory entry for a **"SPETION LC" study-centre branch** (Dustlik St 36, Uchkurgan).
  - Because the specification forbids invented history and forbids course-centre content, the public website ships with **editable, empty** History / Mission / Vision fields and *"to be published by the school"* placeholders for phone and Telegram. The school fills these in (`site_content` table).
- Grading uses the Uzbek **5-point scale** by default (configurable per assessment via `max_score`).
- School timezone: **Asia/Tashkent (UTC+5, no DST)**. Six-day week (Mon–Sat) supported.

## 2. Architecture

```
Browser ──► Next.js 15 (App Router, React 19, TypeScript strict)
              │  Server Components read data with the *user's* session
              │  Server Actions write data (Zod-validated)
              ▼
           Supabase
              ├─ Auth (email + password, no public sign-up)
              ├─ PostgreSQL + Row Level Security  ◄── the real security boundary
              ├─ Storage (9 buckets, path-based policies, signed URLs)
              └─ Realtime (live notification counter)
```

Key decisions (and why):

| Decision | Why |
|---|---|
| **Single-school schema** (no `organisations` table) | The platform is for one school only. Multi-tenancy adds a column to every policy and every query for no benefit. |
| **Security lives in the database (RLS), not the UI** | Every query runs as the signed-in user. Even a bug in a page cannot leak another student's marks. 96 automated database checks prove the rules. |
| **Helper functions in a `private` schema** (`SECURITY DEFINER`, `search_path=''`) | Avoids recursive RLS, keeps policies fast (`(select auth.uid())` cached once per query) and the helpers are not callable through the public API. |
| **Roles in `profiles.role`, set only from `app_metadata`** | `app_metadata` can only be written with the server secret key, so nobody can make themselves an admin. A guard trigger blocks non-admins from changing role, name, status or student ID. |
| **Extra responsibilities as permissions, not roles** | `staff_permissions` (safeguarding, facilities, support_triage, content_review, award_achievements) — exactly five account roles as specified. |
| **Notifications created by database triggers** | A mark, homework, absence, announcement or ticket reply *always* notifies the right people, whichever screen or tool created it. Never fake notifications. |
| **Bulk saves through transactional RPCs** (`save_grades`, `save_attendance`) | A gradebook save is all-or-nothing and still subject to RLS (`SECURITY INVOKER`). |
| **Cookie-based language (no `/en` URL prefix)** | Simpler links and deep links; the user's language is stored in their preferences and follows them across devices. |
| **Markdown + KaTeX for study notes, raw HTML disabled** | Formula rendering for maths/physics; teacher content cannot inject scripts. |
| **Ranking computed in SQL with a published formula** | Transparent (see `docs/RANKING.md`), configurable weights, and students only ever receive *their own* position — never a list of classmates. |

## 3. Phases and status

Legend: ✅ built and tested · 🟡 partly built · ⬜ not yet built

### Phase 1 — Research & architecture ✅
### Phase 2 — Design system ✅
Design tokens (`src/app/globals.css`), light/dark/system themes, 6 accent colours, density, text size, reduced motion, Inter + Manrope (Latin + Cyrillic), Lucide icons, original logo mark, empty states, skeleton/animation utilities, print styles.

### Phase 3 — Database & authentication ✅
7 migrations, 70+ tables/functions, RLS on every table, storage buckets & policies, demo seed, password reset flow, admin-only account creation.

### Phase 4 — Core dashboards ✅
Student, Teacher, Parent (multi-child), Director, Administrator — all on live data, all with personalisable widget order/visibility.

### Phase 5 — Academic modules ✅
| Module | Status |
|---|---|
| Electronic journal / marks (+ charts, filters, teacher feedback) | ✅ |
| Teacher spreadsheet gradebook (bulk entry, validation, delete confirmation, keyboard navigation, Excel export) | ✅ |
| Attendance (teacher bulk entry, student/parent view, parent notification setting, Excel export) | ✅ |
| Timetable (weekly, changes/cancellations, live clock; admin grid editor that keeps history and blocks teacher double-booking) | ✅ |
| Homework (create with attachments, submit text/files, resubmission rules, grading, request correction) | ✅ |
| Calendar (month, week and day views, events with parent invitations and RSVP) | ✅ |
| Ranking (transparent formula, anonymous/hidden/full modes set by admin, Excel export) | ✅ |
| Study Notes (grade default, formulas, print; teacher editor with template and preview; draft → review → publish → archive) | ✅ |
| Library (books, worksheets, videos, links; grade/subject filters; uploads; signed download links) | ✅ |
| Examination engine — 8 question types (single/multiple choice, true/false, short answer, number, fill-in-the-blanks, matching, open answer), question builder, shuffling, timer with autosave and auto-submit, automatic marking, teacher marking of open answers, results published to the journal, practice mode, PDF mock exams | ✅ |
| Printable student report (Print → Save as PDF) | ✅ |

### Phase 6 — Advanced features ✅
| Feature | Status |
|---|---|
| Notifications (triggers incl. exams, messages, meetings; unread counter; realtime bell; deep links; per-type opt-out) | ✅ |
| Student Help Centre (tracking numbers, statuses, replies, internal notes, confidential + safeguarding workflow) | ✅ |
| Consultation booking (capacity, no double booking, grade limits, 2-hour cancel rule) | ✅ |
| Study planner (goals, exam prep goals, progress) | ✅ |
| Achievements (view; staff award form) | ✅ |
| Personalisation (all 13 appearance options, saved per account) | ✅ |
| Announcements (audiences, classes, emergency, public) | ✅ |
| Director analytics, class rankings, Excel exports | ✅ |
| Admin: users, audit log, health; school setup (years/terms, subjects, classes & supervisors, bell times, ranking settings); timetable editor; permissions; website content & public news | ✅ |
| Messaging (parent ⇄ teacher, student ⇄ own teachers/supervisor; boundaries enforced in the database; read ticks; realtime; safeguarding lead can review a conversation; every review is audited) | ✅ |
| AI educational assistant (server-side, grade-aware, answers from approved study notes and FAQ, no access to marks or personal data, 40 questions/hour, feedback buttons, conversation history) | ✅ — needs an Anthropic API key; without one it works as a site guide |
| Digital whiteboard (pen, highlighter, eraser, shapes, arrows, text, formulas, images, pages, undo/redo, zoom, PNG export, version history, sharing with a class, lesson notes) | ✅ |
| FAQ, lost & found, document centre, difficult-topic tracker, school projects | ✅ |
| Student personal notes (folders, subjects, favourites, search, formulas, private images) | ✅ |
| Library shelf (bookmarks for books and study notes, reading progress) | ✅ |
| AI sources: teachers upload PDF/Word/text, reviewers approve; semantic search (pgvector + gte-small Edge Function) combined with keyword search | ✅ |
| Optional AI study-plan suggestions in the planner | ✅ |
| Message attachments | ✅ |
| Public gallery with photo-consent rule | ✅ |
| Parental consent records, privacy notice, leadership overview | ✅ |
| Error monitoring (server + browser) with admin error log; friendly error and 404 pages | ✅ |
| Database rate limits (Help Centre, messages, lost & found, contact form, error reports) | ✅ |
| Printable achievement certificates | ✅ |

### Phase 7 — Public website ✅ (content to be supplied by the school)
### Phase 8 — Internationalisation ✅ English, Uzbek (Latin), Russian — 1,095 strings each, completeness tested
### Phase 9 — Testing & security ✅ see `docs/QA_REPORT.md`
### Phase 10 — Deployment ✅ live at https://spetion-school.vercel.app (Vercel, auto-deploys from GitHub) with Supabase *spetion-production* — custom domain still to connect

## 4. Recommended next steps

1. **Go live** on your own Supabase + Vercel accounts (`WINDOWS_GUIDE.md`), with the school's real content, photos and staff list.
2. Have a native Uzbek and a native Russian speaker review the translations.
3. Turn on the AI assistant: add Vercel AI Gateway credits (no key needed on Vercel), check Admin → AI settings → Test connection, and decide with the director what students may ask it.
4. Optional: schedule `select public.close_expired_attempts();` every minute with Supabase Cron so abandoned exams close even if nobody opens them (the app also closes them when a teacher opens results).
5. Optional upgrades: a multilingual embedding model for better Uzbek/Russian meaning search; e-mail notifications (needs an e-mail provider); a native mobile app.
