-- =====================================================================
-- Access control: helper functions, grants and Row Level Security.
-- Helpers live in the non-exposed "private" schema, are SECURITY DEFINER
-- (so they can read membership tables without recursive RLS) and always
-- check the calling user via auth.uid().
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------
create or replace function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.my_role()) = 'admin', false)
$$;

create or replace function private.is_leadership() returns boolean   -- director or admin
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.my_role()) in ('director', 'admin'), false)
$$;

create or replace function private.has_permission(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_permissions s
                 where s.user_id = (select auth.uid()) and s.permission = p)
$$;

create or replace function private.teaches(p_class uuid, p_subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teacher_assignments t
                 where t.teacher_id = (select auth.uid()) and t.class_id = p_class and t.subject_id = p_subject)
$$;

create or replace function private.supervises(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_supervisors s
                 where s.teacher_id = (select auth.uid()) and s.class_id = p_class)
$$;

create or replace function private.teaches_class(p_class uuid) returns boolean  -- any subject, or supervisor
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teacher_assignments t where t.teacher_id = (select auth.uid()) and t.class_id = p_class)
      or (select private.supervises(p_class))
$$;

create or replace function private.in_class(p_class uuid) returns boolean   -- caller is a student of the class
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_students c where c.student_id = (select auth.uid()) and c.class_id = p_class)
$$;

create or replace function private.is_parent_of(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parent_student_links l
                 where l.parent_id = (select auth.uid()) and l.student_id = p_student)
$$;

create or replace function private.child_in_class(p_class uuid) returns boolean  -- caller is parent of a student in class
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parent_student_links l
                 join public.class_students c on c.student_id = l.student_id
                 where l.parent_id = (select auth.uid()) and c.class_id = p_class)
$$;

create or replace function private.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_students c
    where c.student_id = p_student
      and (exists (select 1 from public.teacher_assignments t where t.teacher_id = (select auth.uid()) and t.class_id = c.class_id)
           or exists (select 1 from public.class_supervisors s where s.teacher_id = (select auth.uid()) and s.class_id = c.class_id)))
$$;

create or replace function private.supervises_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_students c
                 join public.class_supervisors s on s.class_id = c.class_id
                 where c.student_id = p_student and s.teacher_id = (select auth.uid()))
$$;

-- Can the caller see this class's academic content (homework, published marks, events)?
create or replace function private.can_see_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.is_leadership()) or (select private.teaches_class(p_class))
      or (select private.in_class(p_class)) or (select private.child_in_class(p_class))
$$;

-- Can the caller see a student's personal academic record?
create or replace function private.can_view_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_student = (select auth.uid()) or (select private.is_parent_of(p_student))
      or (select private.is_leadership()) or (select private.teaches_student(p_student))
$$;

