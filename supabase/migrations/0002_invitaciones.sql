-- Invitación por código y vínculo de aportes con objetivos.
alter table public.transactions add column goal_ref text;

create table public.invites (
  code text primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references public.profiles(id)
);
alter table public.invites enable row level security;          -- sin políticas: solo se usa por las funciones
revoke all on public.invites from anon, authenticated;

create function public.create_invite(p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not public.is_owner(p_group) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.invites(code, group_id, expires_at) values (c, p_group, now() + interval '48 hours');
  return c;
end $$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update public.invites set used_by = auth.uid()
    where code = upper(trim(p_code)) and used_by is null and expires_at > now()
    returning group_id into g;
  if g is null then raise exception 'codigo invalido o vencido'; end if;
  insert into public.group_members(group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

revoke execute on function public.create_invite(uuid), public.join_group(text) from public, anon;
grant execute on function public.create_invite(uuid), public.join_group(text) to authenticated;
