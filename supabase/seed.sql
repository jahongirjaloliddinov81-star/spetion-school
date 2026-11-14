-- =====================================================================
-- DEMO SEED — fictional data for local development and the demo project.
-- NEVER run this against the production project.
-- Five demo logins (password for all: SpetionDemo#2026):
--   student@demo.spetion.uz   teacher@demo.spetion.uz   parent@demo.spetion.uz
--   director@demo.spetion.uz  admin@demo.spetion.uz
-- All other people below are fictional records without login.
-- Dates are relative to the day the seed runs, so the demo stays current.
-- =====================================================================

update public.school_settings set is_demo = true where id = 1;
insert into public.school_settings (id, is_demo) values (1, true) on conflict (id) do update set is_demo = true;

create or replace function pg_temp.mk_user(p_id uuid, p_email text, p_role text, p_name text, p_password text, p_code text default null)
returns void language plpgsql as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
          case when p_password is null then '' else extensions.crypt(p_password, extensions.gen_salt('bf')) end,
          now(),
          jsonb_build_object('provider', 'email', 'providers', array['email'], 'role', p_role,
                             'full_name', p_name, 'student_code', p_code, 'locale', 'uz'),
          jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
  if p_password is not null then
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email), 'email', now(), now(), now());
  end if;
end $$;

do $$
declare
  pw constant text := 'SpetionDemo#2026';
  first_names text[] := array['Madina','Jasur','Dilnoza','Sardor','Nilufar','Bekzod','Zarina','Otabek','Malika','Timur',
                              'Shahzoda','Ulugbek','Kamola','Javohir','Sevara','Akmal','Feruza','Doston','Gulnora','Islom'];
  last_names  text[] := array['Rahimova','Tursunov','Yusupova','Aliyev','Qodirova','Ergashev','Sobirova','Nazarov','Usmonova','Hamidov'];
  i int;
begin
  -- the five demo logins
  perform pg_temp.mk_user('00000000-0000-4000-a000-000000000001', 'student@demo.spetion.uz',  'student',  'Aziza Demo-Karimova', pw, 'SP-5A-001');
  perform pg_temp.mk_user('00000000-0000-4000-a000-000000000002', 'teacher@demo.spetion.uz',  'teacher',  'Rustam Demo-Saidov', pw);
  perform pg_temp.mk_user('00000000-0000-4000-a000-000000000003', 'parent@demo.spetion.uz',   'parent',   'Lola Demo-Karimova', pw);
  perform pg_temp.mk_user('00000000-0000-4000-a000-000000000004', 'director@demo.spetion.uz', 'director', 'Director (Demo)', pw);
  perform pg_temp.mk_user('00000000-0000-4000-a000-000000000005', 'admin@demo.spetion.uz',    'admin',    'Platform Admin (Demo)', pw);

  -- fictional colleagues (no login)
  perform pg_temp.mk_user('00000000-0000-4000-c000-000000000001', 'teacher.languages@demo.spetion.invalid', 'teacher', 'Nodira Demo-Ismoilova', null);
  perform pg_temp.mk_user('00000000-0000-4000-c000-000000000002', 'teacher.science@demo.spetion.invalid',   'teacher', 'Bahodir Demo-Mirzayev', null);

  -- fictional students (no login): 1..12 in 5-A, 13..18 in 5-B, 19..24 in 9-A
  for i in 1..24 loop
    perform pg_temp.mk_user(('00000000-0000-4000-b000-' || lpad(i::text, 12, '0'))::uuid,
      'student' || i || '@demo.spetion.invalid', 'student',
      first_names[1 + (i * 7) % 20] || ' ' || last_names[1 + (i * 3) % 10], null,
      'SP-DEMO-' || lpad(i::text, 3, '0'));
  end loop;
end $$;

update public.profiles set is_public_teacher = true, bio = 'Demo profile — replace with an approved biography.'
 where role = 'teacher';

-- ---------------------------------------------------------------------
-- Organisation
-- ---------------------------------------------------------------------
insert into public.academic_years (id, name, starts_on, ends_on, is_current) values
  ('10000000-0000-4000-a000-000000000001', '2026–2027', date '2026-09-02', date '2027-05-25', true);
insert into public.academic_terms (year_id, name, starts_on, ends_on) values
  ('10000000-0000-4000-a000-000000000001', 'Term 1', date '2026-09-02', date '2026-10-31'),
  ('10000000-0000-4000-a000-000000000001', 'Term 2', date '2026-11-09', date '2026-12-29'),
  ('10000000-0000-4000-a000-000000000001', 'Term 3', date '2027-01-11', date '2027-03-20'),
  ('10000000-0000-4000-a000-000000000001', 'Term 4', date '2027-03-30', date '2027-05-25');

