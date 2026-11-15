-- =====================================================================
-- Class analytics (ranking, attendance, subjects, workload) and media
-- for illustrations shipped with the website.
-- Additive only: no data is changed, no policy is weakened.
--
-- One source of truth for every figure on the ranking, attendance,
-- student profile, director dashboard and Excel export pages:
--   * Academic average  = private.student_overall (docs/RANKING.md):
--       mark -> 5-point scale -> weighted mean per subject -> mean of subjects.
--   * Position          = rank() over the average (equal averages share a
--                         position: 1, 2, 2, 4 ...).
--   * Attendance rate   = (present + late) / all lesson records x 100,
--                         the same formula as school_overview().
--   * Trend             = average of marks in the last 14 days minus the
--                         average of the 14 days before (5-point scale).
-- =====================================================================

-- Project cover and progress (shown on the projects page)
alter table public.school_projects
  add column if not exists cover_path text check (cover_path is null or cover_path ~ '^demo/[a-z0-9-]+\.(svg|webp|png|jpg)$'),
  add column if not exists progress smallint not null default 0 check (progress between 0 and 100);

-- Library: short description and cover for each resource
alter table public.library_items
  add column if not exists description text not null default '' check (length(description) <= 2000),
  add column if not exists cover_path text check (cover_path is null or cover_path ~ '^demo/[a-z0-9-]+\.(svg|webp|png|jpg)$');

