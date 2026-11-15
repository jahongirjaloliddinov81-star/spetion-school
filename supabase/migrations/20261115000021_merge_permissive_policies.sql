-- Speed: merge overlapping row-level-security policies (Supabase performance advisor
-- "multiple_permissive_policies"). When a table has several PERMISSIVE policies for the
-- same role and action, Postgres evaluates every one of them on every row. Permissive
-- policies are combined with OR, so replacing them with ONE policy per action whose
-- condition is the OR of the originals gives exactly the same access - only faster.
--
-- How: every FOR ALL policy is split into SELECT / INSERT / UPDATE / DELETE parts;
-- then, per table + role + action, policies are OR-ed into one named <table>_<action>
-- (<table>_<action>_<role> for roles other than authenticated).
-- Only tables that actually have an overlap are rewritten. RESTRICTIVE policies are untouched.
do $$
declare
  t record; g record; v_using text; v_check text; v_name text;
begin
  create temp table _pol on commit drop as
  select p.schemaname, p.tablename, p.policyname, rl.r as role, cmd.c as cmd,
         case when cmd.c = 'INSERT' then null else p.qual end as qual,
         case when cmd.c in ('SELECT', 'DELETE') then null
              else coalesce(p.with_check, p.qual) end as chk
  from pg_policies p
  cross join lateral unnest(p.roles) as rl(r)
  cross join lateral unnest(case when p.cmd = 'ALL'
                                 then array['SELECT', 'INSERT', 'UPDATE', 'DELETE']
                                 else array[p.cmd] end) as cmd(c)
  where p.schemaname = 'public' and p.permissive = 'PERMISSIVE';

  -- tables with at least one overlapping (table, roles, action) group
  for t in
    select distinct tablename from _pol
    group by tablename, role, cmd having count(*) > 1
  loop
    -- drop the table's permissive policies, then recreate one per (roles, action)
    for g in select distinct policyname from _pol where tablename = t.tablename loop
      execute format('drop policy %I on public.%I', g.policyname, t.tablename);
    end loop;

    for g in
      select role, cmd,
             bool_or(qual is null or qual = 'true') as qual_any_null, array_agg(distinct qual) filter (where qual is not null) as quals,
             bool_or(chk is null or chk = 'true')  as chk_any_null,  array_agg(distinct chk)  filter (where chk  is not null) as chks
      from _pol where tablename = t.tablename
      group by role, cmd
    loop
      v_name := left(t.tablename, 45) || '_' || lower(g.cmd)
                || case when g.role = 'authenticated' then '' else '_' || g.role end;
      -- a NULL condition means "no restriction" (true)
      v_using := case when g.cmd = 'INSERT' then null
                      when g.qual_any_null then 'true'
                      else '(' || array_to_string(g.quals, ') or (') || ')' end;
      v_check := case when g.cmd in ('SELECT', 'DELETE') then null
                      when g.chk_any_null then 'true'
                      else '(' || array_to_string(g.chks, ') or (') || ')' end;
      execute format('create policy %I on public.%I as permissive for %s to %s%s%s',
        v_name, t.tablename, g.cmd,
        case when g.role = 'public' then 'public' else quote_ident(g.role) end,
        case when v_using is not null then ' using (' || v_using || ')' else '' end,
        case when v_check is not null then ' with check (' || v_check || ')' else '' end);
    end loop;
  end loop;
end $$;
