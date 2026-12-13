-- Borrado definitivo de los movimientos que uno mismo ya eliminó.
-- Queda solo el identificador (sin ningún dato) para que otro teléfono no los vuelva a subir.
create table public.purged_txs (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  purged_at timestamptz not null default now()
);
alter table public.purged_txs enable row level security;
revoke all on public.purged_txs from anon, authenticated;
grant select on public.purged_txs to authenticated;
create policy pu_sel on public.purged_txs for select to authenticated using (user_id = auth.uid());

create function public.tx_purged() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.purged_txs p where p.id = new.id) then raise exception 'purged'; end if;
  return new;
end $$;
create trigger tx_purged before insert on public.transactions
  for each row execute function public.tx_purged();

create function public.purge_deleted() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.purged_txs(id, user_id)
    select t.id, t.user_id from public.transactions t where t.user_id = auth.uid() and t.deleted_at is not null
    on conflict (id) do nothing;
  delete from public.audit_log a using public.purged_txs p
    where p.id = a.tx_id and p.user_id = auth.uid() and a.owner_id = auth.uid();
  delete from public.transactions t where t.user_id = auth.uid() and t.deleted_at is not null;
  get diagnostics n = row_count;
  update public.shared_items s set data = '{}'::jsonb, version = s.version + 1
    where s.owner_id = auth.uid() and s.deleted and s.data <> '{}'::jsonb;
  return n;
end $$;

revoke execute on function public.tx_purged() from public, anon, authenticated;
revoke execute on function public.purge_deleted() from public, anon;
grant execute on function public.purge_deleted() to authenticated;
