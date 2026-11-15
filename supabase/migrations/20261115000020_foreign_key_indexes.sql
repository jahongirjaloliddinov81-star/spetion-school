-- Speed: add an index for every foreign key in the public schema that has none
-- (Supabase performance advisor "unindexed_foreign_keys"). Lookups and deletes that
-- follow these links no longer scan whole tables. Changes no data and no behaviour.
do $$
declare r record; v_name text;
begin
  for r in
    select c.conrelid::regclass as tbl, cl.relname as tname,
           array_agg(a.attname order by k.ord) as cols,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as col_list
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f' and n.nspname = 'public'
      -- no existing index whose leading columns are exactly the FK columns
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey
      )
    group by c.oid, c.conrelid, cl.relname
  loop
    v_name := left(r.tname || '_' || array_to_string(r.cols, '_'), 55) || '_fk_idx';
    execute format('create index if not exists %I on %s (%s)', v_name, r.tbl, r.col_list);
  end loop;
end $$;
