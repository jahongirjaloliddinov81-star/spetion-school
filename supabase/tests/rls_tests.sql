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

-- LIBRARY SHELF, AI DOCUMENTS, RATE LIMITS, ERROR LOG, CONSENT
do $$ declare v_item uuid; v_draft uuid; v_doc uuid; i int; v_ok boolean; begin
  -- bookmarks & reading progress
  perform tests.login(tests.id('student'));
  select id into v_item from library_items where title = 'Fractions practice worksheet';
  insert into bookmarks (user_id, library_item_id) values (tests.id('student'), v_item);
  insert into reading_progress (user_id, library_item_id, percent) values (tests.id('student'), v_item, 50);
  perform tests.check((select percent from reading_progress where library_item_id = v_item) = 50, 'student saves reading progress');
  perform tests.login(tests.id('classmate'));
  perform tests.check(not exists (select 1 from bookmarks) and not exists (select 1 from reading_progress), 'shelves are private');
  begin
    insert into bookmarks (user_id, library_item_id) values (tests.id('student'), v_item);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'cannot add to someone else''s shelf'); end;
  perform tests.login(tests.id('teacher'));
  insert into study_notes (subject_id, grade, locale, title, summary, content_md, status, author_id)
  values ((select id from subjects where code = 'math'), 5, 'en', 'Draft note', '', 'x', 'draft', tests.id('teacher')) returning id into v_draft;
  perform tests.login(tests.id('student'));
  begin
    insert into bookmarks (user_id, study_note_id) values (tests.id('student'), v_draft);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'cannot bookmark a note you are not allowed to see'); end;

  -- AI documents: review before students can use them
  perform tests.login(tests.id('teacher'));
  insert into ai_documents (title, grade, locale, uploaded_by) values ('Photosynthesis handout', 5, 'en', tests.id('teacher')) returning id into v_doc;
  insert into ai_document_chunks (document_id, idx, content) values (v_doc, 0, 'Photosynthesis turns sunlight water and carbon dioxide into glucose and oxygen.');
  update ai_documents set status = 'approved' where id = v_doc;
  perform tests.check((select status from ai_documents where id = v_doc) = 'in_review', 'teachers cannot approve their own documents');
  perform tests.login(tests.id('student'));
  perform tests.check(not exists (select 1 from ai_documents) and not exists (select 1 from ai_document_chunks), 'students cannot see documents awaiting review');
  perform tests.check(not exists (select 1 from search_learning_content('photosynthesis glucose')), 'unreviewed documents are not used by the assistant');
  perform tests.login(tests.id('director'));
  update ai_documents set status = 'approved' where id = v_doc;
  perform tests.check((select reviewed_by from ai_documents where id = v_doc) = tests.id('director'), 'reviewer is recorded on approval');
  perform tests.login(tests.id('student'));
  perform tests.check(exists (select 1 from search_learning_content('photosynthesis glucose') where kind = 'doc'), 'approved documents are searchable by the assistant');
  begin
    insert into ai_document_chunks (document_id, idx, content) values (v_doc, 1, 'injected');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'students cannot add text to approved documents'); end;

  -- rate limits
  perform tests.login(tests.id('classmate'));
  begin
    for i in 1..11 loop
      insert into support_tickets (requester_id, category_id, title, body)
      values (tests.id('classmate'), (select id from support_categories where code = 'technical'), 'Login problem ' || i, 'Cannot open the page.');
    end loop;
    raise exception 'FAIL: 11 tickets allowed';
  exception when sqlstate 'P0429' then perform tests.check(true, 'help-centre requests are rate limited (10 per hour)'); end;
  perform tests.login(null);
  begin
    perform check_rate_limit('0123456789abcdef0123', 3, 60);
    raise exception 'FAIL: visitors can call check_rate_limit';
  exception when insufficient_privilege then perform tests.check(true, 'visitors cannot call the rate-limit check directly'); end;
  perform set_config('role', 'service_role', true);
  select bool_and(check_rate_limit('0123456789abcdef0123', 3, 60)) into v_ok from generate_series(1, 3);
  v_ok := v_ok and not check_rate_limit('0123456789abcdef0123', 3, 60);
  perform set_config('role', 'postgres', true);
  perform tests.check(v_ok, 'per-visitor limit blocks the 4th request (server only)');
  perform tests.login(null);

  -- error log
  insert into error_events (source, message, path) values ('client', 'TypeError: x is undefined', '/portal');
  perform tests.login(tests.id('student'));
  perform tests.check(not exists (select 1 from error_events), 'only administrators read the error log');
  perform tests.login(tests.id('admin'));
  perform tests.check(exists (select 1 from error_events), 'administrator sees reported errors');

  -- parental consent
  perform tests.login(tests.id('parent'));
  insert into consents (parent_id, student_id, purpose, granted, policy_version) values (tests.id('parent'), tests.id('student'), 'photos', false, '2026-11');
  perform tests.check(exists (select 1 from consents where purpose = 'photos'), 'parent records consent for own child');
  begin
    insert into consents (parent_id, student_id, purpose, granted, policy_version) values (tests.id('parent'), tests.id('classmate'), 'photos', true, '2026-11');
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'parent cannot record consent for another family''s child'); end;
  perform tests.login(tests.id('student'));
  perform tests.check(not exists (select 1 from consents), 'students cannot see consent records');
  perform tests.login(tests.id('director'));
  perform tests.check(exists (select 1 from consents), 'leadership sees consent records');
  perform tests.logout();
  perform tests.check(exists (select 1 from audit_logs where table_name = 'consents'), 'consent changes are audited');
