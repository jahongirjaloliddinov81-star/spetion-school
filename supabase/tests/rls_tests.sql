-- =====================================================================
-- Row Level Security tests. Run against a database that has the
-- migrations + demo seed applied:   npm run test:db
-- Each block impersonates a real user (role "authenticated" + JWT sub),
-- exactly as PostgREST does, and raises on any violation.
-- =====================================================================
\set ON_ERROR_STOP on
create schema if not exists tests;
grant usage on schema tests to authenticated, anon;

create or replace function tests.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('role', case when p_uid is null then 'anon' else 'authenticated' end, true);
end $$;
create or replace function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
grant execute on all functions in schema tests to authenticated, anon;

create or replace function tests.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL: %', p_msg; end if;
  raise notice 'PASS: %', p_msg;
end $$;
grant execute on function tests.check(boolean, text) to authenticated, anon;

-- ids used below
create or replace function tests.id(p text) returns uuid language sql immutable as $$
  select case p
    when 'student'  then '00000000-0000-4000-a000-000000000001'
    when 'teacher'  then '00000000-0000-4000-a000-000000000002'
    when 'parent'   then '00000000-0000-4000-a000-000000000003'
    when 'director' then '00000000-0000-4000-a000-000000000004'
    when 'admin'    then '00000000-0000-4000-a000-000000000005'
    when 'languages_teacher' then '00000000-0000-4000-c000-000000000001'
    when 'science_teacher'   then '00000000-0000-4000-c000-000000000002'
    when 'classmate' then '00000000-0000-4000-b000-000000000001'
    when 'child2'    then '00000000-0000-4000-b000-000000000019'
    when 'stranger'  then '00000000-0000-4000-b000-000000000013'  -- 5-B, unrelated to the demo parent
    when 'class5a'   then '20000000-0000-4000-a000-000000000001'
    when 'class9a'   then '20000000-0000-4000-a000-000000000003'
  end::uuid
$$;
grant execute on function tests.id(text) to authenticated, anon;

-- ---------------------------------------------------------------------
begin;
-- STUDENT
do $$ begin
  perform tests.login(tests.id('student'));
  perform tests.check((select count(*) from grade_records where student_id = tests.id('student')) > 0, 'student sees own marks');
  perform tests.check((select count(*) from grade_records where student_id <> tests.id('student')) = 0, 'student cannot see other students'' marks');
  perform tests.check((select count(*) from attendance_records where student_id <> tests.id('student')) = 0, 'student cannot see other students'' attendance');
  perform tests.check((select count(*) from assignment_submissions where student_id <> tests.id('student')) = 0, 'student cannot see other submissions');
  perform tests.check((select count(*) from notifications where user_id <> tests.id('student')) = 0, 'student sees only own notifications');
  perform tests.check((select count(*) from profiles where role = 'student' and id <> tests.id('student')) = 0, 'student cannot list other students');
  perform tests.check((select count(*) from audit_logs) = 0, 'student cannot read audit log');
  perform tests.check((select count(*) from assignments where class_id <> tests.id('class5a')) = 0, 'student sees only own class homework');
end $$;

do $$ begin
  perform tests.login(tests.id('student'));
  begin
    insert into grade_records (assessment_id, student_id, score, created_by)
    select id, tests.id('student'), 5, tests.id('student') from assessments limit 1;
    raise exception 'FAIL: student inserted a mark';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot create marks'); end;
  begin
    update profiles set role = 'admin' where id = tests.id('student');
    raise exception 'FAIL: student changed own role';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot change own role'); end;
end $$;

do $$ declare v_rows int; begin
  perform tests.login(tests.id('student'));
  update grade_records set score = 1 where student_id = tests.id('student');
  get diagnostics v_rows = row_count;
  perform tests.check(v_rows = 0, 'student cannot edit own marks');
  -- grading fields on own submission
  begin
    update assignment_submissions set score = 5 where student_id = tests.id('student');
    get diagnostics v_rows = row_count;
    perform tests.check(v_rows = 0, 'student cannot grade own homework (no rows)');
  exception when insufficient_privilege then perform tests.check(true, 'student cannot grade own homework'); end;
end $$;

