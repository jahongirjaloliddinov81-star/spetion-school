-- =====================================================================
-- SPETION — DIRECTOR DEMO DATASET (fictional)
--
-- Run ONLY on the separate demo project (spetion-demo). The guard below
-- stops immediately on any database that has a single non-demo account,
-- so it cannot touch the production project.
--
-- Usage (psql):   psql "$DEMO_DB_URL" -v ON_ERROR_STOP=1 \
--                   -c "set spetion.demo_password = '<presenter password>'" -f supabase/demo/seed.sql
-- The password is never stored in this repository.
--
-- Re-running is safe: the script first removes the previous demo dataset
-- (see supabase/demo/reset.sql) and inserts the same records again.
-- Values are deterministic (md5-based, no random()); dates are relative to
-- the day it runs (or to spetion.demo_anchor = 'YYYY-MM-DD' if set), so the
-- demo always looks current while statistics stay identical.
-- Everything here is DEMO DATA: invented people, marks and events.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Guard + settings
-- ---------------------------------------------------------------------
do $$
declare v_pw text := current_setting('spetion.demo_password', true);
begin
  if exists (select 1 from auth.users where coalesce(raw_app_meta_data ->> 'demo', 'false') <> 'true') then
    raise exception 'DEMO SEED REFUSED: this database contains real (non-demo) accounts. Run it only on the spetion-demo project.';
  end if;
  if v_pw is null or length(v_pw) < 12 then
    raise exception 'Set spetion.demo_password (at least 12 characters) before running the demo seed.';
  end if;
end $$;

create or replace function pg_temp.anchor() returns date language sql stable as $$
  select coalesce(nullif(current_setting('spetion.demo_anchor', true), '')::date, current_date)
$$;
-- deterministic 0..999999 from any text key
create or replace function pg_temp.h(k text) returns int language sql immutable as $$
  select (('x' || substr(md5(k), 1, 7))::bit(28)::int) % 1000000
$$;
-- deterministic 0..1
create or replace function pg_temp.u(k text) returns numeric language sql immutable as $$
  select pg_temp.h(k) / 1000000.0
$$;

-- ---------------------------------------------------------------------
-- 1. Remove the previous demo dataset (same steps as reset.sql)
-- ---------------------------------------------------------------------
alter table public.grade_records disable trigger grade_notify;
alter table public.grade_records disable trigger audit_grades;
alter table public.attendance_records disable trigger attendance_notify;
alter table public.attendance_records disable trigger audit_attendance;
alter table public.assignments disable trigger assignment_notify;
alter table public.assignment_submissions disable trigger submission_notify;
alter table public.announcements disable trigger announcement_notify;
alter table public.messages disable trigger message_notify;
alter table public.messages disable trigger rl_messages;
alter table public.event_participants disable trigger invite_notify;
alter table public.lost_found_items disable trigger rl_lost_found;
alter table public.gallery_items disable trigger gallery_audit;
alter table public.profiles disable trigger audit_profiles;

truncate public.exam_answers, public.exam_attempts, public.exam_answer_keys, public.exam_questions, public.exams,
  public.grade_records, public.assessments, public.attendance_records, public.attendance_sessions,
  public.assignment_submissions, public.assignment_attachments, public.assignments,
  public.timetable_changes, public.timetable_entries, public.teacher_assignments, public.bell_periods,
  public.class_supervisors, public.class_students, public.classes, public.academic_terms, public.academic_years,
  public.announcements, public.notifications, public.event_participants, public.calendar_events,
  public.support_messages, public.support_tickets, public.consultation_bookings, public.consultation_slots,
  public.student_achievements, public.study_goals, public.student_notes, public.topic_mastery, public.subject_topics,
  public.study_note_embeddings, public.study_notes, public.bookmarks, public.reading_progress, public.library_items,
  public.public_news, public.gallery_items, public.message_attachments, public.messages, public.conversation_members,
  public.conversations, public.whiteboard_notes, public.whiteboard_versions, public.whiteboards, public.faqs,
  public.lost_found_items, public.school_projects, public.ai_feedback, public.ai_messages, public.ai_conversations,
  public.staff_permissions, public.parent_student_links, public.audit_logs, public.error_events, public.consents,
  public.contact_messages
  cascade;
delete from public.subjects;
delete from public.site_content;
delete from auth.users where raw_app_meta_data ->> 'demo' = 'true';

insert into public.school_settings (id, is_demo) values (1, true) on conflict (id) do update set is_demo = true;
update public.school_settings set ranking_visibility = 'anonymous' where id = 1;

-- ---------------------------------------------------------------------
-- 2. People (all fictional)
-- ---------------------------------------------------------------------
create or replace function pg_temp.mk_user(p_id uuid, p_email text, p_role text, p_name text, p_login text, p_code text default null)
returns void language plpgsql as $$
declare v_pw text := current_setting('spetion.demo_password');
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
          case when p_login is null then '' else extensions.crypt(v_pw, extensions.gen_salt('bf')) end,
          now(),
          jsonb_strip_nulls(jsonb_build_object('provider', 'email', 'providers', array['email'], 'role', p_role,
                             'full_name', p_name, 'student_code', p_code, 'locale', 'uz', 'login', p_login, 'demo', true)),
          jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
  if p_login is not null then
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email), 'email', now(), now(), now());
  end if;
end $$;

create temp table demo_students (n int primary key, id uuid, first text, last text, ability numeric, trend numeric, absent_rate numeric, late_rate numeric, mark_key int);
insert into demo_students (n, first, last, ability, trend, absent_rate, late_rate)
values
  ( 1, 'Azizbek',     'Karimov',    4.55,  0.20, 0.010, 0.03),
  ( 2, 'Muhammadali', 'Sobirov',    3.85,  0.35, 0.030, 0.06),
  ( 3, 'Abdulloh',    'Rahimov',    4.25,  0.05, 0.015, 0.02),
  ( 4, 'Sardorbek',   'Ismoilov',   3.45, -0.30, 0.070, 0.10),
  ( 5, 'Behruz',      'Tursunov',   3.70,  0.10, 0.040, 0.08),
  ( 6, 'Asilbek',     'Qodirov',    3.20,  0.45, 0.055, 0.07),
  ( 7, 'Shoxrux',     'Ergashev',   3.95, -0.15, 0.020, 0.04),
  ( 8, 'Diyorbek',    'Xasanov',    3.05,  0.25, 0.085, 0.12),
  ( 9, 'Ibrohim',     'Aliyev',     4.05,  0.00, 0.025, 0.03),
  (10, 'Miraziz',     'Abdullayev', 3.60, -0.05, 0.035, 0.05),
  (11, 'Madina',      'Akramova',   4.70,  0.05, 0.005, 0.01),
  (12, 'Muslima',     'Olimova',    4.05,  0.00, 0.010, 0.02),
  (13, 'Sevinch',     'Rasulova',   4.35,  0.15, 0.015, 0.02),
  (14, 'Shahnoza',    'Yuldasheva', 3.90,  0.30, 0.020, 0.03),
  (15, 'Mohinur',     'Saidova',    4.45, -0.10, 0.010, 0.02),
  (16, 'Nilufar',     'Usmonova',   3.55,  0.20, 0.045, 0.04),
  (17, 'Ziyoda',      'Mamatova',   4.15,  0.10, 0.020, 0.03),
  (18, 'Farangiz',    'Nurmatova',  3.75, -0.20, 0.030, 0.05),
  (19, 'Rayhona',     'Sobirova',   4.20,  0.25, 0.015, 0.02),
  (20, 'Maftuna',     'Jo''rayeva', 3.35,  0.40, 0.050, 0.06);
-- Ibrohim (9) and Muslima (12) receive identical marks so the ranking shows a shared position.
update demo_students set id = ('d0000000-0000-4000-b000-' || lpad(n::text, 12, '0'))::uuid, mark_key = case when n = 12 then 9 else n end;

create temp table demo_teachers (n int primary key, id uuid, name text, login text, subjects text[]);
insert into demo_teachers values
  (1, 'd0000000-0000-4000-c000-000000000001', 'Dilshod Nematov',  'teacher.demo', array['math', 'informatics']),
  (2, 'd0000000-0000-4000-c000-000000000002', 'Gulnora Yusupova', null,           array['english', 'russian']),
  (3, 'd0000000-0000-4000-c000-000000000003', 'Nodira Hakimova',  null,           array['uzbek', 'history']),
  (4, 'd0000000-0000-4000-c000-000000000004', 'Rustam Sharipov',  null,           array['physics', 'chemistry']),
  (5, 'd0000000-0000-4000-c000-000000000005', 'Kamola Mirzayeva', null,           array['biology', 'geography']);

do $$
declare r record;
begin
  perform pg_temp.mk_user('d0000000-0000-4000-a000-000000000001', 'director.demo@spetion.internal', 'director', 'Director (Demo)', 'director.demo');
  perform pg_temp.mk_user('d0000000-0000-4000-a000-000000000002', 'admin.demo@spetion.internal', 'admin', 'Administrator (Demo)', 'admin.demo');
  for r in select * from demo_teachers loop
    perform pg_temp.mk_user(r.id, coalesce(r.login || '@spetion.internal', 'teacher' || r.n || '@demo.spetion.invalid'), 'teacher', r.name, r.login);
  end loop;
  for r in select * from demo_students loop
    perform pg_temp.mk_user(r.id, case when r.n = 1 then 'student.demo@spetion.internal' else 'student' || r.n || '@demo.spetion.invalid' end,
      'student', r.first || ' ' || r.last, case when r.n = 1 then 'student.demo' end, 'SP-7A-' || lpad(r.n::text, 3, '0'));
    -- one parent contact per student; only the first parent can sign in
    perform pg_temp.mk_user(('d0000000-0000-4000-e000-' || lpad(r.n::text, 12, '0'))::uuid,
      case when r.n = 1 then 'parent.demo@spetion.internal' else 'parent' || r.n || '@demo.spetion.invalid' end,
      'parent', 'Parent of ' || r.first || ' ' || r.last, case when r.n = 1 then 'parent.demo' end);
  end loop;
end $$;

