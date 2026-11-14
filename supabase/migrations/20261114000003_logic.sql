-- =====================================================================
-- Business logic: account provisioning, notifications, audit,
-- consultation capacity, ranking, and transactional RPCs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auth user -> profile. The role comes from app_metadata, which only the
-- service role (the administrator's "create account" action) can set.
-- Supabase Auth may write app_metadata after the initial insert, so we
-- provision on INSERT and on UPDATE. A user without a role (e.g. a public
-- sign-up, which should be disabled anyway) gets no profile and therefore
-- no access to any data.
-- ---------------------------------------------------------------------
create or replace function private.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role public.app_role; v_locale text;
begin
  if new.raw_app_meta_data ->> 'role' is null then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  v_locale := coalesce(new.raw_app_meta_data ->> 'locale', 'uz');
  insert into public.profiles (id, role, full_name, student_code)
  values (new.id, v_role,
          coalesce(new.raw_app_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
          case when v_role = 'student' then nullif(new.raw_app_meta_data ->> 'student_code', '') end);
  insert into public.user_preferences (user_id, ui_locale, content_locale) values (new.id, v_locale, v_locale)
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_auth_user();
create trigger on_auth_user_role_set after update of raw_app_meta_data on auth.users
  for each row execute function private.handle_auth_user();

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create or replace function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- respect per-user opt-outs: notification_prefs = {"mark": false, ...}
  if exists (select 1 from public.user_preferences u where u.user_id = p_user
             and (u.notification_prefs ->> p_kind) = 'false') then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, p_title, p_body, p_link);
end $$;

create or replace function private.notify_student_and_parents(p_student uuid, p_kind text, p_title text, p_body text, p_link text, p_include_parents boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform private.notify(p_student, p_kind, p_title, p_body, p_link);
  if p_include_parents then
    for r in select parent_id from public.parent_student_links where student_id = p_student loop
      perform private.notify(r.parent_id, p_kind, p_title, p_body,
                             replace(p_link, '/portal/', '/portal/children/' || p_student::text || '/'));
    end loop;
  end if;
end $$;

-- new mark
create or replace function private.on_grade_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select a2.title, a2.is_published, s.name ->> 'uz' as subject, a2.max_score
    into a from public.assessments a2 join public.subjects s on s.id = a2.subject_id
   where a2.id = new.assessment_id;
  if a.is_published and (tg_op = 'INSERT' or new.score is distinct from old.score) then
    perform private.notify_student_and_parents(new.student_id, 'mark',
      a.subject || ': ' || trim(to_char(new.score, 'FM990.##')) || '/' || trim(to_char(a.max_score, 'FM990.##')),
      a.title, '/portal/journal?mark=' || new.id::text);
  end if;
  return new;
end $$;
create trigger grade_notify after insert or update on public.grade_records
  for each row execute function private.on_grade_change();

-- new homework
create or replace function private.on_assignment_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; v_subject text;
begin
  if not new.is_published then return new; end if;
  select name ->> 'uz' into v_subject from public.subjects where id = new.subject_id;
  for r in select student_id from public.class_students where class_id = new.class_id loop
    perform private.notify_student_and_parents(r.student_id, 'homework', v_subject || ': ' || new.title,
      null, '/portal/homework/' || new.id::text);
  end loop;
  return new;
end $$;
create trigger assignment_notify after insert on public.assignments
  for each row execute function private.on_assignment_created();

-- submission & grading
create or replace function private.on_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_assignment record; v_student text;
begin
  select a.title, a.teacher_id into v_assignment from public.assignments a where a.id = new.assignment_id;
  if tg_op = 'INSERT' or (new.submitted_at is distinct from old.submitted_at and new.status = 'submitted') then
    select full_name into v_student from public.profiles where id = new.student_id;
    perform private.notify(v_assignment.teacher_id, 'submission', v_student || ' — ' || v_assignment.title, null,
                           '/portal/teaching/homework/' || new.assignment_id::text);
  elsif new.status in ('graded', 'needs_correction') and new.status is distinct from old.status then
    perform private.notify_student_and_parents(new.student_id, 'homework', v_assignment.title,
      case when new.status = 'graded' then 'graded' else 'needs_correction' end,
      '/portal/homework/' || new.assignment_id::text);
  end if;
  return new;
end $$;
create trigger submission_notify after insert or update on public.assignment_submissions
  for each row execute function private.on_submission();

-- absences / late arrivals
create or replace function private.on_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_parents boolean; v_info record;
begin
  if new.status not in ('absent', 'late') then return new; end if;
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select notify_parents_on_absence into v_parents from public.school_settings where id = 1;
  select s.held_on, sub.name ->> 'uz' as subject into v_info
    from public.attendance_sessions s
    join public.timetable_entries e on e.id = s.timetable_entry_id
    join public.subjects sub on sub.id = e.subject_id
   where s.id = new.session_id;
  perform private.notify_student_and_parents(new.student_id, 'attendance',
    v_info.subject || ' — ' || to_char(v_info.held_on, 'DD.MM.YYYY'), new.status::text,
    '/portal/attendance', coalesce(v_parents, true));
  return new;
end $$;
create trigger attendance_notify after insert or update on public.attendance_records
  for each row execute function private.on_attendance();

-- announcements
create or replace function private.on_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select p.id from public.profiles p where p.is_active and p.id <> new.author_id and (
      new.audience = 'everyone'
      or (new.audience = 'students' and p.role = 'student')
      or (new.audience = 'teachers' and p.role = 'teacher')
      or (new.audience = 'parents'  and p.role = 'parent')
      or (new.audience = 'classes' and (
            exists (select 1 from public.class_students c where c.student_id = p.id and c.class_id = any (new.class_ids))
         or exists (select 1 from public.parent_student_links l join public.class_students c on c.student_id = l.student_id
                    where l.parent_id = p.id and c.class_id = any (new.class_ids)))))
  loop
    perform private.notify(r.id, 'announcement', new.title, left(new.body, 140), '/portal/announcements/' || new.id::text);
  end loop;
  return new;
end $$;
create trigger announcement_notify after insert on public.announcements
  for each row execute function private.on_announcement();

-- support replies & status changes
create or replace function private.on_support_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select * into t from public.support_tickets where id = new.ticket_id;
  if new.is_internal then return new; end if;
  if new.author_id <> t.requester_id then
    perform private.notify(t.requester_id, 'support', t.ticket_no || ' — ' || t.title, left(new.body, 140),
                           '/portal/help/' || t.id::text);
  elsif t.assigned_to is not null then
    perform private.notify(t.assigned_to, 'support', t.ticket_no || ' — ' || t.title, left(new.body, 140),
                           '/portal/help/' || t.id::text);
  end if;
  return new;
end $$;
create trigger support_message_notify after insert on public.support_messages
  for each row execute function private.on_support_message();

create or replace function private.on_ticket_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and (select auth.uid()) is distinct from new.requester_id then
    perform private.notify(new.requester_id, 'support', new.ticket_no || ' — ' || new.title, new.status::text,
                           '/portal/help/' || new.id::text);
  end if;
  if new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
    perform private.notify(new.assigned_to, 'support', new.ticket_no || ' — ' || new.title, 'assigned',
                           '/portal/help/' || new.id::text);
  end if;
  return new;
end $$;
create trigger ticket_status_notify after update on public.support_tickets
  for each row execute function private.on_ticket_status();

-- ---------------------------------------------------------------------
-- Audit trail for sensitive records
-- ---------------------------------------------------------------------
create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values ((select auth.uid()), tg_op, tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
                   (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'session_id'),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger audit_grades after insert or update or delete on public.grade_records for each row execute function private.audit();
create trigger audit_attendance after insert or update or delete on public.attendance_records for each row execute function private.audit();
create trigger audit_profiles after update or delete on public.profiles for each row execute function private.audit();
create trigger audit_staff_perms after insert or update or delete on public.staff_permissions for each row execute function private.audit();
create trigger audit_settings after update on public.school_settings for each row execute function private.audit();

-- ---------------------------------------------------------------------
-- Consultation booking: capacity, timing, grade and overlap rules.
-- The slot row is locked so two students cannot take the last seat.
-- ---------------------------------------------------------------------
create or replace function private.check_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s record; v_taken int; v_grade smallint;
begin
  select * into s from public.consultation_slots where id = new.slot_id for update;
  if s.is_cancelled then raise exception 'This session was cancelled' using errcode = 'P0001'; end if;
  if s.starts_at <= now() then raise exception 'This session has already started' using errcode = 'P0001'; end if;
  select count(*) into v_taken from public.consultation_bookings where slot_id = new.slot_id;
  if v_taken >= s.capacity then raise exception 'This session is full' using errcode = 'P0001'; end if;
  if cardinality(s.for_grades) > 0 then
    select c.grade into v_grade from public.class_students cs join public.classes c on c.id = cs.class_id
     join public.academic_years y on y.id = c.year_id and y.is_current
     where cs.student_id = new.student_id limit 1;
    if v_grade is null or not (v_grade = any (s.for_grades)) then
      raise exception 'This session is not available for your grade' using errcode = 'P0001';
    end if;
  end if;
  if exists (select 1 from public.consultation_bookings b join public.consultation_slots o on o.id = b.slot_id
             where b.student_id = new.student_id and not o.is_cancelled
               and tstzrange(o.starts_at, o.ends_at) && tstzrange(s.starts_at, s.ends_at)) then
    raise exception 'You already have a booking at this time' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger booking_check before insert on public.consultation_bookings
  for each row execute function private.check_booking();

-- ---------------------------------------------------------------------
-- Ranking (transparent formula, documented in docs/RANKING.md)
--   1. Each mark is normalised to a 5-point scale: score / max_score * 5.
--   2. Per subject: weighted mean using school_settings.ranking_weights by kind.
--   3. Overall: plain mean of the subject averages (each subject counts once).
--   4. Position: rank() of the overall average within the class.
-- ---------------------------------------------------------------------
create or replace function private.student_overall(p_class uuid, p_from date, p_to date)
returns table (student_id uuid, overall numeric, subjects int)
language sql stable security definer set search_path = '' as $$
  with w as (select ranking_weights from public.school_settings where id = 1),
  per_subject as (
    select g.student_id, a.subject_id,
           sum((g.score / a.max_score * 5) * coalesce((w.ranking_weights ->> a.kind::text)::numeric, 1))
             / nullif(sum(coalesce((w.ranking_weights ->> a.kind::text)::numeric, 1)), 0) as avg5
      from public.grade_records g
      join public.assessments a on a.id = g.assessment_id and a.is_published
      cross join w
     where a.class_id = p_class
       and (p_from is null or a.held_on >= p_from) and (p_to is null or a.held_on <= p_to)
     group by g.student_id, a.subject_id)
  select cs.student_id, round(avg(ps.avg5), 2), count(ps.subject_id)::int
    from public.class_students cs
    left join per_subject ps on ps.student_id = cs.student_id
   where cs.class_id = p_class
   group by cs.student_id
$$;

-- Position of one student. Students & parents get only their own row;
-- if the school hides rankings, position is withheld from them.
create or replace function public.student_standing(p_student uuid, p_from date default null, p_to date default null)
returns table (class_id uuid, rank_position int, class_size int, overall numeric, visibility public.ranking_visibility)
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid; v_vis public.ranking_visibility; v_staff boolean;
begin
  if not (select private.can_view_student(p_student)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select cs.class_id into v_class from public.class_students cs
    join public.classes c on c.id = cs.class_id join public.academic_years y on y.id = c.year_id and y.is_current
   where cs.student_id = p_student limit 1;
  select ranking_visibility into v_vis from public.school_settings where id = 1;
  v_staff := (select private.is_leadership()) or (select private.teaches_student(p_student));
  return query
    with o as (select x.student_id, x.overall, rank() over (order by x.overall desc nulls last)::int as pos,
                      count(*) over ()::int as n
                 from private.student_overall(v_class, p_from, p_to) x)
    select v_class, case when v_vis = 'hidden' and not v_staff then null else o.pos end, o.n, o.overall, v_vis
      from o where o.student_id = p_student;
end $$;

-- Full class ranking: staff who teach the class and leadership only.
create or replace function public.class_ranking(p_class uuid, p_from date default null, p_to date default null)
returns table (student_id uuid, full_name text, rank_position int, overall numeric, subjects int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ((select private.is_leadership()) or (select private.teaches_class(p_class))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select x.student_id, p.full_name, (rank() over (order by x.overall desc nulls last))::int, x.overall, x.subjects
      from private.student_overall(p_class, p_from, p_to) x join public.profiles p on p.id = x.student_id
     order by 3, 2;
end $$;

-- Subject averages for one student (security invoker: RLS decides what is visible)
create or replace function public.subject_averages(p_student uuid)
returns table (subject_id uuid, average numeric, marks int)
language sql stable security invoker set search_path = '' as $$
  select a.subject_id, round(avg(g.score / a.max_score * 5), 2), count(*)::int
    from public.grade_records g join public.assessments a on a.id = g.assessment_id
   where g.student_id = p_student
   group by a.subject_id
$$;

-- School overview for the director (aggregates only)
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
    (select round(100.0 * (select count(*) from public.assignment_submissions)
                  / nullif((select count(*) from public.assignments x join public.class_students cs on cs.class_id = x.class_id
                            where x.due_at < now()), 0), 1)),
    (select count(*)::int from public.support_tickets where status not in ('resolved', 'closed'));
end $$;

-- ---------------------------------------------------------------------
-- Transactional RPCs (security invoker: RLS still applies)
-- ---------------------------------------------------------------------
create or replace function public.save_attendance(p_entry uuid, p_date date, p_records jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_session uuid;
begin
  insert into public.attendance_sessions (timetable_entry_id, held_on, recorded_by)
  values (p_entry, p_date, (select auth.uid()))
  on conflict (timetable_entry_id, held_on) do update set recorded_by = excluded.recorded_by
  returning id into v_session;

  insert into public.attendance_records (session_id, student_id, status, note)
  select v_session, (r ->> 'student_id')::uuid, (r ->> 'status')::public.attendance_status, nullif(r ->> 'note', '')
    from jsonb_array_elements(p_records) r
  on conflict (session_id, student_id) do update set status = excluded.status, note = excluded.note;
  return v_session;
end $$;

create or replace function public.save_grades(p_assessment uuid, p_rows jsonb)
returns int language plpgsql security invoker set search_path = '' as $$
declare v_max numeric; v_count int;
begin
  select max_score into v_max from public.assessments where id = p_assessment;
  if v_max is null then raise exception 'Assessment not found' using errcode = 'P0002'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r
             where (r ->> 'score') is not null and ((r ->> 'score')::numeric < 0 or (r ->> 'score')::numeric > v_max)) then
    raise exception 'Score must be between 0 and %', v_max using errcode = '22003';
  end if;
  -- empty score = remove the mark
  delete from public.grade_records g using jsonb_array_elements(p_rows) r
   where g.assessment_id = p_assessment and g.student_id = (r ->> 'student_id')::uuid and (r ->> 'score') is null;
  insert into public.grade_records (assessment_id, student_id, score, comment, created_by)
  select p_assessment, (r ->> 'student_id')::uuid, (r ->> 'score')::numeric, nullif(r ->> 'comment', ''), (select auth.uid())
    from jsonb_array_elements(p_rows) r where (r ->> 'score') is not null
  on conflict (assessment_id, student_id) do update
     set score = excluded.score, comment = excluded.comment
   where public.grade_records.score is distinct from excluded.score
      or public.grade_records.comment is distinct from excluded.comment;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security invoker set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids))
$$;

-- Lock down: helper functions are not callable by anon; RPCs only by signed-in users.
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
revoke all on function public.student_standing(uuid, date, date), public.class_ranking(uuid, date, date),
  public.subject_averages(uuid), public.school_overview(), public.save_attendance(uuid, date, jsonb),
  public.save_grades(uuid, jsonb), public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.student_standing(uuid, date, date), public.class_ranking(uuid, date, date),
  public.subject_averages(uuid), public.school_overview(), public.save_attendance(uuid, date, jsonb),
  public.save_grades(uuid, jsonb), public.mark_notifications_read(uuid[]) to authenticated;

-- Realtime: notifications stream to the signed-in user (RLS filters rows)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
