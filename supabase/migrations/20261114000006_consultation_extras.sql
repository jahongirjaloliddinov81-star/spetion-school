-- Seat counts for consultation sessions (students cannot see other students' bookings)
create or replace function public.consultation_seats(p_slots uuid[])
returns table (slot_id uuid, taken int)
language sql stable security definer set search_path = '' as $$
  select s.id, (select count(*)::int from public.consultation_bookings b where b.slot_id = s.id)
    from public.consultation_slots s where s.id = any (p_slots)
$$;
revoke all on function public.consultation_seats(uuid[]) from public, anon;
grant execute on function public.consultation_seats(uuid[]) to authenticated;

-- Tell booked students when a teacher cancels a session
create or replace function private.on_slot_cancelled() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.is_cancelled and not old.is_cancelled then
    for r in select student_id from public.consultation_bookings where slot_id = new.id loop
      perform private.notify(r.student_id, 'consultation', to_char(new.starts_at at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI'), 'cancelled', '/portal/consultations');
    end loop;
  end if;
  return new;
end $$;
create trigger slot_cancel_notify after update on public.consultation_slots for each row execute function private.on_slot_cancelled();
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;
