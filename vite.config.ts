import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Content-Security-Policy via <meta> (produção roda no GitHub Pages, que não permite
 * cabeçalhos HTTP próprios). Injetada só no build. Os scripts inline do index.html
 * entram por hash; qualquer outro script inline (XSS) é bloqueado.
 * frame-ancestors não funciona em <meta>, só em cabeçalho (ver nginx.conf).
 */
function contentSecurityPolicy(apiOrigin: string): Plugin {
  return {
    name: 'sejaatendido-csp',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      const hashes = Array.from(html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g))
        // O parser HTML normaliza CRLF para LF antes de calcular o hash (checkout no Windows usa CRLF).
        .map(([, body]) => body.replace(/\r\n?/g, '\n'))
        .map((body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`);
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`.trim(),
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        `connect-src 'self' ${apiOrigin} https://api.asaas.com https://api-sandbox.asaas.com`,
        "worker-src 'self'",
        "manifest-src 'self'",
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self' https:",
      ].join('; ');
      return html.replace(
        /<head>/i,
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      );
    },
  };
}

/** Homologação é pública (GitHub Pages): fora dos buscadores e com título próprio. */
function marcaHomologacao(): Plugin {
  return {
    name: 'sejaatendido-homologacao',
    transformIndexHtml(html) {
      return html
        .replace(/<title>[^<]*<\/title>/, '<title>[HOMOLOG] Seja Atendido</title>')
        .replace(/<\/title>/, '</title>\n    <meta name="robots" content="noindex, nofollow" />');
    },
  };
}

export default defineConfig(() => {
  const homologacao = process.env.VITE_AMBIENTE === 'homologacao';
  const apiUrl = process.env.VITE_API_URL || process.env.NEXT_PUBLIC_API_URL || 'https://sejaatendido-backend.onrender.com';
  const apiOrigin = new URL(apiUrl).origin;

  return {
    base: '/',
    plugins: [
      react(),
      contentSecurityPolicy(apiOrigin),
      homologacao && marcaHomologacao(),
      VitePWA({
      registerType: 'autoUpdate',
      // Worker próprio para tratar push/notificationclick; o precache e o
      // fallback de navegação continuam no Workbox (src/sw.ts). Ver ADR 0005.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['favicon.svg', 'logo192.png', 'logo512.png'],
      manifest: {
        name: 'Seja Atendido',
        short_name: 'SejaAtendido',
        description: 'Plataforma de telemedicina – agende consultas online',
        theme_color: '#FF3366',
        background_color: '#F7F8FC',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        ...(homologacao ? { name: 'Seja Atendido (homologação)', short_name: 'SA Homolog' } : {}),
        icons: [
          { src: 'logo192.png', sizes: '192x192', type: 'image/png' },
          { src: 'logo512.png', sizes: '512x512', type: 'image/png' },
          { src: 'logo512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // O worker do MSW (public/mockServiceWorker.js) só é registrado com VITE_MOCK=true,
        // proibido em produção (src/main.tsx); não entra no precache do sw.js.
        // '**/node_modules/**/*' é o padrão do workbox-build, mantido ao sobrescrever a lista.
        globIgnores: ['**/node_modules/**/*', '**/mockServiceWorker.js'],
        // Sem runtimeCaching da API: as respostas são autenticadas e contêm dados de
        // saúde/pagamento (LGPD), não podem ficar em Cache Storage do aparelho.
        // O cache legado 'api-cache' é apagado no logout (storage/localStorage.ts).
      },
    }),
    ],
    server: {
      port: 3000,
      host: true,
    },
  };
});
