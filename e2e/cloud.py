"""Pantallas de cuenta, grupo y candados contra un Supabase SIMULADO (no prueba el servidor real)."""
import base64, json, sys
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
ME, OTHER, GROUP = '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '99999999-9999-4999-8999-999999999999'
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
jwt = lambda role: f"{b64({'alg': 'HS256', 'typ': 'JWT'})}.{b64({'role': role, 'sub': ME, 'exp': 4102444800})}.firma"
tables = {'categories': [], 'transactions': [], 'unlock_consents': [], 'shared_items': [], 'purged_txs': [], 'shop_items': []}
group = []

def fake(route):
    req = route.request; u = urlparse(req.url); path = u.path
    cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
    reply = lambda body, status=200: route.fulfill(status=status, json=body, headers=cors)
    if req.method == 'OPTIONS': return route.fulfill(status=204, headers=cors)
    user = {'id': ME, 'email': 'ana@ejemplo.com', 'aud': 'authenticated', 'user_metadata': {'name': 'Ana'}, 'app_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
    if path.startswith('/auth/v1/token'): return reply({'access_token': jwt('authenticated'), 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': 4102444800, 'user': user})
    if path.startswith('/auth/'): return reply(user)
    name = path.split('/rest/v1/')[1]
    if name == 'rpc/create_group': group.extend([ME, OTHER]); return reply(GROUP)
    if name == 'rpc/group_totals': return reply([{'dimension': 'user', 'key': ME, 'kind': 'expense', 'total_base': 500000, 'missing_fx': 0},
                                                 {'dimension': 'user', 'key': OTHER, 'kind': 'expense', 'total_base': 1500000, 'missing_fx': 0}])
    if name == 'rpc/purge_deleted':
        dead = [r for r in tables['transactions'] if r['deleted_at']]
        tables['purged_txs'].extend({'id': r['id']} for r in dead)
        tables['transactions'][:] = [r for r in tables['transactions'] if not r['deleted_at']]
        return reply(len(dead))
    if name == 'profiles': return reply([], 201)
    if name == 'groups': return reply([{'name': 'Casa'}])
    if name == 'group_members':
        if 'select=group_id' in u.query: return reply([{'group_id': GROUP}] if group else [])
        return reply([{'user_id': x, 'share_income': False, 'role': 'owner' if x == ME else 'member', 'profiles': {'display_name': 'Ana' if x == ME else 'Beto'}} for x in group])
    rows = tables[name]
    if req.method == 'GET': return reply(rows)
    if req.method == 'POST':
        body = req.post_data_json; new = body if isinstance(body, list) else [body]
        ids = {r.get('id') for r in rows}
        rows.extend(r for r in new if 'id' not in r or r['id'] not in ids); return reply([], 201)
    if req.method == 'PATCH':
        where = {k: unquote(v[3:]) for k, v in (x.split('=', 1) for x in u.query.split('&')) if v.startswith('eq.')}
        hit = [r for r in rows if all(str(r.get(k)) == v for k, v in where.items())]
        for r in hit: r.update(req.post_data_json)
        return reply([{'id': r['id']} for r in hit])
    if req.method == 'DELETE': rows.clear(); return reply([])
    return reply([])

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 780}, service_workers='block'); pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    ctx.route('https://demo.supabase.co/**', fake); ctx.route('**/dolarapi.com/**', lambda r: r.abort())
    pg.goto(URL)
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    pg.get_by_label('Escribir movimiento').fill('gasté 5000 en el super con débito'); pg.keyboard.press('Enter')
    nav('Configuración'); pg.get_by_text('Cuenta y sincronización').wait_for()
    pg.get_by_text('Servidor (ya configurado)').click()
    pg.get_by_label('URL del proyecto').fill('https://demo.supabase.co')
    pg.get_by_label('Clave pública').fill(jwt('service_role')); pg.get_by_role('button', name='Guardar servidor').click()
    expect(pg.locator('.page')).to_contain_text('clave SECRETA')
    pg.get_by_label('Clave pública').fill(jwt('anon')); pg.get_by_role('button', name='Guardar servidor').click()
    pg.get_by_label('Correo').fill('ana@ejemplo.com'); pg.get_by_label('Contraseña').fill('contraseña-larga')
    pg.get_by_role('button', name='Entrar').click()
    pg.get_by_role('button', name='Crear grupo').click()
    expect(pg.locator('.page')).to_contain_text('Grupo: Ana, Beto')
    assert len(tables['transactions']) == 1 and len(tables['categories']) > 50, 'no subió los datos'
    # objetivos y gastos fijos viajan; "Solo mío" cambia la marca en el servidor
    nav('Objetivos'); pg.get_by_role('button', name='Nuevo objetivo').click()
    pg.get_by_role('dialog').get_by_label('Importe deseado').fill('100000'); pg.get_by_role('dialog').get_by_role('button', name='Guardar').click()
    pg.wait_for_timeout(4500)
    assert [r['kind'] for r in tables['shared_items']] == ['goal'] and tables['shared_items'][0]['shared'], tables['shared_items']
    pg.get_by_role('button', name='Dejar de compartir').click(); expect(pg.get_by_role('button', name='Compartir con el grupo')).to_be_visible()
    pg.screenshot(path=f'{SHOTS}/compartir.png')
    # compras: la mía sube una sola vez y se ven los totales y la despensa de la otra persona
    month = pg.evaluate("new Date().toLocaleDateString('en-CA')")
    row = lambda id, kind, data: {'group_id': GROUP, 'id': id, 'kind': kind, 'owner_id': OTHER, 'shared': True, 'data': data, 'version': 1, 'deleted': False}
    tables['shop_items'] += [row('sum:x', 'summary', {'purchaseId': 'x', 'store': 'Libertad', 'date': month, 'totalMinor': 777700, 'cats': {'Limpieza': 777700}}),
                             row('ev:x:1', 'event', {'key': 'lavandina', 'name': 'Lavandina', 'type': 'compra', 'qty': 2, 'date': month, 'at': month})]
    nav('Inicio'); pg.get_by_role('button', name='Compras inteligentes').click()
    pg.get_by_label('Nombre del comercio').fill('Makro'); pg.keyboard.press('Enter')
    pg.get_by_label('Agregar producto').fill('yerba 2 x 5000'); pg.keyboard.press('Enter')
    pg.get_by_role('button', name='Finalizar compra').click(); pg.get_by_role('dialog').get_by_role('button', name='Confirmar').click()
    pg.wait_for_timeout(4500)
    mine = [r for r in tables['shop_items'] if r['owner_id'] != OTHER]
    assert sorted((r['kind'], r['shared']) for r in mine) == [('event', True), ('list', False), ('purchase', False), ('store', True), ('summary', True)], mine   # lo nuevo de la lista queda privado
    pg.locator('.segmented.tight').get_by_role('button', name='Despensa').click()
    expect(pg.locator('.shop')).to_contain_text('Lavandina'); expect(pg.locator('.shop')).to_contain_text('Yerba')
    nav('Estadísticas'); pg.get_by_role('button', name='Nosotros').click()
    expect(pg.locator('.page')).to_contain_text('Compras de los dos'); expect(pg.locator('.page')).to_contain_text('Libertad')
    pg.screenshot(path=f'{SHOTS}/compras-nosotros.png')
    assert len(tables['shop_items']) == 7 and len(tables['transactions']) == 2, tables['shop_items']
    # restablecer: con contraseña, borra lo mío en el servidor
    nav('Configuración'); pg.get_by_role('button', name='Restablecer todo').click()
    sheet = pg.get_by_role('dialog', name='Restablecer todo')
    sheet.get_by_label('Contraseña de tu cuenta').fill('clave-de-prueba-123')
    sheet.get_by_role('button', name='Borrar todo lo mío').click(); sheet.get_by_role('button', name='¿Seguro?').click()
    expect(sheet).to_contain_text('quedó en cero', timeout=15000)
    assert all(r['deleted_at'] for r in tables['transactions'] if r['user_id'] == tables['shared_items'][0]['owner_id']), tables['transactions']
    assert all(r['deleted'] for r in tables['shared_items']), tables['shared_items']
    assert all(r['deleted'] == (r['owner_id'] != OTHER) for r in tables['shop_items']), tables['shop_items']
    box = sheet.get_by_label('Borrar también los eliminados')
    assert not box.is_checked() and sheet.get_by_label('Volvé a escribir').count() == 0, 'la casilla arranca sin marcar'
    pg.screenshot(path=f'{SHOTS}/reset.png')
    box.check(); sheet.get_by_label('Volvé a escribir').fill('clave-de-prueba-123')
    sheet.get_by_role('button', name='Borrar para siempre').click()
    assert len(tables['transactions']) == 2, 'con un solo toque no borra'
    sheet.get_by_role('button', name='¿Seguro?').click()
    expect(sheet).to_contain_text('se borraron para siempre', timeout=15000)
    assert not tables['transactions'] and len(tables['purged_txs']) == 2, tables
    pg.screenshot(path=f'{SHOTS}/purga.png'); sheet.get_by_label('Cerrar').click()
    nav('Movimientos'); pg.get_by_role('button', name='Ver eliminados').click()
    nav('Movimientos'); expect(pg.locator('.page')).to_contain_text('No hay movimientos')
    nav('Estadísticas'); pg.get_by_role('button', name='Nosotros').click()
    expect(pg.locator('.page')).to_contain_text('20.000')
    line = pg.locator('.lockline', has_text='Alimentación')
    expect(line).to_contain_text('Cerrado'); line.get_by_role('button', name='Pedir').click()
    expect(line).to_contain_text('Esperando al otro')
    pg.screenshot(path=f'{SHOTS}/8-candados.png')
    nav('Configuración'); pg.get_by_role('button', name='Panel de administración').click()
    expect(pg.locator('.page')).to_contain_text('Administrador')
    expect(pg.get_by_role('button', name='Quitar')).to_have_count(1)
    pg.screenshot(path=f'{SHOTS}/9-panel.png', full_page=True)
    assert not errors, errors
    b.close()
print('PRUEBA DE CUENTA Y CANDADOS (servidor simulado): OK')
