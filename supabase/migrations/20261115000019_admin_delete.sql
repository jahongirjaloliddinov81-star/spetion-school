-- =====================================================================
-- Administrator: delete an account, or delete a whole class.
--
--   select public.admin_delete_user('<user id>');
--   select * from public.admin_delete_class('8-B', true);   -- true = also delete its student accounts
--
-- Students and parents: their marks, attendance, homework, notes and logins are
-- removed with the account; their messages are removed first.
-- Teachers and staff who have school records (marks they entered, timetable
-- lessons, homework they set) are NOT deleted — that would erase the school's
-- history. The function stops with 'in_use'; disable the account instead.
-- Every deletion is written to the audit log.
-- =====================================================================

create or replace function public.admin_delete_user(p_user uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_role public.app_role; v_name text; v_login text;
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'self' using errcode = 'P0001'; end if;
  select role, full_name, login into v_role, v_name, v_login from public.profiles where id = p_user;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_role = 'admin' and (select count(*) from public.profiles where role = 'admin' and is_active and id <> p_user) = 0 then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;

  begin
    if v_role in ('student', 'parent') then
      delete from public.conversations where created_by = p_user;
      delete from public.messages where author_id = p_user;
      delete from public.support_messages where author_id = p_user;
      delete from public.whiteboard_versions where created_by = p_user;
    end if;
    delete from auth.users where id = p_user;
  exception when foreign_key_violation or restrict_violation then
    raise exception 'in_use' using errcode = 'P0001';
  end;

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data)
  values ((select auth.uid()), 'delete_user', 'profiles', p_user::text,
          jsonb_build_object('full_name', v_name, 'role', v_role, 'login', v_login));
  return v_name;
end $$;

create or replace function public.admin_delete_class(p_class text, p_with_students boolean)
returns table (class_name text, deleted_students int, kept_students int)
language plpgsql volatile security definer set search_path = '' as $$
declare v_class uuid; v_name text; v_deleted int := 0; v_kept int := 0; r record;
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_class := private.find_class(p_class);
  select c.grade || '-' || c.letter into v_name from public.classes c where c.id = v_class;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_with_students then
    for r in select cs.student_id from public.class_students cs join public.profiles p on p.id = cs.student_id and p.role = 'student'
              where cs.class_id = v_class loop
      begin
        perform public.admin_delete_user(r.student_id);
        v_deleted := v_deleted + 1;
      exception when others then v_kept := v_kept + 1;
      end;
    end loop;
  end if;

  update public.support_tickets set class_id = null where class_id = v_class;
  delete from public.classes where id = v_class;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data)
  values ((select auth.uid()), 'delete_class', 'classes', v_class::text,
          jsonb_build_object('class', v_name, 'deleted_students', v_deleted, 'with_students', p_with_students));
  class_name := v_name; deleted_students := v_deleted; kept_students := v_kept;
  return next;
end $$;

revoke all on function public.admin_delete_user(uuid), public.admin_delete_class(text, boolean) from public, anon;
grant execute on function public.admin_delete_user(uuid), public.admin_delete_class(text, boolean) to authenticated;