-- Can the caller see a given profile row (names, contact)?
create or replace function private.can_view_profile(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_id = (select auth.uid())
      or (select private.is_leadership())
      or exists (select 1 from public.profiles p where p.id = p_id and p.role in ('teacher', 'director'))  -- staff directory
      or (select private.is_parent_of(p_id))
      or (select private.teaches_student(p_id))
      -- teachers may see parents of their students; students may see their own parents
      or exists (select 1 from public.parent_student_links l
                 where l.parent_id = p_id
                   and (l.student_id = (select auth.uid()) or (select private.teaches_student(l.student_id))))
$$;

create or replace function private.can_manage_ticket(p_category uuid, p_confidential boolean, p_class uuid, p_assigned uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when (select c.is_safeguarding from public.support_categories c where c.id = p_category)
      then (select private.has_permission('safeguarding'))
    when p_confidential
      then p_assigned = (select auth.uid()) or (select private.has_permission('safeguarding'))
    else p_assigned = (select auth.uid())
      or (select private.is_leadership())
      or (select private.has_permission('support_triage'))
      or (p_class is not null and (select private.supervises(p_class)))
      or ((select c.code from public.support_categories c where c.id = p_category) = 'facilities'
          and (select private.has_permission('facilities')))
  end
$$;

-- Execute rights: helpers are needed by policies evaluated as "authenticated".
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, anon;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------
-- Table privileges (RLS still applies on top of these)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
grant select on public.site_content, public.public_news, public.subjects, public.calendar_events,
                public.announcements to anon;

-- ---------------------------------------------------------------------
-- Enable RLS on every table
-- ---------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------

-- school_settings
create policy settings_read on public.school_settings for select to authenticated using (true);
create policy settings_write on public.school_settings for update to authenticated
  using ((select private.is_leadership())) with check ((select private.is_leadership()));

-- profiles
create policy profiles_read on public.profiles for select to authenticated
  using ((select private.can_view_profile(id)));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_admin_insert on public.profiles for insert to authenticated
  with check ((select private.is_admin()));
create policy profiles_admin_delete on public.profiles for delete to authenticated
  using ((select private.is_admin()));

-- Non-admins may only change contact fields on their own profile.
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not (select private.is_admin()) then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active
       or new.student_code is distinct from old.student_code or new.full_name is distinct from old.full_name
       or new.is_public_teacher is distinct from old.is_public_teacher then
      raise exception 'Only the platform administrator can change these fields' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function private.guard_profile_update();

-- parent links
create policy links_read on public.parent_student_links for select to authenticated
  using (parent_id = (select auth.uid()) or student_id = (select auth.uid())
         or (select private.is_leadership()) or (select private.teaches_student(student_id)));
create policy links_admin on public.parent_student_links for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- preferences: own row only
create policy prefs_own on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- reference data readable by every signed-in user, managed by admin
do $$
declare t text;
begin
  foreach t in array array['academic_years','academic_terms','subjects','classes','class_supervisors',
                           'teacher_assignments','bell_periods','timetable_entries','support_categories',
                           'achievements','subject_topics'] loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t || '_admin', t);
  end loop;
end $$;
create policy subjects_anon_read on public.subjects for select to anon using (is_active);

-- class membership
create policy class_students_read on public.class_students for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_parent_of(student_id))
         or (select private.teaches_class(class_id)) or (select private.is_leadership()));
create policy class_students_admin on public.class_students for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- timetable changes
create policy tt_changes_read on public.timetable_changes for select to authenticated using (true);
create policy tt_changes_write on public.timetable_changes for all to authenticated
  using ((select private.is_leadership()))
  with check ((select private.is_leadership()));

-- assessments
create policy assessments_read on public.assessments for select to authenticated
  using ((select private.is_leadership()) or (select private.teaches(class_id, subject_id))
         or (select private.supervises(class_id))
         or (is_published and ((select private.in_class(class_id)) or (select private.child_in_class(class_id)))));
create policy assessments_write on public.assessments for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)))
  with check (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)));

-- grade records
create or replace function private.can_grade(p_assessment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assessments a
                 join public.teacher_assignments t
                   on t.class_id = a.class_id and t.subject_id = a.subject_id and t.teacher_id = (select auth.uid())
                 where a.id = p_assessment)
$$;
create or replace function private.can_read_grade(p_assessment uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assessments a where a.id = p_assessment and (
      (select private.is_leadership())
      or (select private.teaches(a.class_id, a.subject_id))
      or (select private.supervises(a.class_id))
      or (a.is_published and (p_student = (select auth.uid()) or (select private.is_parent_of(p_student))))))
$$;
grant execute on function private.can_grade(uuid), private.can_read_grade(uuid, uuid) to authenticated;

create policy grades_read on public.grade_records for select to authenticated
  using ((select private.can_read_grade(assessment_id, student_id)));
create policy grades_insert on public.grade_records for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.can_grade(assessment_id))
              and exists (select 1 from public.assessments a join public.class_students c on c.class_id = a.class_id
                          where a.id = assessment_id and c.student_id = grade_records.student_id));
create policy grades_update on public.grade_records for update to authenticated
  using ((select private.can_grade(assessment_id))) with check ((select private.can_grade(assessment_id)));
create policy grades_delete on public.grade_records for delete to authenticated
  using ((select private.can_grade(assessment_id)));

-- attendance
create or replace function private.can_record_entry(p_entry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.timetable_entries e
                 where e.id = p_entry and (e.teacher_id = (select auth.uid())
                       or (select private.teaches(e.class_id, e.subject_id))
                       or exists (select 1 from public.timetable_changes c where c.entry_id = e.id
                                  and c.substitute_teacher_id = (select auth.uid()))))
