-- Objetivos, presupuestos, tarjetas, préstamos y gastos fijos sincronizados.
-- Cada fila es compartida (la ven y editan los miembros) o "solo mía" (la ve únicamente quien la creó).
create table public.shared_items (
  group_id uuid not null references public.groups(id) on delete cascade,
  id text not null check (length(id) between 1 and 80),
  kind text not null check (kind in ('goal','budget','card','plan','fixed')),
  owner_id uuid not null references public.profiles(id),
  shared boolean not null default true,
  data jsonb not null check (pg_column_size(data) < 20000),
  version int not null default 1,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (group_id, id)
);

create function public.item_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.group_id <> old.group_id or new.owner_id <> old.owner_id or new.kind <> old.kind then
    raise exception 'immutable column';
  end if;
  if new.shared <> old.shared and old.owner_id <> auth.uid() then
    raise exception 'only the owner can change privacy' using errcode = '42501';
  end if;
  if new.version <> old.version + 1 then
    raise exception 'version conflict' using errcode = '40001';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger item_guard before update on public.shared_items
  for each row execute function public.item_guard();
revoke execute on function public.item_guard() from public, anon, authenticated;

alter table public.shared_items enable row level security;
revoke all on public.shared_items from anon, authenticated;
grant select, insert, update on public.shared_items to authenticated;
create policy i_sel on public.shared_items for select to authenticated
  using (public.is_member(group_id) and (shared or owner_id = auth.uid()));
create policy i_ins on public.shared_items for insert to authenticated
  with check (public.is_member(group_id) and owner_id = auth.uid());
create policy i_upd on public.shared_items for update to authenticated
  using (public.is_member(group_id) and (shared or owner_id = auth.uid()))
  with check (public.is_member(group_id) and (shared or owner_id = auth.uid()));