end $$;

-- ---------------------------------------------------------------------
-- SEMANTIC SEARCH, GALLERY, MESSAGE ATTACHMENTS, PERSONAL FILES
do $$
declare
  e1 text := '[' || array_to_string(array_fill(0.0::float8, array[383]) || 1.0::float8, ',') || ']';   -- unit vector A
  e2 text := '[' || array_to_string(1.0::float8 || array_fill(0.0::float8, array[383]), ',') || ']';   -- unit vector B (unrelated)
  v_doc uuid; v_hidden uuid; v_note uuid; v_conv uuid; v_msg uuid; v_photo uuid; n int;
begin
  -- a reviewer approves a document; vectors are stored for its chunk
  perform tests.login(tests.id('teacher'));
  insert into ai_documents (title, grade, locale, uploaded_by) values ('Cell structure notes', 5, 'en', tests.id('teacher')) returning id into v_doc;
  insert into ai_document_chunks (document_id, idx, content) values (v_doc, 0, 'Mitochondria produce energy for the cell.');
  perform tests.check(store_chunk_embeddings(v_doc, array[0], array[e1]) = 1, 'uploader stores vectors for own document');
  insert into ai_documents (title, grade, locale, uploaded_by) values ('Unreviewed draft', 5, 'en', tests.id('teacher')) returning id into v_hidden;
  insert into ai_document_chunks (document_id, idx, content) values (v_hidden, 0, 'Draft text about cells.');
  perform store_chunk_embeddings(v_hidden, array[0], array[e1]);
  perform tests.login(tests.id('director'));
  update ai_documents set status = 'approved' where id = v_doc;

  perform tests.login(tests.id('student'));
  begin
    perform store_chunk_embeddings(v_doc, array[0], array[e2]);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'students cannot overwrite document vectors'); end;
  -- query shares no words with the text, but has the same meaning vector
  perform tests.check(exists (select 1 from search_learning_content('powerhouse organelle', 5, 5, e1) where kind = 'doc' and id = v_doc),
    'semantic search finds an approved document without shared keywords');
  perform tests.check(not exists (select 1 from search_learning_content('powerhouse organelle', 5, 5, e1) where id = v_hidden),
    'semantic search never returns unapproved documents');
  perform tests.check(not exists (select 1 from search_learning_content('powerhouse organelle', 5, 5, e2) where id = v_doc),
    'unrelated meaning does not match');
  perform tests.check(exists (select 1 from search_learning_content('mitochondria', 5, 5, null) where id = v_doc),
    'keyword search still works without vectors');

  -- study note vectors are ignored as soon as the note changes
  perform tests.login(tests.id('teacher'));
  insert into study_notes (subject_id, grade, locale, title, summary, content_md, status, author_id)
  values ((select id from subjects where code = 'math'), 5, 'en', 'Ratios', 'Comparing quantities', 'A ratio compares two numbers.', 'in_review', tests.id('teacher'))
  returning id into v_note;
  perform store_note_embedding(v_note, e2);
  perform tests.login(tests.id('director'));
  update study_notes set status = 'published' where id = v_note;
  perform tests.login(tests.id('student'));
  perform tests.check(exists (select 1 from search_learning_content('xyzzy', 5, 5, e2) where id = v_note), 'semantic search finds a published study note');
  perform tests.login(tests.id('teacher'));
  update study_notes set content_md = 'A ratio compares two quantities of the same kind.' where id = v_note;
  perform tests.login(tests.id('student'));
  perform tests.check(not exists (select 1 from search_learning_content('xyzzy', 5, 5, e2) where id = v_note), 'outdated note vectors are not used');

  -- gallery
  perform tests.login(tests.id('director'));
  insert into gallery_items (kind, storage_path, shows_students, created_by, caption)
  values ('photo', '11111111-1111-4111-8111-111111111111.jpg', true, tests.id('director'), '{"en":"Science fair"}') returning id into v_photo;
  insert into storage.objects (bucket_id, name, owner_id) values ('gallery', '11111111-1111-4111-8111-111111111111.jpg', tests.id('director')::text);
  begin
    update gallery_items set is_published = true where id = v_photo;
    raise exception 'FAIL';
  exception when check_violation then perform tests.check(true, 'photos showing students cannot be published without parental consent'); end;
  perform tests.login(null);
  perform tests.check(not exists (select 1 from gallery_items), 'visitors cannot see unpublished gallery items');
  perform tests.check(not exists (select 1 from storage.objects where bucket_id = 'gallery'), 'visitors cannot open unpublished photos');
  perform tests.login(tests.id('director'));
  update gallery_items set consent_confirmed = true, is_published = true where id = v_photo;
  perform tests.login(null);
  perform tests.check(exists (select 1 from gallery_items where id = v_photo), 'visitors see published gallery items');
  perform tests.check(exists (select 1 from storage.objects where bucket_id = 'gallery'), 'visitors can open published photos');
  perform tests.login(tests.id('teacher'));
  begin
    insert into gallery_items (kind, video_url, created_by) values ('video', 'https://example.org/v', tests.id('teacher'));
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'teachers cannot publish to the public gallery'); end;

  -- message attachments
  perform tests.login(tests.id('parent'));
  v_conv := start_conversation(tests.id('teacher'), 'Report card', 'Please see the attached file.');
  select id into v_msg from messages where conversation_id = v_conv limit 1;
  insert into storage.objects (bucket_id, name, owner_id) values ('message-files', v_conv::text || '/' || tests.id('parent')::text || '/r.pdf', tests.id('parent')::text);
  insert into message_attachments (message_id, conversation_id, storage_path, file_name, mime_type, size_bytes)
  values (v_msg, v_conv, v_conv::text || '/' || tests.id('parent')::text || '/r.pdf', 'r.pdf', 'application/pdf', 1000);
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('message-files', v_conv::text || '/' || tests.id('teacher')::text || '/x.pdf', tests.id('parent')::text);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'members upload only into their own folder'); end;
  perform tests.login(tests.id('teacher'));
  perform tests.check(exists (select 1 from message_attachments where conversation_id = v_conv), 'conversation member sees the attachment');
  perform tests.check(exists (select 1 from storage.objects where bucket_id = 'message-files'), 'conversation member can open the file');
  perform tests.login(tests.id('science_teacher'));
  perform tests.check(not exists (select 1 from message_attachments), 'non-members cannot see attachments');
  perform tests.check(not exists (select 1 from storage.objects where bucket_id = 'message-files'), 'non-members cannot open attached files');
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('message-files', v_conv::text || '/' || tests.id('science_teacher')::text || '/y.pdf', tests.id('science_teacher')::text);
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'non-members cannot upload into a conversation'); end;

  -- personal files (images in private notes)
  perform tests.login(tests.id('student'));
  insert into storage.objects (bucket_id, name, owner_id) values ('personal-files', tests.id('student')::text || '/n.png', tests.id('student')::text);
  perform tests.login(tests.id('parent'));
  perform tests.check(not exists (select 1 from storage.objects where bucket_id = 'personal-files'), 'personal note images are private, even from parents');
  perform tests.login(tests.id('director'));
  perform tests.check(not exists (select 1 from storage.objects where bucket_id = 'personal-files'), 'personal note images are private from staff');
  perform tests.logout();
