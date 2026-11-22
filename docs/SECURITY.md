# Security & privacy

This platform stores information about children. The design rule is: **the database decides who sees what**; screens only display what the database already allowed.

## Accounts and roles

- Five roles: student, teacher, parent, director, administrator.
- **No public sign-up.** Turn it off in Supabase (Authentication → Sign In / Providers → *Allow new users to sign up* = off). Even if someone did sign up, they would receive no profile and could not read any data (tested).
- Accounts are created only by the administrator (Users page). This uses the **server secret key**, which exists only on the server (`SUPABASE_SECRET_KEY`, never `NEXT_PUBLIC_`).
- A database trigger stops anyone except the administrator changing role, name, active status or student ID.
- Disabling a user also blocks sign-in at Supabase Auth.
- Passwords are hashed by Supabase Auth (bcrypt). Temporary passwords are shown once; users change them in Settings.
- Login attempts are rate-limited by Supabase Auth. The password-reset form never reveals whether an email exists.

## Row Level Security (RLS)

RLS is enabled on **every** table. Summary:

| Data | Who can read | Who can change |
|---|---|---|
| Marks | the student, their linked parents, teachers of that subject in that class, the class supervisor, director, admin | only the teacher assigned to that class + subject |
| Attendance | student, parents, teachers of the class, leadership | the lesson's teacher (or a substitute) |
| Homework & submissions | the class (published only), parents, the teacher | teacher creates/grades; student submits own work only and cannot touch grading fields |
| Help Centre tickets | the requester; assignee; director/admin/triage staff; class supervisor for class issues | same |
| **Safeguarding reports** | the requester and **only** staff with the `safeguarding` permission (not the class supervisor, not the administrator by default) | same |
| Notes, goals, topic tracker | the owner only | the owner only |
| Audit log | administrator only | nobody (triggers only) |

The director can **monitor** marks but cannot create or change them. The director has no access to server secrets, database credentials or API keys — those live only in the hosting provider's environment settings.

Run the 96 automated checks: `npm run test:db` (see README).

## Anonymous and confidential reports

- Anonymous reporting is only possible in categories that allow it (bullying/safety).
- The interface tells the student honestly that the **designated safeguarding lead can still see who reported**, because the school may need to act to protect a child. The platform never promises absolute anonymity.

## Messaging

- Communication boundaries are enforced **in the database**, not just the screen: students may only start conversations with their own teachers and class supervisor; never with other students or with parents. Parents may write to their children's teachers and to the school leadership.
- The administrator **cannot** read private conversations.
- The designated safeguarding lead can open a conversation that involves a student **for review**. Every such review is recorded in the audit log (who, which conversation, when) before any message is shown.
- Attachments (PDF, images, Word, text; up to 3 × 10 MB) live in the private `message-files` store under `{conversation}/{sender}/…`. Only members (and the safeguarding lead during a review) can open them, through links that expire after 30 minutes.

## AI study assistant

- The API key is used **only on the server**; the browser never sees it.
- The assistant receives only: the question, the student's grade and language, and matching *published* study notes, FAQ entries and *approved* school documents. It **never** receives marks, attendance, names of other students or any other personal records.
- Uploaded AI source documents are invisible to students until a reviewer approves them.
- Semantic search: text is turned into "meaning vectors" by the `embed` Edge Function inside Supabase (built-in model, no outside service). Only signed-in users can call it.
- Optional study-plan suggestions use only the student's **own** upcoming exam titles/dates and subject averages; nothing is saved unless the student adds a suggestion, and AI output is validated (it cannot invent subjects).
- Instructions tell it to explain and guide rather than hand over answers to homework or exams, to stay on school topics, and to suggest a teacher or the Help Centre for personal or safety matters.
- Limit: 40 questions per user per hour. Conversations are private to their owner.
- Questions are sent to Anthropic for processing. Tell parents this in the privacy notice, and check it under the data-localization point below.

## Exams

- Answer keys are in a separate table that students can never read; marking happens inside the database.
- Students cannot change their score, mark their own answers or change answers after submitting.

## Files

- 12 storage buckets; only `public-assets` is public. Gallery photos are in a **private** bucket: visitors can open a photo only while it is published, and photos showing students cannot be published without confirmed parental consent (enforced by the database).
- Personal-note images (`personal-files`) can be opened only by their owner — not by parents, teachers or administrators.
- Private files are reached through **signed links that expire in 5–10 minutes**.
- Folder paths encode ownership (`student-uploads/<student>/<homework>/…`, `teacher-resources/<class>/…`) and storage policies check them.
- Allowed file types and maximum sizes are enforced by the buckets.

## Web protections

- React escapes all output; study-note Markdown is rendered **without raw HTML**.
- All writes go through Server Actions with Zod validation; Next.js Server Actions check the request origin (CSRF protection).
- Security headers: HSTS, frame-ancestors (only this site and the owner's portfolio jahongir-jaloliddinov.vercel.app may embed it), nosniff, strict referrer policy, permissions policy.
- SQL injection: the app never builds SQL strings; PostgREST parameterises every query; database functions use `search_path = ''`.
- The contact form uses a honeypot field and a per-visitor limit (a salted hash of the IP — the IP itself is never stored).
- Rate limits enforced in the database (cannot be bypassed through the API): Help Centre 10/hour, messages 60/10 min, lost & found 10/hour, error reports 30/10 min.

## Error monitoring

- Unhandled errors on the server (pages, actions, API) and in browsers are stored in `error_events`, visible only to administrators (Admin → Error log).
- Only the message, error code and page path are kept; query strings are removed and ids in the path are replaced by `:id`.

## Parental consent

- Parents record consent per child for school records, website photos and the AI assistant (Portal → Privacy & consent), against a versioned privacy notice (`school_settings.privacy_version`). Changing the version asks parents again.
- Leadership sees an overview (Admin → Consent records). Every change is audited.

## Audit log

Every change to marks, attendance, profiles (including role changes), staff permissions and school settings is recorded with who, when, before and after.

## Before launch (legal / organisational)

These are not software tasks, but they must be done:

1. Check the **Law of the Republic of Uzbekistan "On Personal Data"** (No. ZRU-547, 2019). Its Article 27-1 (in force since April 2021) required citizens' personal data to be stored on servers physically in Uzbekistan and registered in the State Register of personal data bases. **A revised Article 27-1 entered into force on 27 March 2026** and limits mandatory localization to specific categories (reported to include biometric/genetic data and telecom subscriber data); other data may be processed abroad if security standards are met. Supabase has no region in Uzbekistan, so ask a lawyer to confirm, under the current text, (a) whether school records of minors fall into a localized category, (b) whether the school must register its database in the State Register, and (c) the consent rules for children. If localization applies, use self-hosted Supabase on a server in Uzbekistan — the code works unchanged.
2. Collect **parental consent** for processing children's data and for any photos.
3. Write a privacy notice and a data-retention rule (e.g. delete accounts of leavers after N years).
4. Name a **designated safeguarding lead** and give only them the `safeguarding` permission.
5. Keep demo data out of production (see README → "Demo vs production").


## AI provider

The AI assistant calls Claude models through Vercel AI Gateway, authenticated with the deployment's own short-lived Vercel OIDC token (no long-lived key stored). A direct `ANTHROPIC_API_KEY`, if set, takes priority. Only the question, grade, language and approved school materials are sent — never marks, attendance or names; each request carries an opaque user id for abuse tracing. Each user is limited to 40 questions per hour, and provider errors are logged to the Error log without message contents. Administrators see only counts (`ai_usage_summary`), never conversations.
