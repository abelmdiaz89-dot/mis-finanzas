# Genera Manual.docx, Manual.pdf y Manual.txt (necesita LibreOffice y el paquete docx de Node).
import json, os, shutil, subprocess, textwrap
from contenido import TITULO, INTRO, SECCIONES
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(AQUI)

txt = [TITULO.upper(), '', textwrap.fill(INTRO, 80), '']
txt += ['CONTENIDO', ''] + [f'{i}. {t}' for i, (t, _) in enumerate(SECCIONES, 1)] + ['']
for i, (titulo, bloques) in enumerate(SECCIONES, 1):
    txt += [f'{i}. {titulo.upper()}', '']
    for tipo, v in bloques:
        if tipo == 'p': txt += [textwrap.fill(v, 80), '']
        elif tipo == 'h': txt += [v.upper(), '']
        elif tipo == 'b': txt += [textwrap.fill(f'- {x}', 80, subsequent_indent='  ') for x in v] + ['']
        elif tipo == 'l': txt += [textwrap.fill(f'{n}) {x}', 80, subsequent_indent='   ') for n, x in enumerate(v, 1)] + ['']
open('Manual.txt', 'w', encoding='utf-8-sig', newline='\r\n').write('\n'.join(txt))

json.dump({'titulo': TITULO, 'intro': INTRO, 'secciones': SECCIONES}, open('contenido.json', 'w'), ensure_ascii=False)
subprocess.run(['node', 'docx.cjs', 'contenido.json', 'Manual.docx'], check=True)
subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', 'Manual.docx'], check=True, stdout=subprocess.DEVNULL)
os.remove('contenido.json')
