-- =====================================================================
-- Storage buckets and policies.
-- Path conventions (first folder decides who may read):
--   profile-images/{user_id}/...
--   student-uploads/{student_id}/{assignment_id}/...
--   teacher-resources/{class_id}/...       (homework attachments, worksheets)
--   whiteboard-files/{class_id}/...
--   examination-files/{class_id}/...
--   certificates/{student_id}/...
--   school-documents/{student_id}/...  or  school-documents/school/...
--   library-books/...                       (all signed-in users)
--   public-assets/...                       (public website images)
-- Private buckets are served through short-lived signed URLs only.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-assets',     'public-assets',     true,  10485760, array['image/jpeg','image/png','image/webp','image/svg+xml']),
  ('profile-images',    'profile-images',    false,  3145728, array['image/jpeg','image/png','image/webp']),
  ('student-uploads',   'student-uploads',   false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain']),
  ('teacher-resources', 'teacher-resources', false, 52428800, null),
  ('whiteboard-files',  'whiteboard-files',  false, 20971520, array['application/json','image/png','application/pdf']),
  ('examination-files', 'examination-files', false, 52428800, array['application/pdf','image/jpeg','image/png']),
  ('certificates',      'certificates',      false, 10485760, array['application/pdf','image/png']),
  ('school-documents',  'school-documents',  false, 20971520, array['application/pdf','image/jpeg','image/png']),
  ('library-books',     'library-books',     false, 104857600, array['application/pdf','application/epub+zip'])
on conflict (id) do nothing;

create or replace function private.try_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;
grant execute on function private.try_uuid(text) to authenticated;

-- public website assets
create policy "public assets readable" on storage.objects for select to anon, authenticated
  using (bucket_id = 'public-assets');
create policy "leadership manages public assets" on storage.objects for all to authenticated
  using (bucket_id = 'public-assets' and (select private.is_leadership()))
  with check (bucket_id = 'public-assets' and (select private.is_leadership()));

-- profile images
create policy "profile images readable" on storage.objects for select to authenticated
  using (bucket_id = 'profile-images');
create policy "own profile image" on storage.objects for all to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- student uploads (homework answers)
create policy "student uploads read" on storage.objects for select to authenticated
  using (bucket_id = 'student-uploads' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_parent_of(private.try_uuid((storage.foldername(name))[1])))
    or (select private.is_leadership())
    or (select private.grades_assignment(private.try_uuid((storage.foldername(name))[2])))));
create policy "student uploads write own" on storage.objects for insert to authenticated
  with check (bucket_id = 'student-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "student uploads delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'student-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- class-scoped buckets
create policy "class files read" on storage.objects for select to authenticated
  using (bucket_id in ('teacher-resources', 'whiteboard-files', 'examination-files')
         and (select private.can_see_class(private.try_uuid((storage.foldername(name))[1]))));
create policy "class files write" on storage.objects for insert to authenticated
  with check (bucket_id in ('teacher-resources', 'whiteboard-files', 'examination-files')
              and (select private.teaches_class(private.try_uuid((storage.foldername(name))[1]))));
create policy "class files delete" on storage.objects for delete to authenticated
  using (bucket_id in ('teacher-resources', 'whiteboard-files', 'examination-files')
         and owner_id = (select auth.uid())::text);

-- certificates & personal documents
create policy "student documents read" on storage.objects for select to authenticated
  using (bucket_id in ('certificates', 'school-documents') and (
    (select private.is_leadership())
    or (select private.can_view_student(private.try_uuid((storage.foldername(name))[1])))));
create policy "leadership writes documents" on storage.objects for all to authenticated
  using (bucket_id in ('certificates', 'school-documents') and (select private.is_leadership()))
  with check (bucket_id in ('certificates', 'school-documents') and (select private.is_leadership()));

-- library
create policy "library read" on storage.objects for select to authenticated using (bucket_id = 'library-books');
create policy "library write" on storage.objects for insert to authenticated
  with check (bucket_id = 'library-books' and (select private.my_role()) in ('teacher', 'director', 'admin'));
