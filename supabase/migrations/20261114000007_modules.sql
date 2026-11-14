-- =====================================================================
-- Milestone 2 modules: examinations, messaging, whiteboard, AI assistant,
-- FAQ, lost & found, meetings, school projects, resource centre.
-- =====================================================================

-- ---------------------------------------------------------------------
-- EXAMINATIONS
-- ---------------------------------------------------------------------
create type public.exam_mode as enum ('online', 'pdf');
create type public.exam_status as enum ('draft', 'published', 'results_published');
create type public.question_type as enum ('single', 'multiple', 'true_false', 'short', 'long', 'numeric', 'matching', 'fill_blank');
create type public.attempt_status as enum ('in_progress', 'submitted', 'graded');

create table public.exams (
  id                uuid primary key default gen_random_uuid(),
  class_id          uuid not null references public.classes (id) on delete cascade,
  subject_id        uuid not null references public.subjects (id) on delete restrict,
  teacher_id        uuid not null references public.profiles (id) on delete restrict,
  title             text not null check (length(title) between 2 and 200),
  instructions      text not null default '',
  mode              public.exam_mode not null default 'online',
  is_practice       boolean not null default false,          -- practice / mock: never written to the journal
  journal_kind      public.assessment_kind not null default 'quiz',
  opens_at          timestamptz not null,
  closes_at         timestamptz not null,
  duration_minutes  smallint not null default 40 check (duration_minutes between 1 and 300),
  shuffle_questions boolean not null default true,
  shuffle_options   boolean not null default true,
  pdf_path          text,
  status            public.exam_status not null default 'draft',
  assessment_id     uuid references public.assessments (id) on delete set null,
  created_at        timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index exams_class_idx on public.exams (class_id, opens_at desc);

create table public.exam_questions (
  id        uuid primary key default gen_random_uuid(),
  exam_id   uuid not null references public.exams (id) on delete cascade,
  position  smallint not null,
  type      public.question_type not null,
  prompt    text not null check (length(prompt) between 1 and 5000),
  points    numeric(5,2) not null default 1 check (points > 0),
  -- choices: [{"id":"a","text":"..."}]; matching: {"left":[{"id","text"}],"right":[{"id","text"}]}
  options   jsonb not null default '[]'::jsonb
);
create index exam_questions_exam_idx on public.exam_questions (exam_id, position);

-- Correct answers live in a separate table students can never read.
-- single: {"choice":"a"} · multiple: {"choices":["a","c"]} · true_false: {"value":true}
-- short / fill_blank: {"accepted":["...", ...]} or {"blanks":[["..."],["..."]]}
-- numeric: {"value":3.14,"tolerance":0.01} · matching: {"pairs":{"l1":"r2",...}} · long: {} (teacher marks)
create table public.exam_answer_keys (
  question_id uuid primary key references public.exam_questions (id) on delete cascade,
  answer      jsonb not null default '{}'::jsonb
);

create table public.exam_attempts (
  id             uuid primary key default gen_random_uuid(),
  exam_id        uuid not null references public.exams (id) on delete cascade,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  started_at     timestamptz not null default now(),
  deadline_at    timestamptz not null,
  submitted_at   timestamptz,
  auto_submitted boolean not null default false,
  question_order uuid[] not null default '{}',
  status         public.attempt_status not null default 'in_progress',
  score          numeric(6,2),
  max_score      numeric(6,2),
  unique (exam_id, student_id)
);
create index exam_attempts_student_idx on public.exam_attempts (student_id);

create table public.exam_answers (
  attempt_id    uuid not null references public.exam_attempts (id) on delete cascade,
  question_id   uuid not null references public.exam_questions (id) on delete cascade,
  response      jsonb not null default 'null'::jsonb,
  auto_score    numeric(5,2),
  teacher_score numeric(5,2),
  feedback      text,
  updated_at    timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- ---------------------------------------------------------------------
-- MESSAGING
-- ---------------------------------------------------------------------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  subject         text not null check (length(subject) between 1 and 200),
  created_by      uuid not null references public.profiles (id),
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id       uuid not null references public.profiles (id),
  body            text not null check (length(body) between 1 and 5000),
  created_at      timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------
-- WHITEBOARD
-- ---------------------------------------------------------------------
create table public.whiteboards (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  class_id    uuid references public.classes (id) on delete cascade,
  subject_id  uuid references public.subjects (id),
  title       text not null check (length(title) between 1 and 200),
  topic       text,
  is_shared   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index whiteboards_class_idx on public.whiteboards (class_id, updated_at desc);
create table public.whiteboard_versions (
  id          bigint generated always as identity primary key,
  board_id    uuid not null references public.whiteboards (id) on delete cascade,
  version     int not null,
  data        jsonb not null,             -- {"pages":[{"bg":"grid","items":[...]}]}
  created_by  uuid not null references public.profiles (id),
  created_at  timestamptz not null default now(),
  unique (board_id, version)
);
create table public.whiteboard_notes (
  board_id    uuid not null references public.whiteboards (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null default '',
  updated_at  timestamptz not null default now(),
  primary key (board_id, user_id)
);

-- ---------------------------------------------------------------------
-- AI ASSISTANT
-- ---------------------------------------------------------------------
create table public.ai_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  mode        text not null default 'learn' check (mode in ('learn', 'teacher')),
  title       text not null default '',
  created_at  timestamptz not null default now()
);
create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant')),
  content         text not null,
  sources         jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);
create index ai_messages_conv_idx on public.ai_messages (conversation_id, created_at);
create table public.ai_feedback (
  message_id  uuid primary key references public.ai_messages (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  helpful     boolean not null,
  comment     text,
  created_at  timestamptz not null default now()
);

-- searchable learning content (approved sources only)
alter table public.study_notes add column search tsvector
  generated always as (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(content_md, ''))) stored;
create index study_notes_search_idx on public.study_notes using gin (search);

-- ---------------------------------------------------------------------
-- FAQ, LOST & FOUND, MEETINGS, PROJECTS, RESOURCES
-- ---------------------------------------------------------------------
create table public.faqs (
  id           uuid primary key default gen_random_uuid(),
  question     jsonb not null,
  answer       jsonb not null,
  link         text,
  sort_order   smallint not null default 0,
  is_published boolean not null default true
);

create table public.lost_found_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('lost', 'found')),
  title       text not null check (length(title) between 2 and 120),
  description text not null default '' check (length(description) <= 1000),
  location    text,
  occurred_on date not null default current_date,
  image_path  text,
  status      text not null default 'open' check (status in ('open', 'claimed', 'returned')),
  reported_by uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.event_participants (
  event_id   uuid not null references public.calendar_events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  response   text not null default 'pending' check (response in ('pending', 'yes', 'no', 'alternative')),
  note       text check (length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.school_projects (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (length(name) between 2 and 200),
  description        text not null default '',
  responsible_id     uuid references public.profiles (id),
  participants       text not null default '',
  deadline           date,
  status             text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'cancelled')),
  results            text not null default '',
  created_by         uuid not null references public.profiles (id),
  created_at         timestamptz not null default now()
);

alter table public.library_items drop constraint library_items_kind_check;
alter table public.library_items add constraint library_items_kind_check
  check (kind in ('book', 'textbook', 'workbook', 'reference', 'article', 'worksheet', 'presentation', 'video', 'mock_exam', 'other'));
alter table public.library_items add column class_id uuid references public.classes (id) on delete cascade;   -- null = whole school
alter table public.library_items add column url text check (url is null or url ~ '^https://');
alter table public.library_items add column description text not null default '';

-- ---------------------------------------------------------------------
-- GRANTS + RLS
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.exams, public.exam_questions, public.exam_answer_keys, public.exam_attempts, public.exam_answers,
  public.conversations, public.conversation_members, public.messages, public.whiteboards, public.whiteboard_versions, public.whiteboard_notes,
  public.ai_conversations, public.ai_messages, public.ai_feedback, public.faqs, public.lost_found_items, public.event_participants,
  public.school_projects to authenticated;
revoke insert, update, delete on public.exam_attempts, public.conversations, public.conversation_members, public.ai_messages from authenticated;
grant update (last_read_at) on public.conversation_members to authenticated;
grant update (teacher_score, feedback) on public.exam_answers to authenticated;
revoke update on public.exam_answers from authenticated;
grant update (teacher_score, feedback) on public.exam_answers to authenticated;

do $$
declare t text;
begin
  foreach t in array array['exams','exam_questions','exam_answer_keys','exam_attempts','exam_answers','conversations','conversation_members',
    'messages','whiteboards','whiteboard_versions','whiteboard_notes','ai_conversations','ai_messages','ai_feedback','faqs',
    'lost_found_items','event_participants','school_projects'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- exams ---------------------------------------------------------------
create or replace function private.exam_teacher(p_exam uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exams e where e.id = p_exam and (select private.teaches(e.class_id, e.subject_id)))
$$;
create or replace function private.exam_visible(p_exam uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exams e where e.id = p_exam and (
    (select private.teaches(e.class_id, e.subject_id)) or (select private.is_leadership()) or (select private.supervises(e.class_id))
    or (e.status <> 'draft' and ((select private.in_class(e.class_id)) or (select private.child_in_class(e.class_id))))))
$$;
create or replace function private.owns_attempt(p_attempt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exam_attempts a where a.id = p_attempt and a.student_id = (select auth.uid()))
$$;
create or replace function private.attempt_open(p_attempt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exam_attempts a where a.id = p_attempt and a.student_id = (select auth.uid())
                 and a.status = 'in_progress' and now() <= a.deadline_at + interval '30 seconds')
$$;
create or replace function private.attempt_exam(p_attempt uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select exam_id from public.exam_attempts where id = p_attempt $$;

create policy exams_read on public.exams for select to authenticated using ((select private.exam_visible(id)));
create policy exams_write on public.exams for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)))
  with check (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)));

