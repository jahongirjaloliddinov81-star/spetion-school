-- =====================================================================
-- SPETION PRIVATE SCHOOL — core schema
-- Single-school deployment: no multi-tenant organisation table.
-- All identifiers lowercase snake_case, UUID primary keys, timestamptz.
-- =====================================================================

create extension if not exists pgcrypto;

create schema if not exists private;   -- helper functions, not exposed through the API

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type public.app_role as enum ('student', 'teacher', 'parent', 'director', 'admin');
create type public.assessment_kind as enum ('daily', 'homework', 'classwork', 'quiz', 'monthly', 'midterm', 'final');
create type public.attendance_status as enum ('present', 'absent', 'late', 'excused', 'sick');
create type public.submission_status as enum ('submitted', 'needs_correction', 'graded');
create type public.ticket_status as enum ('submitted', 'under_review', 'assigned', 'in_progress', 'waiting_for_student', 'resolved', 'closed');
create type public.audience as enum ('everyone', 'students', 'teachers', 'parents', 'classes');
create type public.ranking_visibility as enum ('full', 'anonymous', 'hidden');
create type public.content_status as enum ('draft', 'in_review', 'published', 'archived');
create type public.mastery_level as enum ('not_understood', 'need_practice', 'partial', 'understood', 'mastered');
create type public.timetable_change_kind as enum ('cancelled', 'substitution', 'room_change', 'moved');

-- ---------------------------------------------------------------------
-- School settings (exactly one row)
-- ---------------------------------------------------------------------
create table public.school_settings (
  id                  smallint primary key default 1 check (id = 1),
  school_name         text not null default 'Spetion Private School',
  timezone            text not null default 'Asia/Tashkent',
  ranking_visibility  public.ranking_visibility not null default 'anonymous',
  -- transparent, configurable ranking weights per assessment kind
  ranking_weights     jsonb not null default
    '{"daily":1,"homework":1,"classwork":1,"quiz":1.5,"monthly":2,"midterm":3,"final":4}'::jsonb,
  notify_parents_on_absence boolean not null default true,
  is_demo             boolean not null default false,
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          public.app_role not null,
  full_name     text not null check (length(full_name) between 2 and 120),
  student_code  text unique,
  phone         text,
  avatar_path   text,
  bio           text,
  is_public_teacher boolean not null default false,  -- shown on public website
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint student_code_only_for_students check (student_code is null or role = 'student')
);
create index profiles_role_idx on public.profiles (role);