update public.profiles p set phone = '+998 00 000 00 ' || lpad(s.n::text, 2, '0') || ' (placeholder)'
  from demo_students s where p.id = ('d0000000-0000-4000-e000-' || lpad(s.n::text, 12, '0'))::uuid;
update public.profiles p set is_public_teacher = true,
       bio = 'Fictional demo teacher of ' || array_to_string(t.subjects, ' and ') || '. Replace with an approved biography.'
  from demo_teachers t where p.id = t.id;
insert into public.parent_student_links (parent_id, student_id, relationship)
select ('d0000000-0000-4000-e000-' || lpad(n::text, 12, '0'))::uuid, id, case when n % 2 = 0 then 'father' else 'mother' end from demo_students;

insert into public.staff_permissions (user_id, permission) values
  ('d0000000-0000-4000-a000-000000000001', 'safeguarding'), ('d0000000-0000-4000-a000-000000000001', 'content_review'),
  ('d0000000-0000-4000-a000-000000000001', 'support_triage'), ('d0000000-0000-4000-a000-000000000001', 'award_achievements'),
  ('d0000000-0000-4000-a000-000000000002', 'support_triage'), ('d0000000-0000-4000-a000-000000000002', 'facilities');

-- ---------------------------------------------------------------------
-- 3. School structure: year, quarters, subjects, class 7-A, bells, timetable
-- ---------------------------------------------------------------------
insert into public.academic_years (id, name, starts_on, ends_on, is_current) values
  ('d1000000-0000-4000-a000-000000000001', '2026–2027', date '2026-09-02', date '2027-05-25', true);
insert into public.academic_terms (id, year_id, name, starts_on, ends_on) values
  ('d1000000-0000-4000-b000-000000000001', 'd1000000-0000-4000-a000-000000000001', 'Quarter 1', date '2026-09-02', date '2026-10-31'),
  ('d1000000-0000-4000-b000-000000000002', 'd1000000-0000-4000-a000-000000000001', 'Quarter 2', date '2026-11-09', date '2026-12-27'),
  ('d1000000-0000-4000-b000-000000000003', 'd1000000-0000-4000-a000-000000000001', 'Quarter 3', date '2027-01-11', date '2027-03-20'),
  ('d1000000-0000-4000-b000-000000000004', 'd1000000-0000-4000-a000-000000000001', 'Quarter 4', date '2027-03-30', date '2027-05-25');

insert into public.subjects (code, name, color) values
  ('math',        '{"en":"Mathematics","uz":"Matematika","ru":"Математика"}', '#EF233C'),
  ('english',     '{"en":"English","uz":"Ingliz tili","ru":"Английский язык"}', '#3B82F6'),
  ('uzbek',       '{"en":"Uzbek Language","uz":"Ona tili","ru":"Узбекский язык"}', '#14B8A6'),
  ('russian',     '{"en":"Russian Language","uz":"Rus tili","ru":"Русский язык"}', '#F97316'),
  ('physics',     '{"en":"Physics","uz":"Fizika","ru":"Физика"}', '#8B5CF6'),
  ('chemistry',   '{"en":"Chemistry","uz":"Kimyo","ru":"Химия"}', '#EC4899'),
  ('biology',     '{"en":"Biology","uz":"Biologiya","ru":"Биология"}', '#22C55E'),
  ('history',     '{"en":"History","uz":"Tarix","ru":"История"}', '#EAB308'),
  ('geography',   '{"en":"Geography","uz":"Geografiya","ru":"География"}', '#06B6D4'),
  ('informatics', '{"en":"Informatics","uz":"Informatika","ru":"Информатика"}', '#A3A3A3');

insert into public.classes (id, year_id, grade, letter, home_room) values
  ('d2000000-0000-4000-a000-000000000001', 'd1000000-0000-4000-a000-000000000001', 7, 'A', '207');
insert into public.class_students (class_id, student_id) select 'd2000000-0000-4000-a000-000000000001', id from demo_students;
insert into public.class_supervisors (class_id, teacher_id) values ('d2000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-c000-000000000001');

insert into public.bell_periods (period, starts_at, ends_at) values
  (1, '08:00', '08:45'), (2, '08:55', '09:40'), (3, '09:50', '10:35'),
  (4, '10:55', '11:40'), (5, '11:50', '12:35'), (6, '12:45', '13:30');

create temp table subj_teacher as
select s.id as subject_id, s.code, t.id as teacher_id,
       case s.code when 'math' then '301' when 'english' then '204' when 'russian' then '204' when 'uzbek' then '207'
                   when 'history' then '207' when 'physics' then 'Lab-1' when 'chemistry' then 'Lab-2' when 'biology' then 'Lab-3'
                   when 'geography' then '210' else 'IT-1' end as room
  from public.subjects s join demo_teachers t on s.code = any (t.subjects);

-- Monday..Saturday, 6 lessons: math 6, english 5, uzbek 5, russian 3, physics 3,
-- biology 3, history 3, geography 3, informatics 3, chemistry 2 (36 lessons)
create temp table plan (weekday int, period int, code text);
insert into plan
select d, p, (array[
  'math','uzbek','english','history','biology','informatics',
  'english','math','physics','russian','geography','uzbek',
  'math','chemistry','uzbek','english','history','biology',
  'physics','math','english','geography','russian','informatics',
  'uzbek','math','biology','chemistry','english','history',
  'math','physics','geography','uzbek','russian','informatics'])[(d - 1) * 6 + p]
  from generate_series(1, 6) d, generate_series(1, 6) p;

insert into public.timetable_entries (class_id, subject_id, teacher_id, weekday, period, room, valid_from)
select 'd2000000-0000-4000-a000-000000000001', st.subject_id, st.teacher_id, p.weekday, p.period, st.room, date '2026-09-02'
  from plan p join subj_teacher st on st.code = p.code;
insert into public.teacher_assignments (teacher_id, class_id, subject_id)
select distinct teacher_id, class_id, subject_id from public.timetable_entries;

insert into public.timetable_changes (entry_id, on_date, kind, note, room)
select e.id, d, 'room_change', 'Lesson moved to the assembly hall for a science demonstration (demo)', 'Hall'
  from public.timetable_entries e
  cross join lateral (select (pg_temp.anchor() + g)::date d from generate_series(1, 7) g) x
 where e.weekday = extract(isodow from x.d) and e.period = 3 and extract(isodow from x.d) between 1 and 6
 order by x.d limit 1;

-- school days: Monday–Saturday inside a quarter, before the anchor day
create temp table school_days as
select d::date as d
  from generate_series(date '2026-09-02', pg_temp.anchor() - 1, interval '1 day') d
 where extract(isodow from d) between 1 and 6
   and exists (select 1 from public.academic_terms t where d::date between t.starts_on and t.ends_on);

-- ---------------------------------------------------------------------
-- 4. Marks (5-point scale: 5 excellent, 4 good, 3 satisfactory, 2 unsatisfactory)
-- ---------------------------------------------------------------------
-- 4a. lesson marks: every lesson, about a quarter of the class is assessed orally or in writing
insert into public.assessments (id, class_id, subject_id, teacher_id, term_id, kind, title, held_on, max_score)
select gen_random_uuid(), e.class_id, e.subject_id, e.teacher_id,
       (select t.id from public.academic_terms t where sd.d between t.starts_on and t.ends_on),
       case when pg_temp.h(sj.code || sd.d || e.period) % 9 = 0 then 'classwork'::public.assessment_kind else 'daily' end,
       'Lesson ' || to_char(sd.d, 'DD.MM'), sd.d, 5
  from school_days sd join public.timetable_entries e on e.weekday = extract(isodow from sd.d)
  join public.subjects sj on sj.id = e.subject_id;

-- 4b. homework checks: the first lesson of each subject in every week
insert into public.assessments (class_id, subject_id, teacher_id, term_id, kind, title, held_on, max_score)
select distinct on (e.subject_id, date_trunc('week', sd.d)) e.class_id, e.subject_id, e.teacher_id,
       (select t.id from public.academic_terms t where sd.d between t.starts_on and t.ends_on),
       'homework', 'Homework check', sd.d, 5
  from school_days sd join public.timetable_entries e on e.weekday = extract(isodow from sd.d)
 order by e.subject_id, date_trunc('week', sd.d), sd.d;

-- 4c. monthly tests: the last lesson of each subject in every completed month
insert into public.assessments (class_id, subject_id, teacher_id, term_id, kind, title, held_on, max_score)
select distinct on (e.subject_id, date_trunc('month', sd.d)) e.class_id, e.subject_id, e.teacher_id,
       (select t.id from public.academic_terms t where sd.d between t.starts_on and t.ends_on),
       'monthly', 'Monthly test — ' || to_char(sd.d, 'FMMonth'), sd.d, 5
  from school_days sd join public.timetable_entries e on e.weekday = extract(isodow from sd.d)
 where date_trunc('month', sd.d) < date_trunc('month', pg_temp.anchor())
 order by e.subject_id, date_trunc('month', sd.d), sd.d desc;

-- 4d. quarterly examination: the last lesson of each subject in every completed quarter
insert into public.assessments (class_id, subject_id, teacher_id, term_id, kind, title, held_on, max_score)
select distinct on (e.subject_id, t.id) e.class_id, e.subject_id, e.teacher_id, t.id, 'midterm', t.name || ' examination', sd.d, 5
  from school_days sd
  join public.academic_terms t on sd.d between t.starts_on and t.ends_on and t.ends_on < pg_temp.anchor()
  join public.timetable_entries e on e.weekday = extract(isodow from sd.d)
 order by e.subject_id, t.id, sd.d desc;

-- Score model: personal level + subject strength + gradual trend + noise, rounded, 2..5.
create temp table subj_strength as
select st.subject_id, s.n,
       (pg_temp.u('strength' || s.mark_key || st.code) - 0.5) * 0.9 as off
  from subj_teacher st cross join demo_students s;

