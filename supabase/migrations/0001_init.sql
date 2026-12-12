-- Esquema inicial. Importes en unidades mínimas (centavos).
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 60)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  base_currency char(3) not null default 'ARS',
  created_by uuid not null references public.profiles(id)
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  share_income boolean not null default false,
  primary key (group_id, user_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  parent_id uuid references public.categories(id),
  name text not null check (length(name) between 1 and 60),
  sort int not null default 0,
  archived boolean not null default false,
  unique (group_id, id)
);

create table public.transactions (
  id uuid primary key,                       -- generado en el dispositivo (evita duplicados)
  group_id uuid not null references public.groups(id),
  user_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('expense','income','refund','transfer','saving','investment','card_payment','loan_in')),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'ARS',
  fx_rate numeric(18,6) check (fx_rate > 0), -- cotización congelada a la fecha
  category_id uuid,                          -- rubro principal (unidad del candado)
  subcategory_id uuid,
  description text not null default '',
  occurred_on date not null,
  payment_method text,
  status text not null default 'done' check (status in ('done','pending')),
  installments int check (installments between 1 and 120),
  version int not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (group_id, category_id) references public.categories(group_id, id),
  foreign key (group_id, subcategory_id) references public.categories(group_id, id)
);
create index on public.transactions (group_id, occurred_on);
create index on public.transactions (user_id, occurred_on);

