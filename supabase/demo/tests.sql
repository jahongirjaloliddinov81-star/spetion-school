-- =====================================================================
-- Director demo: data and isolation tests (run after supabase/demo/seed.sql).
-- Every check raises an exception on failure; the script ends with
-- "All demo tests passed." Run by scripts/test-demo.sh.
-- =====================================================================
\set ON_ERROR_STOP on

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'PASS: %', what;
end $$;
create or replace function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, false)
$$;

-- ---------------------------------------------------------------------
-- Dataset shape
-- ---------------------------------------------------------------------
select pg_temp.check((select count(*) from public.class_students cs join public.classes c on c.id = cs.class_id
                       where c.grade = 7 and c.letter = 'A') = 20, 'exactly 20 students belong to class 7-A');
select pg_temp.check((select count(*) from public.profiles where role = 'student') = 20, 'there are exactly 20 student profiles');
select pg_temp.check((select count(*) from public.profiles where role = 'teacher') = 5, 'there are exactly 5 teachers');
select pg_temp.check((select count(*) from public.subjects) = 10, 'there are exactly 10 subjects');
select pg_temp.check(not exists (
  select 1 from public.subjects sj cross join public.class_students cs
   where not exists (select 1 from public.grade_records g join public.assessments a on a.id = g.assessment_id
                      where a.subject_id = sj.id and g.student_id = cs.student_id)),
  'every student has marks in all 10 subjects');
select pg_temp.check((select count(distinct held_on) from public.attendance_sessions) = 30, 'attendance covers exactly 30 school days');
select pg_temp.check((select count(*) from public.attendance_records) =
                     (select count(*) from public.attendance_sessions) * 20, 'every lesson has an attendance record for all 20 students');
select pg_temp.check((select count(*) from public.timetable_entries) = 36, 'the timetable has 36 lessons (Monday–Saturday, 6 periods)');
select pg_temp.check(not exists (select 1 from public.timetable_entries group by teacher_id, weekday, period having count(*) > 1),
  'no teacher is booked twice in the same period');
select pg_temp.check(not exists (select 1 from public.timetable_entries group by room, weekday, period having count(*) > 1),
  'no classroom is booked twice in the same period');
select pg_temp.check((select count(*) from public.exams) >= 3 and (select count(*) from public.assignments) >= 8
                     and (select count(*) from public.library_items) >= 12 and (select count(*) from public.gallery_items) >= 12
                     and (select count(*) from public.announcements) >= 6 and (select count(*) from public.faqs) >= 10
                     and (select count(*) from public.lost_found_items) = 5 and (select count(*) from public.school_projects) >= 5
                     and (select count(*) from public.whiteboards) >= 3
                     and (select count(*) from public.calendar_events where kind = 'meeting') >= 3, 'every module has its demo content');
select pg_temp.check(not exists (select 1 from auth.users where coalesce(raw_app_meta_data ->> 'demo', '') <> 'true'),
  'every account is a flagged demo account');
select pg_temp.check((select is_demo from public.school_settings where id = 1), 'the school is marked as a demo school');
select pg_temp.check(not exists (select 1 from public.gallery_items where shows_students), 'no gallery item shows students');

-- ---------------------------------------------------------------------
-- Calculations match the underlying records
-- ---------------------------------------------------------------------
select pg_temp.as_user('d0000000-0000-4000-a000-000000000001');   -- director
set role authenticated;
create temp table ca as select * from public.class_analytics('d2000000-0000-4000-a000-000000000001');
create temp table daily as select * from public.class_attendance_daily('d2000000-0000-4000-a000-000000000001');
reset role;

-- independent recomputation of the documented formula
create temp table manual as
with w as (select ranking_weights rw from public.school_settings where id = 1),
per_subject as (   -- weighted by assessment type (school_settings.ranking_weights)
  select g.student_id, a.subject_id,
         sum(g.score / a.max_score * 5 * (w.rw ->> a.kind::text)::numeric) / sum((w.rw ->> a.kind::text)::numeric) as avg5
    from public.grade_records g join public.assessments a on a.id = g.assessment_id and a.is_published cross join w
   group by 1, 2)
select student_id, round(avg(avg5), 2) as overall, rank() over (order by round(avg(avg5), 2) desc) as pos
  from per_subject group by student_id;

select pg_temp.check((select count(*) from ca) = 20, 'the ranking lists all 20 students');
select pg_temp.check(not exists (select 1 from ca join manual m using (student_id)
                                  where ca.overall <> m.overall or ca.rank_position <> m.pos),
  'ranking averages and positions match an independent recalculation');
