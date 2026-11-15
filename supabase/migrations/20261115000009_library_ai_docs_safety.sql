-- =====================================================================
-- Library bookmarks & reading progress, AI document processing,
-- rate limiting, error monitoring and parental consent records.
-- =====================================================================

-- ---------------------------------------------------------------------
-- LIBRARY: bookmarks (books or study notes) and reading progress
-- ---------------------------------------------------------------------
create table public.bookmarks (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  library_item_id  uuid references public.library_items (id) on delete cascade,
  study_note_id    uuid references public.study_notes (id) on delete cascade,
  created_at       timestamptz not null default now(),
  check (num_nonnulls(library_item_id, study_note_id) = 1)
);
create unique index bookmarks_item_uq on public.bookmarks (user_id, library_item_id) where library_item_id is not null;
create unique index bookmarks_note_uq on public.bookmarks (user_id, study_note_id) where study_note_id is not null;

create table public.reading_progress (
  user_id          uuid not null references public.profiles (id) on delete cascade,
  library_item_id  uuid not null references public.library_items (id) on delete cascade,
  percent          smallint not null default 0 check (percent between 0 and 100),
  updated_at       timestamptz not null default now(),
  primary key (user_id, library_item_id)
);

grant select, insert, update, delete on public.bookmarks, public.reading_progress to authenticated;
alter table public.bookmarks enable row level security;
alter table public.reading_progress enable row level security;
-- Only your own shelf; and only for things you are allowed to see (RLS on the item applies inside the subquery).
create policy bookmarks_own on public.bookmarks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (
    (library_item_id is not null and exists (select 1 from public.library_items i where i.id = library_item_id))
    or (study_note_id is not null and exists (select 1 from public.study_notes n where n.id = study_note_id))));
create policy progress_own on public.reading_progress for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.library_items i where i.id = library_item_id));
create trigger reading_progress_touch before update on public.reading_progress
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- AI DOCUMENTS: staff upload approved material; text is chunked and
-- searchable by the assistant only after review.
-- ---------------------------------------------------------------------
create table public.ai_documents (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(title) between 2 and 200),
  subject_id   uuid references public.subjects (id),
  grade        smallint check (grade between 1 and 11),
  locale       text not null default 'uz' check (locale in ('en', 'uz', 'ru')),
  source_name  text not null default '',
  char_count   int not null default 0,
  status       text not null default 'in_review' check (status in ('in_review', 'approved', 'archived')),
  uploaded_by  uuid not null references public.profiles (id),
  reviewed_by  uuid references public.profiles (id),
  created_at   timestamptz not null default now()
);
create table public.ai_document_chunks (
  id           bigint generated always as identity primary key,
  document_id  uuid not null references public.ai_documents (id) on delete cascade,
  idx          int not null,
  content      text not null check (length(content) between 1 and 4000),
  search       tsvector generated always as (to_tsvector('simple', content)) stored,
  unique (document_id, idx)
);
create index ai_document_chunks_search_idx on public.ai_document_chunks using gin (search);

grant select, insert, update, delete on public.ai_documents, public.ai_document_chunks to authenticated;
alter table public.ai_documents enable row level security;
alter table public.ai_document_chunks enable row level security;

create or replace function private.reviews_content() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select private.is_leadership()) or (select private.has_permission('content_review'))
$$;
create or replace function private.ai_doc_visible(p_doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ai_documents d where d.id = p_doc and (
    d.status = 'approved' or d.uploaded_by = (select auth.uid()) or (select private.reviews_content())))
$$;

-- Staff see every document; everyone else only approved ones (unreviewed material never reaches students).
create policy ai_docs_read on public.ai_documents for select to authenticated
  using (status = 'approved' or (select private.my_role()) in ('teacher', 'director', 'admin'));
create policy ai_docs_insert on public.ai_documents for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and status = 'in_review' and reviewed_by is null
              and (select private.my_role()) in ('teacher', 'director', 'admin'));
create policy ai_docs_review on public.ai_documents for update to authenticated
  using ((select private.reviews_content())) with check ((select private.reviews_content()));
create policy ai_docs_delete on public.ai_documents for delete to authenticated
  using ((uploaded_by = (select auth.uid()) and status = 'in_review') or (select private.reviews_content()));

-- Chunks: readable when the document is approved (the assistant searches as the signed-in user).
create policy ai_chunks_read on public.ai_document_chunks for select to authenticated
  using ((select private.ai_doc_visible(document_id)));
create policy ai_chunks_insert on public.ai_document_chunks for insert to authenticated
  with check (exists (select 1 from public.ai_documents d where d.id = document_id and d.uploaded_by = (select auth.uid()) and d.status = 'in_review'));

-- Uploaders may not approve their own documents unless they are reviewers (handled by the review policy);
-- reviewer identity is recorded automatically.
create or replace function private.on_ai_doc_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status = 'approved' then
    new.reviewed_by := (select auth.uid());
  end if;
  return new;
end $$;
create trigger ai_doc_review before update on public.ai_documents for each row execute function private.on_ai_doc_review();