-- Students read questions only while they have an attempt (or after results), never before the exam opens.
create policy questions_read on public.exam_questions for select to authenticated
  using ((select private.exam_teacher(exam_id)) or (select private.is_leadership())
         or exists (select 1 from public.exam_attempts a where a.exam_id = exam_questions.exam_id and a.student_id = (select auth.uid()))
         or exists (select 1 from public.exams e where e.id = exam_questions.exam_id and e.status = 'results_published' and (select private.exam_visible(e.id))));
create policy questions_write on public.exam_questions for all to authenticated
  using ((select private.exam_teacher(exam_id))) with check ((select private.exam_teacher(exam_id)));
create policy keys_teacher on public.exam_answer_keys for all to authenticated
  using (exists (select 1 from public.exam_questions q where q.id = question_id and (select private.exam_teacher(q.exam_id))))
  with check (exists (select 1 from public.exam_questions q where q.id = question_id and (select private.exam_teacher(q.exam_id))));

create policy attempts_read on public.exam_attempts for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_parent_of(student_id))
         or (select private.exam_teacher(exam_id)) or (select private.is_leadership()));

create policy answers_read on public.exam_answers for select to authenticated
  using ((select private.owns_attempt(attempt_id)) or (select private.exam_teacher(private.attempt_exam(attempt_id))) or (select private.is_leadership())
         or exists (select 1 from public.exam_attempts a where a.id = attempt_id and (select private.is_parent_of(a.student_id))));