do $$ begin
  perform tests.login(tests.id('student'));
  perform tests.check((select rank_position from student_standing(tests.id('student'))) is not null
                      or (select visibility from student_standing(tests.id('student'))) = 'hidden', 'student gets own standing');
  begin
    perform * from student_standing(tests.id('classmate'));
    raise exception 'FAIL: student read classmate standing';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot read classmate standing'); end;
  begin
    perform * from class_ranking(tests.id('class5a'));
    raise exception 'FAIL: student read full ranking';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot read the full class ranking'); end;
end $$;

-- PARENT
do $$ begin
  perform tests.login(tests.id('parent'));
  perform tests.check((select count(*) from grade_records where student_id = tests.id('student')) > 0, 'parent sees child 1 marks');
  perform tests.check((select count(*) from grade_records where student_id = tests.id('child2')) > 0, 'parent sees child 2 marks');
  perform tests.check((select count(*) from grade_records where student_id not in (tests.id('student'), tests.id('child2'))) = 0, 'parent cannot see unrelated children''s marks');
  perform tests.check((select count(*) from attendance_records where student_id not in (tests.id('student'), tests.id('child2'))) = 0, 'parent cannot see unrelated attendance');
  perform tests.check((select count(*) from profiles where id = tests.id('stranger')) = 0, 'parent cannot see unrelated student profile');
  perform tests.check((select count(*) from assignment_submissions where student_id not in (tests.id('student'), tests.id('child2'))) = 0, 'parent cannot see unrelated submissions');
end $$;

-- TEACHER (math + English in 5-A/5-B; algebra, geometry, English in 9-A; supervisor of 5-A)
do $$ declare v_ok boolean; begin
  perform tests.login(tests.id('teacher'));
  perform tests.check((select count(*) from grade_records g join assessments a on a.id = g.assessment_id
                        join subjects s on s.id = a.subject_id where a.class_id = tests.id('class9a') and s.code = 'uzbek') = 0,
                      'teacher cannot see marks for a subject they do not teach (9-A Uzbek)');
  perform tests.check((select count(*) from grade_records g join assessments a on a.id = g.assessment_id
                        join subjects s on s.id = a.subject_id where a.class_id = tests.id('class5a') and s.code = 'uzbek') > 0,
                      'class supervisor sees all subjects of supervised class (5-A Uzbek)');
  begin
    insert into grade_records (assessment_id, student_id, score, created_by)
    select a.id, tests.id('classmate'), 4, tests.id('teacher') from assessments a join subjects s on s.id = a.subject_id
     where a.class_id = tests.id('class5a') and s.code = 'uzbek'
       and not exists (select 1 from grade_records g where g.assessment_id = a.id and g.student_id = tests.id('classmate')) limit 1;
    raise exception 'FAIL: teacher graded an unassigned subject';
  exception when insufficient_privilege then perform tests.check(true, 'teacher cannot grade unassigned subject even in supervised class'); end;
  perform tests.check(exists (select 1 from class_ranking(tests.id('class5a'))), 'teacher can read ranking of own class');
end $$;

do $$ declare v_assessment uuid; v_n int; begin
  perform tests.login(tests.id('teacher'));
  insert into assessments (class_id, subject_id, teacher_id, kind, title)
  values (tests.id('class5a'), (select id from subjects where code = 'math'), tests.id('teacher'), 'quiz', 'RLS test quiz')
  returning id into v_assessment;
  v_n := save_grades(v_assessment, jsonb_build_array(jsonb_build_object('student_id', tests.id('student'), 'score', 4),
                                                     jsonb_build_object('student_id', tests.id('classmate'), 'score', 5)));
  perform tests.check(v_n = 2, 'teacher bulk-saves marks for own subject');
  begin
    perform save_grades(v_assessment, jsonb_build_array(jsonb_build_object('student_id', tests.id('student'), 'score', 9)));
    raise exception 'FAIL: score above max accepted';
  exception when numeric_value_out_of_range then perform tests.check(true, 'mark above max score is rejected'); end;
  begin
    perform save_grades(v_assessment, jsonb_build_array(jsonb_build_object('student_id', tests.id('child2'), 'score', 3)));
    raise exception 'FAIL: mark for student outside class';
  exception when insufficient_privilege then perform tests.check(true, 'teacher cannot mark a student outside the class'); end;
  perform tests.logout();
  perform tests.check(exists (select 1 from notifications where user_id = tests.id('student') and title like '%4/5' and read_at is null),
                      'new mark notifies the student');
  perform tests.check(exists (select 1 from notifications where user_id = tests.id('parent') and title like '%4/5' and read_at is null),
                      'new mark notifies the parent');
