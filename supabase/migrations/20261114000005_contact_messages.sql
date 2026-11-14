-- Public website contact form. Visitors can insert; only leadership can read.
create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 2 and 120),
  contact     text not null check (length(contact) between 5 and 160),   -- phone or e-mail
  message     text not null check (length(message) between 5 and 3000),
  handled     boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
grant insert on public.contact_messages to anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;
create policy contact_insert on public.contact_messages for insert to anon, authenticated
  with check (handled = false);
create policy contact_leadership on public.contact_messages for select to authenticated using ((select private.is_leadership()));
create policy contact_leadership_update on public.contact_messages for update to authenticated
  using ((select private.is_leadership())) with check ((select private.is_leadership()));
create policy contact_leadership_delete on public.contact_messages for delete to authenticated using ((select private.is_leadership()));