insert into public.subjects (code, name, color) values
  ('math',        '{"en":"Mathematics","uz":"Matematika","ru":"Математика"}', '#155EEF'),
  ('algebra',     '{"en":"Algebra","uz":"Algebra","ru":"Алгебра"}', '#2563EB'),
  ('geometry',    '{"en":"Geometry","uz":"Geometriya","ru":"Геометрия"}', '#4F46E5'),
  ('physics',     '{"en":"Physics","uz":"Fizika","ru":"Физика"}', '#7C3AED'),
  ('chemistry',   '{"en":"Chemistry","uz":"Kimyo","ru":"Химия"}', '#DB2777'),
  ('biology',     '{"en":"Biology","uz":"Biologiya","ru":"Биология"}', '#16A34A'),
  ('english',     '{"en":"English","uz":"Ingliz tili","ru":"Английский язык"}', '#0891B2'),
  ('uzbek',       '{"en":"Uzbek language","uz":"Ona tili","ru":"Узбекский язык"}', '#0D9488'),
  ('literature',  '{"en":"Literature","uz":"Adabiyot","ru":"Литература"}', '#CA8A04'),
  ('history',     '{"en":"History","uz":"Tarix","ru":"История"}', '#B45309'),
  ('geography',   '{"en":"Geography","uz":"Geografiya","ru":"География"}', '#059669'),
  ('russian',     '{"en":"Russian language","uz":"Rus tili","ru":"Русский язык"}', '#DC2626'),
  ('informatics', '{"en":"Informatics","uz":"Informatika","ru":"Информатика"}', '#0284C7');

insert into public.classes (id, year_id, grade, letter, home_room) values
  ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 5, 'A', '201'),
  ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001', 5, 'B', '202'),
  ('20000000-0000-4000-a000-000000000003', '10000000-0000-4000-a000-000000000001', 9, 'A', '305');

insert into public.class_students (class_id, student_id)
select '20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001'
union all
select case when i <= 12 then '20000000-0000-4000-a000-000000000001'::uuid
            when i <= 18 then '20000000-0000-4000-a000-000000000002'::uuid
            else '20000000-0000-4000-a000-000000000003'::uuid end,
       ('00000000-0000-4000-b000-' || lpad(i::text, 12, '0'))::uuid
  from generate_series(1, 24) i;

-- the demo parent has two children: the demo student (5-A) and a 9-A student
insert into public.parent_student_links (parent_id, student_id, relationship) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', 'mother'),
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000019', 'mother');

insert into public.class_supervisors (class_id, teacher_id) values
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002'),
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-c000-000000000001'),
  ('20000000-0000-4000-a000-000000000003', '00000000-0000-4000-c000-000000000002');

-- Demo bell schedule (configurable by the administrator)
insert into public.bell_periods (period, starts_at, ends_at) values
  (1, '08:00', '08:45'), (2, '08:55', '09:40'), (3, '09:50', '10:35'),
  (4, '10:55', '11:40'), (5, '11:50', '12:35'), (6, '12:45', '13:30');

-- ---------------------------------------------------------------------
-- Timetables (Mon–Sat, 6 periods). Teacher by subject.
-- ---------------------------------------------------------------------
create temp table subj_teacher as
select s.id as subject_id, s.code,
       case when s.code in ('math', 'algebra', 'geometry', 'english') then '00000000-0000-4000-a000-000000000002'::uuid
            when s.code in ('uzbek', 'literature', 'history', 'russian') then '00000000-0000-4000-c000-000000000001'::uuid
            else '00000000-0000-4000-c000-000000000002'::uuid end as teacher_id
  from public.subjects s;

create temp table plan (class_id uuid, weekday int, period int, code text);
insert into plan
select '20000000-0000-4000-a000-000000000001', d, p,
       (array['math','uzbek','english','literature','math','biology',
              'russian','math','history','english','informatics','geography',
              'math','uzbek','english','biology','literature','russian',
              'english','math','uzbek','geography','history','informatics',
              'math','literature','english','russian','biology','uzbek',
              'math','english','history','informatics','uzbek','geography'])[(d - 1) * 6 + p]
  from generate_series(1, 6) d, generate_series(1, 6) p;
insert into plan
select '20000000-0000-4000-a000-000000000002', d, p,
       (array['uzbek','math','literature','english','biology','history'])[1 + (d + p) % 6]
  from generate_series(1, 6) d, generate_series(1, 6) p;
insert into plan
select '20000000-0000-4000-a000-000000000003', d, p,
       (array['algebra','physics','chemistry','english','geometry','history','uzbek','russian'])[1 + (d * 2 + p) % 8]
  from generate_series(1, 6) d, generate_series(1, 6) p;

-- avoid teacher double-booking from the generated plans: drop clashing 5-B/9-A slots
delete from plan p using plan q, subj_teacher a, subj_teacher b
 where p.class_id <> '20000000-0000-4000-a000-000000000001' and q.class_id <> p.class_id
   and p.weekday = q.weekday and p.period = q.period and a.code = p.code and b.code = q.code
   and a.teacher_id = b.teacher_id and (q.class_id = '20000000-0000-4000-a000-000000000001' or q.class_id < p.class_id);

insert into public.timetable_entries (class_id, subject_id, teacher_id, weekday, period, room, valid_from)
select p.class_id, st.subject_id, st.teacher_id, p.weekday, p.period,
       case when st.code = 'informatics' then 'IT-1' when st.code in ('physics','chemistry','biology') then 'Lab-2'
            else (select home_room from public.classes c where c.id = p.class_id) end,
       date '2026-09-02'
  from plan p join subj_teacher st on st.code = p.code;

