-- =====================================================================
-- Semantic AI search (pgvector), school gallery with photo consent,
-- message attachments and private images for personal notes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- SEMANTIC SEARCH
-- Embeddings are 384-dimensional vectors produced by the `embed` Edge
-- Function (Supabase's built-in gte-small model; no external API key).
-- Search combines keyword ranking and meaning ranking (reciprocal rank
-- fusion), so it still works when no embeddings exist yet.
-- ---------------------------------------------------------------------
create extension if not exists vector with schema extensions;

alter table public.ai_document_chunks add column embedding extensions.vector(384);
create index ai_document_chunks_embedding_idx on public.ai_document_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

-- Study-note embeddings live in their own table together with a hash of the
-- text they were made from: a vector is only used while the note is unchanged.
create table public.study_note_embeddings (
  note_id      uuid primary key references public.study_notes (id) on delete cascade,
  content_hash text not null,
  embedding    extensions.vector(384) not null,
  updated_at   timestamptz not null default now()
);
create index study_note_embeddings_idx on public.study_note_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);
alter table public.study_note_embeddings enable row level security;
grant select on public.study_note_embeddings to authenticated;
-- readable exactly when the note itself is readable (RLS of study_notes applies in the subquery)
create policy note_embeddings_read on public.study_note_embeddings for select to authenticated
  using (exists (select 1 from public.study_notes n where n.id = note_id));

create or replace function private.note_hash(p_title text, p_summary text, p_content text) returns text
language sql immutable set search_path = '' as $$
  select md5(coalesce(p_title, '') || E'\x1f' || coalesce(p_summary, '') || E'\x1f' || coalesce(p_content, ''))
$$;