end $$;

do $$ begin
  perform tests.login(tests.id('science_teacher'));   -- teaches biology in 5-A, supervises 9-A only
  perform tests.check((select count(*) from grade_records g join assessments a on a.id = g.assessment_id
                        join subjects s on s.id = a.subject_id where a.class_id = tests.id('class5a') and s.code <> 'biology'
                          and s.code not in ('geography','informatics')) = 0,
                      'non-supervisor sees only own subjects in a class');
end $$;

-- DIRECTOR & ADMIN
do $$ declare v_rows int; begin
  perform tests.login(tests.id('director'));
  perform tests.check((select count(*) from grade_records) > 1000, 'director sees all marks');
  perform tests.check((select count(*) from audit_logs) = 0, 'director cannot read technical audit log');
  begin
    update profiles set role = 'admin' where id = tests.id('director');
    raise exception 'FAIL: director escalated role';
  exception when insufficient_privilege then perform tests.check(true, 'director cannot change roles'); end;
  perform tests.check((select students from school_overview()) = 25, 'director overview counts students');
  insert into grade_records (assessment_id, student_id, score, created_by)
  select a.id, tests.id('classmate'), 5, tests.id('director') from assessments a
   where not exists (select 1 from grade_records g where g.assessment_id = a.id and g.student_id = tests.id('classmate'))
     and a.class_id = tests.id('class5a') limit 1;
  raise exception 'FAIL: director created a mark';
exception when insufficient_privilege then perform tests.check(true, 'director monitors marks but cannot enter them');
end $$;

do $$ begin
  perform tests.login(tests.id('admin'));
  perform tests.check((select count(*) from audit_logs) > 0, 'admin reads audit log');
end $$;

-- SAFEGUARDING
do $$ declare v_ticket uuid; begin
  perform tests.login(tests.id('student'));
  insert into support_tickets (requester_id, category_id, title, body, is_anonymous, is_confidential)
  values (tests.id('student'), (select id from support_categories where code = 'safeguarding'),
          'Concern', 'Test safeguarding report', true, true) returning id into v_ticket;
  begin
    insert into support_messages (ticket_id, author_id, body, is_internal) values (v_ticket, tests.id('student'), 'x', true);
    raise exception 'FAIL: student wrote internal note';
  exception when insufficient_privilege then perform tests.check(true, 'requester cannot write internal notes'); end;

  perform tests.login(tests.id('teacher'));
  perform tests.check(not exists (select 1 from support_tickets where id = v_ticket), 'class supervisor cannot see safeguarding report');
  perform tests.login(tests.id('admin'));
  perform tests.check(not exists (select 1 from support_tickets where id = v_ticket), 'administrator without safeguarding permission cannot see it');
  perform tests.login(tests.id('director'));
  perform tests.check(exists (select 1 from support_tickets where id = v_ticket), 'designated safeguarding lead sees the report');
  update support_tickets set status = 'under_review' where id = v_ticket;
  perform tests.logout();
  perform tests.check(exists (select 1 from notifications where user_id = tests.id('student') and body = 'under_review'),
                      'requester notified of status change');
end $$;

do $$ begin
  perform tests.login(tests.id('student'));
  insert into support_tickets (requester_id, category_id, title, body, is_anonymous)
  values (tests.id('student'), (select id from support_categories where code = 'marks'), 'x title', 'body', true);
  raise exception 'FAIL: anonymous ticket in non-anonymous category';
exception when insufficient_privilege then perform tests.check(true, 'anonymity only where the category allows it');
end $$;