end $$;

-- ---------------------------------------------------------------------
-- LOGIN NAMES
do $$
declare v uuid := gen_random_uuid();
begin
  perform tests.logout();
  insert into auth.users (id, email, raw_app_meta_data) values (v, 'test.login@spetion.internal', '{"role":"teacher","full_name":"Test Login"}');
  perform tests.check((select login from profiles where id = v) = 'test.login', 'an account created with a login gets that login on its profile');
  perform tests.check((select login from profiles where id = tests.id('admin')) is null, 'e-mail accounts have no login');
  perform tests.login(v);
  begin
    update profiles set login = 'someone.else' where id = v;
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'users cannot change their own login'); end;
  perform tests.login(tests.id('admin'));
  begin
    update profiles set login = 'renamed' where id = v;
    raise exception 'FAIL';
  exception when insufficient_privilege then perform tests.check(true, 'logins cannot be changed through the website, even by the administrator'); end;
  perform tests.logout();
  begin
    insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'x@spetion.internal', '{"role":"student","full_name":"Bad","login":"No Spaces"}');
    raise exception 'FAIL';
  exception when check_violation then perform tests.check(true, 'invalid logins are rejected'); end;
end $$;

-- ---------------------------------------------------------------------
-- AI USAGE SUMMARY (administrator only, counts only)
do $$
declare v uuid;
begin
  perform tests.login(tests.id('student'));
  insert into ai_conversations (user_id, title) values (tests.id('student'), 'Fractions') returning id into v;
  perform add_ai_message(v, 'user', 'What is 1/2 + 1/3?');
  perform tests.check((select questions from ai_usage_summary(now() - interval '1 day')) = 0, 'non-administrators get no AI usage numbers');
  perform tests.login(tests.id('director'));
  perform tests.check((select questions from ai_usage_summary(now() - interval '1 day')) = 0, 'the director gets no AI usage numbers');
  perform tests.login(tests.id('admin'));
  perform tests.check((select questions from ai_usage_summary(now() - interval '1 day')) >= 1, 'the administrator sees how many questions were asked');
  perform tests.check(not exists (select 1 from ai_messages), 'the administrator still cannot read anyone''s AI messages');
  perform tests.logout();