create policy answers_student_insert on public.exam_answers for insert to authenticated
  with check ((select private.attempt_open(attempt_id)) and auto_score is null and teacher_score is null and feedback is null);
create policy answers_student_update on public.exam_answers for update to authenticated
  using ((select private.attempt_open(attempt_id)) or (select private.exam_teacher(private.attempt_exam(attempt_id))))
  with check ((select private.attempt_open(attempt_id)) or (select private.exam_teacher(private.attempt_exam(attempt_id))));

-- students may change only `response`, teachers only teacher_score/feedback (column grants + guard)
grant update (response) on public.exam_answers to authenticated;
create or replace function private.guard_exam_answer() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- server-side marking (security definer functions run as the owner) is always allowed
  if (select auth.uid()) is null or current_user not in ('authenticated', 'anon') then new.updated_at := now(); return new; end if;
  if (select private.exam_teacher(private.attempt_exam(new.attempt_id))) then
    if new.response is distinct from old.response then raise exception 'Teachers cannot change answers' using errcode = '42501'; end if;
  else
    if new.teacher_score is distinct from old.teacher_score or new.feedback is distinct from old.feedback or new.auto_score is distinct from old.auto_score then
      raise exception 'Students cannot mark answers' using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger exam_answers_guard before update on public.exam_answers for each row execute function private.guard_exam_answer();