$$;
create or replace function private.entry_class(p_entry uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select class_id from public.timetable_entries where id = p_entry
$$;
create or replace function private.session_entry(p_session uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select timetable_entry_id from public.attendance_sessions where id = p_session
$$;
grant execute on function private.can_record_entry(uuid), private.entry_class(uuid), private.session_entry(uuid) to authenticated;

create policy att_sessions_read on public.attendance_sessions for select to authenticated
  using ((select private.can_see_class(private.entry_class(timetable_entry_id))));
create policy att_sessions_write on public.attendance_sessions for all to authenticated
  using ((select private.can_record_entry(timetable_entry_id)))
  with check (recorded_by = (select auth.uid()) and (select private.can_record_entry(timetable_entry_id)));

create policy att_records_read on public.attendance_records for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_parent_of(student_id))
         or (select private.is_leadership())
         or (select private.teaches_class(private.entry_class(private.session_entry(session_id)))));
create policy att_records_write on public.attendance_records for all to authenticated
  using ((select private.can_record_entry(private.session_entry(session_id))))
  with check ((select private.can_record_entry(private.session_entry(session_id)))
              and exists (select 1 from public.class_students c
                          where c.student_id = attendance_records.student_id
                            and c.class_id = private.entry_class(private.session_entry(session_id))));

-- homework
create policy assignments_read on public.assignments for select to authenticated
  using ((select private.is_leadership()) or (select private.teaches_class(class_id))
         or (is_published and ((select private.in_class(class_id)) or (select private.child_in_class(class_id)))));
create policy assignments_write on public.assignments for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)))
  with check (teacher_id = (select auth.uid()) and (select private.teaches(class_id, subject_id)));

create policy attachments_read on public.assignment_attachments for select to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id));  -- inherits assignments RLS
create policy attachments_write on public.assignment_attachments for all to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and a.teacher_id = (select auth.uid())))
  with check (exists (select 1 from public.assignments a where a.id = assignment_id and a.teacher_id = (select auth.uid())));

create or replace function private.grades_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assignments a where a.id = p_assignment
                 and (select private.teaches(a.class_id, a.subject_id)))
$$;
grant execute on function private.grades_assignment(uuid) to authenticated;

create policy submissions_read on public.assignment_submissions for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_parent_of(student_id))
         or (select private.is_leadership()) or (select private.grades_assignment(assignment_id))
         or (select private.supervises_student(student_id)));
create policy submissions_insert on public.assignment_submissions for insert to authenticated
  with check (student_id = (select auth.uid()) and status = 'submitted' and score is null and graded_by is null
              and exists (select 1 from public.assignments a where a.id = assignment_id and a.is_published
                          and (select private.in_class(a.class_id))));
create policy submissions_update on public.assignment_submissions for update to authenticated
  using (student_id = (select auth.uid()) or (select private.grades_assignment(assignment_id)))
  with check (student_id = (select auth.uid()) or (select private.grades_assignment(assignment_id)));

create or replace function private.guard_submission_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_resubmit boolean;
begin
  if (select auth.uid()) is null then return new; end if;            -- service role / migrations
  if (select private.grades_assignment(new.assignment_id)) then
    -- teacher: may grade, cannot rewrite the student's answer
    if new.body is distinct from old.body or new.file_paths is distinct from old.file_paths then
      raise exception 'Teachers cannot edit a student answer' using errcode = '42501';
    end if;
    new.graded_by := (select auth.uid());
    if new.status = 'graded' then new.graded_at := now(); end if;
    return new;
  end if;
  -- student: may only resubmit
  select allow_resubmit into v_resubmit from public.assignments where id = new.assignment_id;
  if old.status = 'graded' and not v_resubmit then
    raise exception 'Resubmission is not allowed for this homework' using errcode = '42501';
  end if;
  if new.score is distinct from old.score or new.feedback is distinct from old.feedback
     or new.graded_by is distinct from old.graded_by or new.graded_at is distinct from old.graded_at then
    raise exception 'Students cannot change grading fields' using errcode = '42501';
  end if;
  new.status := 'submitted';
  new.submitted_at := now();
  return new;
end $$;
create trigger submissions_guard before update on public.assignment_submissions
  for each row execute function private.guard_submission_update();