-- Assistant retrieval now also covers approved documents.
create or replace function public.search_learning_content(p_query text, p_grade int default null, p_limit int default 4)
returns table (kind text, id uuid, title text, excerpt text, grade smallint, rank real)
language sql stable security invoker set search_path = '' as $$
  with q as (select websearch_to_tsquery('simple', p_query) as tsq)
  select * from (
    select 'note'::text, n.id, n.title, left(n.summary || E'\n' || n.content_md, 2500), n.grade, ts_rank(n.search, q.tsq)
      from public.study_notes n, q
     where n.status = 'published' and n.search @@ q.tsq
       and (p_grade is null or n.grade between p_grade - 1 and p_grade + 1)
    union all
    select 'faq', f.id, f.question ->> 'en', coalesce(f.answer ->> 'uz', '') || ' / ' || coalesce(f.answer ->> 'en', ''), null::smallint,
           ts_rank(to_tsvector('simple', f.question::text || ' ' || f.answer::text), q.tsq)
      from public.faqs f, q
     where f.is_published and to_tsvector('simple', f.question::text || ' ' || f.answer::text) @@ q.tsq
    union all
    (select distinct on (d.id) 'doc', d.id, d.title, c.content, d.grade, ts_rank(c.search, q.tsq)
      from public.ai_document_chunks c join public.ai_documents d on d.id = c.document_id, q
     where d.status = 'approved' and c.search @@ q.tsq
       and (p_grade is null or d.grade is null or d.grade between p_grade - 1 and p_grade + 1)
     order by d.id, ts_rank(c.search, q.tsq) desc)
  ) r
  order by 6 desc limit p_limit
$$;

-- ---------------------------------------------------------------------
-- RATE LIMITING (database-enforced, cannot be bypassed via the API)
-- ---------------------------------------------------------------------
create table private.rate_hits (
  key        text not null,
  hit_at     timestamptz not null default now()
);
create index rate_hits_key_idx on private.rate_hits (key, hit_at desc);

-- Records a hit and raises when more than p_max hits happened within p_window seconds.
create or replace function private.enforce_rate_limit(p_key text, p_max int, p_window int) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  -- server-side marking/maintenance (definer context without a user) is never limited
  if p_key is null then return; end if;
  delete from private.rate_hits where hit_at < now() - interval '1 day' and random() < 0.02;
  select count(*) into n from private.rate_hits where key = p_key and hit_at > now() - make_interval(secs => p_window);
  if n >= p_max then
    raise exception 'Too many requests. Please wait and try again.' using errcode = 'P0429';
  end if;
  insert into private.rate_hits (key) values (p_key);
end $$;

create or replace function private.rate_limit_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  -- Only requests coming through the API (role anon/authenticated) are limited; seeds and maintenance are not.
  -- (current_user is the function owner here, so the session's role setting is checked instead.)
  if coalesce(current_setting('role', true), 'none') not in ('anon', 'authenticated') then return new; end if;
  perform private.enforce_rate_limit(
    tg_argv[0] || ':' || coalesce(uid::text, 'anonymous'),
    tg_argv[1]::int, tg_argv[2]::int);
  return new;
end $$;

create trigger rl_support_tickets before insert on public.support_tickets
  for each row execute function private.rate_limit_trigger('ticket', '10', '3600');
create trigger rl_messages before insert on public.messages
  for each row execute function private.rate_limit_trigger('message', '60', '600');
create trigger rl_lost_found before insert on public.lost_found_items
  for each row execute function private.rate_limit_trigger('lostfound', '10', '3600');
-- Visitors share one global budget at the database level; the website also limits each visitor by IP.
create trigger rl_contact before insert on public.contact_messages
  for each row execute function private.rate_limit_trigger('contact', '60', '3600');

-- Per-visitor limit used by the website (key = hash of the visitor's IP computed on the server).
create or replace function public.check_rate_limit(p_key text, p_max int, p_window int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or length(p_key) < 16 or p_max < 1 or p_max > 1000 or p_window < 1 or p_window > 86400 then
    return false;
  end if;
  perform private.enforce_rate_limit('ip:' || p_key, p_max, p_window);
  return true;
exception when sqlstate 'P0429' then
  return false;
end $$;
revoke all on function public.check_rate_limit(text, int, int) from public;
grant execute on function public.check_rate_limit(text, int, int) to anon, authenticated;

-- ---------------------------------------------------------------------
-- ERROR MONITORING: errors reported by the website, visible to admins
-- ---------------------------------------------------------------------
create table public.error_events (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  source      text not null check (source in ('client', 'server')),
  message     text not null check (length(message) between 1 and 1000),
  digest      text check (length(digest) <= 100),
  path        text check (length(path) <= 300),
  user_id     uuid references public.profiles (id) on delete set null,
  user_agent  text check (length(user_agent) <= 300)
);
create index error_events_time_idx on public.error_events (occurred_at desc);
alter table public.error_events enable row level security;
grant insert on public.error_events to anon, authenticated;
grant select, delete on public.error_events to authenticated;
create policy errors_insert on public.error_events for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
create policy errors_admin on public.error_events for select to authenticated using ((select private.is_admin()));
create policy errors_admin_delete on public.error_events for delete to authenticated using ((select private.is_admin()));
create trigger rl_errors before insert on public.error_events
  for each row execute function private.rate_limit_trigger('error', '30', '600');

-- ---------------------------------------------------------------------
-- PARENTAL CONSENT records (per child, per purpose, per policy version)
-- ---------------------------------------------------------------------
alter table public.school_settings add column privacy_version text not null default '2026-11';

create table public.consents (
  id             uuid primary key default gen_random_uuid(),
  parent_id      uuid not null references public.profiles (id) on delete cascade,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  purpose        text not null check (purpose in ('data_processing', 'photos', 'ai_assistant')),
  granted        boolean not null,
  policy_version text not null,
  recorded_at    timestamptz not null default now(),
  unique (parent_id, student_id, purpose, policy_version)
);
create index consents_student_idx on public.consents (student_id);
alter table public.consents enable row level security;
grant select, insert, update on public.consents to authenticated;
create policy consents_parent on public.consents for all to authenticated
  using (parent_id = (select auth.uid()))
  with check (parent_id = (select auth.uid()) and (select private.is_parent_of(student_id)));
create policy consents_leadership on public.consents for select to authenticated using ((select private.is_leadership()));
create trigger consents_audit after insert or update on public.consents
  for each row execute function private.audit();

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
