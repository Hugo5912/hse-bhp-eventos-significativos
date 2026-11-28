import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Genera dist/sw.js con la lista de archivos del build (precarga para uso sin conexión).
function serviceWorker() {
  return {
    name: 'generar-service-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const archivos = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const publicos = [
        'manifest.json',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
        'icons/favicon.png',
      ];
      const lista = ['./', ...archivos, ...publicos].map((f) => (f === './' ? f : './' + f));
      const version = createHash('sha256').update(lista.join('|')).digest('hex').slice(0, 10);
      const plantilla = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: plantilla
          .replace('__VERSION__', version)
          .replace('__PRECACHE__', JSON.stringify(lista, null, 2)),
      });
    },
  };
}

export default defineConfig({
  base: './', // rutas relativas: funciona en GitHub Pages (/repo/) y en Netlify (/)
  plugins: [serviceWorker()],
  build: { chunkSizeWarningLimit: 1000 },
});