insert into public.teacher_assignments (teacher_id, class_id, subject_id)
select distinct teacher_id, class_id, subject_id from public.timetable_entries;

-- one cancelled lesson tomorrow, to show schedule changes
insert into public.timetable_changes (entry_id, on_date, kind, note)
select e.id, current_date + 1, 'cancelled', 'Teacher on a training course (demo)'
  from public.timetable_entries e
 where e.class_id = '20000000-0000-4000-a000-000000000001'
   and e.weekday = extract(isodow from current_date + 1) and e.period = 6;

-- ---------------------------------------------------------------------
-- Marks: daily marks for past 25 school days + a monthly test
-- Deterministic pseudo-random scores (fictional).
-- ---------------------------------------------------------------------
insert into public.assessments (id, class_id, subject_id, teacher_id, kind, title, held_on, max_score)
select gen_random_uuid(), e.class_id, e.subject_id, e.teacher_id,
       case when abs(hashtext(e.id::text || d::text)) % 5 = 0 then 'homework'::public.assessment_kind
            when abs(hashtext(e.id::text || d::text)) % 7 = 0 then 'quiz'::public.assessment_kind
            else 'daily'::public.assessment_kind end,
       'Lesson ' || to_char(d, 'DD.MM'), d, 5
  from generate_series(current_date - 35, current_date - 1, interval '1 day') g(d0)
  cross join lateral (select g.d0::date as d) x
  join public.timetable_entries e on e.weekday = extract(isodow from x.d)
 where e.class_id in ('20000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000003');

insert into public.assessments (class_id, subject_id, teacher_id, kind, title, held_on, max_score)
select distinct on (subject_id) class_id, subject_id, teacher_id, 'monthly', 'Monthly assessment', current_date - 10, 5
  from public.timetable_entries where class_id = '20000000-0000-4000-a000-000000000001';

insert into public.grade_records (assessment_id, student_id, score, created_by, comment)
select a.id, cs.student_id,
       case when cs.student_id = '00000000-0000-4000-a000-000000000001'
            then (array[5,5,4,5,4,5,3,5])[1 + abs(hashtext(a.id::text || cs.student_id::text)) % 8]
            else (array[5,4,4,3,5,4,3,5,2,4])[1 + abs(hashtext(a.id::text || cs.student_id::text)) % 10] end,
       a.teacher_id,
       case when abs(hashtext(a.id::text || cs.student_id::text)) % 13 = 0 then 'Good effort — review the worked examples.' end
  from public.assessments a
  join public.class_students cs on cs.class_id = a.class_id
 where a.kind <> 'daily' or abs(hashtext(a.id::text || cs.student_id::text)) % 4 = 0;

-- ---------------------------------------------------------------------
-- Attendance for the past 15 school days in 5-A
-- ---------------------------------------------------------------------
insert into public.attendance_sessions (timetable_entry_id, held_on, recorded_by)
select e.id, x.d, e.teacher_id
  from generate_series(current_date - 21, current_date - 1, interval '1 day') g(d0)
  cross join lateral (select g.d0::date as d) x
  join public.timetable_entries e on e.weekday = extract(isodow from x.d)
 where e.class_id = '20000000-0000-4000-a000-000000000001';

insert into public.attendance_records (session_id, student_id, status)
select s.id, cs.student_id,
       case abs(hashtext(s.id::text || cs.student_id::text)) % 40
         when 0 then 'absent'::public.attendance_status when 1 then 'late' when 2 then 'excused' else 'present' end
  from public.attendance_sessions s
  join public.timetable_entries e on e.id = s.timetable_entry_id
  join public.class_students cs on cs.class_id = e.class_id;

-- ---------------------------------------------------------------------
-- Homework
-- ---------------------------------------------------------------------
insert into public.assignments (id, class_id, subject_id, teacher_id, title, instructions, due_at, max_score, allow_resubmit) values
  ('30000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000001',
   (select id from public.subjects where code = 'math'), '00000000-0000-4000-a000-000000000002',
   'Adding and subtracting fractions',
   'Solve exercises 214–220 from the textbook. Show every step: find a common denominator first, then simplify the answer.',
   (current_date + 2 + time '18:00') at time zone 'Asia/Tashkent', 5, true),
  ('30000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001',
   (select id from public.subjects where code = 'english'), '00000000-0000-4000-a000-000000000002',
   'Present Simple vs Present Continuous',
   'Write 10 sentences about your weekday routine (Present Simple) and 5 sentences about what is happening right now (Present Continuous).',
   (current_date + 1 + time '18:00') at time zone 'Asia/Tashkent', 5, true),
  ('30000000-0000-4000-a000-000000000003', '20000000-0000-4000-a000-000000000001',
   (select id from public.subjects where code = 'math'), '00000000-0000-4000-a000-000000000002',
   'Order of operations', 'Exercises 180–188. Remember: brackets first, then multiplication and division, then addition and subtraction.',
   (current_date - 3 + time '18:00') at time zone 'Asia/Tashkent', 5, false);