-- Illustrations bundled with the website (public/demo/*.svg) may be used as
-- gallery photos and news covers. They are static public files, never uploads.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.gallery_items'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%storage_path ~%' loop
    execute format('alter table public.gallery_items drop constraint %I', c);
  end loop;
end $$;
alter table public.gallery_items add constraint gallery_items_storage_path_check check (
  storage_path is null
  or storage_path ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
  or storage_path ~ '^demo/[a-z0-9-]+\.(svg|webp|png|jpg)$');

-- ---------------------------------------------------------------------
-- Per-student analytics for one class
-- ---------------------------------------------------------------------
create or replace function public.class_analytics(p_class uuid, p_from date default null, p_to date default null)
returns table (student_id uuid, full_name text, student_code text, avatar_path text,
               rank_position int, overall numeric, subjects int,
               attendance_rate numeric, present int, absent int, late int, excused int, lessons int,
               assignments_done int, assignments_total int, trend numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ((select private.is_leadership()) or (select private.teaches_class(p_class))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    with o as (select x.student_id, x.overall, x.subjects from private.student_overall(p_class, p_from, p_to) x),
    att as (
      select r.student_id,
             count(*) filter (where r.status = 'present')::int as present,
             count(*) filter (where r.status = 'absent')::int as absent,
             count(*) filter (where r.status = 'late')::int as late,
             count(*) filter (where r.status in ('excused', 'sick'))::int as excused,
             count(*)::int as lessons
        from public.attendance_records r
        join public.attendance_sessions s on s.id = r.session_id
        join public.timetable_entries e on e.id = s.timetable_entry_id
       where e.class_id = p_class
         and (p_from is null or s.held_on >= p_from) and (p_to is null or s.held_on <= p_to)
       group by r.student_id),
    hw as (
      select cs.student_id,
             count(sub.id) filter (where sub.status in ('submitted', 'graded'))::int as done,
             count(a.id)::int as total
        from public.class_students cs
        join public.assignments a on a.class_id = cs.class_id and a.is_published and a.due_at <= now()
        left join public.assignment_submissions sub on sub.assignment_id = a.id and sub.student_id = cs.student_id
       where cs.class_id = p_class
       group by cs.student_id),
    tr as (
      select g.student_id,
             avg(g.score / a.max_score * 5) filter (where a.held_on > current_date - 14) -
             avg(g.score / a.max_score * 5) filter (where a.held_on <= current_date - 14 and a.held_on > current_date - 28) as trend
        from public.grade_records g
        join public.assessments a on a.id = g.assessment_id and a.is_published
       where a.class_id = p_class
       group by g.student_id)
    select cs.student_id, p.full_name, p.student_code, p.avatar_path,
           (case when o.overall is null then null else rank() over (order by o.overall desc nulls last) end)::int,
           o.overall, coalesce(o.subjects, 0),
           round(100.0 * (coalesce(att.present, 0) + coalesce(att.late, 0)) / nullif(att.lessons, 0), 1),
           coalesce(att.present, 0), coalesce(att.absent, 0), coalesce(att.late, 0), coalesce(att.excused, 0), coalesce(att.lessons, 0),
           coalesce(hw.done, 0), coalesce(hw.total, 0), round(tr.trend, 2)
      from public.class_students cs
      join public.profiles p on p.id = cs.student_id
      left join o on o.student_id = cs.student_id
      left join att on att.student_id = cs.student_id
      left join hw on hw.student_id = cs.student_id
      left join tr on tr.student_id = cs.student_id
     where cs.class_id = p_class
     order by 5 nulls last, 2;
end $$;

-- Daily attendance totals for one class (one row per school day with records)
create or replace function public.class_attendance_daily(p_class uuid, p_from date default null, p_to date default null)
returns table (day date, present int, absent int, late int, excused int, total int, rate numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ((select private.is_leadership()) or (select private.teaches_class(p_class))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select s.held_on,
           count(*) filter (where r.status = 'present')::int,
           count(*) filter (where r.status = 'absent')::int,
           count(*) filter (where r.status = 'late')::int,
           count(*) filter (where r.status in ('excused', 'sick'))::int,
           count(*)::int,
           round(100.0 * count(*) filter (where r.status in ('present', 'late')) / nullif(count(*), 0), 1)
      from public.attendance_records r
      join public.attendance_sessions s on s.id = r.session_id
      join public.timetable_entries e on e.id = s.timetable_entry_id
     where e.class_id = p_class
       and (p_from is null or s.held_on >= p_from) and (p_to is null or s.held_on <= p_to)
     group by s.held_on
     order by s.held_on;
end $$;

-- Subject averages for one class (same 5-point normalisation as the ranking)
create or replace function public.class_subject_summary(p_class uuid)
returns table (subject_id uuid, code text, name jsonb, color text, average numeric, marks int, teacher_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ((select private.is_leadership()) or (select private.teaches_class(p_class))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select sj.id, sj.code, sj.name, sj.color,
           round(avg(g.score / a.max_score * 5), 2), count(g.*)::int,
           (select p.full_name from public.teacher_assignments ta join public.profiles p on p.id = ta.teacher_id
             where ta.class_id = p_class and ta.subject_id = sj.id limit 1)
      from public.assessments a
      join public.subjects sj on sj.id = a.subject_id
      left join public.grade_records g on g.assessment_id = a.id
     where a.class_id = p_class and a.is_published
     group by sj.id
     order by 5 desc nulls last;
end $$;

-- Monthly class average (5-point scale)
create or replace function public.class_monthly_performance(p_class uuid)
returns table (month date, average numeric, marks int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ((select private.is_leadership()) or (select private.teaches_class(p_class))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select date_trunc('month', a.held_on)::date, round(avg(g.score / a.max_score * 5), 2), count(*)::int
      from public.grade_records g join public.assessments a on a.id = g.assessment_id and a.is_published
     where a.class_id = p_class
     group by 1 order by 1;
end $$;

-- Teacher workload (leadership only)
create or replace function public.teacher_workload()
returns table (teacher_id uuid, full_name text, avatar_path text, subjects text[], classes int,
               lessons_per_week int, marks_30d int, homework_30d int, last_activity timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_leadership()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select p.id, p.full_name, p.avatar_path,
           coalesce((select array_agg(distinct sj.code order by sj.code) from public.teacher_assignments ta
                      join public.subjects sj on sj.id = ta.subject_id where ta.teacher_id = p.id), '{}'),
           (select count(distinct ta.class_id)::int from public.teacher_assignments ta where ta.teacher_id = p.id),
           (select count(*)::int from public.timetable_entries e where e.teacher_id = p.id
              and e.valid_from <= current_date and (e.valid_to is null or e.valid_to >= current_date)),
           (select count(*)::int from public.grade_records g where g.created_by = p.id and g.created_at > now() - interval '30 days'),
           (select count(*)::int from public.assignments a where a.teacher_id = p.id and a.created_at > now() - interval '30 days'),
           greatest((select max(g.created_at) from public.grade_records g where g.created_by = p.id),
                    (select max(a.created_at) from public.assignments a where a.teacher_id = p.id))
      from public.profiles p
     where p.role = 'teacher' and p.is_active
     order by p.full_name;
end $$;

revoke all on function public.class_analytics(uuid, date, date), public.class_attendance_daily(uuid, date, date),
  public.class_subject_summary(uuid), public.class_monthly_performance(uuid), public.teacher_workload() from public, anon;
grant execute on function public.class_analytics(uuid, date, date), public.class_attendance_daily(uuid, date, date),
  public.class_subject_summary(uuid), public.class_monthly_performance(uuid), public.teacher_workload() to authenticated;

create index if not exists attendance_sessions_entry_day on public.attendance_sessions (timetable_entry_id, held_on);
create index if not exists assessments_class_held on public.assessments (class_id, held_on);