insert into public.grade_records (assessment_id, student_id, score, created_by, comment, created_at)
select a.id, s.id,
       greatest(2, least(5, round(
         s.ability + ss.off
         + s.trend * ((a.held_on - date '2026-09-02')::numeric / greatest(1, pg_temp.anchor() - date '2026-09-02') - 0.5)
         + case a.kind when 'midterm' then -0.15 when 'monthly' then -0.1 else 0 end
         + (pg_temp.u(sj.code || a.held_on || a.kind || s.mark_key) - 0.5) * 1.7))),
       a.teacher_id, null,
       (a.held_on + time '13:40')::timestamp at time zone 'Asia/Tashkent'
  from public.assessments a
  join demo_students s on true
  join subj_strength ss on ss.subject_id = a.subject_id and ss.n = s.n
  join public.subjects sj on sj.id = a.subject_id
 where a.kind <> 'daily' and a.kind <> 'classwork'
    or pg_temp.h(sj.code || a.held_on || a.title || s.mark_key) % 4 = 0;

-- Teacher comments on some marks
update public.grade_records g set comment = case
    when g.score = 5 then (array['Excellent work — clear and accurate.', 'Very well explained, keep it up.', 'Outstanding answer in class.'])[1 + pg_temp.h(k.key) % 3]
    when g.score = 4 then (array['Good work; check small calculation errors.', 'Solid answer — add more detail next time.', 'Good progress this week.'])[1 + pg_temp.h(k.key) % 3]
    when g.score = 3 then (array['Review the worked examples in your notes.', 'Needs more practice — come to the consultation hour.', 'Partly correct; revise the key rules.'])[1 + pg_temp.h(k.key) % 3]
    else 'Please revise this topic and retake the task with the teacher.' end
  from (select a.id, sj.code || a.held_on || a.title as key from public.assessments a join public.subjects sj on sj.id = a.subject_id) k
 where k.id = g.assessment_id and pg_temp.h(k.key || g.student_id) % 7 = 0;

-- ---------------------------------------------------------------------
-- 5. Attendance: every lesson of the last 30 school days
-- ---------------------------------------------------------------------
create temp table att_days as select d from school_days order by d desc limit 30;
insert into public.attendance_sessions (timetable_entry_id, held_on, recorded_by, created_at)
select e.id, ad.d, e.teacher_id, (ad.d + time '08:10')::timestamp at time zone 'Asia/Tashkent'
  from att_days ad join public.timetable_entries e on e.weekday = extract(isodow from ad.d);

-- a student's day: absent / excused (whole day), late (first lesson) or present
create temp table student_day as
select s.id as student_id, ad.d,
       case when pg_temp.u('abs' || s.n || ad.d) < s.absent_rate then 'absent'
            when pg_temp.u('exc' || s.n || ad.d) < 0.02 then 'excused'
            when pg_temp.u('late' || s.n || ad.d) < s.late_rate then 'late'
            else 'present' end as status
  from demo_students s cross join att_days ad;

insert into public.attendance_records (session_id, student_id, status, note)
select ses.id, sd.student_id,
       (case when sd.status = 'late' and e.period > 1 then 'present' else sd.status end)::public.attendance_status,
       case when sd.status = 'excused' then 'Medical note received (demo)' when sd.status = 'late' and e.period = 1 then 'Arrived 10 minutes late' end
  from public.attendance_sessions ses
  join public.timetable_entries e on e.id = ses.timetable_entry_id
  join student_day sd on sd.d = ses.held_on
 where not (sd.status = 'late' and e.period > 1 and false);

-- ---------------------------------------------------------------------
-- 6. Homework (8 assignments)
-- ---------------------------------------------------------------------
create temp table hw (n int, code text, title text, body text, due int);
insert into hw values
  (1, 'math', 'Linear equations: practice set', 'Solve exercises 1–12 on linear equations. Show each step: move terms, combine like terms, divide by the coefficient. Check one answer by substitution.', -9),
  (2, 'english', 'Present Perfect: my experiences', 'Write 10 sentences about things you have or have not done (ever/never/already/yet). Underline the verbs.', -6),
  (3, 'physics', 'Speed, distance and time', 'Solve problems 3.1–3.8. Use v = s / t and convert units to m/s where needed.', -4),
  (4, 'biology', 'Photosynthesis diagram', 'Draw and label a diagram of photosynthesis: light, water, carbon dioxide, glucose, oxygen. Add a two-sentence explanation.', -2),
  (5, 'history', 'Timeline of the Silk Road', 'Create a timeline with 6 key events of the Great Silk Road and one sentence about each.', 2),
  (6, 'informatics', 'Algorithm flowchart', 'Draw a flowchart for an algorithm that finds the largest of three numbers. Use correct flowchart symbols.', 3),
  (7, 'uzbek', 'Essay: My favourite book', 'Write an essay of 150–200 words about your favourite book. Use at least three compound sentences.', 5),
  (8, 'geography', 'Climate zones map', 'On a contour map, mark the main climate zones of Uzbekistan and write one feature of each.', 8);

insert into public.assignments (id, class_id, subject_id, teacher_id, title, instructions, due_at, max_score, allow_resubmit, created_at)
select ('d3000000-0000-4000-a000-' || lpad(hw.n::text, 12, '0'))::uuid, 'd2000000-0000-4000-a000-000000000001', st.subject_id, st.teacher_id,
       hw.title, hw.body, ((pg_temp.anchor() + hw.due) + time '18:00')::timestamp at time zone 'Asia/Tashkent', 5, true,
       ((pg_temp.anchor() + hw.due - 7) + time '14:00')::timestamp at time zone 'Asia/Tashkent'
  from hw join subj_teacher st on st.code = hw.code;

-- past assignments: most submitted and graded; future ones: some already submitted
insert into public.assignment_submissions (assignment_id, student_id, body, status, score, feedback, graded_by, submitted_at, graded_at)
select a.id, s.id, 'Completed answers (demo submission).',
       (case when hw.due < 0 and pg_temp.u('hwq' || s.n || hw.n) < 0.12 then 'needs_correction'
             when hw.due < 0 then 'graded' else 'submitted' end)::public.submission_status,
       case when hw.due < 0 and pg_temp.u('hwq' || s.n || hw.n) >= 0.12
            then greatest(2, least(5, round(s.ability + (pg_temp.u('hws' || s.n || hw.n) - 0.5) * 1.4))) end,
       case when hw.due < 0 and pg_temp.u('hwq' || s.n || hw.n) < 0.12 then 'Please correct exercises 4 and 7 and resubmit.'
            when hw.due < 0 then (array['Well organised and accurate.', 'Good work — watch the units.', 'Neat presentation, a few small errors.', 'Excellent, complete answers.'])[1 + pg_temp.h('fb' || s.n || hw.n) % 4] end,
       case when hw.due < 0 then a.teacher_id end,
       a.due_at - (interval '1 hour' * (2 + pg_temp.h('t' || s.n || hw.n) % 40)),
       case when hw.due < 0 then a.due_at + interval '1 day' end
  from hw join public.assignments a on a.id = ('d3000000-0000-4000-a000-' || lpad(hw.n::text, 12, '0'))::uuid
  cross join demo_students s
 where (hw.due < 0 and pg_temp.u('hwm' || s.n || hw.n) > s.absent_rate * 2 + 0.03)
    or (hw.due >= 0 and pg_temp.u('hwe' || s.n || hw.n) < 0.35);

-- ---------------------------------------------------------------------
-- 7. Online examinations (3)
-- ---------------------------------------------------------------------
insert into public.exams (id, class_id, subject_id, teacher_id, title, instructions, opens_at, closes_at, duration_minutes, status, journal_kind, shuffle_questions, shuffle_options)
select x.id::uuid, 'd2000000-0000-4000-a000-000000000001', st.subject_id, st.teacher_id, x.title, x.instr, x.opens, x.closes, x.dur, x.status::public.exam_status, 'quiz', true, true
  from (values
    ('d4000000-0000-4000-a000-000000000001', 'math', 'Mathematics — Algebra Assessment',
     'Six questions on linear equations and expressions. Answers are saved automatically. You have 25 minutes.',
     ((pg_temp.anchor() - 6) + time '08:55')::timestamp at time zone 'Asia/Tashkent', ((pg_temp.anchor() - 6) + time '10:00')::timestamp at time zone 'Asia/Tashkent', 25, 'results_published'),
    ('d4000000-0000-4000-a000-000000000002', 'english', 'English — Grammar Assessment',
     'Choose the correct forms. Your answers are saved automatically. You have 20 minutes.',
     now() - interval '2 hours', now() + interval '10 days', 20, 'published'),
    ('d4000000-0000-4000-a000-000000000003', 'informatics', 'Informatics — Computer Science Quiz',
     'Basic computer science concepts. Your answers are saved automatically. You have 15 minutes.',
     now() - interval '2 hours', now() + interval '10 days', 15, 'published')
  ) x(id, code, title, instr, opens, closes, dur, status)
  join subj_teacher st on st.code = x.code;

