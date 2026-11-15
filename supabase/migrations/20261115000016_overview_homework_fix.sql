-- Fix: homework completion could exceed 100% (it counted submissions for homework
-- that is not due yet, but divided only by homework that is already due).
-- Now: submitted or graded work for homework already due / students who were given it.
create or replace function public.school_overview()
returns table (students int, teachers int, parents int, classes int, attendance_rate numeric,
               average_mark numeric, homework_completion numeric, open_tickets int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_leadership()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select
    (select count(*)::int from public.profiles where role = 'student' and is_active),
    (select count(*)::int from public.profiles where role = 'teacher' and is_active),
    (select count(*)::int from public.profiles where role = 'parent' and is_active),
    (select count(*)::int from public.classes c join public.academic_years y on y.id = c.year_id and y.is_current),
    (select round(100.0 * count(*) filter (where status in ('present', 'late')) / nullif(count(*), 0), 1) from public.attendance_records),
    (select round(avg(g.score / a.max_score * 5), 2) from public.grade_records g join public.assessments a on a.id = g.assessment_id),
    (select round(100.0 * count(s.id) filter (where s.status in ('submitted', 'graded')) / nullif(count(*), 0), 1)
       from public.assignments x
       join public.class_students cs on cs.class_id = x.class_id
       left join public.assignment_submissions s on s.assignment_id = x.id and s.student_id = cs.student_id
      where x.due_at < now() and x.is_published),
    (select count(*)::int from public.support_tickets where status not in ('resolved', 'closed'));
end $$;
