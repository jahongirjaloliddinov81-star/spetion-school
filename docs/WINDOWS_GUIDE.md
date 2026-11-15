# Step-by-step guide for Windows (no experience needed)

This guide takes you from an empty Windows computer to a live website. Do the steps in order. Every command is explained.

> **Terminal** = a window where you type commands. In this guide we use **PowerShell**: press the Windows key, type `PowerShell`, press Enter. Type (or paste with right-click) a command and press Enter.

---

## Part A — Install the tools (once)

### 1. Install Node.js
Node.js runs the website on your computer.
1. Open https://nodejs.org and download the **LTS** version (22 or newer).
2. Run the installer and click *Next* until it finishes (keep the default options).
3. Close and reopen PowerShell, then check:
   ```powershell
   node -v
   ```
   *Shows the installed Node.js version, e.g. `v22.x.x`. If you see an error, restart the computer and try again.*

### 2. Install Git
Git keeps the history of your code and sends it to GitHub.
1. Download from https://git-scm.com/download/win and install with the default options.
2. Check:
   ```powershell
   git --version
   ```

### 3. Install Visual Studio Code
A free editor for opening and changing the project files: https://code.visualstudio.com → download → install. Tick *"Add 'Open with Code' action"* during installation.

### 4. Create a GitHub account
Go to https://github.com → *Sign up*. Then create a **private** repository named `spetion-school` (button *New*, choose *Private*, do **not** add a README).

---

## Part B — Get the project running on your computer

### 5. Download the project
Unzip `spetion-school-platform.zip` into a simple folder, for example `C:\Projects\spetion`. Then in PowerShell:
```powershell
cd C:\Projects\spetion
```
*`cd` = "change directory": the following commands run inside this folder.*

Connect the folder to your GitHub repository (replace `YOUR-NAME`):
```powershell
git init
git add .
git commit -m "Initial version"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/spetion-school.git
git push -u origin main
```
*`git init` starts version history · `git add .` selects all files · `git commit` saves a snapshot · `git remote add` links to GitHub · `git push` uploads. A browser window may ask you to sign in to GitHub.*

> The file `.env.local` (your secret keys) is **never** uploaded — it is listed in `.gitignore`.

### 6. Install dependencies
```powershell
npm install
```
*Downloads the libraries the project uses into a `node_modules` folder (takes a few minutes, only needed once and after updates).*

---

## Part C — Supabase (database, logins, files)

### 7. Create a Supabase account
https://supabase.com → *Start your project* → sign in with GitHub.

### 8. Create a project
1. *New project* → name `spetion-production`.
2. Choose a strong **database password** and store it in a password manager.
3. Region: the closest available to Uzbekistan (e.g. *Central EU (Frankfurt)*). Read `docs/SECURITY.md` → *Before launch* about data-location law first.
4. Wait ~2 minutes until the project is ready.

> Tip: create a **second** project `spetion-demo` for demonstrations and testing. Never put demo data into production.

### 9. Find the Project URL
Project → **Project Settings → Data API** (or *API*) → copy **Project URL** (looks like `https://abcd1234.supabase.co`).

### 10. Find the publishable key
Project Settings → **API Keys** → copy the **publishable** key (`sb_publishable_…`). If your project only shows *legacy* keys, use the **anon public** key. This key is safe in the browser because the database rules (RLS) protect the data.

### 11. Configure the environment variables (secrets)
1. In the project folder, copy `.env.example` to a new file named `.env.local`:
   ```powershell
   copy .env.example .env.local
   ```
