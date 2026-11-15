-- =====================================================================
-- Student login pool, first-sign-in profile, and admin password lookup
--
--   * The administrator creates ready-made student accounts for a class:
--       select * from public.create_student_logins('8-B', 30);
--   * Hands one out:      select * from public.take_free_login('8-B');
--   * Looks up any login: select * from public.find_logins('8-B');
--                         select * from public.find_logins(p_search => '8b-03');
--   (These work in the Supabase SQL editor and, for administrators, in the app.)
--   * On first sign-in the student fills in first name, surname, gender, class,
--     date of birth and phone (public.complete_my_profile).
--
-- Passwords issued by the school are stored ENCRYPTED (pgcrypto, key kept in
-- Supabase Vault) in the private schema, which the website's API cannot reach.
-- Only administrators (or the database owner in the SQL editor) can decrypt
-- them, and every lookup is written to the audit log.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profile fields filled in by the student
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists first_name text check (first_name is null or length(first_name) between 1 and 60),
  add column if not exists last_name text check (last_name is null or length(last_name) between 1 and 60),
  add column if not exists gender text check (gender is null or gender in ('male', 'female')),
  add column if not exists birth_date date check (birth_date is null or birth_date > date '1950-01-01'),
  add column if not exists profile_completed boolean not null default true;

-- ---------------------------------------------------------------------
-- Encrypted credential store (private schema: not exposed by the API)
-- ---------------------------------------------------------------------
create table if not exists private.issued_credentials (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  login               text not null,
  password_enc        bytea not null,
  issued_at           timestamptz not null default now(),
  issued_by           uuid,
  handed_out_at       timestamptz,
  changed_by_user_at  timestamptz
);
create index if not exists issued_credentials_login on private.issued_credentials (login);

create table if not exists private.app_secrets (name text primary key, value text not null);
revoke all on private.issued_credentials, private.app_secrets from public, anon, authenticated;

-- encryption key: Supabase Vault when available, otherwise a private table (local tests)
do $$
begin
  if exists (select 1 from pg_proc where proname = 'create_secret' and pronamespace::regnamespace::text = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'spetion_credential_key') then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'spetion_credential_key', 'Encrypts passwords issued by the school');
    end if;
  elsif not exists (select 1 from private.app_secrets where name = 'credential_key') then
    insert into private.app_secrets values ('credential_key', encode(extensions.gen_random_bytes(32), 'hex'));
  end if;
end $$;

create or replace function private.credential_key() returns text
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into k using 'spetion_credential_key';
  end if;
  if k is null then select value into k from private.app_secrets where name = 'credential_key'; end if;
  if k is null then raise exception 'Credential key is missing'; end if;
  return k;
end $$;

-- who may manage credentials: an active administrator, or the database owner working
-- directly in the SQL editor (connected as postgres and NOT acting as a website user role)
create or replace function private.can_manage_credentials() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.is_admin())
      or (session_user in ('postgres', 'supabase_admin')
          and coalesce(nullif(current_setting('role', true), ''), 'none') not in ('authenticated', 'anon', 'service_role')
          and (select auth.uid()) is null)
$$;

-- readable random password: 10 characters, no look-alike letters (0/O, 1/l/I)
create or replace function private.new_password() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789',
                           1 + (get_byte(b, i) % 55), 1), '' order by i)
    from (select extensions.gen_random_bytes(10) b) x, generate_series(0, 9) i
$$;