-- CONSULTATION CAPACITY & DOUBLE BOOKING
do $$ declare v_slot uuid; i int; begin
  select id into v_slot from consultation_slots order by starts_at limit 1;
  for i in 1..4 loop
    perform tests.login(('00000000-0000-4000-b000-' || lpad(i::text, 12, '0'))::uuid);
    insert into consultation_bookings (slot_id, student_id) values (v_slot, ('00000000-0000-4000-b000-' || lpad(i::text, 12, '0'))::uuid);
  end loop;
  perform tests.login(tests.id('student'));
  begin
    insert into consultation_bookings (slot_id, student_id) values (v_slot, tests.id('student'));
    raise exception 'FAIL: overbooked';
  exception when raise_exception then perform tests.check(sqlerrm = 'This session is full', 'full consultation session rejects booking'); end;
  perform tests.login(tests.id('child2'));   -- 9th grader
  begin
    insert into consultation_bookings (slot_id, student_id) select id, tests.id('child2') from consultation_slots order by starts_at desc limit 1;
    raise exception 'FAIL: wrong grade booked';
  exception when raise_exception then perform tests.check(true, 'grade-restricted session rejects other grades'); end;
end $$;

-- ANONYMOUS VISITOR
do $$ begin
  perform tests.login(null);
  perform tests.check((select count(*) from site_content) > 0, 'public can read website content');
  begin
    perform count(*) from profiles;
    raise exception 'FAIL: anon read profiles';
  exception when insufficient_privilege then perform tests.check(true, 'public cannot read profiles'); end;
  begin
    perform count(*) from grade_records;
    raise exception 'FAIL: anon read marks';
  exception when insufficient_privilege then perform tests.check(true, 'public cannot read marks'); end;
  perform tests.check((select count(*) from announcements) = 0, 'public sees no internal announcements');
  perform tests.check((select count(*) from public_teachers()) = 3, 'public sees approved teacher directory');
end $$;

-- STORAGE
do $$ begin
  perform tests.logout();
  insert into storage.objects (bucket_id, name, owner_id) values
    ('student-uploads', tests.id('student')::text || '/30000000-0000-4000-a000-000000000001/answer.pdf', tests.id('student')::text),
    ('student-uploads', tests.id('stranger')::text || '/x/answer.pdf', tests.id('stranger')::text);
  perform tests.login(tests.id('student'));
  perform tests.check((select count(*) from storage.objects where bucket_id = 'student-uploads') = 1, 'student reads only own uploads');
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('student-uploads', tests.id('classmate')::text || '/a/b.pdf', tests.id('student')::text);
    raise exception 'FAIL: wrote into another student folder';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot upload into another student''s folder'); end;
  perform tests.login(tests.id('parent'));
  perform tests.check((select count(*) from storage.objects where bucket_id = 'student-uploads') = 1, 'parent reads only own child''s uploads');
  perform tests.login(tests.id('teacher'));
  perform tests.check((select count(*) from storage.objects where bucket_id = 'student-uploads') = 1, 'teacher reads uploads for own homework only');
end $$;

-- ACCOUNT PROVISIONING
do $$ begin
  perform tests.logout();
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
  values ('00000000-0000-4000-d000-000000000001', 'selfsignup@example.com', '{"provider":"email"}', '{"full_name":"Self Signup"}');
  perform tests.check(not exists (select 1 from profiles where id = '00000000-0000-4000-d000-000000000001'), 'user without an admin-assigned role gets no profile (no access)');
  update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"teacher","full_name":"New Teacher"}' where id = '00000000-0000-4000-d000-000000000001';
  perform tests.check(exists (select 1 from profiles where id = '00000000-0000-4000-d000-000000000001' and role = 'teacher'), 'profile is created when the administrator sets the role');
  perform tests.check(exists (select 1 from user_preferences where user_id = '00000000-0000-4000-d000-000000000001'), 'preferences row is created with the profile');
end $$;

