-- Aggregate AI use for the administrator's AI settings page (counts only, never message contents).
create or replace function public.ai_usage_summary(p_since timestamptz)
returns table (questions int, answers int, users int)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where m.role = 'user')::int,
         count(*) filter (where m.role = 'assistant')::int,
         count(distinct c.user_id)::int
    from public.ai_messages m join public.ai_conversations c on c.id = m.conversation_id
   where m.created_at >= p_since and (select private.is_admin())
$$;
revoke all on function public.ai_usage_summary(timestamptz) from public, anon;
grant execute on function public.ai_usage_summary(timestamptz) to authenticated;
