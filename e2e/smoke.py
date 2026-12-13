"""Prueba de punta a punta en un navegador móvil. Uso: npm run build && npm run preview (otra consola) y python3 e2e/smoke.py"""
import json, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 780}, locale='es-AR', accept_downloads=True)
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/dolarapi.com/**', lambda r: r.abort())  # sin depender de internet
    pg.goto(URL)
    box = pg.get_by_label('Escribir movimiento')
    def say(t):
        box.fill(t); box.press('Enter')
    say('Cobré 1.200.000 de sueldo')
    say('Gasté 7000 en huevos, 5000 en verduras y 70000 en nafta')
    expect(pg.locator('.ask')).to_contain_text('pagaste estos gastos'); pg.get_by_role('button', name='Efectivo', exact=True).click()
    expect(pg.locator('.record')).to_have_count(4)
    say('nafta 70')
    pg.get_by_role('button', name='$ 70.000', exact=True).click()
    pg.get_by_role('button', name='Efectivo', exact=True).click()
    expect(pg.locator('.record')).to_have_count(5)
    say('gasté en ropa')
    expect(pg.locator('.record')).to_have_count(5)
    pg.screenshot(path=f'{SHOTS}/1-chat.png')
    # editar
    pg.locator('.record').nth(1).click()
    dlg = pg.get_by_role('dialog')
    dlg.get_by_label('Importe').fill('7500'); dlg.get_by_role('button', name='Guardar').click()
    expect(pg.locator('.record').nth(1)).to_contain_text('7.500')
    # persistencia
    pg.wait_for_timeout(500)   # deja terminar el guardado antes de recargar
    pg.reload(); expect(pg.locator('.record')).to_have_count(5)
    # eliminar (dos toques)
    pg.locator('.record').last.click()
    pg.get_by_role('button', name='Eliminar').click(); pg.get_by_role('button', name='¿Seguro?').click()
    expect(pg.locator('.record')).to_have_count(4)
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    nav('Movimientos'); expect(pg.locator('.list li')).to_have_count(4)
    nav('Estadísticas')
    expect(pg.locator('.tiles')).to_contain_text('82.500')   # 7500+5000+70000
    expect(pg.locator('.tiles')).to_contain_text('1.117.500')
    pg.screenshot(path=f'{SHOTS}/2-stats.png')
    pg.get_by_role('button', name='Semana').click()
    expect(pg.locator('.bars button')).to_have_count(7); expect(pg.locator('.page')).to_contain_text('día por día')
    pg.screenshot(path=f'{SHOTS}/semana.png', full_page=True)
    pg.get_by_role('button', name='Mes', exact=True).click()
    expect(pg.locator('.page')).to_contain_text('semana por semana'); expect(pg.locator('.page')).to_contain_text('últimos 6 meses')
    pg.screenshot(path=f'{SHOTS}/mes.png', full_page=True)
    pg.locator('.legend button').first.click(); expect(pg.locator('.list li')).to_have_count(1)
    nav('Objetivos')
    pg.get_by_role('button', name='Nuevo objetivo').click()
    pg.get_by_role('dialog').get_by_label('Importe deseado').fill('600000')
    pg.get_by_role('dialog').get_by_label('Aporte mensual').fill('50000')
    pg.get_by_role('dialog').get_by_role('button', name='Guardar').click()
    expect(pg.locator('.page')).to_contain_text('12 mes')
    pg.get_by_label('Límite mensual').fill('10000'); pg.get_by_role('button', name='Fijar límite').click()
    expect(pg.locator('.page')).to_contain_text('100%')
    pg.screenshot(path=f'{SHOTS}/3-goals.png', full_page=True)
    nav('Configuración')
    with pg.expect_download() as d:
        pg.get_by_role('button', name='Exportar a Excel (CSV)').click()
    csv = open(d.value.path(), encoding='utf-8-sig').read(); assert 'Combustible' in csv, csv
    pg.get_by_role('button', name='Oscuro').click()
    nav('Inicio'); pg.screenshot(path=f'{SHOTS}/4-dark.png')
    # sin conexión: la app abre y registra
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)'); pg.wait_for_timeout(800)
    ctx.set_offline(True); pg.reload()
    say('gasté 1500 en peaje'); pg.get_by_role('button', name='Efectivo', exact=True).click(); expect(pg.locator('.record')).to_have_count(5)
    ctx.set_offline(False)
    # menú: Inicio al medio
    expect(pg.locator('nav button').nth(2)).to_contain_text('Inicio')
    expect(pg.locator('nav button').nth(0)).to_contain_text('Estadísticas')
    # plata del mes y aviso al cruzar un nivel
    nav('Objetivos'); pg.get_by_label('Plata del mes').fill('100000'); pg.locator('form:has([aria-label="Plata del mes"]) button').click()
    expect(pg.locator('.alert')).to_contain_text('Queda')
    pg.locator('.alert').click()
    nav('Inicio'); say('gasté 20000 en ropa'); pg.get_by_role('button', name='Efectivo', exact=True).click(); expect(pg.locator('.alert')).to_contain_text('Te quedaste sin plata')
    pg.screenshot(path=f'{SHOTS}/6-alerta.png'); pg.locator('.alert').click()
    # robot disponible en otra sección, responde con las reglas
    nav('Estadísticas'); pg.get_by_label('Abrir asistente').click(force=True)
    pg.get_by_label('Pregunta al asistente').fill('¿cuánto me queda?'); pg.get_by_role('button', name='Preguntar').click()
    expect(pg.get_by_role('dialog')).to_contain_text("No queda plata")
    expect(pg.get_by_role('dialog')).to_contain_text('Reglas')
    pg.screenshot(path=f'{SHOTS}/7-robot.png'); pg.get_by_role('button', name='Cerrar').click()
    # borrar el chat no borra movimientos
    nav('Inicio'); pg.get_by_label('Limpiar chat').click(); pg.get_by_label('Tocar de nuevo para limpiar el chat').click()
    expect(pg.locator('.bubble')).to_have_count(0)
    nav('Movimientos'); expect(pg.locator('.list li')).to_have_count(6)
    # selección automática: wifi -> Gemini (respuesta simulada), datos -> teléfono/reglas
    sent = []
    def gemini(route):
        sent.append(route.request.post_data)
        route.fulfill(json={'candidates': [{'content': {'parts': [{'text': 'Respuesta simulada'}]}}]})
    pg.route('**/generativelanguage.googleapis.com/**', gemini)
    pg.evaluate("Object.defineProperty(navigator,'connection',{value:{type:'wifi'},configurable:true})")
    nav('Configuración'); pg.get_by_label('Clave de API de Gemini').fill('clave-de-prueba')
    expect(pg.locator('.page')).to_contain_text('Ahora respondería: Gemini')
    def question(t):
        pg.get_by_label('Abrir asistente').click(force=True); pg.get_by_label('Pregunta al asistente').fill(t)
        pg.get_by_role('button', name='Preguntar').click()
    question('¿cuánto gasté este mes?')
    expect(pg.get_by_role('dialog')).to_contain_text('Respuesta simulada')
    assert 'peaje' not in sent[0].lower() and 'DATOS' in sent[0], 'no deben viajar descripciones'
    pg.get_by_role('button', name='Cerrar').click()
    pg.evaluate("Object.defineProperty(navigator,'connection',{value:{type:'cellular'},configurable:true})")
    question('¿cuánto gasté?'); expect(pg.get_by_role('dialog')).to_contain_text('datos móviles'); assert len(sent) == 1
    pg.get_by_role('button', name='Cerrar').click()
    with pg.expect_download() as d:
        pg.get_by_role('button', name='Guardar copia de seguridad').click()
    assert 'clave-de-prueba' not in open(d.value.path()).read()
    # computadora
    pg.set_viewport_size({'width': 1200, 'height': 750}); nav('Estadísticas'); pg.screenshot(path=f'{SHOTS}/5-desktop.png')
    assert not errors, errors
    b.close()
print('PRUEBA DE NAVEGADOR: OK')
