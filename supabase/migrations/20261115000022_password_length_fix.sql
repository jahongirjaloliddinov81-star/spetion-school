-- Fix: generated passwords were sometimes 9 characters instead of 10.
-- The alphabet has 54 characters but the index used "% 55", so position 55
-- (an empty string) could be picked. Use the real alphabet length.
create or replace function private.new_password() returns text
language sql volatile set search_path = '' as $$
  with a as (select 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789'::text as chars)
  select string_agg(substr(a.chars, 1 + (get_byte(b, i) % length(a.chars)), 1), '' order by i)
    from a, (select extensions.gen_random_bytes(10) b) x, generate_series(0, 9) i
$$;
revoke all on function private.new_password() from public, anon, authenticated;
