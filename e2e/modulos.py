"""Tarjetas, préstamos, calendario, informes, manual, panel y robot arrastrable."""
import sys, zipfile
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 780}, service_workers='block', accept_downloads=True)
    ctx.route('**/criptoya.com/**', lambda r: r.fulfill(json={'bna': {'ask': 1655, 'bid': 1605}}, headers={'access-control-allow-origin': '*'}))
    ctx.route('**/dolarapi.com/**', lambda r: r.abort())
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL)
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    btn = lambda n: pg.get_by_role('button', name=n, exact=True)
    field = lambda n: pg.get_by_role('dialog').get_by_label(n)
    def say(t): pg.get_by_label('Escribir movimiento').fill(t); pg.keyboard.press('Enter')
    say('gasté 8000 en el super en efectivo'); say('cobré 500000 de sueldo')
    say('compré una campera 60000 en 3 cuotas')
    # tarjetas
    nav('Objetivos'); btn('Tarjetas').click(); btn('Agregar tarjeta').click()
    field('Nombre').fill('Visa'); field('Límite').fill('500000'); btn('Guardar').click()
    btn('Agregar compra').click(); field('Qué es').fill('Heladera'); field('Importe total').fill('300000'); field('Cantidad de cuotas').fill('6'); btn('Guardar').click()
    expect(pg.locator('.page')).to_contain_text('Disponible $ 200.000')
    btn('A Visa').click(); btn('Guardar').click()
    expect(pg.locator('.page')).to_contain_text('Disponible $ 140.000')
    btn('Agregar préstamo').click(); field('Qué es').fill('Préstamo moto'); field('Capital recibido').fill('1000000'); field('Cantidad de cuotas').fill('12')
    field('Valor de cada cuota').fill('110000'); field('Primer vencimiento').fill('2026-12-14'); btn('Guardar').click()
    expect(pg.locator('.page')).to_contain_text('interés total $ 320.000')
    pg.screenshot(path=f'{SHOTS}/tarjetas.png')
    # calendario: gasto fijo, pagar, borrar el gasto lo deja pendiente
    btn('Calendario').click(); btn('Agregar gasto fijo').click(); field('Qué es').fill('Alquiler'); field('Importe').fill('250000'); field('Día de vencimiento').fill('20'); btn('Guardar').click()
    row = pg.locator('.lockline', has_text='Alquiler').first
    row.get_by_role('button', name='Pagar').click(); expect(row).to_contain_text('pagado')
    pg.screenshot(path=f'{SHOTS}/calendario.png')
    nav('Movimientos'); expect(pg.locator('.page')).to_contain_text('Alquiler')
    assert pg.locator('.page', has_text='campera').count() == 0, 'la compra convertida no debe quedar duplicada'
    # informes
    nav('Estadísticas')
    for label, ext in (('PDF', 'pdf'), ('Excel', 'xlsx')):
        with pg.expect_download(timeout=30000) as d: btn(label).click()
        path = f'{SHOTS}/informe.{ext}'; d.value.save_as(path)
        assert open(path, 'rb').read(4) == (b'%PDF' if ext == 'pdf' else b'PK\x03\x04')
    assert any('sheet2' in n for n in zipfile.ZipFile(f'{SHOTS}/informe.xlsx').namelist())
    # configuración: cotización BNA, manual y panel
    nav('Configuración'); expect(pg.locator('.page')).to_contain_text('Banco Nación')
    expect(pg.get_by_label('Dólar')).to_have_value('1655')
    with pg.expect_download() as d: pg.get_by_label('Descargar manual en PDF').click()
    d.value.save_as(f'{SHOTS}/manual-descargado.pdf'); assert open(f'{SHOTS}/manual-descargado.pdf', 'rb').read(4) == b'%PDF'
    pg.screenshot(path=f'{SHOTS}/config.png')
    btn('Panel de administración').click(); expect(pg.locator('.page')).to_contain_text('Primero creá la cuenta')
    # robot: arrastrar no abre; tocar sí; recuerda el lugar
    fab = pg.get_by_label('Abrir asistente'); a = fab.bounding_box()
    pg.mouse.move(a['x'] + 24, a['y'] + 24); pg.mouse.down(); pg.mouse.move(60, 200, steps=8); pg.wait_for_timeout(250); pg.mouse.up()
    assert pg.get_by_role('dialog').count() == 0; z = fab.bounding_box(); assert z['x'] < 80 and z['y'] < 220, z
    pg.reload(); z = pg.get_by_label('Abrir asistente').bounding_box(); assert z['x'] < 80 and z['y'] < 220, z
    pg.get_by_label('Abrir asistente').click(force=True); pg.get_by_label('Pregunta al asistente').fill('qué cuotas vencen'); btn('Preguntar').click()
    expect(pg.get_by_role('dialog')).to_contain_text('Préstamo moto')
    # robot: dólar, ayuda con botón para ir, y anotar
    def q(t): pg.get_by_label('Pregunta al asistente').fill(t); btn('Preguntar').click()
    q('¿a cuánto está el dólar?'); expect(pg.get_by_role('dialog')).to_contain_text('venta $ 1.655')
    q('anotá 5000 de pan en efectivo'); expect(pg.get_by_role('dialog')).to_contain_text('Anotado')
    q('¿dónde están los candados?'); btn('Ir a los candados →').click()
    expect(pg.get_by_role('button', name='Nosotros')).to_have_class('on')
    pg.get_by_label('Abrir asistente').click(force=True); q('donde pongo la clave de gemini'); btn('Ir al asistente →').click()
    expect(pg.get_by_label('Clave de API de Gemini')).to_be_visible()
    pg.get_by_label('Abrir asistente').click(force=True); q('hola'); btn('Borrar conversación').click()
    expect(pg.get_by_role('dialog')).to_contain_text('¿Cómo vamos este mes?'); btn('Cerrar').click()
    pg.get_by_label('Abrir asistente').click(force=True); pg.get_by_role('dialog').get_by_label('Cómo sacar la clave').click()
    guide = pg.get_by_role('dialog', name='Cómo sacar la clave')
    expect(guide.get_by_role('link', name='Ir a sacar la clave de Gemini')).to_have_attribute('href', 'https://aistudio.google.com/apikey')
    ctx.route('**/generativelanguage.googleapis.com/**', lambda r: r.fulfill(json={'candidates': [{'content': {'parts': [{'text': 'OK'}]}}]}, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}))
    guide.get_by_label('Pegar clave de Gemini').fill('clave-de-prueba'); guide.get_by_role('button', name='Probar').first.click()
    expect(guide).to_contain_text('La clave funciona')
    pg.screenshot(path=f'{SHOTS}/clave.png')
    guide.get_by_label('Cerrar').click(); pg.get_by_role('dialog').get_by_label('Cerrar').click()
    nav('Movimientos'); expect(pg.locator('.page')).to_contain_text('Pan')
    pg.screenshot(path=f'{SHOTS}/robot-anota.png')
    assert not errors, errors
    b.close()
print('PRUEBA DE MÓDULOS NUEVOS: OK')
