-- Compras inteligentes: compras (detalle), totales por comercio, stock, listas, comercios y nombres unidos.
-- Cada fila es compartida o "solo mía", igual que shared_items. Tabla aparte para no romper versiones anteriores.
create table public.shop_items (
  group_id uuid not null references public.groups(id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  kind text not null check (kind in ('purchase','summary','event','list','store','alias')),
  owner_id uuid not null references public.profiles(id),
  shared boolean not null default false,
  data jsonb not null check (pg_column_size(data) < 100000),
  version int not null default 1,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (group_id, id)
);

create trigger item_guard before update on public.shop_items
  for each row execute function public.item_guard();

alter table public.shop_items enable row level security;
revoke all on public.shop_items from anon, authenticated;
grant select, insert, update on public.shop_items to authenticated;
create policy s_sel on public.shop_items for select to authenticated
  using (public.is_member(group_id) and (shared or owner_id = auth.uid()));
create policy s_ins on public.shop_items for insert to authenticated
  with check (public.is_member(group_id) and owner_id = auth.uid());
-- El detalle y el total de una compra solo los cambia su dueño; despensa, lista y nombres son del hogar.
create policy s_upd on public.shop_items for update to authenticated
  using (public.is_member(group_id) and (owner_id = auth.uid() or (shared and kind not in ('purchase','summary'))))
  with check (public.is_member(group_id) and (owner_id = auth.uid() or (shared and kind not in ('purchase','summary'))));