-- announcements
create policy announcements_anon on public.announcements for select to anon using (is_public);
create policy announcements_read on public.announcements for select to authenticated
  using (
    author_id = (select auth.uid()) or (select private.is_leadership())
    or audience = 'everyone'
    or (audience = 'students' and (select private.my_role()) = 'student')
    or (audience = 'teachers' and (select private.my_role()) = 'teacher')
    or (audience = 'parents'  and (select private.my_role()) = 'parent')
    or (audience = 'classes' and exists (select 1 from unnest(class_ids) cid
                                          where (select private.in_class(cid)) or (select private.child_in_class(cid))
                                             or (select private.teaches_class(cid)))));
create policy announcements_write on public.announcements for insert to authenticated
  with check (author_id = (select auth.uid()) and (
    (select private.is_leadership())
    or ((select private.my_role()) = 'teacher' and audience = 'classes' and not is_emergency and not is_public
        and not exists (select 1 from unnest(class_ids) cid where not (select private.supervises(cid))))));
create policy announcements_modify on public.announcements for update to authenticated
  using (author_id = (select auth.uid()) or (select private.is_leadership()))
  with check (author_id = (select auth.uid()) or (select private.is_leadership()));
create policy announcements_delete on public.announcements for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_leadership()));

-- notifications (rows are created by triggers only)
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- calendar
create policy calendar_anon on public.calendar_events for select to anon using (is_public);
create policy calendar_read on public.calendar_events for select to authenticated
  using (class_id is null or (select private.can_see_class(class_id)));
create policy calendar_insert on public.calendar_events for insert to authenticated
  with check (created_by = (select auth.uid()) and (
    (select private.is_leadership()) or (class_id is not null and (select private.teaches_class(class_id)))));
create policy calendar_modify on public.calendar_events for update to authenticated
  using (created_by = (select auth.uid()) or (select private.is_leadership()))
  with check (created_by = (select auth.uid()) or (select private.is_leadership()));
create policy calendar_delete on public.calendar_events for delete to authenticated
  using (created_by = (select auth.uid()) or (select private.is_leadership()));

-- support tickets
create policy tickets_read on public.support_tickets for select to authenticated
  using (requester_id = (select auth.uid())
         or (select private.can_manage_ticket(category_id, is_confidential, class_id, assigned_to)));
create policy tickets_insert on public.support_tickets for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'submitted' and assigned_to is null
              and (not is_anonymous or exists (select 1 from public.support_categories c
                                               where c.id = category_id and c.allows_anonymous)));
create policy tickets_update on public.support_tickets for update to authenticated
  using (requester_id = (select auth.uid())
         or (select private.can_manage_ticket(category_id, is_confidential, class_id, assigned_to)))
  with check (requester_id = (select auth.uid())
         or (select private.can_manage_ticket(category_id, is_confidential, class_id, assigned_to)));

create or replace function private.guard_ticket_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if old.requester_id = (select auth.uid())
     and not (select private.can_manage_ticket(old.category_id, old.is_confidential, old.class_id, old.assigned_to)) then
    -- requester may only close their own ticket
    if new.status not in (old.status, 'closed') or new.assigned_to is distinct from old.assigned_to
       or new.category_id <> old.category_id or new.is_confidential <> old.is_confidential
       or new.is_anonymous <> old.is_anonymous or new.title <> old.title or new.body <> old.body then
      raise exception 'Requesters may only close their own request' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger tickets_guard before update on public.support_tickets for each row execute function private.guard_ticket_update();

create or replace function private.can_see_ticket(p_ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_tickets t where t.id = p_ticket and (
    t.requester_id = (select auth.uid())
    or (select private.can_manage_ticket(t.category_id, t.is_confidential, t.class_id, t.assigned_to))))
$$;
create or replace function private.manages_ticket(p_ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_tickets t where t.id = p_ticket
    and (select private.can_manage_ticket(t.category_id, t.is_confidential, t.class_id, t.assigned_to)))
$$;
grant execute on function private.can_see_ticket(uuid), private.manages_ticket(uuid) to authenticated;

create policy support_messages_read on public.support_messages for select to authenticated
  using ((select private.can_see_ticket(ticket_id)) and (not is_internal or (select private.manages_ticket(ticket_id))));