insert into public.exam_questions (id, exam_id, position, type, prompt, points, options) values
  ('d4100000-0000-4000-a000-000000000001', 'd4000000-0000-4000-a000-000000000001', 1, 'single', 'Solve: $2x + 6 = 14$', 1, '[{"id":"a","text":"x = 3"},{"id":"b","text":"x = 4"},{"id":"c","text":"x = 10"},{"id":"d","text":"x = 7"}]'),
  ('d4100000-0000-4000-a000-000000000002', 'd4000000-0000-4000-a000-000000000001', 2, 'numeric', 'Solve: $5x - 3 = 2x + 9$. Write the value of $x$.', 1, '[]'),
  ('d4100000-0000-4000-a000-000000000003', 'd4000000-0000-4000-a000-000000000001', 3, 'single', 'Simplify: $3(a + 4) - 2a$', 1, '[{"id":"a","text":"a + 12"},{"id":"b","text":"5a + 12"},{"id":"c","text":"a + 4"},{"id":"d","text":"a - 12"}]'),
  ('d4100000-0000-4000-a000-000000000004', 'd4000000-0000-4000-a000-000000000001', 4, 'true_false', 'True or false: $x = -2$ is a solution of $3x + 6 = 0$.', 1, '[]'),
  ('d4100000-0000-4000-a000-000000000005', 'd4000000-0000-4000-a000-000000000001', 5, 'multiple', 'Which equations have the solution $x = 5$? (choose all)', 2, '[{"id":"a","text":"x + 3 = 8"},{"id":"b","text":"2x = 12"},{"id":"c","text":"3x - 5 = 10"},{"id":"d","text":"x / 5 = 2"}]'),
  ('d4100000-0000-4000-a000-000000000006', 'd4000000-0000-4000-a000-000000000001', 6, 'numeric', 'A pen costs $x$ so''m. Five pens cost 15 000 so''m. Find $x$.', 1, '[]'),

  ('d4100000-0000-4000-b000-000000000001', 'd4000000-0000-4000-a000-000000000002', 1, 'single', 'She ___ in Tashkent since 2020.', 1, '[{"id":"a","text":"lives"},{"id":"b","text":"has lived"},{"id":"c","text":"is living"},{"id":"d","text":"lived"}]'),
  ('d4100000-0000-4000-b000-000000000002', 'd4000000-0000-4000-a000-000000000002', 2, 'single', 'Look! The children ___ football in the yard.', 1, '[{"id":"a","text":"play"},{"id":"b","text":"plays"},{"id":"c","text":"are playing"},{"id":"d","text":"played"}]'),
  ('d4100000-0000-4000-b000-000000000003', 'd4000000-0000-4000-a000-000000000002', 3, 'single', 'Yesterday we ___ to the museum.', 1, '[{"id":"a","text":"go"},{"id":"b","text":"went"},{"id":"c","text":"have gone"},{"id":"d","text":"going"}]'),
  ('d4100000-0000-4000-b000-000000000004', 'd4000000-0000-4000-a000-000000000002', 4, 'true_false', 'True or false: "He don''t like milk" is grammatically correct.', 1, '[]'),
  ('d4100000-0000-4000-b000-000000000005', 'd4000000-0000-4000-a000-000000000002', 5, 'fill_blank', 'Fill in the comparative forms: big → __, good → __', 2, '[]'),
  ('d4100000-0000-4000-b000-000000000006', 'd4000000-0000-4000-a000-000000000002', 6, 'multiple', 'Which words are irregular verbs? (choose all)', 2, '[{"id":"a","text":"write"},{"id":"b","text":"play"},{"id":"c","text":"take"},{"id":"d","text":"watch"}]'),

  ('d4100000-0000-4000-c000-000000000001', 'd4000000-0000-4000-a000-000000000003', 1, 'single', 'Which device is an input device?', 1, '[{"id":"a","text":"Monitor"},{"id":"b","text":"Keyboard"},{"id":"c","text":"Printer"},{"id":"d","text":"Speaker"}]'),
  ('d4100000-0000-4000-c000-000000000002', 'd4000000-0000-4000-a000-000000000003', 2, 'single', 'How many bits are there in one byte?', 1, '[{"id":"a","text":"4"},{"id":"b","text":"8"},{"id":"c","text":"10"},{"id":"d","text":"16"}]'),
  ('d4100000-0000-4000-c000-000000000003', 'd4000000-0000-4000-a000-000000000003', 3, 'numeric', 'Convert the binary number 1011 to decimal.', 1, '[]'),
  ('d4100000-0000-4000-c000-000000000004', 'd4000000-0000-4000-a000-000000000003', 4, 'true_false', 'True or false: RAM keeps its data after the computer is switched off.', 1, '[]'),
  ('d4100000-0000-4000-c000-000000000005', 'd4000000-0000-4000-a000-000000000003', 5, 'matching', 'Match each term with its meaning.', 2, '{"left":[{"id":"l1","text":"Algorithm"},{"id":"l2","text":"CPU"},{"id":"l3","text":"Browser"}],"right":[{"id":"r1","text":"Step-by-step instructions"},{"id":"r2","text":"Processes instructions"},{"id":"r3","text":"Program for viewing web pages"}]}'),
  ('d4100000-0000-4000-c000-000000000006', 'd4000000-0000-4000-a000-000000000003', 6, 'short', 'What do we call a mistake in a computer program?', 1, '[]');

insert into public.exam_answer_keys (question_id, answer) values
  ('d4100000-0000-4000-a000-000000000001', '{"choice":"b"}'),
  ('d4100000-0000-4000-a000-000000000002', '{"value":4,"tolerance":0.001}'),
  ('d4100000-0000-4000-a000-000000000003', '{"choice":"a"}'),
  ('d4100000-0000-4000-a000-000000000004', '{"value":true}'),
  ('d4100000-0000-4000-a000-000000000005', '{"choices":["a","c"]}'),
  ('d4100000-0000-4000-a000-000000000006', '{"value":3000,"tolerance":0.001}'),
  ('d4100000-0000-4000-b000-000000000001', '{"choice":"b"}'),
  ('d4100000-0000-4000-b000-000000000002', '{"choice":"c"}'),
  ('d4100000-0000-4000-b000-000000000003', '{"choice":"b"}'),
  ('d4100000-0000-4000-b000-000000000004', '{"value":false}'),
  ('d4100000-0000-4000-b000-000000000005', '{"blanks":[["bigger"],["better"]]}'),
  ('d4100000-0000-4000-b000-000000000006', '{"choices":["a","c"]}'),
  ('d4100000-0000-4000-c000-000000000001', '{"choice":"b"}'),
  ('d4100000-0000-4000-c000-000000000002', '{"choice":"b"}'),
  ('d4100000-0000-4000-c000-000000000003', '{"value":11,"tolerance":0.001}'),
  ('d4100000-0000-4000-c000-000000000004', '{"value":false}'),
  ('d4100000-0000-4000-c000-000000000005', '{"pairs":{"l1":"r1","l2":"r2","l3":"r3"}}'),
  ('d4100000-0000-4000-c000-000000000006', '{"accepted":["bug","a bug","error","xato","ошибка"]}');

-- completed algebra assessment for every student except the demo student (who can see results of the class)
insert into public.exam_attempts (id, exam_id, student_id, started_at, deadline_at, submitted_at, question_order, status, score, max_score)
select gen_random_uuid(), 'd4000000-0000-4000-a000-000000000001', s.id,
       e.opens_at + interval '2 minutes', e.opens_at + interval '27 minutes', e.opens_at + interval '1 minute' * (14 + pg_temp.h('ex' || s.n) % 10),
       array(select q.id from public.exam_questions q where q.exam_id = e.id order by q.position), 'graded', 0, 7
  from demo_students s cross join public.exams e where e.id = 'd4000000-0000-4000-a000-000000000001';

insert into public.exam_answers (attempt_id, question_id, response, auto_score)
select at.id, q.id,
       case when ok then k.answer
            else case q.type when 'single' then '{"choice":"c"}'::jsonb when 'numeric' then '{"value":2}'::jsonb
                             when 'true_false' then '{"value":false}'::jsonb else '{"choices":["b"]}'::jsonb end end,
       case when ok then q.points else 0 end
  from public.exam_attempts at
  join demo_students s on s.id = at.student_id
  join public.exam_questions q on q.exam_id = at.exam_id
  join public.exam_answer_keys k on k.question_id = q.id
  cross join lateral (select pg_temp.u('q' || s.mark_key || q.position) < (s.ability - 2.2) / 2.8 as ok) x;

update public.exam_attempts at set score = (select coalesce(sum(auto_score), 0) from public.exam_answers a where a.attempt_id = at.id);

-- ---------------------------------------------------------------------
-- 8. Announcements, calendar, parent meetings
-- ---------------------------------------------------------------------
insert into public.announcements (author_id, title, body, audience, published_at) values
  ('d0000000-0000-4000-a000-000000000001', 'Science Week starts on Monday', 'Science Week brings experiments, lab open days and a project fair for all grades. Class 7-A presents its solar-energy model on Thursday. (Demo announcement)', 'everyone', now() - interval '6 hours'),
  ('d0000000-0000-4000-a000-000000000001', 'Mathematics Competition — registration open', 'Students of Grades 5–9 can register for the school mathematics competition with their mathematics teacher until Friday. (Demo announcement)', 'students', now() - interval '1 day'),
  ('d0000000-0000-4000-c000-000000000002', 'English Speaking Day', 'On English Speaking Day all lessons start with a short conversation in English, and a speaking club meets after lessons in room 204. (Demo announcement)', 'everyone', now() - interval '2 days'),
  ('d0000000-0000-4000-a000-000000000001', 'School Sports Day', 'Sports Day will take place on the school field: relay races, mini-football and table tennis. Bring sports clothes. (Demo announcement)', 'everyone', now() - interval '3 days'),
  ('d0000000-0000-4000-a000-000000000001', 'Parent meeting for Grade 7', 'Parents of Grade 7 students are invited to discuss the results of the first quarter. (Demo announcement)', 'parents', now() - interval '4 days'),
  ('d0000000-0000-4000-a000-000000000001', 'Academic Achievement Week', 'This week we celebrate students who improved their results in the first quarter. Certificates will be presented at the Friday assembly. (Demo announcement)', 'everyone', now() - interval '5 days');
insert into public.announcements (author_id, title, body, audience, class_ids, published_at) values
  ('d0000000-0000-4000-c000-000000000001', '7-A: bring geometry sets on Tuesday', 'Please bring a ruler, a protractor and a compass for Tuesday''s mathematics lesson. (Demo announcement)', 'classes', array['d2000000-0000-4000-a000-000000000001'::uuid], now() - interval '3 hours');

