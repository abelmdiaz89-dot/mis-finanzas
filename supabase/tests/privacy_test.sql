\set ON_ERROR_STOP on
\set QUIET on
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
\set C '33333333-3333-3333-3333-333333333333'
insert into auth.users values (:'A'), (:'B'), (:'C');
insert into public.profiles values (:'A','Ana'), (:'B','Beto'), (:'C','Carla');

create function public.check_eq(label text, got bigint, want bigint) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FALLA %: se obtuvo %, se esperaba %', label, got, want; end if;
  raise notice 'OK %', label;
end $$;
create function public.must_fail(label text, q text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute q; get diagnostics n = row_count;
  exception when others then raise notice 'OK % (rechazado: %)', label, sqlerrm; return;
  end;
  if n = 0 then raise notice 'OK % (0 filas afectadas)', label; return; end if;
  raise exception 'FALLA %: la operación fue permitida', label;
end $$;
grant execute on function public.check_eq(text,bigint,bigint), public.must_fail(text,text) to authenticated, anon;

set role authenticated;
select set_config('request.jwt.claim.sub', :'A', false) \g /dev/null
select public.create_group('Casa') as g \gset
insert into public.group_members(group_id,user_id) values (:'g', :'B');
insert into public.categories(id,group_id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001',:'g','Alimentación'),
 ('aaaaaaaa-0000-0000-0000-000000000002',:'g','Salud');
\set food 'aaaaaaaa-0000-0000-0000-000000000001'
\set health 'aaaaaaaa-0000-0000-0000-000000000002'
insert into public.transactions(id,group_id,user_id,kind,amount_minor,category_id,occurred_on,description) values
 ('bbbbbbbb-0000-0000-0000-000000000001',:'g',:'A','expense',4500000,:'food','2026-12-07','super'),
 ('bbbbbbbb-0000-0000-0000-000000000002',:'g',:'A','income',100000000,null,'2026-12-07','sueldo');

select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
insert into public.transactions(id,group_id,user_id,kind,amount_minor,category_id,occurred_on,description) values
 ('bbbbbbbb-0000-0000-0000-000000000003',:'g',:'B','expense',1500000,:'health','2026-12-08','farmacia'),
 ('bbbbbbbb-0000-0000-0000-000000000004',:'g',:'B','expense',1200000,:'food','2026-12-08','verdulería');

select public.check_eq('B no ve movimientos de A', count(*), 0) from public.transactions where user_id = :'A' \g /dev/null
select public.check_eq('B ve el total del rubro (A+B)', sum(total_base)::bigint, 5700000)
  from public.group_totals(:'g','month','2026-12-01') where dimension='category' and key=:'food' \g /dev/null
select public.check_eq('ingreso de A no compartido', count(*), 0)
  from public.group_totals(:'g','month','2026-12-01') where kind='income' \g /dev/null
select public.check_eq('B no ve la auditoría de A', count(*), 0) from public.audit_log where owner_id = :'A' \g /dev/null
select public.must_fail('B no edita lo de A', 'update public.transactions set amount_minor=1, version=version+1 where id=''bbbbbbbb-0000-0000-0000-000000000001''') \g /dev/null
select public.must_fail('B no crea a nombre de A', format('insert into public.transactions(id,group_id,user_id,kind,amount_minor,occurred_on) values (gen_random_uuid(),%L,%L,''expense'',1,''2026-12-08'')', :'g', :'A')) \g /dev/null
select public.must_fail('B no acepta el candado por A', format('insert into public.unlock_consents values (%L,%L,%L)', :'g', :'food', :'A')) \g /dev/null
select public.must_fail('no hay borrado físico', 'delete from public.transactions') \g /dev/null
select public.must_fail('versión vieja rechazada', 'update public.transactions set description=''x'' where id=''bbbbbbbb-0000-0000-0000-000000000003''') \g /dev/null
select public.must_fail('identificador repetido no duplica', format('insert into public.transactions(id,group_id,user_id,kind,amount_minor,occurred_on) values (''bbbbbbbb-0000-0000-0000-000000000003'',%L,%L,''expense'',1,''2026-12-08'')', :'g', :'B')) \g /dev/null

-- candado
insert into public.unlock_consents values (:'g', :'food', :'B');
select public.check_eq('con una sola aceptación sigue cerrado', count(*), 0) from public.transactions where user_id = :'A' \g /dev/null
select set_config('request.jwt.claim.sub', :'A', false) \g /dev/null
insert into public.unlock_consents values (:'g', :'food', :'A');
select public.check_eq('con ambas, A ve Alimentación de B', count(*), 1) from public.transactions where user_id = :'B' \g /dev/null
select public.check_eq('pero no ve Salud de B', count(*), 0) from public.transactions where user_id = :'B' and category_id = :'health' \g /dev/null
select public.must_fail('A no puede editar lo de B aunque lo vea', 'update public.transactions set version=version+1 where id=''bbbbbbbb-0000-0000-0000-000000000004''') \g /dev/null
delete from public.unlock_consents where user_id = :'A';
select public.check_eq('uno solo puede volver a cerrar', count(*), 0) from public.transactions where user_id = :'B' \g /dev/null
insert into public.unlock_consents values (:'g', :'food', :'A');

-- intento de abuso: el dueño saca a B y agrega otra cuenta para leer su historial
delete from public.group_members where group_id = :'g' and user_id = :'B';
insert into public.group_members(group_id,user_id) values (:'g', :'C');
select set_config('request.jwt.claim.sub', :'C', false) \g /dev/null
insert into public.unlock_consents values (:'g', :'food', :'C');
select set_config('request.jwt.claim.sub', :'A', false) \g /dev/null
insert into public.unlock_consents values (:'g', :'food', :'A') on conflict do nothing;
select public.check_eq('cambiar miembros no expone el historial de B', count(*), 0) from public.transactions where user_id = :'B' \g /dev/null
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select public.check_eq('B conserva acceso a lo suyo', count(*), 2) from public.transactions where user_id = :'B' \g /dev/null
select public.must_fail('quien salió no lee totales', format('select * from public.group_totals(%L,''month'',''2026-12-01'')', :'g')) \g /dev/null
reset role;
set role anon;
select public.must_fail('sin sesión no se lee nada', 'select * from public.transactions') \g /dev/null
reset role;

-- invitaciones
set role authenticated;
select set_config('request.jwt.claim.sub', :'A', false) \g /dev/null
select public.create_invite(:'g') as code \gset
select set_config('request.jwt.claim.sub', :'B', false) \g /dev/null
select public.must_fail('quien no es dueño no invita', format('select public.create_invite(%L)', :'g')) \g /dev/null
select public.must_fail('no se pueden listar los códigos', 'select * from public.invites') \g /dev/null
select public.must_fail('código inventado', 'select public.join_group(''NOEXISTE00'')') \g /dev/null
select public.join_group(:'code') as joined \gset
select public.check_eq('con el código entra al grupo', count(*), 1) from public.group_members where user_id = :'B' and group_id = :'g' \g /dev/null
select set_config('request.jwt.claim.sub', :'C', false) \g /dev/null
select public.must_fail('el código sirve una sola vez', format('select public.join_group(%L)', :'code')) \g /dev/null
reset role;
