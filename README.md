# Spetion Private School — Smart Digital School Platform

A school website and portal for **Spetion Private School** (Uchkurgan, Namangan Region): students, teachers, parents, the director and the platform administrator in one secure system. English · O‘zbekcha · Русский.

**Status:** all modules of the specification are built, tested and **live at https://spetion-school.vercel.app** (custom domain not connected yet). See [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) for exactly what is built and what comes next, and [`docs/QA_REPORT.md`](docs/QA_REPORT.md) for test results.

## What works today

- **Public website** — hero, about (editable), education, teachers, news, events, gallery, library, contact form; three languages; mobile menu.
- **Student** — dashboard with live lesson clock (Asia/Tashkent), marks, class position, attendance, homework, exams, goals; electronic journal with charts; timetable; homework submission; **online exams** with timer and autosave; **messages** to their own teachers; **AI study assistant**; Help Centre with a confidential safeguarding route; consultation booking; study planner; achievements; Study Notes with formulas; library; shared whiteboards; printable report.
- **Teacher** — dashboard, spreadsheet gradebook (+ Excel), attendance, homework, **exam builder** (8 question types, automatic marking, results to the journal, PDF mock exams), **study-note editor**, **digital whiteboard** with version history, messages with parents, library uploads, achievements, consultation hours, class announcements.
- **Parent** — everything for each linked child, messages with teachers, meeting invitations with replies.
- **Director** — school overview, class performance and rankings (+ Excel), study-note review and publishing, announcements, events and parent meetings, projects, documents, Help Centre and safeguarding review (every review audited).
- **Administrator** — accounts, school setup (years, terms, subjects, classes, supervisors, bell times, ranking settings), **timetable editor** with clash check, permissions, website content and news, audit log, health.
- **For everyone** — notifications with deep links, calendar (month/week/day), announcements, FAQ, lost & found, search, and full personalisation saved to the account.

## Tech

Next.js 15 · React 19 · TypeScript (strict) · Tailwind CSS 4 · next-intl · Recharts · Zod · Supabase (Postgres + RLS, Auth, Storage, Realtime) · Vitest · Playwright · axe-core.

## Quick start

Complete beginners: follow [`docs/WINDOWS_GUIDE.md`](docs/WINDOWS_GUIDE.md) — it explains every step and command.

```bash
npm install
cp .env.example .env.local          # fill in your Supabase URL and keys (+ optional ANTHROPIC_API_KEY)
npx supabase link --project-ref <ref>
npx supabase db push                # creates the database (add --include-seed for demo data)
npm run dev                         # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run check` | Type check + lint + unit tests + build |
| `npm test` | Unit + component tests (Vitest, React Testing Library) |
| `npm run test:db` | 137 database permission tests on a throw-away local PostgreSQL (`PGHOST`, `PGPORT`, `PGUSER`) |
| `npm run test:e2e` | Browser tests (needs a running app connected to a database with the demo seed) |

## Project structure

```
src/app/(public)        public website
src/app/login, auth     sign in, password reset
src/app/portal          the portal (one folder per feature; dashboards in _dashboards)
src/components          UI kit, app shell, charts, clock
src/lib                 Supabase clients, session, queries, pure logic (+ tests)
messages/               en.json, uz.json, ru.json
supabase/migrations     database: schema, RLS, logic, storage
supabase/seed.sql       DEMO data only
supabase/tests          RLS test suite + Supabase shims for local testing
e2e/                    Playwright browser + accessibility tests
docs/                   plan, guides, security, ranking, QA report
```

## Demo vs production

- `supabase/seed.sql` creates five demo logins (`student|teacher|parent|director|admin@demo.spetion.uz`, password `SpetionDemo#2026`) and fictional data. **Run it only in a separate demo project** (`npx supabase db push --include-seed`). Never in production.
- The login page shows demo shortcuts only when `NEXT_PUBLIC_DEMO_MODE=true`. Keep it `false` in production.

## Documentation

- [Implementation plan & status](docs/IMPLEMENTATION_PLAN.md)
- [Windows installation, Supabase, deployment, domain, backups](docs/WINDOWS_GUIDE.md)
- [Security & privacy](docs/SECURITY.md)
- [Ranking formula](docs/RANKING.md)
- [QA report](docs/QA_REPORT.md)
