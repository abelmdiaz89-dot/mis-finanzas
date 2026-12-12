# Capturas del manual, con datos de ejemplo. Uso: python3 capturas.py http://localhost:4173/
import os, sys
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 390, 'height': 760}, service_workers='block', color_scheme='light').new_page()
    pg.route('**/criptoya.com/**', lambda r: r.abort()); pg.route('**/dolarapi.com/**', lambda r: r.abort())
    pg.goto(sys.argv[1])
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    btn = lambda n: pg.get_by_role('button', name=n, exact=True).click()
    f = lambda n: pg.get_by_role('dialog').get_by_label(n)
    def say(t): pg.get_by_label('Escribir movimiento').fill(t); pg.keyboard.press('Enter')
    def shot(n): pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/{n}.jpg', type='jpeg', quality=72)
    say('cobré 900.000 de sueldo'); say('gasté 7000 en huevos y 5000 en verduras'); say('le puse 70 mil de nafta'); shot('chat')
    nav('Movimientos'); shot('movimientos')
    nav('Estadísticas'); shot('estadisticas')
    nav('Objetivos'); pg.get_by_label('Plata del mes').fill('400000'); pg.locator('form:has([aria-label="Plata del mes"]) button').click(); shot('plata')
    btn('Tarjetas'); btn('Agregar tarjeta'); f('Nombre').fill('Visa'); f('Límite').fill('800000'); btn('Guardar')
    btn('Agregar compra'); f('Qué es').fill('Heladera'); f('Importe total').fill('600000'); f('Cantidad de cuotas').fill('6'); btn('Guardar'); shot('tarjetas')
    btn('Calendario'); btn('Agregar gasto fijo'); f('Qué es').fill('Alquiler'); f('Importe').fill('250000'); f('Día de vencimiento').fill('20'); btn('Guardar'); shot('calendario')
    nav('Configuración'); shot('config')
    b.close()
