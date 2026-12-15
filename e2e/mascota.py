"""La mascota: evolución, contacto, zonas libres, configuración y aprendizaje."""
import datetime as dt, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
OVERLAP = """() => {
  const pet = document.querySelector('.pet.away .fab'); if (!pet) return null;
  const a = pet.getBoundingClientRect();
  return [...document.querySelectorAll('button,input,select,textarea,summary,label')].filter(e => e !== pet).filter(e => {
    const b = e.getBoundingClientRect(); return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }).map(e => e.outerHTML.slice(0, 80));
}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    def open_app(**kw):
        ctx = b.new_context(viewport={'width': 390, 'height': 780}, service_workers='block', **kw); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.route('**/criptoya.com/**', lambda r: r.abort()); pg.route('**/dolarapi.com/**', lambda r: r.abort())
        pg.clock.install(time=dt.datetime(2026, 12, 13, 12)); pg.goto(URL); pg.get_by_label('Escribir movimiento').wait_for(); return pg
    errors = []
    pg = open_app()
    pet = pg.locator('.pet'); fab = pg.get_by_role('button', name='Abrir asistente')
    nav = lambda n: pg.locator('nav').get_by_role('button', name=n).click()
    dialog = pg.get_by_role('dialog')
    def wait(seconds):
        pg.clock.run_for(int(seconds * 1000))
    home = fab.bounding_box()
    expect(pet).to_have_attribute('data-state', 'NORMAL'); assert abs(home['width'] - 48) < 3
    expect(pg.locator('.limb.arm.l')).to_have_css('opacity', '0'); pg.screenshot(path=f'{SHOTS}/pet-original.png')
    # reacciona a un gasto real
    pg.get_by_label('Escribir movimiento').fill('gasté 5000 en el super con débito'); pg.keyboard.press('Enter'); wait(1)
    expect(pg.locator('.pet-say')).to_contain_text('5.000')
    pg.evaluate('document.activeElement.blur()')
    # evolución
    wait(48); expect(pet).to_have_class(__import__('re').compile(r'\barms\b')); assert 'legs' not in pet.get_attribute('class').split()
    for i in range(30):
        wait(2)
        if 'legs' in pet.get_attribute('class').split(): break
    assert 'legs' in pet.get_attribute('class').split(); wait(3)
    pg.screenshot(path=f'{SHOTS}/pet-evolucion.png')
    seen, moved = set(), 0
    for i in range(400):
        wait(1.5); seen.add(pet.get_attribute('data-action'))
        hit = pg.evaluate(OVERLAP)
        if hit is not None:
            moved += 1
            pg.wait_for_timeout(5)
            if pet.get_attribute('data-action') in ('sentarse', 'estudiar', 'quieto', 'dormir') and moved % 3 == 0:
                pg.screenshot(path=f'{SHOTS}/pet-lejos.png')
    assert moved > 5 and len(seen) > 8, (moved, seen)
    # esperar a que esté lejos y quieto: no tapa controles, y usar la app lo devuelve a su lugar
    for i in range(300):
        wait(1.5)
        if 'away' in pet.get_attribute('class') and pet.get_attribute('data-action') not in ('caminar', 'correr', 'escalar', 'colgarse'): break
    pg.wait_for_timeout(5000); assert pg.evaluate(OVERLAP) == [], pg.evaluate(OVERLAP); pg.screenshot(path=f'{SHOTS}/pet-lejos.png')
    pg.get_by_label('Escribir movimiento').click(); expect(pet).not_to_have_class(__import__('re').compile('away')); pg.wait_for_timeout(900)
    pg.evaluate('document.activeElement.blur()')
    # el contacto restaura sin abrir el chat; un segundo toque lo abre
    fab.click(force=True); expect(pet).to_have_attribute('data-state', 'INTERACTUANDO'); expect(dialog).to_have_count(0)
    wait(5); expect(pet).to_have_attribute('data-state', 'NORMAL')
    assert pet.get_attribute('class').split() == ['pet', 'lively'], pet.get_attribute('class')
    pg.wait_for_timeout(900); assert abs(fab.bounding_box()['x'] - home['x']) < 3 and abs(fab.bounding_box()['y'] - home['y']) < 3, (fab.bounding_box(), home)
    fab.click(force=True); wait(1); expect(dialog).to_be_visible()
    # aprender
    def ask(q):
        pg.get_by_label('Pregunta al asistente').fill(q); pg.get_by_role('button', name='Preguntar').click(); wait(1); return dialog.locator('.theirs').last
    expect(ask('aprendé que birra es bebidas')).to_contain_text('aprendí')
    expect(ask('me llamo Abel')).to_contain_text('Mucho gusto, Abel')
    expect(ask('¿qué aprendiste?')).to_contain_text('birra')
    pg.get_by_role('button', name='Cerrar').click()
    pg.get_by_label('Escribir movimiento').fill('gasté 3000 en birra en efectivo'); pg.keyboard.press('Enter'); wait(1)
    expect(pg.locator('.record').last).to_contain_text('Bebidas')
    pg.evaluate('document.activeElement.blur()')
    # estadísticas: estudia
    nav('Estadísticas'); wait(1); expect(pet).to_have_attribute('data-state', 'OBSERVANDO'); expect(pg.locator('.pet-say')).to_contain_text('estudiando')
    # configuración: modo discreto y sin animaciones
    nav('Configuración'); pg.get_by_text('Robot asistente (mascota)').click(); pg.get_by_label('Modo discreto').check(); wait(400)
    assert pet.get_attribute('class').split() == ['pet'], pet.get_attribute('class')
    pg.screenshot(path=f'{SHOTS}/pet-config.png')
    pg.get_by_label('Modo discreto').uncheck(); pg.get_by_label('Frecuencia de actividades').select_option('mucha')
    pg.evaluate('document.activeElement.blur()'); wait(90); assert 'legs' in pet.get_attribute('class').split()
    pg.get_by_role('button', name='Restablecer apariencia').click(); wait(3); assert 'legs' not in pet.get_attribute('class').split()
    # pedidos: desde el chat y con los botones; los brazos salen del cuello y el círculo desaparece
    pg = open_app(); pet = pg.locator('.pet'); fab = pg.get_by_role('button', name='Abrir asistente'); dialog = pg.get_by_role('dialog')
    def circle(): return pg.evaluate("getComputedStyle(document.querySelector('.fab'), '::before').opacity")
    assert circle() == '1'
    for chip, action, shot in [('🤹 Malabares', 'malabares', 'malabares'), ('😠 Enojate', 'enojarse', 'enojado'), ('🥱 Aburrite', 'aburrirse', 'aburrido'), ('💃 Bailá', 'bailar', 'baila')]:
        fab.click(force=True); wait(1)
        if not dialog.count(): wait(6); fab.click(force=True); wait(1)   # estaba transformado: el primer toque lo restaura
        pg.get_by_role('button', name=chip).click(); wait(2.5)
        expect(dialog).to_have_count(0); expect(pet).to_have_attribute('data-action', action)
        assert 'arms' in pet.get_attribute('class').split()
        pg.wait_for_timeout(1300); assert circle() == '0'; pg.screenshot(path=f'{SHOTS}/pet-{shot}.png'); wait(12)
    fab.click(force=True); wait(6); assert 'arms' not in pet.get_attribute('class').split(); pg.wait_for_timeout(900); assert circle() == '1'
    fab.click(force=True); wait(1); pg.get_by_label('Pregunta al asistente').fill('caminá'); pg.get_by_role('button', name='Preguntar').click(); wait(0.5)
    expect(dialog).to_have_count(0); expect(pet).to_have_attribute('data-action', 'caminar'); pg.wait_for_timeout(600); pg.screenshot(path=f'{SHOTS}/pet-camina.png')
    # sacudir, soltar y lanzar
    pg = open_app(); pet = pg.locator('.pet'); fab = pg.get_by_role('button', name='Abrir asistente'); m = pg.mouse
    expect(pg.get_by_label('Limpiar chat')).to_be_visible(); expect(pg.get_by_label('Limpiar chat')).to_be_disabled()
    def hold():
        z = fab.bounding_box(); x, y = z['x'] + 24, z['y'] + 24; m.move(x, y); m.down(); return x, y
    def shake(turns, x, y):
        for i in range(turns + 2): m.move(x - (90 if i % 2 == 0 else 30), y - 150, steps=3)
    x, y = hold(); shake(3, x, y)
    expect(pet).to_have_attribute('data-action', 'divertirse'); expect(pg.locator('.pet-say')).to_contain_text('Jajaja')
    shake(12, x, y); expect(pet).to_have_attribute('data-action', 'marearse'); expect(pg.locator('.spiral')).to_have_count(2)
    pg.screenshot(path=f'{SHOTS}/pet-mareado.png'); pg.wait_for_timeout(200); m.up(); wait(6)
    expect(dialog := pg.get_by_role('dialog')).to_have_count(0)
    x, y = hold(); shake(12, x, y); expect(pet).to_have_attribute('data-action', 'enojarse'); pg.wait_for_timeout(200); m.up(); wait(25)
    # soltarlo despacio: queda donde lo dejaron
    x, y = hold(); m.move(100, 250, steps=8); pg.wait_for_timeout(250); m.up(); wait(2)
    z = fab.bounding_box(); assert abs(z['x'] - 76) < 8 and abs(z['y'] - 226) < 8, z
    # lanzarlo: rebota y termina en el piso, sobre la barra de escribir
    x, y = hold(); m.move(x + 40, y - 20, steps=1); m.move(x + 150, y - 60, steps=2); m.up()
    ys, rebotes = [], False
    for i in range(80):
        wait(0.1); z = fab.bounding_box(); ys.append(z['y'])
        rebotes = rebotes or 'bump' in pet.get_attribute('class').split()
        assert -8 < z['x'] < 390 - 36 and -8 < z['y'] < 780, z
    bar = pg.locator('.composer').bounding_box(); z = fab.bounding_box()
    assert rebotes and max(ys) - min(ys) > 100 and z['y'] + z['height'] <= bar['y'] + 2 and bar['y'] - z['y'] < 70, (rebotes, z, bar)
    expect(dialog).to_have_count(0); pg.screenshot(path=f'{SHOTS}/pet-piso.png')
    # compras: la barra del comercio, abajo como en el chat
    pg.get_by_label('Compras inteligentes').click()
    bar, nb = pg.locator('.composer').bounding_box(), pg.locator('nav').bounding_box()
    assert abs(bar['y'] + bar['height'] - nb['y']) < 3, (bar, nb); pg.screenshot(path=f'{SHOTS}/compra-abajo.png')
    # movimiento reducido: no se desplaza
    pg = open_app(reduced_motion='reduce'); pet = pg.locator('.pet')
    for i in range(120):
        pg.clock.run_for(5000); assert 'away' not in pet.get_attribute('class')
    assert not errors, errors
    b.close()
print('PRUEBA DE LA MASCOTA: OK')