insert into public.calendar_events (id, title, description, kind, starts_at, ends_at, class_id, is_public, created_by)
select x.id::uuid, x.title, x.descr, x.kind,
       ((pg_temp.anchor() + x.dd) + x.t1)::timestamp at time zone 'Asia/Tashkent', ((pg_temp.anchor() + x.dd + x.days) + x.t2)::timestamp at time zone 'Asia/Tashkent',
       case when x.klass then 'd2000000-0000-4000-a000-000000000001'::uuid end, x.pub, x.author::uuid
  from (values
    ('d5000000-0000-4000-a000-000000000001', 'Mathematics monthly test', 'Linear equations — 7-A', 'exam', 3, time '08:55', 0, time '09:40', true, false, 'd0000000-0000-4000-c000-000000000001'),
    ('d5000000-0000-4000-a000-000000000002', 'English grammar test', 'Present Perfect and Past Simple — 7-A', 'exam', 6, time '09:50', 0, time '10:35', true, false, 'd0000000-0000-4000-c000-000000000002'),
    ('d5000000-0000-4000-a000-000000000003', 'Science Week', 'Experiments, lab open days and a project fair', 'event', 1, time '08:00', 4, time '14:00', false, true, 'd0000000-0000-4000-a000-000000000001'),
    ('d5000000-0000-4000-a000-000000000004', 'School Mathematics Competition', 'Grades 5–9, assembly hall', 'competition', 9, time '10:00', 0, time '12:30', false, true, 'd0000000-0000-4000-a000-000000000001'),
    ('d5000000-0000-4000-a000-000000000005', 'English Speaking Day', 'Speaking club after lessons, room 204', 'event', 12, time '13:40', 0, time '15:00', false, true, 'd0000000-0000-4000-c000-000000000002'),
    ('d5000000-0000-4000-a000-000000000006', 'School Sports Day', 'Relay races, mini-football, table tennis', 'event', 16, time '09:00', 0, time '13:00', false, true, 'd0000000-0000-4000-a000-000000000001'),
    ('d5000000-0000-4000-a000-000000000007', 'History project deadline', 'Silk Road timeline — submit in Homework', 'deadline', 2, time '18:00', 0, time '18:00', true, false, 'd0000000-0000-4000-c000-000000000003'),
    ('d5000000-0000-4000-a000-000000000008', 'Geography map deadline', 'Climate zones map — submit in Homework', 'deadline', 8, time '18:00', 0, time '18:00', true, false, 'd0000000-0000-4000-c000-000000000005'),
    ('d5000000-0000-4000-a000-000000000009', 'Winter holidays', 'No lessons (demo dates)', 'holiday', 43, time '00:00', 13, time '23:59', false, true, 'd0000000-0000-4000-a000-000000000001'),
    ('d5000000-0000-4000-a000-000000000010', 'Physics laboratory: motion', 'Measuring speed with a trolley, Lab-1', 'event', 4, time '10:55', 0, time '11:40', true, false, 'd0000000-0000-4000-c000-000000000004'),
    ('d5000000-0000-4000-a000-000000000011', 'Parent meeting — first quarter results', 'Location: Room 207. Purpose: first quarter results and goals for the second quarter.', 'meeting', 5, time '17:00', 0, time '18:00', true, false, 'd0000000-0000-4000-c000-000000000001'),
    ('d5000000-0000-4000-a000-000000000012', 'Parent meeting — English progress', 'Location: Room 204. Purpose: speaking and reading progress, home practice ideas.', 'meeting', 10, time '16:30', 0, time '17:15', true, false, 'd0000000-0000-4000-c000-000000000002'),
    ('d5000000-0000-4000-a000-000000000013', 'Parent meeting — Science Week projects', 'Location: Lab-3. Purpose: how parents can support students'' science projects.', 'meeting', 14, time '17:00', 0, time '17:45', true, false, 'd0000000-0000-4000-c000-000000000005'),
    ('d5000000-0000-4000-a000-000000000014', 'Algebra Assessment (completed)', 'Online examination — results published', 'exam', -6, time '08:55', 0, time '10:00', true, false, 'd0000000-0000-4000-c000-000000000001')
  ) x(id, title, descr, kind, dd, t1, days, t2, klass, pub, author);

-- invitations: every parent is invited to the first meeting, a few to the others
insert into public.event_participants (event_id, user_id, response, note)
select 'd5000000-0000-4000-a000-000000000011', ('d0000000-0000-4000-e000-' || lpad(n::text, 12, '0'))::uuid,
       (array['yes','yes','yes','pending','no','alternative'])[1 + pg_temp.h('rsvp' || n) % 6],
       case when pg_temp.h('rsvp' || n) % 6 = 5 then 'Could we meet on Saturday morning instead?' end
  from demo_students;
insert into public.event_participants (event_id, user_id, response)
select ev, ('d0000000-0000-4000-e000-' || lpad(n::text, 12, '0'))::uuid, (array['yes','pending','yes','no'])[1 + pg_temp.h(ev::text || n) % 4]
  from (values ('d5000000-0000-4000-a000-000000000012'::uuid), ('d5000000-0000-4000-a000-000000000013'::uuid)) e(ev)
  cross join demo_students where n in (1, 2, 4, 8, 13, 16);

-- ---------------------------------------------------------------------
-- 9. Messages (teachers and parents)
-- ---------------------------------------------------------------------
insert into public.conversations (id, subject, created_by, created_at, last_message_at) values
  ('d6000000-0000-4000-a000-000000000001', 'Azizbek — mathematics progress', 'd0000000-0000-4000-c000-000000000001', now() - interval '3 days', now() - interval '2 days'),
  ('d6000000-0000-4000-a000-000000000002', 'English Speaking Day', 'd0000000-0000-4000-c000-000000000002', now() - interval '2 days', now() - interval '20 hours'),
  ('d6000000-0000-4000-a000-000000000003', 'Diyorbek — attendance', 'd0000000-0000-4000-c000-000000000001', now() - interval '5 days', now() - interval '4 days');
insert into public.conversation_members (conversation_id, user_id, last_read_at) values
  ('d6000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-c000-000000000001', now()),
  ('d6000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-e000-000000000001', now() - interval '2 days'),
  ('d6000000-0000-4000-a000-000000000002', 'd0000000-0000-4000-c000-000000000002', now()),
  ('d6000000-0000-4000-a000-000000000002', 'd0000000-0000-4000-e000-000000000001', null),
  ('d6000000-0000-4000-a000-000000000003', 'd0000000-0000-4000-c000-000000000001', now()),
  ('d6000000-0000-4000-a000-000000000003', 'd0000000-0000-4000-e000-000000000008', now() - interval '4 days');
insert into public.messages (conversation_id, author_id, body, created_at) values
  ('d6000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-c000-000000000001', 'Good afternoon! Azizbek did very well in the algebra assessment this week. He could try the extra problems from the competition set if he is interested.', now() - interval '3 days'),
  ('d6000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-e000-000000000001', 'Thank you, that is great to hear. He would like to take part in the mathematics competition — how can he register?', now() - interval '2 days 20 hours'),
  ('d6000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-c000-000000000001', 'He can register with me during any mathematics lesson until Friday. I will give him the practice set tomorrow.', now() - interval '2 days'),
  ('d6000000-0000-4000-a000-000000000002', 'd0000000-0000-4000-c000-000000000002', 'Dear parents, on English Speaking Day the speaking club meets in room 204 after lessons. Students may stay until 15:00.', now() - interval '2 days'),
  ('d6000000-0000-4000-a000-000000000002', 'd0000000-0000-4000-e000-000000000001', 'Thank you for letting us know. Azizbek will stay for the club.', now() - interval '20 hours'),
  ('d6000000-0000-4000-a000-000000000003', 'd0000000-0000-4000-c000-000000000001', 'Good morning. Diyorbek missed several lessons this month. Is everything all right? I can share the topics he missed.', now() - interval '5 days'),
  ('d6000000-0000-4000-a000-000000000003', 'd0000000-0000-4000-e000-000000000008', 'Thank you for your concern. He was unwell; he is better now. Please send the topics and we will help him catch up.', now() - interval '4 days');

-- ---------------------------------------------------------------------
-- 10. Achievements (fictional examples)
-- ---------------------------------------------------------------------
insert into public.student_achievements (student_id, achievement_id, awarded_by, awarded_on, note)
select s.id, a.id, x.by::uuid, pg_temp.anchor() - x.ago, x.note || ' (fictional example)'
  from (values
    (11, 'math_excellence', 'd0000000-0000-4000-c000-000000000001', 9, 'Highest score in the algebra assessment'),
    ( 1, 'math_excellence', 'd0000000-0000-4000-c000-000000000001', 9, 'Excellent results in mathematics in the first quarter'),
    (14, 'improvement',     'd0000000-0000-4000-c000-000000000002', 6, 'English language progress: from 3 to 4 in one quarter'),
    (13, 'science',         'd0000000-0000-4000-c000-000000000005', 12, 'Science project: home-made water filter'),
    ( 5, 'competition',     'd0000000-0000-4000-a000-000000000001', 20, 'Sports achievement: first place in the 400 m relay'),
    (15, 'reading',         'd0000000-0000-4000-c000-000000000003', 15, 'Reading achievement: 12 books read this quarter'),
    (11, 'excellent_attendance', 'd0000000-0000-4000-c000-000000000001', 3, 'No missed lessons in the first quarter'),
    ( 6, 'improvement',     'd0000000-0000-4000-c000-000000000001', 4, 'Biggest improvement in mathematics'),
    (19, 'creative',        'd0000000-0000-4000-c000-000000000003', 18, 'Best poster for Independence Day'),
    ( 3, 'homework_streak', 'd0000000-0000-4000-c000-000000000001', 7, 'All homework submitted on time for six weeks')
  ) x(n, code, by, ago, note)
  join demo_students s on s.n = x.n join public.achievements a on a.code = x.code;