-- Auto-marking of one answer against its key
create or replace function private.auto_mark(p_type public.question_type, p_key jsonb, p_resp jsonb, p_points numeric)
returns numeric language plpgsql immutable set search_path = '' as $$
declare v_total int; v_ok int; v_norm text;
begin
  if p_resp is null or p_resp = 'null'::jsonb then return 0; end if;
  case p_type
    when 'single' then return case when p_resp #>> '{}' = p_key ->> 'choice' then p_points else 0 end;
    when 'true_false' then return case when (p_resp #>> '{}')::boolean = (p_key ->> 'value')::boolean then p_points else 0 end;
    when 'multiple' then
      return case when (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(p_resp) x)
                     = (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(p_key -> 'choices') x)
                  then p_points else 0 end;
    when 'numeric' then
      return case when abs((replace(p_resp #>> '{}', ',', '.'))::numeric - (p_key ->> 'value')::numeric) <= coalesce((p_key ->> 'tolerance')::numeric, 0)
                  then p_points else 0 end;
    when 'short' then
      v_norm := lower(regexp_replace(trim(p_resp #>> '{}'), '\s+', ' ', 'g'));
      return case when exists (select 1 from jsonb_array_elements_text(p_key -> 'accepted') a where lower(regexp_replace(trim(a), '\s+', ' ', 'g')) = v_norm)
                  then p_points else 0 end;
    when 'fill_blank' then
      v_total := jsonb_array_length(p_key -> 'blanks');
      select count(*) into v_ok from generate_series(0, v_total - 1) i
       where exists (select 1 from jsonb_array_elements_text(p_key -> 'blanks' -> i) a
                     where lower(trim(a)) = lower(trim(coalesce(p_resp ->> i, ''))));
      return round(p_points * v_ok / nullif(v_total, 0), 2);
    when 'matching' then
      select count(*), count(*) filter (where p_resp ->> k = v) into v_total, v_ok from jsonb_each_text(p_key -> 'pairs') as kv(k, v);
      return round(p_points * v_ok / nullif(v_total, 0), 2);
    else return null;   -- long answers are marked by the teacher
  end case;
exception when others then
  return 0;   -- malformed answer (e.g. text in a numeric field) scores zero
end $$;

-- Start (or resume) an attempt
create or replace function public.start_exam(p_exam uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e record; v_id uuid; v_order uuid[];
begin
  select * into e from public.exams where id = p_exam;
  if e is null or e.status = 'draft' or e.mode <> 'online' then raise exception 'Exam not available' using errcode = 'P0001'; end if;
  if not (select private.in_class(e.class_id)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select id into v_id from public.exam_attempts where exam_id = p_exam and student_id = (select auth.uid());
  if v_id is not null then return v_id; end if;
  if now() < e.opens_at then raise exception 'The exam has not opened yet' using errcode = 'P0001'; end if;
  if now() > e.closes_at then raise exception 'The exam is closed' using errcode = 'P0001'; end if;
  select array_agg(id order by case when e.shuffle_questions then random() else position end) into v_order
    from public.exam_questions where exam_id = p_exam;
  insert into public.exam_attempts (exam_id, student_id, deadline_at, question_order)
  values (p_exam, (select auth.uid()), least(now() + make_interval(mins => e.duration_minutes), e.closes_at), coalesce(v_order, '{}'))
  returning id into v_id;
  return v_id;
end $$;

-- Marks objective questions and closes an attempt (no permission check: callers check).
create or replace function private.finalize_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a record; v_manual boolean;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a is null or a.status <> 'in_progress' then return; end if;
  insert into public.exam_answers (attempt_id, question_id, response)
  select a.id, q.id, 'null'::jsonb from public.exam_questions q where q.exam_id = a.exam_id
  on conflict do nothing;
  update public.exam_answers ans set auto_score = private.auto_mark(q.type, k.answer, ans.response, q.points)
    from public.exam_questions q left join public.exam_answer_keys k on k.question_id = q.id
   where ans.attempt_id = a.id and q.id = ans.question_id;
  select exists (select 1 from public.exam_questions where exam_id = a.exam_id and type = 'long') into v_manual;
  update public.exam_attempts set submitted_at = now(), auto_submitted = now() > a.deadline_at,
         status = case when v_manual then 'submitted'::public.attempt_status else 'graded'::public.attempt_status end
   where id = a.id;
  perform private.recalc_attempt(a.id);
end $$;

-- Submit: by the student, or by the teacher/leadership once the time is up (auto-submission).
create or replace function public.submit_exam(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  if a is null then raise exception 'Not found' using errcode = 'P0002'; end if;
  if not (a.student_id = (select auth.uid()) or (now() > a.deadline_at + interval '30 seconds'
          and ((select private.exam_teacher(a.exam_id)) or (select private.is_leadership())))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform private.finalize_attempt(p_attempt);
end $$;

create or replace function private.recalc_attempt(p_attempt uuid) returns void
language sql security definer set search_path = '' as $$
  update public.exam_attempts a set
    score = (select coalesce(sum(coalesce(ans.teacher_score, ans.auto_score, 0)), 0) from public.exam_answers ans where ans.attempt_id = a.id),
    max_score = (select coalesce(sum(q.points), 0) from public.exam_questions q where q.exam_id = a.exam_id),
    status = case when a.status = 'in_progress' then a.status
                  when exists (select 1 from public.exam_answers ans join public.exam_questions q on q.id = ans.question_id
                               where ans.attempt_id = a.id and q.type = 'long' and ans.teacher_score is null) then 'submitted'
                  else 'graded' end
  where a.id = p_attempt
$$;

create or replace function private.on_teacher_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.teacher_score is distinct from old.teacher_score then perform private.recalc_attempt(new.attempt_id); end if;
  return new;
end $$;
create trigger exam_answer_marked after update on public.exam_answers for each row execute function private.on_teacher_mark();

-- Close every attempt whose time is up (also safe to schedule with pg_cron every minute)
create or replace function public.close_expired_attempts(p_exam uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.exam_attempts where status = 'in_progress' and now() > deadline_at + interval '30 seconds'
             and (p_exam is null or exam_id = p_exam) loop
    perform private.finalize_attempt(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Publish results: writes the marks into the electronic journal (unless practice)
create or replace function public.publish_exam_results(p_exam uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare e record; v_assessment uuid; v_max numeric; n int;
begin
  select * into e from public.exams where id = p_exam;
  if e is null or not (select private.exam_teacher(p_exam)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  perform public.close_expired_attempts(p_exam);
  if exists (select 1 from public.exam_attempts where exam_id = p_exam and status <> 'graded') then
    raise exception 'Some answers still need marking' using errcode = 'P0001';
  end if;
  select coalesce(sum(points), 0) into v_max from public.exam_questions where exam_id = p_exam;
  if not e.is_practice and v_max > 0 then
    v_assessment := e.assessment_id;
    if v_assessment is null then
      insert into public.assessments (class_id, subject_id, teacher_id, kind, title, held_on, max_score)
      values (e.class_id, e.subject_id, e.teacher_id, e.journal_kind, e.title, (e.opens_at at time zone 'Asia/Tashkent')::date, v_max)
      returning id into v_assessment;
    end if;
    insert into public.grade_records (assessment_id, student_id, score, created_by)
    select v_assessment, a.student_id, a.score, e.teacher_id from public.exam_attempts a where a.exam_id = p_exam
    on conflict (assessment_id, student_id) do update set score = excluded.score;
  end if;
  update public.exams set status = 'results_published', assessment_id = v_assessment where id = p_exam;
  get diagnostics n = row_count;
  return (select count(*)::int from public.exam_attempts where exam_id = p_exam);
end $$;

-- notify the class when an exam is published
create or replace function private.on_exam_published() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.status = 'published' and old.status = 'draft' then
    for r in select student_id from public.class_students where class_id = new.class_id loop
      perform private.notify_student_and_parents(r.student_id, 'exam', new.title,
        to_char(new.opens_at at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI'), '/portal/exams/' || new.id::text);
    end loop;
  elsif new.status = 'results_published' and old.status <> 'results_published' then
    for r in select student_id from public.exam_attempts where exam_id = new.id loop
      perform private.notify_student_and_parents(r.student_id, 'exam', new.title, 'results', '/portal/exams/' || new.id::text);
    end loop;
  end if;
  return new;
end $$;
create trigger exam_notify after update on public.exams for each row execute function private.on_exam_published();

-- messaging -------------------------------------------------------------
-- Who may start a conversation with whom (school communication boundaries):
--   staff ↔ staff; teacher ↔ own students and their parents; leadership ↔ anyone;
--   students and parents never with unrelated adults, students never with students.
create or replace function private.can_message(p_other uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me public.app_role; other public.app_role;
begin
  select role into me from public.profiles where id = (select auth.uid()) and is_active;
  select role into other from public.profiles where id = p_other and is_active;
  if me is null or other is null or p_other = (select auth.uid()) then return false; end if;
  if me in ('director', 'admin') or other in ('director', 'admin') then return true; end if;
  if me = 'teacher' and other = 'teacher' then return true; end if;
  if me = 'teacher' and other = 'student' then return (select private.teaches_student(p_other)); end if;
  if me = 'student' and other = 'teacher' then
    return exists (select 1 from public.class_students c where c.student_id = (select auth.uid())
                   and (exists (select 1 from public.teacher_assignments t where t.teacher_id = p_other and t.class_id = c.class_id)
                        or exists (select 1 from public.class_supervisors s where s.teacher_id = p_other and s.class_id = c.class_id)));
  end if;
  if me = 'teacher' and other = 'parent' then
    return exists (select 1 from public.parent_student_links l where l.parent_id = p_other and (select private.teaches_student(l.student_id)));
  end if;
  if me = 'parent' and other = 'teacher' then
    return exists (select 1 from public.parent_student_links l join public.class_students c on c.student_id = l.student_id
                   where l.parent_id = (select auth.uid())
                     and (exists (select 1 from public.teacher_assignments t where t.teacher_id = p_other and t.class_id = c.class_id)
                          or exists (select 1 from public.class_supervisors s where s.teacher_id = p_other and s.class_id = c.class_id)));
  end if;
  return false;
end $$;

create or replace function private.is_member(p_conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members m where m.conversation_id = p_conv and m.user_id = (select auth.uid()))
$$;
-- safeguarding lead may review conversations that include a student
create or replace function private.can_review_conversation(p_conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.has_permission('safeguarding')) and exists (
    select 1 from public.conversation_members m join public.profiles p on p.id = m.user_id
    where m.conversation_id = p_conv and p.role = 'student')
$$;

create policy conv_read on public.conversations for select to authenticated
  using ((select private.is_member(id)) or (select private.can_review_conversation(id)));
create policy members_read on public.conversation_members for select to authenticated
  using ((select private.is_member(conversation_id)) or (select private.can_review_conversation(conversation_id)));
create policy members_update_self on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy messages_read on public.messages for select to authenticated
  using ((select private.is_member(conversation_id)) or (select private.can_review_conversation(conversation_id)));
create policy messages_insert on public.messages for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.is_member(conversation_id)));

create or replace function public.start_conversation(p_recipient uuid, p_subject text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not (select private.can_message(p_recipient)) then
    raise exception 'You cannot message this person' using errcode = '42501';
  end if;
  insert into public.conversations (subject, created_by) values (left(trim(p_subject), 200), (select auth.uid())) returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id, last_read_at) values (v_id, (select auth.uid()), now()), (v_id, p_recipient, null);
  insert into public.messages (conversation_id, author_id, body) values (v_id, (select auth.uid()), p_body);
  return v_id;
end $$;

create or replace function public.my_contacts()
returns table (id uuid, full_name text, role public.app_role)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role from public.profiles p
   where p.is_active and p.id <> (select auth.uid()) and (select private.can_message(p.id))
   order by p.role, p.full_name
$$;

create or replace function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; v_author text; v_subject text;
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.author_id;
  select full_name into v_author from public.profiles where id = new.author_id;
  select subject into v_subject from public.conversations where id = new.conversation_id;
  for r in select user_id from public.conversation_members where conversation_id = new.conversation_id and user_id <> new.author_id loop
    perform private.notify(r.user_id, 'message', v_author || ': ' || v_subject, left(new.body, 140), '/portal/messages/' || new.conversation_id::text);
  end loop;
  return new;
end $$;
create trigger message_notify after insert on public.messages for each row execute function private.on_message();

-- whiteboard ------------------------------------------------------------
create or replace function private.board_access(p_board uuid, p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.whiteboards b where b.id = p_board and (
    b.owner_id = (select auth.uid())
    or (not p_write and ((select private.is_leadership())
        or (b.class_id is not null and (select private.teaches_class(b.class_id)))
        or (b.is_shared and b.class_id is not null and ((select private.in_class(b.class_id)) or (select private.child_in_class(b.class_id))))))))
$$;
create policy boards_read on public.whiteboards for select to authenticated using ((select private.board_access(id, false)));
create policy boards_write on public.whiteboards for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (select private.my_role()) in ('teacher', 'director', 'admin')
              and (class_id is null or (select private.teaches_class(class_id)) or (select private.is_leadership())));
create policy board_versions_read on public.whiteboard_versions for select to authenticated using ((select private.board_access(board_id, false)));
create policy board_versions_insert on public.whiteboard_versions for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.board_access(board_id, true)));
create policy board_notes_own on public.whiteboard_notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.board_access(board_id, false)));

-- ai --------------------------------------------------------------------
create policy ai_conv_own on public.ai_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_msg_own on public.ai_messages for select to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));
create policy ai_feedback_own on public.ai_feedback for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_feedback_admin on public.ai_feedback for select to authenticated using ((select private.is_admin()));

-- AI messages are written by the server through this function, after the caller is checked.
create or replace function public.add_ai_message(p_conversation uuid, p_role text, p_content text, p_sources jsonb default '[]')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.ai_conversations where id = p_conversation and user_id = (select auth.uid())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.ai_messages (conversation_id, role, content, sources) values (p_conversation, p_role, left(p_content, 20000), coalesce(p_sources, '[]'))
  returning id into v_id;
  return v_id;
end $$;

-- rate limit helper: messages sent by the caller in the last hour
create or replace function public.ai_usage_last_hour() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.ai_messages m join public.ai_conversations c on c.id = m.conversation_id
   where c.user_id = (select auth.uid()) and m.role = 'user' and m.created_at > now() - interval '1 hour'
$$;

-- retrieval over APPROVED content only (published study notes + published FAQ)
create or replace function public.search_learning_content(p_query text, p_grade int default null, p_limit int default 4)
returns table (kind text, id uuid, title text, excerpt text, grade smallint, rank real)
language sql stable security invoker set search_path = '' as $$
  with q as (select websearch_to_tsquery('simple', p_query) as tsq)
  select 'note', n.id, n.title, left(n.summary || E'\n' || n.content_md, 2500), n.grade, ts_rank(n.search, q.tsq)
    from public.study_notes n, q
   where n.status = 'published' and n.search @@ q.tsq
     and (p_grade is null or n.grade between p_grade - 1 and p_grade + 1)
  union all
  select 'faq', f.id, f.question ->> 'en', coalesce(f.answer ->> 'uz', '') || ' / ' || coalesce(f.answer ->> 'en', ''), null::smallint,
         ts_rank(to_tsvector('simple', f.question::text || ' ' || f.answer::text), q.tsq)
    from public.faqs f, q
   where f.is_published and to_tsvector('simple', f.question::text || ' ' || f.answer::text) @@ q.tsq
  order by 6 desc limit p_limit
$$;

-- faq / lost & found / meetings / projects -------------------------------
create policy faq_read on public.faqs for select to authenticated using (is_published or (select private.is_leadership()));
create policy faq_write on public.faqs for all to authenticated using ((select private.is_leadership())) with check ((select private.is_leadership()));

create policy lf_read on public.lost_found_items for select to authenticated using (true);
create policy lf_insert on public.lost_found_items for insert to authenticated with check (reported_by = (select auth.uid()) and status = 'open');
create policy lf_update on public.lost_found_items for update to authenticated
  using (reported_by = (select auth.uid()) or (select private.is_leadership()) or (select private.has_permission('facilities')))
  with check (reported_by = (select auth.uid()) or (select private.is_leadership()) or (select private.has_permission('facilities')));
create policy lf_delete on public.lost_found_items for delete to authenticated
  using (reported_by = (select auth.uid()) or (select private.is_leadership()));

create or replace function private.manages_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.calendar_events e where e.id = p_event and (e.created_by = (select auth.uid()) or (select private.is_leadership())))
$$;
create or replace function private.is_invited(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_participants p where p.event_id = p_event and p.user_id = (select auth.uid()))
$$;
create policy participants_read on public.event_participants for select to authenticated
  using (user_id = (select auth.uid()) or (select private.manages_event(event_id)));
create policy participants_invite on public.event_participants for insert to authenticated
  with check (response = 'pending' and (select private.manages_event(event_id)));
create policy participants_respond on public.event_participants for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy participants_remove on public.event_participants for delete to authenticated
  using ((select private.manages_event(event_id)));
-- invited people can see the event even if it is not for their class
create policy calendar_invited on public.calendar_events for select to authenticated
  using ((select private.is_invited(id)));

create or replace function private.on_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_start timestamptz;
begin
  select title, starts_at into v_title, v_start from public.calendar_events where id = new.event_id;
  perform private.notify(new.user_id, 'meeting', v_title, to_char(v_start at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI'), '/portal/calendar/' || new.event_id::text);
  return new;
end $$;
create trigger invite_notify after insert on public.event_participants for each row execute function private.on_invite();

create policy projects_read on public.school_projects for select to authenticated
  using ((select private.my_role()) in ('teacher', 'director', 'admin'));
create policy projects_write on public.school_projects for all to authenticated
  using ((select private.is_leadership()) or responsible_id = (select auth.uid()))
  with check ((select private.is_leadership()) or responsible_id = (select auth.uid()));

-- teachers may add topics for subjects they teach (for the difficult-topic tracker)
create policy topics_teacher on public.subject_topics for insert to authenticated
  with check (exists (select 1 from public.teacher_assignments t where t.teacher_id = (select auth.uid()) and t.subject_id = subject_topics.subject_id));

-- library: class-scoped resources visible to that class
drop policy library_read on public.library_items;
create policy library_read on public.library_items for select to authenticated
  using ((is_published and (class_id is null or (select private.can_see_class(class_id))))
         or created_by = (select auth.uid()) or (select private.is_leadership()));

-- execute rights
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
revoke all on function public.start_exam(uuid), public.submit_exam(uuid), public.close_expired_attempts(uuid), public.publish_exam_results(uuid),
  public.start_conversation(uuid, text, text), public.my_contacts(), public.add_ai_message(uuid, text, text, jsonb), public.ai_usage_last_hour(),
  public.search_learning_content(text, int, int) from public, anon;
grant execute on function public.start_exam(uuid), public.submit_exam(uuid), public.close_expired_attempts(uuid), public.publish_exam_results(uuid),
  public.start_conversation(uuid, text, text), public.my_contacts(), public.add_ai_message(uuid, text, text, jsonb), public.ai_usage_last_hour(),
  public.search_learning_content(text, int, int) to authenticated;

-- realtime for new chat messages
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- general school documents (school-documents/school/...) are readable by every signed-in user
create policy "school-wide documents read" on storage.objects for select to authenticated
  using (bucket_id = 'school-documents' and (storage.foldername(name))[1] = 'school');

-- Saving one answer during an attempt (RLS still applies: security invoker)
create or replace function public.save_exam_answer(p_attempt uuid, p_question uuid, p_response jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.exam_questions q join public.exam_attempts a on a.exam_id = q.exam_id
                 where q.id = p_question and a.id = p_attempt) then
    raise exception 'Question does not belong to this exam' using errcode = '22023';
  end if;
  insert into public.exam_answers (attempt_id, question_id, response) values (p_attempt, p_question, coalesce(p_response, 'null'::jsonb))
  on conflict (attempt_id, question_id) do update set response = excluded.response;
end $$;
revoke all on function public.save_exam_answer(uuid, uuid, jsonb) from public, anon;
grant execute on function public.save_exam_answer(uuid, uuid, jsonb) to authenticated;

-- Safeguarding: every time a non-member opens a conversation for review, record it
-- in the audit log (who, which conversation, when). Members' own reads are not logged.
create or replace function public.log_conversation_review(p_conv uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select private.is_member(p_conv)) then return; end if;
  if not (select private.can_review_conversation(p_conv)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values ((select auth.uid()), 'safeguarding_review', 'conversations', p_conv::text);
end $$;
revoke all on function public.log_conversation_review(uuid) from public, anon;
grant execute on function public.log_conversation_review(uuid) to authenticated;