-- class from text: a class id, or "8-B", "8B", "8 b" in the current academic year
create or replace function private.find_class(p text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid; g int; l text;
begin
  if p ~* '^[0-9a-f-]{36}$' then return p::uuid; end if;
  g := nullif(substring(p from '^\s*(\d{1,2})'), '')::int;
  l := upper(trim(regexp_replace(p, '^\s*\d{1,2}\s*[-–/ ]?\s*', '')));
  select c.id into v from public.classes c join public.academic_years y on y.id = c.year_id and y.is_current
   where c.grade = g and upper(c.letter) = l limit 1;
  if v is null then raise exception 'Class "%" was not found in the current academic year', p using errcode = 'P0002'; end if;
  return v;
end $$;

-- store (or replace) the password the school issued to an account
create or replace function public.admin_store_credential(p_user uuid, p_login text, p_password text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into private.issued_credentials (user_id, login, password_enc, issued_by)
  values (p_user, p_login, extensions.pgp_sym_encrypt(p_password, private.credential_key()), (select auth.uid()))
  on conflict (user_id) do update set login = excluded.login, password_enc = excluded.password_enc,
    issued_at = now(), issued_by = excluded.issued_by, changed_by_user_at = null;
end $$;

-- ---------------------------------------------------------------------
-- Create ready-made student accounts for a class
-- ---------------------------------------------------------------------
create or replace function public.create_student_logins(p_class text, p_count int)
returns table (login text, password text, account_no int)
language plpgsql volatile security definer set search_path = '' as $$
declare v_class uuid; v_grade int; v_letter text; v_prefix text; v_no int; v_id uuid; v_login text; v_pw text; i int;
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_count is null or p_count < 1 or p_count > 60 then raise exception 'Choose between 1 and 60 accounts' using errcode = '22023'; end if;
  v_class := private.find_class(p_class);
  select c.grade, c.letter into v_grade, v_letter from public.classes c where c.id = v_class;
  v_prefix := v_grade || case when lower(v_letter) ~ '^[a-z]$' then lower(v_letter) else 'x' end || '-';
  select coalesce(max(substring(p.login from '-(\d+)$')::int), 0) into v_no
    from public.profiles p where p.login like v_prefix || '%' and p.login ~ ('^' || v_prefix || '\d+$');
  for i in 1..p_count loop
    v_no := v_no + 1;
    v_login := v_prefix || lpad(v_no::text, 2, '0');
    v_pw := private.new_password();
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_login || '@spetion.internal',
            extensions.crypt(v_pw, extensions.gen_salt('bf')), now(),
            jsonb_build_object('provider', 'email', 'providers', array['email'], 'role', 'student',
                               'full_name', 'New student ' || v_grade || '-' || upper(v_letter) || ' #' || v_no, 'login', v_login, 'locale', 'uz'),
            '{}'::jsonb, now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', v_login || '@spetion.internal'), 'email', null, now(), now());
    update public.profiles set profile_completed = false where id = v_id;
    insert into public.class_students (class_id, student_id) values (v_class, v_id);
    insert into private.issued_credentials (user_id, login, password_enc, issued_by)
    values (v_id, v_login, extensions.pgp_sym_encrypt(v_pw, private.credential_key()), (select auth.uid()));
    login := v_login; password := v_pw; account_no := v_no;
    return next;
  end loop;
  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values ((select auth.uid()), 'create_student_logins', 'issued_credentials', v_class::text, jsonb_build_object('count', p_count));
end $$;

-- ---------------------------------------------------------------------
-- Hand out one unused account of a class (random), marking it as given
-- ---------------------------------------------------------------------
create or replace function public.take_free_login(p_class text)
returns table (login text, password text, class_name text)
language plpgsql volatile security definer set search_path = '' as $$
declare v_class uuid; v_user uuid;
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_class := private.find_class(p_class);
  select ic.user_id into v_user
    from private.issued_credentials ic
    join public.profiles p on p.id = ic.user_id and p.role = 'student' and not p.profile_completed and p.is_active
    join public.class_students cs on cs.student_id = ic.user_id and cs.class_id = v_class
   where ic.handed_out_at is null
   order by random() limit 1
   for update of ic skip locked;
  if v_user is null then
    raise exception 'No free logins left in this class. Create more with create_student_logins.' using errcode = 'P0002';
  end if;
  update private.issued_credentials set handed_out_at = now() where user_id = v_user;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values ((select auth.uid()), 'take_free_login', 'issued_credentials', v_user::text);
  return query
    select ic.login, extensions.pgp_sym_decrypt(ic.password_enc, private.credential_key()), c.grade || '-' || c.letter
      from private.issued_credentials ic, public.classes c where ic.user_id = v_user and c.id = v_class;
end $$;

-- ---------------------------------------------------------------------
-- Look up logins and passwords (by class, login, name or student code)
-- ---------------------------------------------------------------------
create or replace function public.find_logins(p_class text default null, p_search text default null, p_user uuid default null)
returns table (user_id uuid, login text, password text, full_name text, role public.app_role, class_name text,
               profile_completed boolean, handed_out_at timestamptz, password_changed_by_user boolean, issued_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_class uuid; v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_class is not null then v_class := private.find_class(p_class); end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values ((select auth.uid()), 'view_credentials', 'issued_credentials', coalesce(p_user::text, v_class::text),
          jsonb_strip_nulls(jsonb_build_object('class', p_class, 'search', v_term)));
  return query
    select p.id, p.login,
           case when ic.user_id is null then null else extensions.pgp_sym_decrypt(ic.password_enc, private.credential_key()) end,
           p.full_name, p.role,
           (select c.grade || '-' || c.letter from public.class_students cs join public.classes c on c.id = cs.class_id
              join public.academic_years y on y.id = c.year_id and y.is_current where cs.student_id = p.id limit 1),
           p.profile_completed, ic.handed_out_at, ic.changed_by_user_at is not null, ic.issued_at
      from public.profiles p
      left join private.issued_credentials ic on ic.user_id = p.id
     where (p_user is null or p.id = p_user)
       and (v_class is null or exists (select 1 from public.class_students cs where cs.student_id = p.id and cs.class_id = v_class))
       and (v_term is null or p.login ilike '%' || v_term || '%' or p.full_name ilike '%' || v_term || '%' or p.student_code ilike '%' || v_term || '%')
       and (p.login is not null or ic.user_id is not null)
     order by p.login nulls last, p.full_name;
end $$;

-- Accounts of one class with their status, WITHOUT passwords (admin page list)
create or replace function public.login_pool(p_class uuid)
returns table (user_id uuid, login text, full_name text, profile_completed boolean, has_password boolean,
               handed_out_at timestamptz, password_changed_by_user boolean, is_active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.can_manage_credentials()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select p.id, p.login, p.full_name, p.profile_completed, ic.user_id is not null, ic.handed_out_at,
           ic.changed_by_user_at is not null, p.is_active
      from public.class_students cs
      join public.profiles p on p.id = cs.student_id
      left join private.issued_credentials ic on ic.user_id = p.id
     where cs.class_id = p_class
     order by p.login nulls last, p.full_name;
end $$;

-- ---------------------------------------------------------------------
-- First sign-in: the student completes their own profile
-- ---------------------------------------------------------------------
create or replace function public.complete_my_profile(p_first text, p_last text, p_gender text, p_class uuid,
                                                     p_birth date, p_phone text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_year uuid;
begin
  if v_me is null or not exists (select 1 from public.profiles where id = v_me and role = 'student' and not profile_completed) then
    raise exception 'Profile already completed' using errcode = '42501';
  end if;
  p_first := trim(p_first); p_last := trim(p_last); p_phone := nullif(trim(coalesce(p_phone, '')), '');
  if length(p_first) not between 2 and 60 or length(p_last) not between 2 and 60 then raise exception 'name' using errcode = '22023'; end if;
  if p_gender not in ('male', 'female') then raise exception 'gender' using errcode = '22023'; end if;
  if p_birth is null or p_birth < date '2000-01-01' or p_birth > current_date - 4 then raise exception 'birth' using errcode = '22023'; end if;
  if p_phone is not null and p_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'phone' using errcode = '22023'; end if;
  select c.year_id into v_year from public.classes c join public.academic_years y on y.id = c.year_id and y.is_current where c.id = p_class;
  if v_year is null then raise exception 'class' using errcode = '22023'; end if;

  perform set_config('spetion.completing_profile', 'on', true);
  update public.profiles set first_name = p_first, last_name = p_last, full_name = p_first || ' ' || p_last,
         gender = p_gender, birth_date = p_birth, phone = p_phone, profile_completed = true
   where id = v_me;
  perform set_config('spetion.completing_profile', 'off', true);
  -- one class per student in the current year
  delete from public.class_students cs using public.classes c
   where cs.student_id = v_me and c.id = cs.class_id and c.year_id = v_year and cs.class_id <> p_class;
  insert into public.class_students (class_id, student_id) values (p_class, v_me) on conflict do nothing;
  insert into public.audit_logs (actor_id, action, table_name, record_id) values (v_me, 'complete_profile', 'profiles', v_me::text);
end $$;

-- the student changed the password themselves: the stored copy is no longer valid
create or replace function public.mark_my_password_changed() returns void
language sql volatile security definer set search_path = '' as $$
  update private.issued_credentials set changed_by_user_at = now() where user_id = (select auth.uid())
$$;

-- allow the name change made by complete_my_profile (and keep every other rule)
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and new.login is distinct from old.login then
    raise exception 'The login can only be changed by the account system' using errcode = '42501';
  end if;
  if (select auth.uid()) is not null and not (select private.is_admin())
     and coalesce(current_setting('spetion.completing_profile', true), 'off') <> 'on' then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active
       or new.student_code is distinct from old.student_code or new.full_name is distinct from old.full_name
       or new.is_public_teacher is distinct from old.is_public_teacher or new.profile_completed is distinct from old.profile_completed
       or new.first_name is distinct from old.first_name or new.last_name is distinct from old.last_name
       or new.gender is distinct from old.gender or new.birth_date is distinct from old.birth_date then
      raise exception 'Only the platform administrator can change these fields' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- the class list for the first-sign-in form (any signed-in student needs it)
create or replace function public.current_classes()
returns table (id uuid, grade smallint, letter text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.grade::smallint, c.letter from public.classes c join public.academic_years y on y.id = c.year_id and y.is_current
   where (select auth.uid()) is not null order by c.grade, c.letter
$$;

revoke all on function private.credential_key(), private.can_manage_credentials(), private.new_password(), private.find_class(text)
  from public, anon, authenticated;
revoke all on function public.admin_store_credential(uuid, text, text), public.create_student_logins(text, int),
  public.take_free_login(text), public.find_logins(text, text, uuid), public.complete_my_profile(text, text, text, uuid, date, text),
  public.mark_my_password_changed(), public.current_classes(), public.login_pool(uuid) from public, anon;
grant execute on function public.admin_store_credential(uuid, text, text), public.create_student_logins(text, int),
  public.take_free_login(text), public.find_logins(text, text, uuid), public.complete_my_profile(text, text, text, uuid, date, text),
  public.mark_my_password_changed(), public.current_classes(), public.login_pool(uuid) to authenticated;