select pg_temp.check(exists (select 1 from ca group by rank_position having count(*) > 1)
                     and not exists (select 1 from ca a join ca b on a.overall = b.overall and a.rank_position <> b.rank_position),
  'equal averages share the same position');
select pg_temp.check(not exists (
  select 1 from ca c
   where c.present <> (select count(*) from public.attendance_records r where r.student_id = c.student_id and r.status = 'present')
      or c.absent  <> (select count(*) from public.attendance_records r where r.student_id = c.student_id and r.status = 'absent')
      or c.late    <> (select count(*) from public.attendance_records r where r.student_id = c.student_id and r.status = 'late')
      or c.lessons <> (select count(*) from public.attendance_records r where r.student_id = c.student_id)
      or c.attendance_rate <> round(100.0 * (c.present + c.late) / c.lessons, 1)),
  'student attendance figures match the attendance records');
select pg_temp.check((select sum(total) from daily) = (select count(*) from public.attendance_records)
                     and (select sum(absent) from daily) = (select count(*) from public.attendance_records where status = 'absent'),
  'daily attendance totals match the attendance records');
select pg_temp.check(not exists (
  select 1 from ca c where c.assignments_done <> (select count(*) from public.assignment_submissions s join public.assignments a on a.id = s.assignment_id
                                                   where s.student_id = c.student_id and a.due_at <= now() and s.status in ('submitted', 'graded'))),
  'completed assignments match the submissions');
select pg_temp.check(not exists (select 1 from public.exam_attempts at
                                  where at.score <> (select sum(auto_score) from public.exam_answers a where a.attempt_id = at.id)),
  'examination scores equal the sum of the answer scores');

-- ---------------------------------------------------------------------
-- Access control on demo records (RLS and function checks)
-- ---------------------------------------------------------------------
-- a student may not see the class analytics
select pg_temp.as_user('d0000000-0000-4000-b000-000000000001');
set role authenticated;
do $$ begin
  perform public.class_analytics('d2000000-0000-4000-a000-000000000001');
  raise exception 'FAIL: a student could open the class analytics';
exception when insufficient_privilege then raise notice 'PASS: a student cannot open the class analytics';
end $$;
select pg_temp.check((select count(distinct student_id) from public.grade_records) = 1, 'a student sees only their own marks');
select pg_temp.check((select count(distinct student_id) from public.attendance_records) = 1, 'a student sees only their own attendance');
select pg_temp.check((select count(*) from public.exam_answer_keys) = 0, 'a student cannot read examination answer keys');
select pg_temp.check((select count(*) from public.messages) = 0, 'a student cannot read teacher–parent messages');
reset role;

-- a parent sees only their own child
select pg_temp.as_user('d0000000-0000-4000-e000-000000000001');
set role authenticated;
do $$ begin
  perform public.teacher_workload();
  raise exception 'FAIL: a parent could open the teacher workload';
exception when insufficient_privilege then raise notice 'PASS: a parent cannot open the teacher workload';
end $$;
select pg_temp.check((select array_agg(distinct student_id) from public.grade_records) = array['d0000000-0000-4000-b000-000000000001'::uuid],
  'a parent sees only their own child''s marks');
reset role;

-- the director cannot read private conversations (no administrator backdoor)
select pg_temp.as_user('d0000000-0000-4000-a000-000000000001');
set role authenticated;
select pg_temp.check((select count(*) from public.messages) = 0, 'the director cannot read private teacher–parent messages');
reset role;
select pg_temp.as_user('d0000000-0000-4000-a000-000000000002');
set role authenticated;
select pg_temp.check((select count(*) from public.messages) = 0, 'the administrator cannot read private teacher–parent messages');
reset role;

-- a teacher who does not teach the class cannot open its analytics: there is none in the demo,
-- so check with a teacher-less session (anonymous visitor)
set role anon;
do $$ begin
  perform public.class_analytics('d2000000-0000-4000-a000-000000000001');
  raise exception 'FAIL: an anonymous visitor could open the class analytics';
exception when insufficient_privilege then raise notice 'PASS: an anonymous visitor cannot open the class analytics';
end $$;
do $$ declare n int; begin
  begin select count(*) into n from public.grade_records; exception when insufficient_privilege then n := 0; end;
  if n <> 0 then raise exception 'FAIL: an anonymous visitor can see marks'; end if;
  raise notice 'PASS: an anonymous visitor sees no marks';
end $$;
reset role;

\echo 'All demo tests passed.'
