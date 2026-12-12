// Guardar un archivo: Compartir en la app instalada, descarga en la web, permiso del visor en la vista de prueba.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { PREVIEW } from './env';

const base64 = (b: Blob) => new Promise<string>((ok, ko) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => ko(r.error);
  r.readAsDataURL(b);
});

/** Devuelve un texto para mostrar, o '' si no hace falta decir nada. */
export async function saveFile(name: string, data: Blob): Promise<string> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { uri } = await Filesystem.writeFile({ path: name, data: await base64(data), directory: Directory.Cache });
      await Share.share({ files: [uri] }).catch(() => {});
      return '';
    }
    if (PREVIEW) {
      const downloads = await (window as { claude?: { use(n: string): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> } }).claude?.use('downloads');
      if (downloads) { await downloads.save({ filename: name, data }); return ''; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data);
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return '';
  } catch (e) {
    return (e as { code?: string }).code === 'declined' ? '' : 'No se pudo guardar el archivo.';
  }
}