-- EXAMINATIONS
do $$ declare v_attempt uuid; v_score numeric; v_max numeric; begin
  perform tests.login(tests.id('student'));
  perform tests.check((select count(*) from exam_answer_keys) = 0, 'students can never read exam answer keys');
  perform tests.check((select count(*) from exam_questions where exam_id = '50000000-0000-4000-a000-000000000001') = 0, 'questions hidden until the student starts');
  begin
    perform start_exam('50000000-0000-4000-a000-000000000002');
    raise exception 'FAIL: started an exam before it opens';
  exception when raise_exception then perform tests.check(sqlerrm like '%not opened%', 'cannot start an exam before it opens'); end;
  v_attempt := start_exam('50000000-0000-4000-a000-000000000001');
  perform tests.check(v_attempt = start_exam('50000000-0000-4000-a000-000000000001'), 'restarting resumes the same attempt');
  perform tests.check((select count(*) from exam_questions where exam_id = '50000000-0000-4000-a000-000000000001') = 8, 'questions visible during the attempt');
  insert into exam_answers (attempt_id, question_id, response) values
    (v_attempt, '51000000-0000-4000-a000-000000000001', '"b"'), (v_attempt, '51000000-0000-4000-a000-000000000002', '["c","a"]'),
    (v_attempt, '51000000-0000-4000-a000-000000000003', 'true'), (v_attempt, '51000000-0000-4000-a000-000000000004', '"0,75"'),
    (v_attempt, '51000000-0000-4000-a000-000000000005', '["4","12"]'), (v_attempt, '51000000-0000-4000-a000-000000000006', '{"l1":"r1","l2":"r2","l3":"r2"}'),
    (v_attempt, '51000000-0000-4000-a000-000000000007', '"  Denominator "'), (v_attempt, '51000000-0000-4000-a000-000000000008', '"Use 12 as the common denominator."');
  begin
    update exam_answers set teacher_score = 2 where attempt_id = v_attempt;
    raise exception 'FAIL: student marked own answer';
  exception when insufficient_privilege then perform tests.check(true, 'student cannot mark own answers'); end;
  perform submit_exam(v_attempt);
  select score, max_score into v_score, v_max from exam_attempts where id = v_attempt;
  -- 1+2+1+1+2 + matching 2/3*2=1.33 + 1 = 9.33 of 12 (long answer still to mark)
  perform tests.check(v_score = 9.33 and v_max = 12, format('auto-marking scores every objective type correctly (%s/%s)', v_score, v_max));
  perform tests.check((select status from exam_attempts where id = v_attempt) = 'submitted', 'written answers wait for the teacher');
  begin
    update exam_answers set response = '"x"' where attempt_id = v_attempt and question_id = '51000000-0000-4000-a000-000000000001';
    if found then raise exception 'FAIL: changed answer after submit'; end if;
    perform tests.check(true, 'answers are locked after submission');
  exception when insufficient_privilege then perform tests.check(true, 'answers are locked after submission'); end;

  perform tests.login(tests.id('child2'));   -- 9-A student
  begin
    perform start_exam('50000000-0000-4000-a000-000000000001');
    raise exception 'FAIL: other class started exam';
  exception when insufficient_privilege then perform tests.check(true, 'students of another class cannot take the exam'); end;
  perform tests.check((select count(*) from exam_attempts) = 0, 'students cannot see other students'' attempts');

  perform tests.login(tests.id('teacher'));
  update exam_answers set teacher_score = 2, feedback = 'Clear explanation' where attempt_id = v_attempt and question_id = '51000000-0000-4000-a000-000000000008';
  perform tests.check((select status from exam_attempts where id = v_attempt) = 'graded', 'teacher marking completes the attempt');
  perform tests.check(publish_exam_results('50000000-0000-4000-a000-000000000001') = 1, 'teacher publishes results');
  perform tests.logout();
  perform tests.check(exists (select 1 from grade_records g join exams e on e.assessment_id = g.assessment_id
                              where e.id = '50000000-0000-4000-a000-000000000001' and g.student_id = tests.id('student') and g.score = 11.33),
                      'published exam result appears in the electronic journal');
  perform tests.check(exists (select 1 from notifications where user_id = tests.id('parent') and kind = 'exam' and body = 'results'), 'parent notified of exam results');
end $$;

do $$ begin
  perform tests.login(tests.id('science_teacher'));   -- does not teach maths
  perform tests.check((select count(*) from exam_answer_keys) = 0, 'other teachers cannot read the answer key');
  begin
    perform publish_exam_results('50000000-0000-4000-a000-000000000001');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'only the exam''s teacher can publish results'); end;
end $$;