-- ---------------------------------------------------------------------
-- 11. Library, study notes, whiteboards
-- ---------------------------------------------------------------------
insert into public.library_items (title, author, grade, subject_id, kind, locale, storage_path, description, cover_path, is_published, created_by, created_at)
select x.title, x.author, 7, st.subject_id, x.kind, x.locale, x.file, x.descr, 'demo/library-' || x.code || '.svg', true, st.teacher_id, now() - x.ago * interval '1 day'
  from (values
    ('math', 'Linear Equations — Worksheet 1', 'Prepared by Dilshod Nematov (demo)', 'workbook', 'en', 'demo/worksheet-linear-equations.pdf', 'Twelve practice problems on one-step and two-step linear equations with an answer key.', 3),
    ('math', 'Algebraic Expressions — Study Guide', 'Prepared by Dilshod Nematov (demo)', 'reference', 'en', null, 'How to expand brackets, collect like terms and substitute values, with worked examples.', 10),
    ('english', 'Present Perfect — Grammar Notes', 'Prepared by Gulnora Yusupova (demo)', 'reference', 'en', 'demo/notes-present-perfect.pdf', 'Form, use and signal words of the Present Perfect, compared with the Past Simple.', 5),
    ('english', 'Reading Practice: Short Stories', 'Prepared by Gulnora Yusupova (demo)', 'article', 'en', null, 'Five short original stories with comprehension questions for Grade 7.', 14),
    ('uzbek', 'Ona tili: qo‘shma gaplar', 'Prepared by Nodira Hakimova (demo)', 'reference', 'uz', null, 'Qo‘shma gap turlari, misollar va mashqlar.', 8),
    ('russian', 'Русский язык: падежи', 'Prepared by Gulnora Yusupova (demo)', 'reference', 'ru', null, 'Таблица падежей с вопросами и примерами.', 12),
    ('physics', 'Motion and Forces — Lab Worksheet', 'Prepared by Rustam Sharipov (demo)', 'workbook', 'en', 'demo/worksheet-motion.pdf', 'Measure distance and time, calculate speed and draw a distance–time graph.', 4),
    ('chemistry', 'Lab Safety Rules', 'Prepared by Rustam Sharipov (demo)', 'reference', 'en', null, 'The essential rules for working safely in the chemistry laboratory.', 20),
    ('biology', 'Photosynthesis — Revision Sheet', 'Prepared by Kamola Mirzayeva (demo)', 'reference', 'en', null, 'Inputs, outputs and the role of chlorophyll, with a labelled diagram to complete.', 6),
    ('history', 'The Great Silk Road — Reading Pack', 'Prepared by Nodira Hakimova (demo)', 'article', 'en', null, 'Trade routes, goods and cities of the Great Silk Road, with timeline activities.', 9),
    ('geography', 'Climate Zones — Map Activity', 'Prepared by Kamola Mirzayeva (demo)', 'workbook', 'en', null, 'Map activity on the climate zones of Central Asia.', 11),
    ('informatics', 'Algorithms and Flowcharts', 'Prepared by Dilshod Nematov (demo)', 'reference', 'en', null, 'Flowchart symbols, simple algorithms and practice tasks.', 2)
  ) x(code, title, author, kind, locale, file, descr, ago)
  join subj_teacher st on st.code = x.code;

insert into public.study_notes (subject_id, grade, locale, title, summary, content_md, status, author_id, reviewed_by, published_at)
select st.subject_id, 7, 'en', x.title, x.summary, x.body, 'published', st.teacher_id, 'd0000000-0000-4000-a000-000000000001', now() - x.ago * interval '1 day'
  from (values
('math', 'Solving linear equations', 'Do the same operation to both sides until x is alone.',
$md$## Main idea
An equation is like a balance: whatever you do to one side, do to the other.

## Steps
1. Expand brackets.
2. Move the terms with $x$ to one side and the numbers to the other.
3. Combine like terms.
4. Divide both sides by the coefficient of $x$.
5. Check by substituting the answer.

## Worked example
$5x - 3 = 2x + 9$

- $5x - 2x = 9 + 3$
- $3x = 12$
- $x = 4$ — check: $5 \cdot 4 - 3 = 17$ and $2 \cdot 4 + 9 = 17$ ✓

## Common mistakes
| Mistake | Correct idea |
|---|---|
| Changing the side without changing the sign | $+3$ on one side becomes $-3$ on the other. |
| Dividing only one term | Divide **every** term on both sides. |

## Practice
1. $3x + 7 = 22$  2. $4(x - 1) = 2x + 6$

*Answers:* 1) $x = 5$ 2) $x = 5$
$md$, 7),
('english', 'Present Perfect or Past Simple?', 'Present Perfect connects the past with now; Past Simple is for finished time.',
$md$## Use
| Present Perfect | Past Simple |
|---|---|
| Experience, no time given: *I **have visited** Samarkand.* | Finished time: *I **visited** Samarkand last year.* |
| Result now: *She **has lost** her key.* | Story in the past: *She **lost** her key and **went** home.* |
| Signal words: ever, never, already, yet, since, for | Signal words: yesterday, ago, last week, in 2020 |

## Form
*have/has + past participle* — *I have **written**, he has **gone**.*

## Practice
Choose: *I (have finished / finished) my homework an hour ago.* — *Answer: finished*
$md$, 5),
('biology', 'Photosynthesis', 'Plants make glucose from carbon dioxide and water using light energy.',
$md$## Word equation
carbon dioxide + water → (light, chlorophyll) → glucose + oxygen

## Where it happens
In the **chloroplasts** of leaf cells. **Chlorophyll** absorbs light energy.

## Why it matters
- Produces the oxygen we breathe.
- Glucose is used by the plant for energy and to build starch and cellulose.

## Check yourself
What gas do plants take in for photosynthesis? — *carbon dioxide*
$md$, 4),
('physics', 'Speed, distance and time', 'Speed is the distance travelled per unit of time: v = s / t.',
$md$## Formula
$v = \frac{s}{t}$ — speed $v$ in m/s, distance $s$ in metres, time $t$ in seconds.

## Example
A cyclist rides 600 m in 2 minutes. $t = 120$ s, so $v = \frac{600}{120} = 5$ m/s.

## Units
1 km/h = $\frac{1000}{3600}$ m/s ≈ 0.28 m/s.

## Practice
A car travels 90 km in 1.5 h. What is its speed in km/h? — *60 km/h*
$md$, 3)
  ) x(code, title, summary, body, ago)
  join subj_teacher st on st.code = x.code;

insert into public.whiteboards (id, owner_id, class_id, subject_id, title, topic, is_shared, created_at, updated_at)
select x.id::uuid, st.teacher_id, 'd2000000-0000-4000-a000-000000000001', st.subject_id, x.title, x.topic, true, now() - interval '3 days', now() - x.ago * interval '1 hour'
  from (values
    ('d7000000-0000-4000-a000-000000000001', 'math', 'Mathematics: Linear Equations', 'Solving two-step equations', 5),
    ('d7000000-0000-4000-a000-000000000002', 'physics', 'Physics: Motion and Forces', 'Speed and balanced forces', 20),
    ('d7000000-0000-4000-a000-000000000003', 'english', 'English: Sentence Structure', 'Subject – verb – object', 30)
  ) x(id, code, title, topic, ago)
  join subj_teacher st on st.code = x.code;

insert into public.whiteboard_versions (board_id, version, data, created_by)
select b.id, 1, x.data::jsonb, b.owner_id
  from public.whiteboards b join (values
    ('d7000000-0000-4000-a000-000000000001', $j${"pages":[{"bg":"grid","items":[
      {"t":"text","x":80,"y":110,"text":"Linear equations","size":56,"color":"#EF233C"},
      {"t":"formula","x":100,"y":260,"text":"5x - 3 = 2x + 9","size":48,"color":"#102A56"},
      {"t":"arrow","x":140,"y":300,"x2":140,"y2":380,"color":"#DC2626","width":4},
      {"t":"formula","x":100,"y":440,"text":"5x - 2x = 9 + 3","size":44,"color":"#102A56"},
      {"t":"arrow","x":140,"y":480,"x2":140,"y2":560,"color":"#DC2626","width":4},
      {"t":"formula","x":100,"y":620,"text":"3x = 12","size":44,"color":"#102A56"},
      {"t":"formula","x":100,"y":760,"text":"x = 4","size":64,"color":"#16A34A"},
      {"t":"rect","x":80,"y":690,"x2":330,"y2":800,"color":"#16A34A","width":4},
      {"t":"text","x":820,"y":260,"text":"1. Move x terms left","size":34,"color":"#102A56"},
      {"t":"text","x":820,"y":330,"text":"2. Move numbers right","size":34,"color":"#102A56"},
      {"t":"text","x":820,"y":400,"text":"3. Combine like terms","size":34,"color":"#102A56"},
      {"t":"text","x":820,"y":470,"text":"4. Divide by 3","size":34,"color":"#102A56"},
      {"t":"text","x":820,"y":620,"text":"Check: 5·4 − 3 = 17 = 2·4 + 9","size":32,"color":"#16A34A"}]}]}$j$),
    ('d7000000-0000-4000-a000-000000000002', $j${"pages":[{"bg":"blank","items":[
      {"t":"text","x":80,"y":110,"text":"Motion and Forces","size":56,"color":"#EF233C"},
      {"t":"rect","x":600,"y":420,"x2":900,"y2":580,"color":"#102A56","width":5},
      {"t":"text","x":680,"y":510,"text":"2 kg","size":40,"color":"#102A56"},
      {"t":"arrow","x":900,"y":500,"x2":1200,"y2":500,"color":"#16A34A","width":6},
      {"t":"text","x":960,"y":470,"text":"F = 10 N","size":34,"color":"#16A34A"},
      {"t":"arrow","x":600,"y":500,"x2":420,"y2":500,"color":"#DC2626","width":6},
      {"t":"text","x":380,"y":470,"text":"friction 4 N","size":34,"color":"#DC2626"},
      {"t":"line","x":300,"y":580,"x2":1300,"y2":580,"color":"#526075","width":3},
      {"t":"formula","x":120,"y":780,"text":"F_net = 10 - 4 = 6 N","size":44,"color":"#102A56"},
      {"t":"formula","x":120,"y":870,"text":"a = F/m = 6/2 = 3 m/s^2","size":44,"color":"#102A56"},
      {"t":"formula","x":1000,"y":250,"text":"v = s / t","size":52,"color":"#7C3AED"}]}]}$j$),
    ('d7000000-0000-4000-a000-000000000003', $j${"pages":[{"bg":"lines","items":[
      {"t":"text","x":80,"y":110,"text":"Sentence structure","size":56,"color":"#EF233C"},
      {"t":"rect","x":100,"y":240,"x2":420,"y2":360,"color":"#155EEF","width":4},
      {"t":"rect","x":520,"y":240,"x2":840,"y2":360,"color":"#16A34A","width":4},
      {"t":"rect","x":940,"y":240,"x2":1260,"y2":360,"color":"#D97706","width":4},
      {"t":"text","x":160,"y":315,"text":"Subject","size":42,"color":"#155EEF"},
      {"t":"text","x":610,"y":315,"text":"Verb","size":42,"color":"#16A34A"},
      {"t":"text","x":1000,"y":315,"text":"Object","size":42,"color":"#D97706"},
      {"t":"arrow","x":420,"y":300,"x2":520,"y2":300,"color":"#526075","width":4},
      {"t":"arrow","x":840,"y":300,"x2":940,"y2":300,"color":"#526075","width":4},
      {"t":"text","x":160,"y":500,"text":"Madina","size":44,"color":"#155EEF"},
      {"t":"text","x":600,"y":500,"text":"reads","size":44,"color":"#16A34A"},
      {"t":"text","x":1000,"y":500,"text":"a book.","size":44,"color":"#D97706"},
      {"t":"text","x":160,"y":640,"text":"The students","size":44,"color":"#155EEF"},
      {"t":"text","x":600,"y":640,"text":"have finished","size":44,"color":"#16A34A"},
      {"t":"text","x":1000,"y":640,"text":"the project.","size":44,"color":"#D97706"}]}]}$j$)
  ) x(id, data) on b.id = x.id::uuid;