insert into public.assignment_submissions (assignment_id, student_id, body, status, score, feedback, graded_by, submitted_at, graded_at)
select '30000000-0000-4000-a000-000000000003', cs.student_id, 'Answers submitted (demo).', 'graded',
       (array[5,4,5,3,4])[1 + abs(hashtext(cs.student_id::text)) % 5], 'Well organised work.',
       '00000000-0000-4000-a000-000000000002', now() - interval '4 days', now() - interval '2 days'
  from public.class_students cs
 where cs.class_id = '20000000-0000-4000-a000-000000000001' and abs(hashtext(cs.student_id::text)) % 6 <> 0;

insert into public.assignment_submissions (assignment_id, student_id, body)
select '30000000-0000-4000-a000-000000000002', cs.student_id, 'I get up at seven o''clock... (demo answer)'
  from public.class_students cs
 where cs.class_id = '20000000-0000-4000-a000-000000000001' and abs(hashtext(cs.student_id::text)) % 3 = 0
   and cs.student_id <> '00000000-0000-4000-a000-000000000001';

-- ---------------------------------------------------------------------
-- Announcements, calendar
-- ---------------------------------------------------------------------
insert into public.announcements (author_id, title, body, audience, published_at) values
  ('00000000-0000-4000-a000-000000000004', 'Welcome to the Spetion digital platform (demo)',
   'This is demonstration content. Marks, homework and messages here are fictional.', 'everyone', now() - interval '3 days'),
  ('00000000-0000-4000-a000-000000000004', 'Parent meeting for Grade 5',
   'Parents of Grade 5 students are invited to a meeting about the second term (demo).', 'parents', now() - interval '1 day');
insert into public.announcements (author_id, title, body, audience, class_ids, published_at) values
  ('00000000-0000-4000-a000-000000000002', '5-A: bring geometry sets on Monday',
   'Please bring a ruler, a protractor and a compass for Monday''s mathematics lesson.', 'classes',
   array['20000000-0000-4000-a000-000000000001'::uuid], now() - interval '5 hours');

insert into public.calendar_events (title, description, kind, starts_at, ends_at, class_id, created_by) values
  ('Mathematics monthly test', 'Fractions and order of operations', 'exam',
   (current_date + 6 + time '08:55') at time zone 'Asia/Tashkent', (current_date + 6 + time '09:40') at time zone 'Asia/Tashkent',
   '20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002'),
  ('English vocabulary quiz', 'Units 3–4', 'exam',
   (current_date + 9 + time '09:50') at time zone 'Asia/Tashkent', (current_date + 9 + time '10:35') at time zone 'Asia/Tashkent',
   '20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002'),
  ('Grade 5 parent meeting', null, 'meeting',
   (current_date + 4 + time '17:00') at time zone 'Asia/Tashkent', (current_date + 4 + time '18:00') at time zone 'Asia/Tashkent',
   null, '00000000-0000-4000-a000-000000000004'),
  ('School science fair', 'Projects from Grades 5–11', 'event',
   (current_date + 14 + time '10:00') at time zone 'Asia/Tashkent', (current_date + 14 + time '14:00') at time zone 'Asia/Tashkent',
   null, '00000000-0000-4000-a000-000000000004');

-- ---------------------------------------------------------------------
-- Help Centre
-- ---------------------------------------------------------------------
insert into public.support_categories (code, name, is_safeguarding, allows_anonymous, sort_order) values
  ('technical',        '{"en":"Technical problem","uz":"Texnik muammo","ru":"Техническая проблема"}', false, false, 1),
  ('account',          '{"en":"Account problem","uz":"Hisob bilan muammo","ru":"Проблема с аккаунтом"}', false, false, 2),
  ('marks',            '{"en":"Question about a mark","uz":"Baho bo''yicha savol","ru":"Вопрос об оценке"}', false, false, 3),
  ('homework',         '{"en":"Missing homework","uz":"Uy vazifasi topilmadi","ru":"Не найдено домашнее задание"}', false, false, 4),
  ('explanation',      '{"en":"Ask a teacher to explain","uz":"O''qituvchidan tushuntirish so''rash","ru":"Попросить объяснение"}', false, false, 5),
  ('academic_support', '{"en":"Academic support","uz":"O''quv yordami","ru":"Учебная поддержка"}', false, false, 6),
  ('extra_lessons',    '{"en":"Additional lessons","uz":"Qo''shimcha darslar","ru":"Дополнительные занятия"}', false, false, 7),
  ('timetable',        '{"en":"Timetable problem","uz":"Dars jadvali muammosi","ru":"Проблема с расписанием"}', false, false, 8),
  ('facilities',       '{"en":"School facilities","uz":"Maktab jihozlari","ru":"Школьное оборудование"}', false, false, 9),
  ('administrative',   '{"en":"Administrative question","uz":"Ma''muriy savol","ru":"Административный вопрос"}', false, false, 10),
  ('meeting',          '{"en":"Request a meeting","uz":"Uchrashuv so''rash","ru":"Запросить встречу"}', false, false, 11),
  ('suggestion',       '{"en":"Suggestion","uz":"Taklif","ru":"Предложение"}', false, false, 12),
  ('safeguarding',     '{"en":"Bullying or safety concern","uz":"Bezorilik yoki xavfsizlik","ru":"Травля или безопасность"}', true, true, 13),
  ('wellbeing',        '{"en":"Talk to a trusted adult","uz":"Ishonchli kattalar bilan gaplashish","ru":"Поговорить со взрослым"}', true, false, 14);