-- MESSAGING
do $$ declare v uuid; begin
  perform tests.login(tests.id('student'));
  begin
    perform start_conversation(tests.id('classmate'), 'hi', 'hello');
    raise exception 'FAIL: student messaged student';
  exception when insufficient_privilege then perform tests.check(true, 'students cannot message other students'); end;
  begin
    perform start_conversation(tests.id('parent'), 'hi', 'hello');
    raise exception 'FAIL: student messaged a parent';
  exception when insufficient_privilege then perform tests.check(true, 'students cannot message parents'); end;
  perform tests.check(not exists (select 1 from my_contacts() where role in ('student', 'parent')), 'student contact list has only staff');
  v := start_conversation(tests.id('teacher'), 'Question about homework', 'Can I hand it in tomorrow?');
  perform tests.check(exists (select 1 from messages where conversation_id = v), 'student can message own teacher');
  perform tests.login(tests.id('parent'));
  perform tests.check(not exists (select 1 from conversations where id = v), 'non-members cannot read a conversation');
  begin
    perform start_conversation('00000000-0000-4000-a000-000000000003', 'x', 'y');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'cannot message yourself'); end;
  perform tests.login(tests.id('director'));
  perform tests.check(exists (select 1 from messages where conversation_id = v), 'safeguarding lead can review conversations with students');
  perform public.log_conversation_review(v);
  perform tests.logout();
  perform tests.check(exists (select 1 from audit_logs where action = 'safeguarding_review' and record_id = v::text and actor_id = tests.id('director')), 'safeguarding reviews are recorded in the audit log');
  perform tests.login(tests.id('admin'));
  begin
    perform public.log_conversation_review(v);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'others cannot open a conversation for review'); end;
  perform tests.check(not exists (select 1 from messages where conversation_id = v), 'administrator cannot read private conversations');
  perform tests.login(tests.id('science_teacher'));
  begin
    insert into messages (conversation_id, author_id, body) values (v, tests.id('science_teacher'), 'intrude');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'non-members cannot post into a conversation'); end;
  perform tests.logout();
  perform tests.check(exists (select 1 from notifications where user_id = tests.id('teacher') and kind = 'message'), 'new message notifies the recipient');
end $$;

-- WHITEBOARD
do $$ begin
  perform tests.login(tests.id('student'));
  perform tests.check(exists (select 1 from whiteboard_versions where board_id = '52000000-0000-4000-a000-000000000001'), 'class can view a shared whiteboard');
  begin
    insert into whiteboard_versions (board_id, version, data, created_by) values ('52000000-0000-4000-a000-000000000001', 2, '{}', tests.id('student'));
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'students cannot edit the teacher''s whiteboard'); end;
  insert into whiteboard_notes (board_id, user_id, body) values ('52000000-0000-4000-a000-000000000001', tests.id('student'), 'my note');
  perform tests.login(tests.id('child2'));
  perform tests.check(not exists (select 1 from whiteboards where id = '52000000-0000-4000-a000-000000000001'), 'other classes cannot see the whiteboard');
  perform tests.login(tests.id('teacher'));
  perform tests.check(not exists (select 1 from whiteboard_notes), 'student whiteboard notes are private');
end $$;

-- AI, LOST & FOUND, MEETINGS
do $$ declare c uuid; begin
  perform tests.login(tests.id('student'));
  insert into ai_conversations (user_id, title) values (tests.id('student'), 'algebra') returning id into c;
  perform add_ai_message(c, 'user', 'Explain fractions');
  perform tests.login(tests.id('director'));
  perform tests.check(not exists (select 1 from ai_messages), 'AI conversations are private to the student');
  begin
    perform add_ai_message(c, 'user', 'x');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'nobody can write into another person''s AI chat'); end;
  perform tests.login(tests.id('classmate'));
  update lost_found_items set status = 'returned' where kind = 'lost';
  perform tests.check((select status from lost_found_items where kind = 'lost') = 'open', 'students cannot change other people''s lost & found reports');
  perform tests.login(tests.id('parent'));
  perform tests.check(exists (select 1 from event_participants where user_id = tests.id('parent')), 'parent receives the meeting invitation');
  update event_participants set response = 'yes' where user_id = tests.id('parent');
  perform tests.check((select response from event_participants where user_id = tests.id('parent') limit 1) = 'yes', 'parent can confirm attendance');
  perform tests.login(tests.id('classmate'));
  perform tests.check(not exists (select 1 from event_participants where user_id = tests.id('parent')), 'others cannot see a parent''s RSVP');
end $$;

rollback;
\echo 'All RLS tests passed.'
