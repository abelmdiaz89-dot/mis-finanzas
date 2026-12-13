"""Medio de pago, cuenta de la tarjeta, deuda anterior, pagar resumen y categoría nueva."""
import sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 780}, service_workers='block').new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/criptoya.com/**', lambda r: r.abort()); pg.route('**/dolarapi.com/**', lambda r: r.abort())
    pg.goto(URL)
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    btn = lambda n: pg.get_by_role('button', name=n, exact=True)
    field = lambda n: pg.get_by_role('dialog').get_by_label(n)
    def say(t): pg.get_by_label('Escribir movimiento').fill(t); pg.keyboard.press('Enter')
    say('cobré 500000 de sueldo')
    nav('Objetivos'); btn('Tarjetas').click()
    for name in ('Visa', 'Naranja'):
        btn('Agregar tarjeta').click(); field('Nombre').fill(name); field('Límite').fill('500000'); btn('Guardar').click()
    # deuda que ya tenía
    btn('Cargar deuda anterior').first.click(); field('Cuánto pagás por cuota').fill('40000'); field('Cuotas que te faltan').fill('2'); btn('Guardar').click()
    expect(pg.locator('.page')).to_contain_text('Disponible $ 420.000')
    nav('Inicio')
    # no dice cómo pagó: pregunta y no anota hasta responder
    say('gasté 9000 en pan'); expect(pg.locator('.ask')).to_contain_text('¿Cómo lo pagaste?'); expect(pg.locator('.record')).to_have_count(1)
    pg.screenshot(path=f'{SHOTS}/medio.png')
    say('en efectivo'); expect(pg.locator('.record')).to_have_count(2); expect(pg.locator('.record').last).to_contain_text('Efectivo')
    # tarjeta sin decir cuál, con dos cargadas
    say('compré una campera 60000 con tarjeta en 3 cuotas'); expect(pg.locator('.ask')).to_contain_text('¿Con qué tarjeta fue?')
    btn('💳 Visa').click(); expect(pg.locator('.planrec')).to_contain_text('Anotado en Visa'); expect(pg.locator('.planrec')).to_contain_text('3 cuotas')
    # nombrando la tarjeta no pregunta
    say('gasté 10000 en el super con la naranja'); expect(pg.locator('.planrec')).to_have_count(2); expect(pg.locator('.ask')).to_have_count(0)
    pg.screenshot(path=f'{SHOTS}/compra-tarjeta.png')
    nav('Estadísticas'); expect(pg.locator('.tiles')).to_contain_text('9.000')
    expect(pg.locator('.page')).to_contain_text('Ingresos menos lo ya pagado: $\xa0491.000')
    pg.screenshot(path=f'{SHOTS}/saldo.png')
    # pagar el resumen recién descuenta
    nav('Objetivos'); btn('Tarjetas').click()
    visa = pg.locator('.card', has_text='Visa').first
    visa.get_by_role('button', name='Pagar resumen').click(); visa.get_by_role('button', name='¿Seguro?').click()
    expect(visa).to_contain_text('Disponible $ 420.000')
    pg.screenshot(path=f'{SHOTS}/resumen.png', full_page=True)
    nav('Estadísticas'); expect(pg.locator('.tiles')).to_contain_text('69.000')   # 9000 + 40000 + 20000
    # categoría nueva desde Configuración, y el chat la reconoce
    nav('Configuración'); pg.get_by_text('Categorías (agregar o cambiar)').click()
    pg.get_by_label('Nueva categoría').fill('Veterinaria'); btn('Agregar').click()
    expect(pg.locator('.addcat')).to_contain_text('Agregada: Veterinaria'); pg.screenshot(path=f'{SHOTS}/categoria.png')
    nav('Inicio'); say('gasté 3000 en veterinaria con débito'); expect(pg.locator('.record').last).to_contain_text('Veterinaria')
    assert not errors, errors
    b.close()
print('PRUEBA DE PAGOS Y TARJETAS: OK')
