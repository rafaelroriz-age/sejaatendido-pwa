import type { FullConfig } from '@playwright/test';
import { build, preview } from 'vite';
import { E2E_API_URL, E2E_PORT, E2E_BASE_URL } from './env';

/**
 * Sobe o app de PRODUÇÃO para o smoke: `vite build` + `vite preview`, dentro do próprio
 * processo do Playwright (sem processo filho: no Windows o `webServer` deixava o preview
 * órfão e o `playwright test` não terminava). Usa o vite.config.ts do projeto sem alteração
 * (CSP por <meta>, PWA). Devolve o teardown que fecha o preview.
 */
export default async function globalSetup(_config: FullConfig) {
  if (process.env.VITE_MOCK === 'true') {
    throw new Error('VITE_MOCK=true é proibido no smoke E2E (build de produção).');
  }
  // Lidas pelo vite.config.ts (connect-src da CSP) e embutidas no bundle (import.meta.env).
  process.env.VITE_API_URL = E2E_API_URL;
  process.env.VITE_FRONTEND_URL = E2E_BASE_URL;
  process.env.VITE_MOCK = 'false';
  // Chave fictícia: o teste do cartão intercepta o Asaas e confere que o
  // número/CVV vão para lá (nunca para o backend do app).
  process.env.VITE_ASAAS_TOKENIZATION_KEY = 'e2e-asaas-tokenization-key';
  process.env.VITE_ASAAS_ENV = 'sandbox';

  await build({ mode: 'production', logLevel: 'warn' });
  const server = await preview({ preview: { host: '127.0.0.1', port: E2E_PORT, strictPort: true } });

  return async () => {
    await server.close();
  };
}