create table public.parent_student_links (
  parent_id     uuid not null references public.profiles (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  relationship  text not null default 'guardian',
  created_at    timestamptz not null default now(),
  primary key (parent_id, student_id)
);
create index parent_student_links_student_idx on public.parent_student_links (student_id);

create table public.user_preferences (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  theme            text not null default 'system' check (theme in ('light', 'dark', 'system')),
  accent           text not null default 'spetion' check (accent in ('spetion', 'royal', 'violet', 'emerald', 'teal', 'rose')),
  density          text not null default 'comfortable' check (density in ('compact', 'comfortable')),
  font_scale       numeric(3,2) not null default 1.00 check (font_scale between 0.85 and 1.40),
  reduced_motion   boolean not null default false,
  sidebar_collapsed boolean not null default false,
  ui_locale        text not null default 'uz' check (ui_locale in ('en', 'uz', 'ru')),
  content_locale   text not null default 'uz' check (content_locale in ('en', 'uz', 'ru')),
  dashboard_layout jsonb not null default '[]'::jsonb,   -- ordered list of {id, visible}
  notification_prefs jsonb not null default '{}'::jsonb,
  role_settings    jsonb not null default '{}'::jsonb,   -- default class / child / report etc.
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- School organisation
-- ---------------------------------------------------------------------
create table public.academic_years (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,               -- e.g. 2026–2027
  starts_on   date not null,
  ends_on     date not null,
  is_current  boolean not null default false,
  check (ends_on > starts_on)
);
create unique index academic_years_one_current on public.academic_years (is_current) where is_current;

create table public.academic_terms (
  id          uuid primary key default gen_random_uuid(),
  year_id     uuid not null references public.academic_years (id) on delete cascade,
  name        text not null,
  starts_on   date not null,
  ends_on     date not null,
  check (ends_on > starts_on),
  unique (year_id, name)
);

create table public.subjects (
  id      uuid primary key default gen_random_uuid(),
  code    text not null unique,
  name    jsonb not null,                -- {"en": "...", "uz": "...", "ru": "..."}
  color   text not null default '#155EEF',
  is_active boolean not null default true
);

create table public.classes (
  id        uuid primary key default gen_random_uuid(),
  year_id   uuid not null references public.academic_years (id) on delete restrict,
  grade     smallint not null check (grade between 1 and 11),
  letter    text not null check (length(letter) between 1 and 3),
  home_room text,
  unique (year_id, grade, letter)
);

create table public.class_students (
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  joined_on   date not null default current_date,
  primary key (class_id, student_id)
);
create index class_students_student_idx on public.class_students (student_id);

create table public.class_supervisors (
  class_id    uuid primary key references public.classes (id) on delete cascade,
  teacher_id  uuid not null references public.profiles (id) on delete restrict
);
create index class_supervisors_teacher_idx on public.class_supervisors (teacher_id);

create table public.teacher_assignments (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles (id) on delete cascade,
  class_id    uuid not null references public.classes (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  unique (teacher_id, class_id, subject_id)
);
create index teacher_assignments_class_subject_idx on public.teacher_assignments (class_id, subject_id);

-- ---------------------------------------------------------------------
-- Timetable
-- ---------------------------------------------------------------------
create table public.bell_periods (
  period     smallint primary key check (period between 1 and 12),
  starts_at  time not null,
  ends_at    time not null,
  check (ends_at > starts_at)
);

create table public.timetable_entries (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete restrict,
  teacher_id  uuid not null references public.profiles (id) on delete restrict,
  weekday     smallint not null check (weekday between 1 and 6),  -- ISO: 1 = Monday
  period      smallint not null references public.bell_periods (period),
  room        text,
  valid_from  date not null default current_date,
  valid_to    date,
  unique (class_id, weekday, period, valid_from)
);
create index timetable_entries_teacher_idx on public.timetable_entries (teacher_id, weekday);

create table public.timetable_changes (
  id                    uuid primary key default gen_random_uuid(),
  entry_id              uuid not null references public.timetable_entries (id) on delete cascade,
  on_date               date not null,
  kind                  public.timetable_change_kind not null,
  substitute_teacher_id uuid references public.profiles (id),
  room                  text,
  note                  text,
  created_by            uuid references public.profiles (id),
  created_at            timestamptz not null default now(),
  unique (entry_id, on_date)
);

-- ---------------------------------------------------------------------
-- Marks
-- ---------------------------------------------------------------------
create table public.assessments (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete restrict,
  teacher_id  uuid not null references public.profiles (id) on delete restrict,
  term_id     uuid references public.academic_terms (id),
  kind        public.assessment_kind not null,
  title       text not null,
  held_on     date not null default current_date,
  max_score   numeric(5,2) not null default 5 check (max_score > 0),
  is_published boolean not null default true,
  created_at  timestamptz not null default now()
);
create index assessments_class_subject_idx on public.assessments (class_id, subject_id, held_on desc);

create table public.grade_records (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  score         numeric(5,2) not null check (score >= 0),
  comment       text,
  created_by    uuid not null references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (assessment_id, student_id)
);
create index grade_records_student_idx on public.grade_records (student_id, created_at desc);

-- ---------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------
create table public.attendance_sessions (
  id                 uuid primary key default gen_random_uuid(),
  timetable_entry_id uuid not null references public.timetable_entries (id) on delete cascade,
  held_on            date not null,
  recorded_by        uuid not null references public.profiles (id),
  created_at         timestamptz not null default now(),
  unique (timetable_entry_id, held_on)
);

create table public.attendance_records (
  session_id  uuid not null references public.attendance_sessions (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  status      public.attendance_status not null,
  note        text,
  updated_at  timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index attendance_records_student_idx on public.attendance_records (student_id);

-- ---------------------------------------------------------------------
-- Homework
-- ---------------------------------------------------------------------
create table public.assignments (
  id             uuid primary key default gen_random_uuid(),
  class_id       uuid not null references public.classes (id) on delete cascade,
  subject_id     uuid not null references public.subjects (id) on delete restrict,
  teacher_id     uuid not null references public.profiles (id) on delete restrict,
  title          text not null check (length(title) between 2 and 200),
  instructions   text not null default '',
  due_at         timestamptz not null,
  max_score      numeric(5,2) not null default 5 check (max_score > 0),
  allow_resubmit boolean not null default true,
  is_published   boolean not null default true,
  created_at     timestamptz not null default now()
);
create index assignments_class_due_idx on public.assignments (class_id, due_at);

create table public.assignment_attachments (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  storage_path  text not null,
  file_name     text not null,
  created_at    timestamptz not null default now()
);
create index assignment_attachments_assignment_idx on public.assignment_attachments (assignment_id);

create table public.assignment_submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  body          text not null default '',
  file_paths    text[] not null default '{}',
  status        public.submission_status not null default 'submitted',
  score         numeric(5,2) check (score >= 0),
  feedback      text,
  graded_by     uuid references public.profiles (id),
  submitted_at  timestamptz not null default now(),
  graded_at     timestamptz,
  unique (assignment_id, student_id)
);
create index assignment_submissions_student_idx on public.assignment_submissions (student_id);

-- ---------------------------------------------------------------------
-- Communication: announcements, notifications, calendar
-- ---------------------------------------------------------------------
create table public.announcements (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.profiles (id),
  title         text not null,
  body          text not null,
  audience      public.audience not null default 'everyone',
  class_ids     uuid[] not null default '{}',
  is_emergency  boolean not null default false,
  is_public     boolean not null default false,   -- also shown as news on the public site
  published_at  timestamptz not null default now(),
  check (audience <> 'classes' or cardinality(class_ids) > 0)
);
create index announcements_published_idx on public.announcements (published_at desc);

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null,               -- mark | homework | submission | attendance | announcement | support | consultation
  title        text not null,
  body         text,
  link         text,                        -- deep link inside the portal
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.calendar_events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  kind        text not null default 'event' check (kind in ('event', 'exam', 'holiday', 'meeting', 'competition', 'deadline')),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  class_id    uuid references public.classes (id) on delete cascade,   -- null = school-wide
  is_public   boolean not null default false,
  created_by  uuid not null references public.profiles (id),
  check (ends_at >= starts_at)
);
create index calendar_events_range_idx on public.calendar_events (starts_at);

-- ---------------------------------------------------------------------
-- Student Help Centre
-- ---------------------------------------------------------------------
create table public.support_categories (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique,
  name               jsonb not null,
  is_safeguarding    boolean not null default false,   -- restricted to safeguarding staff
  allows_anonymous   boolean not null default false,
  sort_order         smallint not null default 0
);

create sequence public.support_ticket_seq start 1001;

create table public.support_tickets (
  id             uuid primary key default gen_random_uuid(),
  ticket_no      text not null unique default ('SP-' || nextval('public.support_ticket_seq')::text),
  requester_id   uuid not null references public.profiles (id) on delete cascade,
  category_id    uuid not null references public.support_categories (id),
  subject_id     uuid references public.subjects (id),
  title          text not null check (length(title) between 3 and 200),
  body           text not null check (length(body) between 3 and 5000),
  status         public.ticket_status not null default 'submitted',
  is_confidential boolean not null default false,
  is_anonymous   boolean not null default false,   -- hides identity from assignees, not from safeguarding leads
  assigned_to    uuid references public.profiles (id),
  class_id       uuid references public.classes (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index support_tickets_requester_idx on public.support_tickets (requester_id, created_at desc);
create index support_tickets_assigned_idx on public.support_tickets (assigned_to, status);

create table public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets (id) on delete cascade,
  author_id   uuid not null references public.profiles (id),
  body        text not null check (length(body) between 1 and 5000),
  is_internal boolean not null default false,       -- staff-only note
  created_at  timestamptz not null default now()
);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

-- staff permission grants (instead of extra account roles)
create table public.staff_permissions (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  permission  text not null check (permission in ('safeguarding', 'facilities', 'support_triage', 'content_review', 'award_achievements')),
  primary key (user_id, permission)
);

-- ---------------------------------------------------------------------
-- Consultations
-- ---------------------------------------------------------------------
create table public.consultation_slots (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles (id) on delete cascade,
  subject_id  uuid references public.subjects (id),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  capacity    smallint not null default 1 check (capacity between 1 and 40),
  location    text,
  description text,
  for_grades  smallint[] not null default '{}',     -- empty = all grades
  is_cancelled boolean not null default false,
  check (ends_at > starts_at)
);
create index consultation_slots_starts_idx on public.consultation_slots (starts_at);

create table public.consultation_bookings (
  slot_id     uuid not null references public.consultation_slots (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  note        text,
  created_at  timestamptz not null default now(),
  primary key (slot_id, student_id)
);
create index consultation_bookings_student_idx on public.consultation_bookings (student_id);

-- ---------------------------------------------------------------------
-- Learning: achievements, goals, notes, topics, study notes, library
-- ---------------------------------------------------------------------
create table public.achievements (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        jsonb not null,
  description jsonb not null default '{}'::jsonb,
  icon        text not null default 'award'
);

create table public.student_achievements (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete restrict,
  awarded_by     uuid not null references public.profiles (id),
  awarded_on     date not null default current_date,
  note           text
);
create index student_achievements_student_idx on public.student_achievements (student_id);

create table public.study_goals (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (length(title) between 1 and 200),
  subject_id  uuid references public.subjects (id),
  due_on      date,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index study_goals_student_idx on public.study_goals (student_id, done_at);

create table public.student_notes (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  subject_id   uuid references public.subjects (id),
  folder       text,
  title        text not null,
  body         text not null default '',
  is_favourite boolean not null default false,
  updated_at   timestamptz not null default now()
);
create index student_notes_owner_idx on public.student_notes (owner_id, updated_at desc);

create table public.subject_topics (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  grade       smallint not null check (grade between 1 and 11),
  name        jsonb not null,
  sort_order  smallint not null default 0
);
create index subject_topics_subject_grade_idx on public.subject_topics (subject_id, grade);

create table public.topic_mastery (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  topic_id    uuid not null references public.subject_topics (id) on delete cascade,
  level       public.mastery_level not null,
  updated_at  timestamptz not null default now(),
  primary key (student_id, topic_id)
);

create table public.study_notes (             -- "Advanced Study Notes" / Shpargalkalar
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete restrict,
  grade       smallint not null check (grade between 1 and 11),
  topic_id    uuid references public.subject_topics (id),
  locale      text not null check (locale in ('en', 'uz', 'ru')),
  title       text not null,
  summary     text not null default '',
  content_md  text not null default '',       -- markdown with $LaTeX$ formulas
  status      public.content_status not null default 'draft',
  ai_assisted boolean not null default false,   -- AI drafts can never be auto-published
  author_id   uuid not null references public.profiles (id),
  reviewed_by uuid references public.profiles (id),
  published_at timestamptz,
  updated_at  timestamptz not null default now(),
  check (status <> 'published' or reviewed_by is not null)
);
create index study_notes_grade_subject_idx on public.study_notes (grade, subject_id) where status = 'published';

create table public.library_items (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  author       text,
  grade        smallint check (grade between 1 and 11),
  subject_id   uuid references public.subjects (id),
  kind         text not null default 'book' check (kind in ('book', 'textbook', 'workbook', 'reference', 'article', 'other')),
  locale       text check (locale in ('en', 'uz', 'ru')),
  storage_path text,
  is_published boolean not null default false,
  created_by   uuid references public.profiles (id),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Public website content (editable — never invent school history)
-- ---------------------------------------------------------------------
create table public.site_content (
  key         text primary key,          -- e.g. about.history, contact.phone
  value       jsonb not null,            -- {"en": "...", "uz": "...", "ru": "..."} or structured value
  updated_by  uuid references public.profiles (id),
  updated_at  timestamptz not null default now()
);

create table public.public_news (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        jsonb not null,
  body         jsonb not null,
  cover_path   text,
  kind         text not null default 'news' check (kind in ('news', 'achievement', 'competition', 'project', 'event')),
  is_published boolean not null default false,
  published_at timestamptz,
  created_by   uuid references public.profiles (id)
);

-- ---------------------------------------------------------------------
-- Audit log (written only by triggers / service role)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  table_name  text not null,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- updated_at maintenance
create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger prefs_touch before update on public.user_preferences for each row execute function private.touch_updated_at();
create trigger grades_touch before update on public.grade_records for each row execute function private.touch_updated_at();
create trigger attendance_touch before update on public.attendance_records for each row execute function private.touch_updated_at();
create trigger tickets_touch before update on public.support_tickets for each row execute function private.touch_updated_at();
create trigger notes_touch before update on public.student_notes for each row execute function private.touch_updated_at();
create trigger study_notes_touch before update on public.study_notes for each row execute function private.touch_updated_at();

insert into public.school_settings default values;
