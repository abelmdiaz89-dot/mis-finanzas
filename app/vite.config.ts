import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// "--mode single" genera un único HTML para probar sin servidor.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  // La vista de prueba no incluye el motor de IA local.
  resolve: mode === 'single' ? { alias: {
    './local-engine': fileURLToPath(new URL('./src/local-engine.stub.ts', import.meta.url)),
    // jsPDF no los usa para nuestras tablas; inflarían el HTML único.
    html2canvas: fileURLToPath(new URL('./src/empty.ts', import.meta.url)),
    dompurify: fileURLToPath(new URL('./src/empty.ts', import.meta.url)),
    canvg: fileURLToPath(new URL('./src/empty.ts', import.meta.url)),
  } } : {},
  worker: { format: 'es' },
  build: { outDir: mode === 'single' ? '../dist-single' : '../dist', emptyOutDir: true },
}));