-- The text that is embedded for a note (title + summary + start of the content).
create or replace function public.note_embedding_text(p_note uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select left(n.title || E'\n' || n.summary || E'\n' || n.content_md, 2000) from public.study_notes n where n.id = p_note
$$;

-- Stores vectors for chunks of one document. Allowed for the uploader and for reviewers.
create or replace function public.store_chunk_embeddings(p_document uuid, p_idx int[], p_vectors text[]) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if coalesce(array_length(p_idx, 1), 0) <> coalesce(array_length(p_vectors, 1), 0) or coalesce(array_length(p_idx, 1), 0) > 64 then
    raise exception 'Bad input' using errcode = '22023';
  end if;
  if not exists (select 1 from public.ai_documents d where d.id = p_document
                 and (d.uploaded_by = (select auth.uid()) or (select private.reviews_content()))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.ai_document_chunks c set embedding = v.vec::extensions.vector(384)
    from unnest(p_idx, p_vectors) as v(idx, vec)
   where c.document_id = p_document and c.idx = v.idx;
  get diagnostics n = row_count;
  return n;
end $$;

-- Stores the vector for a note. Allowed for the author and for reviewers.
create or replace function public.store_note_embedding(p_note uuid, p_vector text) returns void
language plpgsql security definer set search_path = '' as $$
declare n record;
begin
  select id, author_id, title, summary, content_md into n from public.study_notes where id = p_note;
  if n.id is null or not (n.author_id = (select auth.uid()) or (select private.reviews_content())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.study_note_embeddings (note_id, content_hash, embedding)
  values (p_note, private.note_hash(n.title, n.summary, n.content_md), p_vector::extensions.vector(384))
  on conflict (note_id) do update set content_hash = excluded.content_hash, embedding = excluded.embedding, updated_at = now();
end $$;

-- Hybrid retrieval over APPROVED content only (published notes, published FAQ, approved documents).
-- Runs as the caller, so every row also passes the normal access rules.
drop function if exists public.search_learning_content(text, int, int);
create or replace function public.search_learning_content(
  p_query text, p_grade int default null, p_limit int default 4, p_embedding text default null)
returns table (kind text, id uuid, title text, excerpt text, grade smallint, rank real)
language plpgsql stable security invoker set search_path = '' as $$
declare
  tsq tsquery := websearch_to_tsquery('simple', coalesce(p_query, ''));
  emb extensions.vector(384) := case when p_embedding is null then null else p_embedding::extensions.vector(384) end;
  -- gte-small: cosine similarity above ~0.78 means "about the same thing"
  max_dist constant float8 := 0.22;
begin
  return query
  with cand as (
    -- study notes: keywords
    (select 'note'::text as k, n.id as i, null::bigint as chunk, n.title as t, left(n.summary || E'\n' || n.content_md, 2500) as ex, n.grade as g,
            row_number() over (order by ts_rank(n.search, tsq) desc) as kw, null::bigint as sem
       from public.study_notes n
      where n.status = 'published' and n.search @@ tsq
        and (p_grade is null or n.grade between p_grade - 1 and p_grade + 1)
      order by ts_rank(n.search, tsq) desc limit 20)
    union all
    -- study notes: meaning
    (select 'note', n.id, null, n.title, left(n.summary || E'\n' || n.content_md, 2500), n.grade,
            null, row_number() over (order by e.embedding operator(extensions.<=>) emb)
       from public.study_note_embeddings e join public.study_notes n on n.id = e.note_id
      where emb is not null and n.status = 'published'
        and e.content_hash = private.note_hash(n.title, n.summary, n.content_md)
        and (e.embedding operator(extensions.<=>) emb) < max_dist
        and (p_grade is null or n.grade between p_grade - 1 and p_grade + 1)
      order by e.embedding operator(extensions.<=>) emb limit 20)
    union all
    -- FAQ: keywords
    (select 'faq', f.id, null, f.question ->> 'en', coalesce(f.answer ->> 'uz', '') || ' / ' || coalesce(f.answer ->> 'en', ''), null::smallint,
            row_number() over (order by ts_rank(to_tsvector('simple', f.question::text || ' ' || f.answer::text), tsq) desc), null
       from public.faqs f
      where f.is_published and to_tsvector('simple', f.question::text || ' ' || f.answer::text) @@ tsq
      order by ts_rank(to_tsvector('simple', f.question::text || ' ' || f.answer::text), tsq) desc limit 10)
    union all
    -- approved documents: keywords (per chunk)
    (select 'doc', d.id, c.id, d.title, c.content, d.grade,
            row_number() over (order by ts_rank(c.search, tsq) desc), null
       from public.ai_document_chunks c join public.ai_documents d on d.id = c.document_id
      where d.status = 'approved' and c.search @@ tsq
        and (p_grade is null or d.grade is null or d.grade between p_grade - 1 and p_grade + 1)
      order by ts_rank(c.search, tsq) desc limit 20)
    union all
    -- approved documents: meaning (per chunk)
    (select 'doc', d.id, c.id, d.title, c.content, d.grade,
            null, row_number() over (order by c.embedding operator(extensions.<=>) emb)
       from public.ai_document_chunks c join public.ai_documents d on d.id = c.document_id
      where emb is not null and d.status = 'approved' and c.embedding is not null
        and (c.embedding operator(extensions.<=>) emb) < max_dist
        and (p_grade is null or d.grade is null or d.grade between p_grade - 1 and p_grade + 1)
      order by c.embedding operator(extensions.<=>) emb limit 20)
  ),
  fused as (   -- reciprocal rank fusion per note / FAQ / document chunk
    select k, i, chunk, max(t) as t, max(ex) as ex, max(g) as g,
           sum(coalesce(1.0 / (60 + kw), 0) + coalesce(1.0 / (60 + sem), 0))::real as score
      from cand group by k, i, chunk
  ),
  best as (    -- one entry per source: its best-matching chunk
    select distinct on (k, i) k, i, t, ex, g, score from fused order by k, i, score desc
  )
  select b.k, b.i, b.t, b.ex, b.g, b.score from best b order by b.score desc limit p_limit;
end $$;

revoke all on function public.store_chunk_embeddings(uuid, int[], text[]), public.store_note_embedding(uuid, text),
  public.search_learning_content(text, int, int, text), public.note_embedding_text(uuid) from public, anon;
grant execute on function public.store_chunk_embeddings(uuid, int[], text[]), public.store_note_embedding(uuid, text),
  public.search_learning_content(text, int, int, text), public.note_embedding_text(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- GALLERY: photos and video links for the public website.
-- Photos live in a PRIVATE bucket; a photo can be opened (also by visitors)
-- only while its gallery entry is published. Photos that show students can
-- only be published after the uploader confirms parental photo consent.
-- ---------------------------------------------------------------------
create table public.gallery_items (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('photo', 'video')),
  storage_path      text unique check (storage_path is null or storage_path ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  video_url         text check (video_url is null or video_url ~ '^https://'),
  caption           jsonb not null default '{}'::jsonb,
  taken_on          date,
  shows_students    boolean not null default false,
  consent_confirmed boolean not null default false,
  is_published      boolean not null default false,
  sort_order        int not null default 0,
  created_by        uuid not null references public.profiles (id),
  created_at        timestamptz not null default now(),
  check ((kind = 'photo' and storage_path is not null and video_url is null) or (kind = 'video' and video_url is not null and storage_path is null)),
  check (not is_published or not shows_students or consent_confirmed)
);
create index gallery_items_order_idx on public.gallery_items (is_published, sort_order, created_at desc);
alter table public.gallery_items enable row level security;
grant select on public.gallery_items to anon, authenticated;
grant insert, update, delete on public.gallery_items to authenticated;
create policy gallery_read on public.gallery_items for select to anon, authenticated
  using (is_published or (select private.is_leadership()));
create policy gallery_write on public.gallery_items for all to authenticated
  using ((select private.is_leadership()))
  with check ((select private.is_leadership()) and created_by is not null);
create trigger gallery_audit after insert or update or delete on public.gallery_items
  for each row execute function private.audit();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('gallery', 'gallery', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "gallery photos read when published" on storage.objects for select to anon, authenticated
  using (bucket_id = 'gallery' and (
    exists (select 1 from public.gallery_items g where g.storage_path = name and g.is_published)
    or (select private.is_leadership())));
create policy "leadership manages gallery photos" on storage.objects for all to authenticated
  using (bucket_id = 'gallery' and (select private.is_leadership()))
  with check (bucket_id = 'gallery' and (select private.is_leadership()));

-- ---------------------------------------------------------------------
-- MESSAGE ATTACHMENTS
-- Path: message-files/{conversation_id}/{author_id}/{random}-{file name}
-- Readable by conversation members (and the safeguarding lead during a review).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-files', 'message-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'])
on conflict (id) do nothing;

create table public.message_attachments (
  id              uuid primary key default gen_random_uuid(),
  message_id      uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  storage_path    text not null unique,
  file_name       text not null check (length(file_name) between 1 and 200),
  mime_type       text not null,
  size_bytes      int not null check (size_bytes between 1 and 10485760),
  created_at      timestamptz not null default now(),
  check (storage_path like conversation_id::text || '/%')
);
create index message_attachments_message_idx on public.message_attachments (message_id);
alter table public.message_attachments enable row level security;
grant select, insert on public.message_attachments to authenticated;
create policy attachments_read on public.message_attachments for select to authenticated
  using ((select private.is_member(conversation_id)) or (select private.can_review_conversation(conversation_id)));
create policy attachments_insert on public.message_attachments for insert to authenticated
  with check ((select private.is_member(conversation_id))
              and exists (select 1 from public.messages m where m.id = message_id
                          and m.conversation_id = message_attachments.conversation_id and m.author_id = (select auth.uid()))
              and split_part(storage_path, '/', 2) = (select auth.uid())::text);

create policy "message files read" on storage.objects for select to authenticated
  using (bucket_id = 'message-files' and (
    (select private.is_member(private.try_uuid((storage.foldername(name))[1])))
    or (select private.can_review_conversation(private.try_uuid((storage.foldername(name))[1])))));
create policy "message files write" on storage.objects for insert to authenticated
  with check (bucket_id = 'message-files'
              and (select private.is_member(private.try_uuid((storage.foldername(name))[1])))
              and (storage.foldername(name))[2] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- PERSONAL FILES (images in a student's private notes): owner only.
-- Path: personal-files/{user_id}/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('personal-files', 'personal-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "personal files own" on storage.objects for all to authenticated
  using (bucket_id = 'personal-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'personal-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
-- the gallery storage policy is also evaluated for visitors
grant execute on function private.is_leadership() to anon;