create table public.unlock_consents (
  group_id uuid not null,
  category_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (group_id, category_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade,
  foreign key (group_id, category_id) references public.categories(group_id, id) on delete cascade
);

create table public.budgets (
  group_id uuid not null,
  category_id uuid not null,
  monthly_minor bigint not null check (monthly_minor > 0),
  primary key (group_id, category_id),
  foreign key (group_id, category_id) references public.categories(group_id, id) on delete cascade
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  target_minor bigint not null check (target_minor > 0),
  initial_minor bigint not null default 0 check (initial_minor >= 0),
  monthly_minor bigint check (monthly_minor >= 0),
  target_date date,
  priority int not null default 1
);

create table public.exchange_rates (
  currency char(3) not null,
  day date not null,
  sell numeric(18,6) not null check (sell > 0),
  source text not null,
  primary key (currency, day)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  tx_id uuid not null,
  action text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

-- ---------- funciones auxiliares ----------
create function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = auth.uid());
$$;

-- El detalle de un rubro se abre solo si TODOS los miembros actuales aceptaron.
create function public.category_unlocked(g uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select c is not null
    and (select count(*) from public.group_members m where m.group_id = g) >= 2
    and not exists (
      select 1 from public.group_members m
      where m.group_id = g and not exists (
        select 1 from public.unlock_consents u
        where u.group_id = g and u.category_id = c and u.user_id = m.user_id));
$$;

-- Si cambia la composición del grupo, se anulan todos los consentimientos.
create function public.reset_consents() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.unlock_consents where group_id = coalesce(new.group_id, old.group_id);
  return null;
end $$;
create trigger members_changed after insert or delete on public.group_members
  for each row execute function public.reset_consents();

create function public.tx_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.user_id <> old.user_id or new.group_id <> old.group_id then
    raise exception 'immutable column';
  end if;
  if new.version <> old.version + 1 then
    raise exception 'version conflict' using errcode = '40001';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger tx_guard before update on public.transactions
  for each row execute function public.tx_guard();

create function public.tx_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log(owner_id, tx_id, action, before, after)
  values (new.user_id, new.id, tg_op,
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return null;
end $$;
create trigger tx_audit after insert or update on public.transactions
  for each row execute function public.tx_audit();

create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.groups(name, created_by) values (p_name, auth.uid()) returning id into g;
  insert into public.group_members(group_id, user_id, role) values (g, auth.uid(), 'owner');
  return g;
end $$;

-- Totales del grupo. Solo semanas o meses completos, y nunca cruza persona x rubro,
-- para no permitir deducir compras sueltas acotando el período.
create function public.group_totals(p_group uuid, p_period text, p_anchor date)
returns table (dimension text, key uuid, kind text, total_base numeric, missing_fx bigint)
language plpgsql stable security definer set search_path = '' as $$
declare d_from date; d_to date;
begin
  if not public.is_member(p_group) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_period not in ('week','month') then raise exception 'invalid period'; end if;
  d_from := date_trunc(p_period, p_anchor::timestamp)::date;
  d_to := (d_from + ('1 ' || p_period)::interval)::date;
  return query
  with t as (
    select x.user_id, x.category_id, x.kind,
      case when x.currency = g.base_currency then x.amount_minor::numeric
           else x.amount_minor * x.fx_rate end as base
    from public.transactions x
    join public.groups g on g.id = x.group_id
    left join public.group_members m on m.group_id = x.group_id and m.user_id = x.user_id
    where x.group_id = p_group and x.deleted_at is null and x.status = 'done'
      and x.occurred_on >= d_from and x.occurred_on < d_to
      and (x.kind <> 'income' or x.user_id = auth.uid() or m.share_income)
  )
  select 'category', t.category_id, t.kind, coalesce(round(sum(t.base)),0), count(*) filter (where t.base is null)
    from t where t.kind in ('expense','refund') group by t.category_id, t.kind
  union all
  select 'user', t.user_id, t.kind, coalesce(round(sum(t.base)),0), count(*) filter (where t.base is null)
    from t group by t.user_id, t.kind;
end $$;

-- ---------- permisos ----------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.unlock_consents enable row level security;
alter table public.budgets enable row level security;
alter table public.goals enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.groups to authenticated;
grant update (name, base_currency) on public.groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant update (share_income) on public.group_members to authenticated;
grant select, insert, update on public.categories to authenticated;
grant select, insert, update on public.transactions to authenticated; -- sin delete: borrado lógico
grant select, insert, delete on public.unlock_consents to authenticated;
grant select, insert, update, delete on public.budgets, public.goals to authenticated;
grant select on public.exchange_rates, public.audit_log to authenticated;

create policy p_sel on public.profiles for select to authenticated using (
  id = auth.uid() or exists (select 1 from public.group_members m where m.user_id = profiles.id and public.is_member(m.group_id)));
create policy p_ins on public.profiles for insert to authenticated with check (id = auth.uid());
create policy p_upd on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy g_sel on public.groups for select to authenticated using (public.is_member(id));
create policy g_upd on public.groups for update to authenticated using (
  exists (select 1 from public.group_members m where m.group_id = groups.id and m.user_id = auth.uid() and m.role = 'owner'));

create function public.is_owner(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = auth.uid() and m.role = 'owner');
$$;

create policy m_sel on public.group_members for select to authenticated using (public.is_member(group_id));
create policy m_ins on public.group_members for insert to authenticated with check (public.is_owner(group_id));
create policy m_del on public.group_members for delete to authenticated using (user_id = auth.uid() or public.is_owner(group_id));
create policy m_upd on public.group_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy c_all on public.categories for all to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id));

create policy t_sel on public.transactions for select to authenticated using (
  user_id = auth.uid()
  or (deleted_at is null and public.is_member(group_id) and public.category_unlocked(group_id, category_id)
      -- además, el dueño del movimiento tiene que haber aceptado (protege a quien salió del grupo)
      and exists (select 1 from public.unlock_consents u where u.group_id = transactions.group_id
                  and u.category_id = transactions.category_id and u.user_id = transactions.user_id)));
create policy t_ins on public.transactions for insert to authenticated with check (user_id = auth.uid() and public.is_member(group_id));
create policy t_upd on public.transactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(group_id));

create policy u_sel on public.unlock_consents for select to authenticated using (public.is_member(group_id));
create policy u_ins on public.unlock_consents for insert to authenticated with check (user_id = auth.uid() and public.is_member(group_id));
create policy u_del on public.unlock_consents for delete to authenticated using (user_id = auth.uid());

create policy b_all on public.budgets for all to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id));
create policy go_all on public.goals for all to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id));
create policy x_sel on public.exchange_rates for select to authenticated using (true);
create policy a_sel on public.audit_log for select to authenticated using (owner_id = auth.uid());

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_member(uuid), public.is_owner(uuid), public.category_unlocked(uuid,uuid),
  public.create_group(text), public.group_totals(uuid,text,date) to authenticated;