-- ---------------------------------------------------------------------
-- 12. Gallery, public news, website text (illustrations, clearly labelled)
-- ---------------------------------------------------------------------
insert into public.gallery_items (kind, storage_path, caption, taken_on, shows_students, consent_confirmed, is_published, sort_order, created_by)
select 'photo', 'demo/gallery-' || x.slug || '.svg',
       jsonb_build_object('en', x.en || ' — illustration (demo)', 'uz', x.uz || ' — illyustratsiya (demo)', 'ru', x.ru || ' — иллюстрация (демо)'),
       pg_temp.anchor() - x.ago, false, false, true, x.ord, 'd0000000-0000-4000-a000-000000000002'
  from (values
    ('classroom',   'Classroom activities: group work', 'Sinf faoliyati: guruh ishi', 'Работа в классе: групповая работа', 3, 1),
    ('science',     'Science experiments: chemistry lab', 'Ilmiy tajribalar: kimyo laboratoriyasi', 'Научные опыты: химическая лаборатория', 5, 2),
    ('sports',      'Sports: relay race', 'Sport: estafeta', 'Спорт: эстафета', 8, 3),
    ('celebration', 'School celebrations: Independence Day', 'Maktab bayramlari: Mustaqillik kuni', 'Школьные праздники: День независимости', 75, 4),
    ('projects',    'Student projects: solar model', 'O‘quvchi loyihalari: quyosh modeli', 'Проекты учеников: солнечная модель', 10, 5),
    ('competition', 'Competitions: mathematics olympiad', 'Musobaqalar: matematika olimpiadasi', 'Соревнования: олимпиада по математике', 14, 6),
    ('library',     'Educational activities: reading hour', 'Ta’limiy tadbirlar: kitob o‘qish soati', 'Образовательные мероприятия: час чтения', 16, 7),
    ('robotics',    'Student projects: robotics club', 'O‘quvchi loyihalari: robototexnika to‘garagi', 'Проекты учеников: кружок робототехники', 20, 8),
    ('art',         'Classroom activities: art lesson', 'Sinf faoliyati: tasviriy san’at darsi', 'Работа в классе: урок рисования', 22, 9),
    ('football',    'Sports: mini-football tournament', 'Sport: mini-futbol turniri', 'Спорт: турнир по мини-футболу', 26, 10),
    ('biology',     'Science experiments: microscope study', 'Ilmiy tajribalar: mikroskop bilan ishlash', 'Научные опыты: работа с микроскопом', 30, 11),
    ('music',       'School celebrations: music concert', 'Maktab bayramlari: musiqa konserti', 'Школьные праздники: концерт', 40, 12)
  ) x(slug, en, uz, ru, ago, ord);

insert into public.public_news (slug, title, body, cover_path, kind, is_published, published_at, created_by)
select x.slug, jsonb_build_object('en', x.en, 'uz', x.uz, 'ru', x.ru), jsonb_build_object('en', x.body || ' (Demo content.)', 'uz', x.body || ' (Demo kontent.)', 'ru', x.body || ' (Демо-контент.)'),
       'demo/news-' || x.slug || '.svg', x.kind, true, now() - x.ago * interval '1 day', 'd0000000-0000-4000-a000-000000000002'
  from (values
    ('science-week', 'Science Week', 'Fanlar haftaligi', 'Неделя науки', 'Students of all grades take part in experiments, lab open days and a project fair.', 'event', 1),
    ('math-competition', 'Mathematics Competition', 'Matematika musobaqasi', 'Математическое соревнование', 'Registration is open for the school mathematics competition for Grades 5–9.', 'competition', 2),
    ('english-speaking-day', 'English Speaking Day', 'Ingliz tilida so‘zlashish kuni', 'День английского языка', 'A day of conversation clubs, short presentations and games in English.', 'event', 3),
    ('sports-day', 'School Sports Day', 'Maktab sport kuni', 'День спорта', 'Relay races, mini-football and table tennis on the school field.', 'event', 5),
    ('parent-meeting', 'Parent Meeting', 'Ota-onalar yig‘ilishi', 'Родительское собрание', 'Parents are invited to discuss first-quarter results with class teachers.', 'news', 6),
    ('achievement-week', 'Academic Achievement Week', 'Akademik yutuqlar haftaligi', 'Неделя академических достижений', 'We celebrate students who improved their results in the first quarter.', 'achievement', 8)
  ) x(slug, en, uz, ru, body, kind, ago);

insert into public.site_content (key, value) values
  ('hero.headline', '{"en":"Education Without Limits. A Future Without Boundaries.","uz":"Chegarasiz ta’lim. Chegarasiz kelajak.","ru":"Образование без границ. Будущее без пределов."}'),
  ('hero.intro', '{"en":"An innovative learning environment empowering students with knowledge, creativity, technology and lifelong skills.","uz":"O‘quvchilarni bilim, ijodkorlik, texnologiya va hayotiy ko‘nikmalar bilan qurollantiruvchi innovatsion ta’lim muhiti.","ru":"Инновационная образовательная среда, которая даёт ученикам знания, творческое мышление, технологии и навыки на всю жизнь."}'),
  ('about.history', '{"en":"Demo text: the school''s official history will appear here once the school provides it.","uz":"Demo matn: maktabning rasmiy tarixi maktab taqdim etgach shu yerda chiqadi.","ru":"Демо-текст: официальная история школы появится здесь после того, как школа её предоставит."}'),
  ('about.mission', '{"en":"Demo text: every student learns with care, curiosity and modern tools.","uz":"Demo matn: har bir o‘quvchi g‘amxo‘rlik, qiziqish va zamonaviy vositalar bilan o‘qiydi.","ru":"Демо-текст: каждый ученик учится с заботой, любознательностью и современными инструментами."}'),
  ('about.vision', '{"en":"Demo text: graduates who are confident, kind and ready for the future.","uz":"Demo matn: o‘ziga ishongan, mehribon va kelajakka tayyor bitiruvchilar.","ru":"Демо-текст: уверенные, добрые и готовые к будущему выпускники."}'),
  ('contact.address', '{"en":"Uchkurgan District, Namangan Region, Uzbekistan","uz":"O‘zbekiston, Namangan viloyati, Uchqo‘rg‘on tumani","ru":"Узбекистан, Наманганская область, Учкурганский район"}'),
  ('contact.phone', '"+998 00 000 00 00 (placeholder)"'),
  ('contact.email', '"info@example.com (placeholder)"'),
  ('contact.telegram', '""');