insert into public.staff_permissions (user_id, permission) values
  ('00000000-0000-4000-a000-000000000004', 'safeguarding'),
  ('00000000-0000-4000-a000-000000000004', 'content_review'),
  ('00000000-0000-4000-a000-000000000004', 'support_triage'),
  ('00000000-0000-4000-a000-000000000004', 'award_achievements'),
  ('00000000-0000-4000-a000-000000000005', 'support_triage'),
  ('00000000-0000-4000-a000-000000000005', 'facilities');

insert into public.support_tickets (id, requester_id, category_id, subject_id, title, body, status, assigned_to, class_id) values
  ('40000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001',
   (select id from public.support_categories where code = 'explanation'), (select id from public.subjects where code = 'math'),
   'I do not understand common denominators',
   'In exercise 216 I do not understand how to find the common denominator for 3/4 and 5/6.',
   'in_progress', '00000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001');
insert into public.support_messages (ticket_id, author_id, body, created_at) values
  ('40000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002',
   'Find the smallest number both 4 and 6 divide into: 12. Then 3/4 = 9/12 and 5/6 = 10/12. Come to my consultation hour on Thursday if you want to practise more.',
   now() - interval '1 day');

-- ---------------------------------------------------------------------
-- Consultations, achievements
-- ---------------------------------------------------------------------
insert into public.consultation_slots (teacher_id, subject_id, starts_at, ends_at, capacity, location, description, for_grades)
select '00000000-0000-4000-a000-000000000002', (select id from public.subjects where code = 'math'),
       (current_date + n + time '14:00') at time zone 'Asia/Tashkent', (current_date + n + time '14:45') at time zone 'Asia/Tashkent',
       4, 'Room 201', 'Fractions practice — bring your questions', array[5]::smallint[]
  from unnest(array[2, 5]) n;

insert into public.achievements (code, name, icon) values
  ('excellent_attendance', '{"en":"Excellent Attendance","uz":"A''lo davomat","ru":"Отличная посещаемость"}', 'calendar-check'),
  ('math_excellence',      '{"en":"Mathematics Excellence","uz":"Matematikada a''lochi","ru":"Отличник по математике"}', 'sigma'),
  ('reading',              '{"en":"Reading Achievement","uz":"Kitobxon","ru":"Достижения в чтении"}', 'book-open'),
  ('improvement',          '{"en":"Academic Improvement","uz":"O''zlashtirishda o''sish","ru":"Рост успеваемости"}', 'trending-up'),
  ('outstanding',          '{"en":"Outstanding Student","uz":"Namunali o''quvchi","ru":"Образцовый ученик"}', 'star'),
  ('competition',          '{"en":"Competition Winner","uz":"Tanlov g''olibi","ru":"Победитель конкурса"}', 'trophy'),
  ('homework_streak',      '{"en":"Consistent Homework","uz":"Uy vazifalarini muntazam bajarish","ru":"Регулярное выполнение ДЗ"}', 'check-check'),
  ('creative',             '{"en":"Creative Thinking","uz":"Ijodiy fikrlash","ru":"Творческое мышление"}', 'lightbulb'),
  ('science',              '{"en":"Science Achievement","uz":"Tabiiy fanlarda yutuq","ru":"Достижения в науках"}', 'flask-conical');
insert into public.student_achievements (student_id, achievement_id, awarded_by, awarded_on, note)
select '00000000-0000-4000-a000-000000000001', id, '00000000-0000-4000-a000-000000000002', current_date - 12, 'First month without absences'
  from public.achievements where code = 'excellent_attendance';

insert into public.study_goals (student_id, title, subject_id, due_on) values
  ('00000000-0000-4000-a000-000000000001', 'Practise 10 fraction problems', (select id from public.subjects where code = 'math'), current_date + 2),
  ('00000000-0000-4000-a000-000000000001', 'Learn 20 new English words', (select id from public.subjects where code = 'english'), current_date + 5);