create policy support_messages_insert on public.support_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_see_ticket(ticket_id))
              and (not is_internal or (select private.manages_ticket(ticket_id))));

-- staff permissions
create policy staff_perm_read on public.staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_leadership()));
create policy staff_perm_admin on public.staff_permissions for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- consultations
create policy slots_read on public.consultation_slots for select to authenticated using (true);
create policy slots_write on public.consultation_slots for all to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()) and (select private.my_role()) = 'teacher');

create or replace function private.owns_slot(p_slot uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.consultation_slots s where s.id = p_slot and s.teacher_id = (select auth.uid()))
$$;
grant execute on function private.owns_slot(uuid) to authenticated;

create policy bookings_read on public.consultation_bookings for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_parent_of(student_id))
         or (select private.owns_slot(slot_id)) or (select private.is_leadership()));
create policy bookings_insert on public.consultation_bookings for insert to authenticated
  with check (student_id = (select auth.uid()) and (select private.my_role()) = 'student');
create policy bookings_delete on public.consultation_bookings for delete to authenticated
  using ((student_id = (select auth.uid())
          and exists (select 1 from public.consultation_slots s where s.id = slot_id and s.starts_at > now() + interval '2 hours'))
         or (select private.owns_slot(slot_id)));

-- achievements
create policy student_achievements_read on public.student_achievements for select to authenticated
  using ((select private.can_view_student(student_id)));
create policy student_achievements_award on public.student_achievements for insert to authenticated
  with check (awarded_by = (select auth.uid()) and (
    (select private.is_leadership()) or (select private.has_permission('award_achievements'))
    or (select private.supervises_student(student_id))));
create policy student_achievements_revoke on public.student_achievements for delete to authenticated
  using (awarded_by = (select auth.uid()) or (select private.is_leadership()));

-- private student spaces
create policy goals_own on public.study_goals for all to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
create policy notes_own on public.student_notes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy mastery_own on public.topic_mastery for all to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));

-- study notes (Shpargalkalar)
create policy study_notes_read on public.study_notes for select to authenticated
  using (status = 'published' or author_id = (select auth.uid())
         or (select private.has_permission('content_review')) or (select private.is_leadership()));
create policy study_notes_insert on public.study_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.my_role()) in ('teacher', 'director', 'admin')
              and status in ('draft', 'in_review'));
create policy study_notes_update on public.study_notes for update to authenticated
  using (author_id = (select auth.uid()) or (select private.has_permission('content_review')) or (select private.is_admin()))
  with check (author_id = (select auth.uid()) or (select private.has_permission('content_review')) or (select private.is_admin()));

create or replace function private.guard_study_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.status = 'published' and old.status is distinct from 'published' then
    if not ((select private.has_permission('content_review')) or (select private.is_admin())) then
      raise exception 'Only a content reviewer can publish study notes' using errcode = '42501';
    end if;
    new.reviewed_by := (select auth.uid());
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger study_notes_guard before update on public.study_notes for each row execute function private.guard_study_note();

-- library
create policy library_read on public.library_items for select to authenticated
  using (is_published or created_by = (select auth.uid()) or (select private.is_leadership()));
create policy library_write on public.library_items for all to authenticated
  using (created_by = (select auth.uid()) or (select private.is_admin()))
  with check ((select private.my_role()) in ('teacher', 'director', 'admin'));

-- public website content
create policy site_content_read on public.site_content for select to anon, authenticated using (true);
create policy site_content_write on public.site_content for all to authenticated
  using ((select private.is_leadership())) with check ((select private.is_leadership()));
create policy news_public on public.public_news for select to anon, authenticated
  using (is_published or (select private.is_leadership()));
create policy news_write on public.public_news for all to authenticated
  using ((select private.is_leadership())) with check ((select private.is_leadership()));

-- audit logs: administrators only, read-only
create policy audit_admin_read on public.audit_logs for select to authenticated using ((select private.is_admin()));

-- Public teacher directory (only safe columns, only approved profiles)
create or replace function public.public_teachers()
returns table (id uuid, full_name text, bio text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.bio, p.avatar_path from public.profiles p
  where p.role = 'teacher' and p.is_public_teacher and p.is_active order by p.full_name
$$;
grant execute on function public.public_teachers() to anon, authenticated;
