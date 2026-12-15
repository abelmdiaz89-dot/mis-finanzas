"""Compras inteligentes: los casos pedidos (compra, compras extra, relevamiento, recomendación, gastos sin duplicar)."""
import datetime as dt, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
def day(s): return dt.datetime.fromisoformat(s + 'T12:00:00')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 780}, service_workers='block').new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/criptoya.com/**', lambda r: r.abort()); pg.route('**/dolarapi.com/**', lambda r: r.abort())
    pg.clock.set_fixed_time(day('2026-01-10'))
    pg.goto(URL)
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    btn = lambda n: pg.get_by_role('button', name=n, exact=True)
    tab = lambda n: pg.locator('.segmented.tight').get_by_role('button', name=n, exact=True).click()
    dialog = pg.get_by_role('dialog')
    def add(text):
        pg.get_by_label('Agregar producto').fill(text); pg.keyboard.press('Enter')
    def finish(method=None):
        btn('Finalizar compra').click()
        if method: dialog.get_by_label('Medio de pago').select_option(method)
        btn('Confirmar').click(); expect(dialog).to_have_count(0)
    def start(store):
        pg.get_by_label('Nombre del comercio').fill(store); pg.keyboard.press('Enter')
    def buy(store, lines, method=None):
        start(store)
        for l in lines: add(l)
        finish(method)

    # carrito arriba a la izquierda, a la altura del tacho
    cart = btn('Compras inteligentes'); box = cart.bounding_box(); assert box['x'] < 40, box
    pg.get_by_label('Escribir movimiento').fill('cobré 500000 de sueldo'); pg.keyboard.press('Enter')
    trash = btn('Limpiar chat').bounding_box(); assert abs(trash['y'] - cart.bounding_box()['y']) < 6 and trash['x'] > 300
    pg.screenshot(path=f'{SHOTS}/carrito.png')
    cart.click()

    # PRUEBA 1: compra inicial, con pago combinado
    expect(pg.locator('.shop')).not_to_contain_text('Chango Más')          # sin lista precargada
    start('gómez pardo')
    for l in ('yerba 4 x 5000', 'edulcorante 5 x 2500', 'papel higiénico 3 x 6000'): add(l)
    expect(pg.locator('.total')).to_contain_text('50.500')
    pg.screenshot(path=f'{SHOTS}/compra.png')
    assert pg.get_by_label('Agregar producto').bounding_box()['y'] > 620, 'la barra va abajo'
    assert btn('Finalizar compra').bounding_box()['y'] < pg.get_by_label('Agregar producto').bounding_box()['y']
    expect(pg.locator('.total')).not_to_contain_text('Gómez'); btn('Comercio: Gómez Pardo').click(); expect(pg.locator('.total')).to_contain_text('12 producto')
    pg.wait_for_timeout(500); pg.reload()                                   # el borrador sobrevive
    btn('Compras inteligentes').click(); expect(pg.locator('.total')).to_contain_text('50.500')
    btn('Finalizar compra').click(); btn('+ Pago combinado').click()
    dialog.get_by_label('Importe').nth(0).fill('20000'); dialog.get_by_label('Importe').nth(1).fill('10000')
    btn('Confirmar').click(); expect(dialog).to_contain_text('tienen que sumar')
    dialog.get_by_label('Importe').nth(1).fill('30500'); dialog.get_by_label('Pago 2').select_option('Débito')
    pg.screenshot(path=f'{SHOTS}/confirmar.png')
    btn('Confirmar').click(); expect(dialog).to_have_count(0)

    # PRUEBA 2: 3 paquetes más de yerba en otros comercios
    pg.clock.set_fixed_time(day('2026-02-15')); pg.reload(); btn('Compras inteligentes').click()
    buy('Carrefour', ['yerba 2 x 4800'])
    pg.clock.set_fixed_time(day('2026-03-20')); pg.reload()
    pg.get_by_label('Escribir movimiento').fill('Compré 1 paquete de yerba en el almacén'); pg.keyboard.press('Enter')
    expect(pg.locator('.record').last).to_contain_text('Despensa')

    # PRUEBA 3: relevamiento cuatro meses después
    pg.clock.set_fixed_time(day('2026-05-10')); pg.reload(); btn('Compras inteligentes').click(); tab('Despensa')
    btn('Relevar stock antes de comprar').click()
    btn('120 días').click()
    dialog.get_by_label('Cuánto queda de Yerba').fill('2'); dialog.get_by_label('Cuánto queda de Edulcorante').fill('2')
    dialog.locator('.survey', has_text='Papel higiénico').get_by_role('button', name='Agotado').click()
    expect(dialog.locator('.survey', has_text='Yerba')).to_contain_text('comprá 3')
    pg.screenshot(path=f'{SHOTS}/relevar.png')
    btn('Guardar relevamiento (3)').click()

    # PRUEBA 4: qué comprar para otros cuatro meses
    tab('Qué comprar'); btn('Período: 30 días').click(); btn('120 días').click(); expect(pg.locator('.shop')).not_to_contain_text('15 días')   # el selector se cierra y las recomendaciones están plegadas
    tip = lambda n: pg.locator('.shop .tip', has_text=n).last
    expect(pg.locator('details.advice')).not_to_have_attribute('open', ''); pg.locator('details.advice summary').click()
    expect(tip('Yerba').locator('strong')).to_have_text('3')
    expect(tip('Edulcorante').locator('strong')).to_have_text('1')
    expect(tip('Papel higiénico').locator('strong')).to_have_text('3')
    expect(tip('Yerba')).to_contain_text('3 compras (7)')
    btn('Armar la lista con esto').click(); expect(pg.locator('.shop')).to_contain_text('Yerba × 3')
    pg.screenshot(path=f'{SHOTS}/que-comprar.png', full_page=True)
    # lo que se carga en la compra completa la lista de Qué comprar
    nav('Estadísticas'); btn('Nosotros').click(); pg.get_by_label('Mostrar el detalle (productos, precios y pago)').check(); nav('Inicio'); btn('Compras inteligentes').click()
    tab('Compra'); start('Día'); add('yerba 4 x 2000'); add('fideos 2 x 900'); nav('Inicio'); btn('Compras inteligentes').click(); tab('Qué comprar')
    row = lambda n: pg.locator('.shop li', has_text=n)
    expect(row('Yerba × 4')).to_contain_text('$\xa02.000 c/u'); expect(row('Yerba × 4').locator('svg.from-cart')).to_have_count(1)
    expect(row('Yerba × 4').get_by_role('checkbox')).to_be_checked(); expect(row('Fideos × 2').get_by_role('checkbox')).to_be_checked()
    expect(row('Edulcorante').get_by_role('checkbox')).not_to_be_checked(); pg.screenshot(path=f'{SHOTS}/lista-vinculada.png', full_page=True)
    tab('Compra'); btn('Descartar').click(); btn('¿Seguro?').click(); tab('Qué comprar')
    nav('Estadísticas'); btn('Nosotros').click(); pg.get_by_label('Mostrar el detalle (productos, precios y pago)').uncheck(); nav('Inicio'); btn('Compras inteligentes').click(); tab('Qué comprar')
    expect(row('Yerba × 3').get_by_role('checkbox')).not_to_be_checked(); expect(pg.locator('.shop')).not_to_contain_text('Fideos')
    tab('Precios'); expect(pg.locator('.shop')).to_contain_text('Más barato: Carrefour'); pg.screenshot(path=f'{SHOTS}/precios.png')

    # PRUEBAS 5 y 7: en las estadísticas, una sola vez
    nav('Estadísticas'); btn('Período').click(); pg.get_by_label('Desde').fill('2026-01-01')
    expect(pg.locator('.tiles')).to_contain_text('60.100')                  # 50.500 + 9.600
    expect(pg.locator('.page')).to_contain_text('Compras del súper')
    expect(pg.locator('.page section', has_text='Compras del súper')).to_contain_text('En el período: $\xa060.100')
    pg.locator('.page section', has_text='Compras del súper').screenshot(path=f'{SHOTS}/estadisticas-compras.png')
    nav('Movimientos'); expect(pg.locator('.page')).to_contain_text('Compra en Gómez Pardo')

    # un gasto ya anotado en Inicio se vincula en lugar de duplicarse
    nav('Inicio'); pg.get_by_label('Escribir movimiento').fill('gasté 7000 en el super en efectivo'); pg.keyboard.press('Enter')
    btn('Compras inteligentes').click(); start('Makro'); add('arroz 1kg 2 x 3500')
    btn('Finalizar compra').click(); dialog.get_by_label('¿Ya anotaste este gasto en Inicio?').select_option(index=1)
    expect(dialog).to_contain_text('No se anota otro gasto'); btn('Confirmar').click()
    nav('Estadísticas'); btn('Período').click(); pg.get_by_label('Desde').fill('2026-01-01'); expect(pg.locator('.tiles')).to_contain_text('67.100')

    # eliminar, recuperar y borrar para siempre
    nav('Inicio'); btn('Compras inteligentes').click(); tab('Historial')
    pg.locator('.shop .item', has_text='Carrefour').click(); btn('Eliminar').click(); btn('¿Seguro?').click()
    nav('Estadísticas'); btn('Período').click(); pg.get_by_label('Desde').fill('2026-01-01'); expect(pg.locator('.tiles')).to_contain_text('57.500')
    nav('Inicio'); btn('Compras inteligentes').click(); tab('Historial'); btn('Ver eliminadas (1)').click()
    dialog.get_by_role('checkbox').check(); dialog.get_by_label('Escribí BORRAR').fill('BORRAR')
    btn('Borrar 1 para siempre').click(); btn('¿Seguro?').click(); expect(dialog).to_contain_text('Borradas para siempre')
    btn('Cerrar').click()

    # los comercios quedan guardados, y se quitan en Configuración; la privacidad va con los candados
    tab('Compra'); expect(pg.locator('.shop .mini')).to_contain_text('Gómez Pardo'); pg.screenshot(path=f'{SHOTS}/comercios.png')
    nav('Configuración'); pg.get_by_text('Comercios guardados').click()
    pg.locator('li', has_text='Makro').get_by_role('button', name='Quitar').click(); btn('¿Seguro?').click()
    expect(pg.locator('li', has_text='Makro')).to_have_count(0)
    nav('Estadísticas'); btn('Nosotros').click(); expect(pg.get_by_label('Mostrar mis totales por comercio y rubro')).to_be_checked()
    expect(pg.get_by_label('Mostrar el detalle (productos, precios y pago)')).not_to_be_checked(); pg.screenshot(path=f'{SHOTS}/privacidad.png')
    nav('Inicio')

    # el robot responde con los datos
    btn('Abrir asistente').click(force=True)
    def ask(q):
        pg.get_by_label('Pregunta al asistente').fill(q); btn('Preguntar').click()
        return dialog.locator('.theirs').last
    expect(ask('¿qué tengo que comprar para 4 meses?')).to_contain_text('Para 120 días')
    expect(ask('¿cuánto queda de yerba?')).to_contain_text('Yerba:')
    expect(ask('consejos de compras')).to_contain_text('•')
    expect(ask('usamos 1 edulcorante')).to_contain_text('Anotado')
    pg.screenshot(path=f'{SHOTS}/robot-compras.png')
    assert not errors, errors
    b.close()
print('PRUEBA DE COMPRAS INTELIGENTES: OK')