end $$;

-- ---------------------------------------------------------------------
-- STUDENT LOGIN POOL AND ENCRYPTED PASSWORDS (administrator only)
do $$
declare v_class uuid; n int; denied int := 0; r record;
begin
  select c.id into v_class from classes c join academic_years y on y.id = c.year_id and y.is_current order by c.grade limit 1;
  for r in select unnest(array['student', 'teacher', 'parent', 'director']) as who loop
    perform tests.login(tests.id(r.who));
    begin perform public.find_logins(v_class::text); exception when insufficient_privilege then denied := denied + 1; end;
    begin perform public.take_free_login(v_class::text); exception when insufficient_privilege then denied := denied + 1; end;
    begin perform public.create_student_logins(v_class::text, 1); exception when insufficient_privilege then denied := denied + 1; end;
    begin perform public.login_pool(v_class); exception when insufficient_privilege then denied := denied + 1; end;
    begin perform public.admin_store_credential(tests.id(r.who), 'x', 'y'); exception when insufficient_privilege then denied := denied + 1; end;
    begin select count(*) into n from private.issued_credentials; exception when insufficient_privilege then denied := denied + 1; end;
  end loop;
  perform tests.check(denied = 24, 'only the administrator can create, hand out or read student logins and passwords');
  perform tests.login(tests.id('admin'));
  select count(*) into n from public.create_student_logins(v_class::text, 2);
  perform tests.check(n = 2, 'the administrator can create ready-made student accounts');
  perform tests.check((select bool_and(length(password) = 10) from public.find_logins(v_class::text) where password is not null),
                      'every generated password has exactly 10 characters');
  perform tests.check((select count(*) from public.take_free_login(v_class::text)) = 1, 'the administrator can hand out a free login');
  perform tests.check((select count(*) from public.find_logins(v_class::text) where password is not null) >= 2, 'the administrator can look passwords up');
  perform tests.check(exists (select 1 from audit_logs where action = 'view_credentials'), 'every password lookup is written to the audit log');
  perform tests.logout();
end $$;

rollback;
\echo 'All RLS tests passed.'