2. Open it in VS Code (`code .env.local`) and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL from step 9
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = key from step 10
   - `SUPABASE_SECRET_KEY` = Project Settings → API Keys → **secret** key (`sb_secret_…`, or legacy *service_role*). **Never share this key, never put it in a file that starts with NEXT_PUBLIC, never send it in chat.**
   - `NEXT_PUBLIC_SITE_URL` = `http://localhost:3000` for now
   - `NEXT_PUBLIC_DEMO_MODE` = `false` (set `true` only in the demo project)
   - `ANTHROPIC_API_KEY` = *optional*, for the AI study assistant. Get it at https://console.anthropic.com → API Keys. **Secret — same rules as the secret key above.** Leave it empty and the assistant only gives simple help about the website.
   - `AI_MODEL` = leave as `claude-haiku-5-5` (students' model). `AI_MODEL_TEACHER` is optional (default `claude-sonnet-5-5`).
   - **On Vercel you don't need any AI key**: the site connects through Vercel AI Gateway by itself. You only need AI Gateway credits: Vercel → your team → **AI Gateway** → **Credits** → add credit, and set a monthly budget there. Then open the site as admin → **AI settings** → **Test connection**.

### 12. Create the database (run the migrations)
The `supabase/migrations` folder contains the database in 7 files.
```powershell
npx supabase login
```
*Opens the browser so the Supabase command-line tool can access your account.*
```powershell
npx supabase link --project-ref abcd1234
```
*Connects this folder to your project. `abcd1234` is the part of your Project URL before `.supabase.co`. Enter the database password from step 8.*
```powershell
npx supabase db push
```
*Creates all tables, security rules, functions and storage buckets in your project. Answer `Y` when asked.*

**Demo project only** — load the fictional demo data:
```powershell
npx supabase db push --include-seed
```

### Important Supabase settings (dashboard)
- **Authentication → Sign In / Providers → Email**: turn **off** *Allow new users to sign up*. (Accounts are created by the administrator.)
- **Authentication → URL Configuration**: Site URL = your real address (later `https://spetion.uz`); add redirect URL `https://spetion.uz/auth/confirm` (and `http://localhost:3000/auth/confirm` for testing).
- **Authentication → Emails → SMTP**: set up your own email sender (e.g. a school mailbox) so password-reset emails are delivered reliably.

### Create the first administrator
1. Supabase → **Authentication → Users → Add user → Create new user**: your email + a strong password, tick *Auto confirm*.
2. Supabase → **SQL Editor** → paste and run (change the email and name):
   ```sql
   update auth.users
      set raw_app_meta_data = raw_app_meta_data || '{"role":"admin","full_name":"Your Name"}'
    where email = 'you@example.com';
   ```
   *This gives the account the administrator role; the platform creates the profile automatically.*
3. Sign in to the website with that account. Then, in this order:
   1. **School setup** page: academic year and terms (mark one as current), subjects, bell times, classes.
   2. **Users** page: create the teachers, then students and parents (link parents to their children).
   3. **School setup → Classes**: choose each class supervisor.
   4. **Timetable** page: pick a class, fill the week grid, click *Save timetable*. The page warns you if a teacher would be in two classes at once.
   5. **Website content** page: history, mission, phone, address, news.

### Optional: close abandoned exams automatically
If a student closes the browser during a timed exam, the attempt is closed when the teacher opens the results. To close them every minute instead:
Supabase → **Integrations → Cron → Enable**, then **Create job**: name `close-exams`, schedule `* * * * *`, type *SQL snippet*, command:
```sql
select public.close_expired_attempts();
```

---

## Part D — Run and test locally

### 13. Run the project
```powershell
npm run dev
```
*Starts the website on your computer. Open http://localhost:3000 in your browser. Press `Ctrl + C` in PowerShell to stop it.*

### 14. Test the website
```powershell
npm run check
```
*Runs type checks, code style checks, unit tests and a production build. Everything should end without errors.*

Browser tests (needs the demo data and Google Chrome):
```powershell
npm run build
npm start
```
then in a second PowerShell window:
```powershell
npx playwright install chromium
npm run test:e2e
```
*Signs in as each demo role and clicks through the main features. A report is saved in `e2e-report`.*

---

## Part E — Put it on the internet

### 15. Deploy to Vercel
1. https://vercel.com → sign up with GitHub.
2. *Add New → Project* → import `spetion-school`.
3. Before clicking *Deploy*, open **Environment Variables** and add the same variables as in `.env.local` (with `NEXT_PUBLIC_SITE_URL` = your final address, e.g. `https://spetion.uz`, and `NEXT_PUBLIC_DEMO_MODE` = `false`).
4. Click **Deploy**. After ~2 minutes you get an address like `spetion-school.vercel.app`.

### 16. Connect a domain
1. Check availability and buy a domain from a registrar that sells `.uz` (e.g. through https://cctld.uz accredited registrars). Suggestions: `spetion.uz`, `spetionschool.uz` — these are only suggestions; check availability first.
2. Vercel → your project → **Settings → Domains → Add** → type `spetion.uz` (and `www.spetion.uz`).
3. Vercel shows DNS records (an **A** record and/or **CNAME**). Add exactly these at your registrar's DNS settings. Changes can take up to 24 hours.
4. Update Supabase → Authentication → URL Configuration with the new address.

### 17. HTTPS
Vercel issues and renews the HTTPS certificate automatically once the DNS is correct. Nothing to buy. The site also sends a header that tells browsers to always use HTTPS.

---

## Part F — Backups

### 18. Create backups
- **Automatic:** Supabase Pro plan and above keep daily backups (Project → Database → Backups). Point-in-time recovery is an optional add-on. The Free plan has **no** automatic backups — use the manual method below.
- **Manual (recommended weekly, and before every update):**
  ```powershell
  npx supabase db dump --linked -f backups\schema.sql
  npx supabase db dump --linked --data-only -f backups\data.sql
  ```
  *Saves the database structure and the data into the `backups` folder. Copy this folder to an external drive or a private cloud folder. These files contain children's data — store them securely and never upload them to GitHub.*
- **Files** (homework uploads, documents) live in Supabase Storage: download them from the dashboard (Storage) or ask Supabase support for a bulk export on paid plans.

### 19. Restore a backup
Restore into a **new, empty** Supabase project first to check it, never directly over production:
```powershell
npx supabase link --project-ref NEW-PROJECT-REF
npx supabase db push
psql "YOUR-NEW-DATABASE-CONNECTION-STRING" -f backups\data.sql
```
*`db push` recreates the structure, `psql` loads the data. Get the connection string in Supabase → Connect. `psql` is installed with PostgreSQL (https://www.postgresql.org/download/windows/ — you only need "Command Line Tools").*
For Pro-plan daily backups: Database → Backups → *Restore*.

---

## Part G — Updating the website

### 20. Update

**Your live setup (November 2026):** website https://spetion-school.vercel.app · GitHub `jahongirjaloliddinov81-star/spetion-school` · Supabase project *spetion-production* · your copy on the computer: `C:\Projects\spetion`.

**To get the newest code onto your computer** (after Claude or anyone else changed it on GitHub):
```powershell
cd C:\Projects\spetion
git pull
npm install
```
*`cd` moves into the project folder, `git pull` downloads the changes from GitHub, `npm install` updates the helper libraries if the list changed.*

**Important about the database:** the database of *spetion-production* was created through the Supabase connection, not with `npx supabase db push`, so the migration history in Supabase does not match the file names. **Do not run `npx supabase db push` against spetion-production.** New database changes are applied with the SQL Editor (or by Claude through the Supabase connection) after a backup.

**The `embed` function** (smart search for the AI assistant) lives in `supabase/functions/embed`. To redeploy it yourself: `npx supabase functions deploy embed --project-ref pbruorraavxishrbdwov`.

**If you change things yourself:**
1. Make changes (or receive an updated version), then:
   ```powershell
   npm install
   npm run check
   ```
2. If there are new files in `supabase/migrations`, back up first (step 18). For a **new** project you can run `npx supabase db push`; for *spetion-production* paste the new file into **SQL Editor → New query → Run** instead (see the note above).
3. Upload to GitHub — Vercel deploys automatically:
   ```powershell
   git add .
   git commit -m "Describe what changed"
   git push
   ```
4. If something goes wrong, Vercel → Deployments → choose the previous deployment → **Promote to Production** (instant rollback).
