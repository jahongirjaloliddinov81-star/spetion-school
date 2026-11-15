-- =====================================================================
-- Sign-in with a login name (students, teachers, parents, director)
-- The administrator keeps signing in with a real e-mail address. Everyone
-- else gets a login + password from the administrator. Supabase Auth needs an
-- e-mail, so a login "aziza.karimova" is stored as the internal, never-mailed
-- address aziza.karimova@spetion.internal; the login is kept on the profile.
-- =====================================================================

alter table public.profiles add column login text unique
  check (login is null or login ~ '^[a-z0-9][a-z0-9._-]{2,31}$');

-- Provision the profile (now including the login) on insert and when the role is set.
create or replace function private.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role public.app_role; v_locale text; v_login text;
begin
  if new.raw_app_meta_data ->> 'role' is null then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  v_locale := coalesce(new.raw_app_meta_data ->> 'locale', 'uz');
  v_login := coalesce(nullif(lower(new.raw_app_meta_data ->> 'login'), ''),
                      case when lower(new.email) like '%@spetion.internal' then split_part(lower(new.email), '@', 1) end);
  insert into public.profiles (id, role, full_name, student_code, login)
  values (new.id, v_role,
          coalesce(new.raw_app_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
          case when v_role = 'student' then nullif(new.raw_app_meta_data ->> 'student_code', '') end,
          v_login);
  insert into public.user_preferences (user_id, ui_locale, content_locale) values (new.id, v_locale, v_locale)
  on conflict (user_id) do nothing;
  return new;
end $$;

-- Non-admins may only change contact fields on their own profile; the login can only be
-- set by the account system itself (it must stay equal to the sign-in name).
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and new.login is distinct from old.login then
    raise exception 'The login can only be changed by the account system' using errcode = '42501';
  end if;
  if (select auth.uid()) is not null and not (select private.is_admin()) then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active
       or new.student_code is distinct from old.student_code or new.full_name is distinct from old.full_name
       or new.is_public_teacher is distinct from old.is_public_teacher then
      raise exception 'Only the platform administrator can change these fields' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
grant execute on function private.is_leadership() to anon;