-- ---------------------------------------------------------------------
-- 13. FAQ, lost & found, projects, help centre, consultations
-- ---------------------------------------------------------------------
insert into public.faqs (question, answer, link, sort_order) values
  ('{"en":"How do I submit homework?","uz":"Uy vazifasini qanday topshiraman?","ru":"Как сдать домашнее задание?"}', '{"en":"Open Homework, choose the task, write your answer or attach a photo, then press Submit.","uz":"Uy vazifalari bo‘limida vazifani tanlang, javob yozing yoki rasm biriktiring va «Topshirish»ni bosing.","ru":"Откройте «Домашние задания», выберите задание, напишите ответ или прикрепите фото и нажмите «Сдать»."}', '/portal/homework', 1),
  ('{"en":"Where can I see my marks?","uz":"Baholarimni qayerda ko‘raman?","ru":"Где посмотреть оценки?"}', '{"en":"In the Academic journal. New marks also arrive as notifications.","uz":"Elektron kundalikda. Yangi baholar bildirishnoma sifatida ham keladi.","ru":"В электронном дневнике. О новых оценках приходят уведомления."}', '/portal/journal', 2),
  ('{"en":"How is the class ranking calculated?","uz":"Sinf reytingi qanday hisoblanadi?","ru":"Как считается рейтинг класса?"}', '{"en":"Each mark is converted to the 5-point scale, averaged per subject, and the subject averages are averaged. Equal averages share a position.","uz":"Har bir baho 5 ballik shkalaga o‘tkaziladi, fan bo‘yicha o‘rtacha olinadi, so‘ng fanlar o‘rtachasi hisoblanadi. Teng natijalar bir o‘rinni bo‘lishadi.","ru":"Каждая оценка переводится в 5-балльную шкалу, усредняется по предмету, затем усредняются средние по предметам. Равные результаты делят место."}', null, 3),
  ('{"en":"How do I book extra help from a teacher?","uz":"O‘qituvchidan qo‘shimcha yordamga qanday yoziladi?","ru":"Как записаться на дополнительную помощь?"}', '{"en":"Open Consultations and press Book on a free session.","uz":"Maslahat soatlari bo‘limida bo‘sh mashg‘ulotni tanlab «Band qilish»ni bosing.","ru":"Откройте «Консультации» и нажмите «Записаться»."}', '/portal/consultations', 4),
  ('{"en":"How do parents see attendance?","uz":"Ota-onalar davomatni qanday ko‘radi?","ru":"Как родители видят посещаемость?"}', '{"en":"Parents open Attendance in their portal and choose their child; absences and late arrivals are listed by date.","uz":"Ota-onalar portalda Davomat bo‘limini ochib, farzandini tanlaydi; qoldirilgan va kechikkan darslar sana bo‘yicha ko‘rinadi.","ru":"Родители открывают «Посещаемость» и выбирают ребёнка; пропуски и опоздания видны по датам."}', '/portal/attendance', 5),
  ('{"en":"How do online examinations work?","uz":"Onlayn imtihonlar qanday ishlaydi?","ru":"Как проходят онлайн-экзамены?"}', '{"en":"Open Exams when the exam is open. A timer runs, answers are saved automatically, and results appear when the teacher publishes them.","uz":"Imtihon ochilganda Imtihonlar bo‘limini oching. Taymer ishlaydi, javoblar avtomatik saqlanadi, natijalar o‘qituvchi e’lon qilganda ko‘rinadi.","ru":"Откройте «Экзамены», когда экзамен открыт. Идёт таймер, ответы сохраняются автоматически, результаты появляются после публикации учителем."}', '/portal/exams', 6),
  ('{"en":"I forgot my password. What should I do?","uz":"Parolimni unutdim. Nima qilay?","ru":"Я забыл пароль. Что делать?"}', '{"en":"Ask the school administrator: they can give you a new password.","uz":"Maktab administratoriga murojaat qiling: u sizga yangi parol beradi.","ru":"Обратитесь к администратору школы: он выдаст новый пароль."}', null, 7),
  ('{"en":"Can I use the platform on my phone?","uz":"Platformadan telefonda foydalansa bo‘ladimi?","ru":"Можно пользоваться платформой с телефона?"}', '{"en":"Yes. The website works in any modern phone browser; no app needs to be installed.","uz":"Ha. Sayt istalgan zamonaviy telefon brauzerida ishlaydi, ilova o‘rnatish shart emas.","ru":"Да. Сайт работает в любом современном браузере телефона, приложение не нужно."}', null, 8),
  ('{"en":"I lost something at school. What should I do?","uz":"Maktabda narsamni yo‘qotdim. Nima qilay?","ru":"Я потерял вещь в школе. Что делать?"}', '{"en":"Check Lost & found and report the item. Found items are kept at the school office.","uz":"Topilmalar bo‘limini tekshiring va xabar bering. Topilgan buyumlar maktab idorasida saqlanadi.","ru":"Проверьте «Бюро находок» и сообщите о вещи. Найденные вещи хранятся в учительской."}', '/portal/lost-found', 9),
  ('{"en":"Who can see my messages?","uz":"Xabarlarimni kim ko‘ra oladi?","ru":"Кто видит мои сообщения?"}', '{"en":"Only the members of the conversation. Administrators cannot read private conversations.","uz":"Faqat suhbat ishtirokchilari. Administratorlar shaxsiy yozishmalarni o‘qiy olmaydi.","ru":"Только участники переписки. Администраторы не могут читать личные переписки."}', '/portal/messages', 10);

insert into public.lost_found_items (kind, title, description, location, occurred_on, image_path, status, reported_by)
select x.kind, x.title, x.descr || ' (demo report)', x.loc, pg_temp.anchor() - x.ago, 'demo/lost-' || x.slug || '.svg', x.status, x.by::uuid
  from (values
    ('found', 'Blue water bottle', 'Metal bottle with a sticker of a rocket.', 'Sports hall', 1, 'bottle', 'open', 'd0000000-0000-4000-a000-000000000002'),
    ('lost',  'Black calculator', 'Scientific calculator with initials on the back.', 'Room 301', 2, 'calculator', 'open', 'd0000000-0000-4000-b000-000000000004'),
    ('found', 'Red scarf', 'Knitted red scarf left after Sports Day.', 'Cloakroom', 4, 'scarf', 'claimed', 'd0000000-0000-4000-a000-000000000002'),
    ('lost',  'English workbook', 'Grade 7 English workbook in a green cover.', 'Library', 6, 'workbook', 'returned', 'd0000000-0000-4000-b000-000000000014'),
    ('found', 'House keys', 'Two keys on a ring with a small football.', 'School entrance', 0, 'keys', 'open', 'd0000000-0000-4000-c000-000000000004')
  ) x(kind, title, descr, loc, ago, slug, status, by);

insert into public.school_projects (name, description, responsible_id, participants, deadline, status, results, cover_path, progress, created_by)
select x.name, x.descr || ' (Demo project.)', x.resp::uuid, x.parts, pg_temp.anchor() + x.dd, x.status, x.results, 'demo/project-' || x.slug || '.svg', x.prog, 'd0000000-0000-4000-a000-000000000001'
  from (values
    ('Solar Energy Model', 'Students build a working model of a solar-powered house and measure how much energy it produces.', 'd0000000-0000-4000-c000-000000000004', '7-A: Sevinch Rasulova, Azizbek Karimov, Asilbek Qodirov', 6, 'in_progress', '', 'solar', 70),
    ('School Garden', 'Planting and caring for a vegetable garden; students record growth data every week.', 'd0000000-0000-4000-c000-000000000005', '7-A: Ziyoda Mamatova, Nilufar Usmonova, Behruz Tursunov', 40, 'in_progress', '', 'garden', 35),
    ('Robotics Club', 'An after-school club that builds simple robots and learns to program them.', 'd0000000-0000-4000-c000-000000000001', '7-A: Abdulloh Rahimov, Shoxrux Ergashev, Madina Akramova', 60, 'planned', '', 'robotics', 10),
    ('Silk Road Exhibition', 'A classroom exhibition about the cities and trade goods of the Great Silk Road.', 'd0000000-0000-4000-c000-000000000003', '7-A: Rayhona Sobirova, Mohinur Saidova, Miraziz Abdullayev', -10, 'completed', 'Exhibition held for Grades 5–7; 14 posters and a short video (demo).', 'silk-road', 100),
    ('English Newspaper', 'Students write and design a monthly school newspaper in English.', 'd0000000-0000-4000-c000-000000000002', '7-A: Shahnoza Yuldasheva, Farangiz Nurmatova, Muhammadali Sobirov', 20, 'in_progress', '', 'newspaper', 55)
  ) x(name, descr, resp, parts, dd, status, results, slug, prog);

insert into public.support_tickets (id, requester_id, category_id, subject_id, title, body, status, assigned_to, class_id)
values ('d8000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-b000-000000000001',
        (select id from public.support_categories where code = 'explanation'), (select id from public.subjects where code = 'physics'),
        'Converting km/h to m/s', 'In problem 3.6 I am not sure how to convert 54 km/h into metres per second.', 'in_progress',
        'd0000000-0000-4000-c000-000000000004', 'd2000000-0000-4000-a000-000000000001');
insert into public.support_messages (ticket_id, author_id, body, created_at)
values ('d8000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-c000-000000000004',
        'Multiply by 1000 (metres in a kilometre) and divide by 3600 (seconds in an hour): 54 × 1000 ÷ 3600 = 15 m/s.', now() - interval '5 hours');

insert into public.consultation_slots (teacher_id, subject_id, starts_at, ends_at, capacity, location, description, for_grades)
select st.teacher_id, st.subject_id, ((pg_temp.anchor() + x.dd) + time '14:00')::timestamp at time zone 'Asia/Tashkent',
       ((pg_temp.anchor() + x.dd) + time '14:45')::timestamp at time zone 'Asia/Tashkent', 5, x.loc, x.descr, array[7]::smallint[]
  from (values ('math', 2, 'Room 301', 'Linear equations practice'), ('english', 3, 'Room 204', 'Speaking practice'), ('physics', 4, 'Lab-1', 'Motion problems')) x(code, dd, loc, descr)
  join subj_teacher st on st.code = x.code;

insert into public.study_goals (student_id, title, subject_id, due_on)
select 'd0000000-0000-4000-b000-000000000001', x.title, (select id from public.subjects where code = x.code), pg_temp.anchor() + x.dd
  from (values ('Solve 10 linear equations', 'math', 2), ('Learn 20 irregular verbs', 'english', 5), ('Revise photosynthesis', 'biology', 4)) x(title, code, dd);

-- ---------------------------------------------------------------------
-- 14. A few recent notifications for the demo logins
-- ---------------------------------------------------------------------
insert into public.notifications (user_id, kind, title, body, link, created_at)
select u, k, t, b, l, now() - a * interval '1 hour'
  from (values
    ('d0000000-0000-4000-b000-000000000001'::uuid, 'grade', 'New mark in Mathematics', 'You received 5 for the Algebra Assessment.', '/portal/journal', 5),
    ('d0000000-0000-4000-b000-000000000001'::uuid, 'homework', 'New homework: Timeline of the Silk Road', 'History — due in 2 days.', '/portal/homework', 20),
    ('d0000000-0000-4000-e000-000000000001'::uuid, 'event', 'Invitation: Parent meeting', 'First quarter results — Room 207.', '/portal/calendar', 30),
    ('d0000000-0000-4000-a000-000000000001'::uuid, 'announcement', 'Science Week starts on Monday', 'Demo announcement published.', '/portal/announcements', 6)
  ) x(u, k, t, b, l, a);

-- ---------------------------------------------------------------------
-- 15. Restore triggers
-- ---------------------------------------------------------------------
alter table public.grade_records enable trigger grade_notify;
alter table public.grade_records enable trigger audit_grades;
alter table public.attendance_records enable trigger attendance_notify;
alter table public.attendance_records enable trigger audit_attendance;
alter table public.assignments enable trigger assignment_notify;
alter table public.assignment_submissions enable trigger submission_notify;
alter table public.announcements enable trigger announcement_notify;
alter table public.messages enable trigger message_notify;
alter table public.messages enable trigger rl_messages;
alter table public.event_participants enable trigger invite_notify;
alter table public.lost_found_items enable trigger rl_lost_found;
alter table public.gallery_items enable trigger gallery_audit;
alter table public.profiles enable trigger audit_profiles;

commit;
