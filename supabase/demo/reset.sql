-- =====================================================================
-- SPETION — remove the director demo dataset (demo project only).
-- Same guard as seed.sql: refuses to run if any non-demo account exists.
-- Usage: psql "$DEMO_DB_URL" -v ON_ERROR_STOP=1 -f supabase/demo/reset.sql
-- To restore the demo afterwards, run seed.sql again.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Guard + settings
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from auth.users where coalesce(raw_app_meta_data ->> 'demo', 'false') <> 'true') then
    raise exception 'DEMO RESET REFUSED: this database contains real (non-demo) accounts. Run it only on the spetion-demo project.';
  end if;
end $$;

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