-- ---------------------------------------------------------------------
-- Study notes (reviewed, published). Content is factual and checked.
-- ---------------------------------------------------------------------
insert into public.study_notes (subject_id, grade, locale, title, summary, content_md, status, author_id, reviewed_by, published_at) values
((select id from public.subjects where code = 'math'), 5, 'en', 'Adding fractions with different denominators',
 'Find the least common denominator, rewrite both fractions, then add the numerators.',
$md$## Main idea
You can only add fractions when they describe parts of the **same size** — that means the same denominator.

## Steps
1. Find the **least common multiple (LCM)** of the denominators. This is the least common denominator.
2. Rewrite each fraction with that denominator: multiply numerator **and** denominator by the same number.
3. Add the numerators. Keep the denominator.
4. Simplify by dividing numerator and denominator by their greatest common divisor.

## Worked example
$\frac{3}{4} + \frac{5}{6}$

- LCM(4, 6) = 12
- $\frac{3}{4} = \frac{9}{12}$, $\frac{5}{6} = \frac{10}{12}$
- $\frac{9}{12} + \frac{10}{12} = \frac{19}{12} = 1\frac{7}{12}$

## Common mistakes
| Mistake | Why it is wrong |
|---|---|
| $\frac{3}{4} + \frac{5}{6} = \frac{8}{10}$ | Denominators are never added — they name the size of the parts. |
| Multiplying only the numerator | Changes the value of the fraction. Multiply top **and** bottom. |
| Using 24 instead of 12 | Not wrong, but the numbers get bigger; you must simplify more at the end. |

## Memory tip
"Same size first, then count the pieces."

## Practice
1. $\frac{1}{3} + \frac{1}{4}$
2. $\frac{5}{8} - \frac{1}{6}$
3. $2\frac{1}{2} + \frac{2}{3}$

*Answers:* 1) $\frac{7}{12}$ 2) $\frac{11}{24}$ 3) $3\frac{1}{6}$
$md$, 'published', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000004', now() - interval '7 days'),
((select id from public.subjects where code = 'english'), 5, 'en', 'Present Simple vs Present Continuous',
 'Habits and facts use Present Simple; actions happening now use Present Continuous.',
$md$## When to use
| Present Simple | Present Continuous |
|---|---|
| Habits, routines: *I **walk** to school every day.* | Happening now: *I **am walking** to school now.* |
| Facts: *Water **boils** at 100 °C.* | Temporary situations: *She **is staying** with her aunt this week.* |
| Signal words: always, usually, every day, never | Signal words: now, at the moment, look!, listen! |

## Form
- Present Simple: *I/you/we/they **play***, *he/she/it **plays***
- Present Continuous: *am/is/are + verb-**ing***

## Common mistakes
- ❌ *He play football.* → ✅ *He **plays** football.* (add **-s** for he/she/it)
- ❌ *I am knowing the answer.* → ✅ *I **know** the answer.* (state verbs like *know, like, want* are not normally used in the continuous)

## Practice
Choose the correct form: *Listen! The birds (sing / are singing).*  — *Answer: are singing*
$md$, 'published', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000004', now() - interval '5 days'),
((select id from public.subjects where code = 'physics'), 9, 'en', 'Newton''s laws of motion',
 'Inertia, F = ma, and action–reaction pairs — with the mistakes students make most.',
$md$## The three laws
1. **First law (inertia):** an object stays at rest or keeps moving at constant velocity unless a **net** force acts on it.
2. **Second law:** $\vec{F}_{net} = m\vec{a}$. Force in newtons (N), mass in kg, acceleration in m/s².
3. **Third law:** if body A pushes on body B, B pushes on A with a force equal in size and opposite in direction.

## Worked example
A 2 kg trolley is pulled with 10 N; friction is 4 N.
$F_{net} = 10 - 4 = 6\text{ N}$, so $a = \frac{6}{2} = 3\text{ m/s}^2$.

## Common mistakes
| Mistake | Correct idea |
|---|---|
| "A moving object needs a force to keep moving." | It needs a net force only to **change** its velocity. |
| Using one force instead of the **net** force in $F = ma$ | Add all forces as vectors first. |
| Action and reaction cancel out | They act on **different** bodies, so they never cancel each other. |

## Exam tip
Always draw a free-body diagram before writing an equation.
$md$, 'published', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000004', now() - interval '3 days');

insert into public.subject_topics (subject_id, grade, name, sort_order)
select (select id from public.subjects where code = 'math'), 5, t.name::jsonb, t.ord
  from (values ('{"en":"Natural numbers","uz":"Natural sonlar","ru":"Натуральные числа"}', 1),
               ('{"en":"Order of operations","uz":"Amallar tartibi","ru":"Порядок действий"}', 2),
               ('{"en":"Fractions","uz":"Kasrlar","ru":"Дроби"}', 3),
               ('{"en":"Decimals","uz":"O''nli kasrlar","ru":"Десятичные дроби"}', 4)) t(name, ord);

-- ---------------------------------------------------------------------
-- Editable public website content. Placeholders are clearly marked —
-- the school must replace them with verified information.
-- ---------------------------------------------------------------------
insert into public.site_content (key, value) values
  ('hero.headline', '{"en":"Building Knowledge. Creating Futures.","uz":"Bilimni shakllantiramiz, kelajakni yaratamiz.","ru":"Создаём знания. Формируем будущее."}'),
  ('hero.intro', '{"en":"A private school for Grades 1–11 in Uchkurgan, Namangan Region.","uz":"Namangan viloyati, Uchqo''rg''on tumanidagi 1–11-sinflar uchun xususiy maktab.","ru":"Частная школа для 1–11 классов в Учкургане, Наманганская область."}'),
  ('about.history', '{"en":"","uz":"","ru":""}'),
  ('about.mission', '{"en":"","uz":"","ru":""}'),
  ('about.vision', '{"en":"","uz":"","ru":""}'),
  ('contact.address', '{"en":"Uchkurgan District, Namangan Region, Uzbekistan","uz":"O''zbekiston, Namangan viloyati, Uchqo''rg''on tumani","ru":"Узбекистан, Наманганская область, Учкурганский район"}'),
  ('contact.phone', '""'),
  ('contact.email', '""'),
  ('contact.telegram', '""');

-- ---------------------------------------------------------------------
-- Milestone 2 demo content
-- ---------------------------------------------------------------------
-- An online quiz open now (all auto-marked question types + one written answer)
insert into public.exams (id, class_id, subject_id, teacher_id, title, instructions, opens_at, closes_at, duration_minutes, status, journal_kind) values
  ('50000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000001', (select id from public.subjects where code = 'math'),
   '00000000-0000-4000-a000-000000000002', 'Fractions quiz', 'Answer every question. Your answers are saved automatically. You have 20 minutes.',
   now() - interval '1 hour', now() + interval '7 days', 20, 'published', 'quiz'),
  ('50000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001', (select id from public.subjects where code = 'english'),
   '00000000-0000-4000-a000-000000000002', 'English vocabulary quiz (units 3–4)', 'Opens on the day of the quiz.',
   (current_date + 9 + time '09:50') at time zone 'Asia/Tashkent', (current_date + 9 + time '10:35') at time zone 'Asia/Tashkent', 30, 'published', 'quiz');
insert into public.exam_questions (id, exam_id, position, type, prompt, points, options) values
  ('51000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000001', 1, 'single', 'What is $\frac{1}{2} + \frac{1}{4}$?', 1,
   '[{"id":"a","text":"2/6"},{"id":"b","text":"3/4"},{"id":"c","text":"1/8"},{"id":"d","text":"2/4"}]'),
  ('51000000-0000-4000-a000-000000000002', '50000000-0000-4000-a000-000000000001', 2, 'multiple', 'Which fractions are equal to 1/2? (choose all)', 2,
   '[{"id":"a","text":"2/4"},{"id":"b","text":"3/5"},{"id":"c","text":"5/10"},{"id":"d","text":"4/6"}]'),
  ('51000000-0000-4000-a000-000000000003', '50000000-0000-4000-a000-000000000001', 3, 'true_false', 'True or false: 3/4 is greater than 2/3.', 1, '[]'),
  ('51000000-0000-4000-a000-000000000004', '50000000-0000-4000-a000-000000000001', 4, 'numeric', 'Write 3/4 as a decimal.', 1, '[]'),
  ('51000000-0000-4000-a000-000000000005', '50000000-0000-4000-a000-000000000001', 5, 'fill_blank', 'Fill in the blanks: 2/3 = __/6 = 8/__', 2, '[]'),
  ('51000000-0000-4000-a000-000000000006', '50000000-0000-4000-a000-000000000001', 6, 'matching', 'Match each fraction with its simplest form.', 2,
   '{"left":[{"id":"l1","text":"4/8"},{"id":"l2","text":"6/9"},{"id":"l3","text":"10/20"}],"right":[{"id":"r1","text":"1/2"},{"id":"r2","text":"2/3"}]}'),
  ('51000000-0000-4000-a000-000000000007', '50000000-0000-4000-a000-000000000001', 7, 'short', 'What do we call the bottom number of a fraction?', 1, '[]'),
  ('51000000-0000-4000-a000-000000000008', '50000000-0000-4000-a000-000000000001', 8, 'long', 'Explain in your own words how to add 2/3 and 1/4.', 2, '[]');
insert into public.exam_answer_keys (question_id, answer) values
  ('51000000-0000-4000-a000-000000000001', '{"choice":"b"}'),
  ('51000000-0000-4000-a000-000000000002', '{"choices":["a","c"]}'),
  ('51000000-0000-4000-a000-000000000003', '{"value":true}'),
  ('51000000-0000-4000-a000-000000000004', '{"value":0.75,"tolerance":0.001}'),
  ('51000000-0000-4000-a000-000000000005', '{"blanks":[["4"],["12"]]}'),
  ('51000000-0000-4000-a000-000000000006', '{"pairs":{"l1":"r1","l2":"r2","l3":"r1"}}'),
  ('51000000-0000-4000-a000-000000000007', '{"accepted":["denominator","the denominator","maxraj","знаменатель"]}'),
  ('51000000-0000-4000-a000-000000000008', '{}');

insert into public.faqs (question, answer, link, sort_order) values
  ('{"en":"How do I submit homework?","uz":"Uy vazifasini qanday topshiraman?","ru":"Как сдать домашнее задание?"}',
   '{"en":"Open Homework, choose the task, write your answer or attach a photo, then press Submit.","uz":"Uy vazifalari bo‘limini oching, vazifani tanlang, javob yozing yoki rasm biriktiring va «Topshirish»ni bosing.","ru":"Откройте «Домашние задания», выберите задание, напишите ответ или прикрепите фото и нажмите «Сдать»."}', '/portal/homework', 1),
  ('{"en":"Where can I see my marks?","uz":"Baholarimni qayerda ko‘raman?","ru":"Где посмотреть оценки?"}',
   '{"en":"In the Academic journal. New marks also arrive as notifications.","uz":"Elektron kundalikda. Yangi baholar bildirishnoma sifatida ham keladi.","ru":"В электронном дневнике. О новых оценках также приходят уведомления."}', '/portal/journal', 2),
  ('{"en":"How do I book extra help from a teacher?","uz":"O‘qituvchidan qo‘shimcha yordamga qanday yoziladi?","ru":"Как записаться на дополнительную помощь?"}',
   '{"en":"Open Consultations and press Book on a free session.","uz":"Maslahat soatlari bo‘limida bo‘sh mashg‘ulotni tanlab «Band qilish»ni bosing.","ru":"Откройте «Консультации» и нажмите «Записаться»."}', '/portal/consultations', 3),
  ('{"en":"I lost something at school. What should I do?","uz":"Maktabda narsamni yo‘qotdim. Nima qilay?","ru":"Я потерял вещь в школе. Что делать?"}',
   '{"en":"Check Lost & found and report the item. Found items are collected at the school office.","uz":"Topilmalar bo‘limini tekshiring va narsangiz haqida xabar bering. Topilgan buyumlar maktab idorasida saqlanadi.","ru":"Проверьте «Бюро находок» и сообщите о вещи. Найденные вещи хранятся в канцелярии."}', '/portal/lost-found', 4);

insert into public.lost_found_items (kind, title, description, location, occurred_on, reported_by) values
  ('found', 'Blue water bottle', 'Metal bottle with stickers.', 'Sports hall', current_date - 2, '00000000-0000-4000-a000-000000000004'),
  ('lost', 'Calculator (Casio)', 'Grey scientific calculator, name written on the back.', 'Room 201', current_date - 1, '00000000-0000-4000-a000-000000000001');

insert into public.school_projects (name, description, responsible_id, participants, deadline, status, created_by) values
  ('School science fair', 'Projects from Grades 5–11, exhibition in the main hall.', '00000000-0000-4000-c000-000000000002', 'Grades 5–11', current_date + 14, 'in_progress', '00000000-0000-4000-a000-000000000004');

insert into public.library_items (title, author, grade, subject_id, kind, locale, url, description, is_published, created_by, class_id) values
  ('Fractions practice worksheet', 'R. Demo-Saidov', 5, (select id from public.subjects where code = 'math'), 'worksheet', 'en', null, 'Printable practice for the fractions unit (file to be uploaded by the teacher).', true, '00000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001'),
  ('Khan Academy — Fractions', 'Khan Academy', 5, (select id from public.subjects where code = 'math'), 'video', 'en', 'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic', 'Free video lessons.', true, '00000000-0000-4000-a000-000000000002', null);

insert into public.whiteboards (id, owner_id, class_id, subject_id, title, topic, is_shared) values
  ('52000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000001',
   (select id from public.subjects where code = 'math'), 'Common denominators', 'Fractions', true);
insert into public.whiteboard_versions (board_id, version, data, created_by) values
  ('52000000-0000-4000-a000-000000000001', 1,
   '{"pages":[{"bg":"grid","items":[{"t":"text","x":60,"y":70,"text":"3/4 + 5/6 = ?","size":40,"color":"#102A56"},{"t":"text","x":60,"y":150,"text":"LCM(4, 6) = 12","size":30,"color":"#155EEF"},{"t":"text","x":60,"y":220,"text":"9/12 + 10/12 = 19/12 = 1 7/12","size":30,"color":"#16A34A"},{"t":"rect","x":40,"y":110,"w":330,"h":60,"color":"#DC2626","width":3}]}]}',
   '00000000-0000-4000-a000-000000000002');

-- parent meeting with invitations for the parents of 5-A
with ev as (
  insert into public.calendar_events (title, description, kind, starts_at, ends_at, class_id, created_by)
  values ('5-A parent meeting', 'Results of the first term and plans for the second.', 'meeting',
          (current_date + 5 + time '17:30') at time zone 'Asia/Tashkent', (current_date + 5 + time '18:30') at time zone 'Asia/Tashkent',
          '20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002') returning id)
insert into public.event_participants (event_id, user_id)
select ev.id, l.parent_id from ev, public.parent_student_links l join public.class_students c on c.student_id = l.student_id
 where c.class_id = '20000000-0000-4000-a000-000000000001';

-- a conversation between the teacher and the parent
do $$ declare v uuid; begin
  insert into public.conversations (id, subject, created_by) values ('53000000-0000-4000-a000-000000000001', 'Aziza: fractions progress', '00000000-0000-4000-a000-000000000002') returning id into v;
  insert into public.conversation_members (conversation_id, user_id, last_read_at) values (v, '00000000-0000-4000-a000-000000000002', now()), (v, '00000000-0000-4000-a000-000000000003', null);
  insert into public.messages (conversation_id, author_id, body, created_at) values
    (v, '00000000-0000-4000-a000-000000000002', 'Hello! Aziza is doing well. She asked a good question about common denominators — practising 10 problems at home this week would help.', now() - interval '3 hours');
end $$;

-- Keep only the 4 newest seed notifications unread per user, so the demo inbox is realistic.
update public.notifications set read_at = now()
 where id not in (select id from (select id, row_number() over (partition by user_id order by created_at desc, id) rn
                                    from public.notifications) x where rn <= 4);
