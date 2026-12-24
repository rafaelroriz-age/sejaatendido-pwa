import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL } from './tests/e2e/support/env';

/**
 * Smoke E2E (SA122) contra o build de PRODUÇÃO: `vite build` + `vite preview`, feitos em
 * tests/e2e/support/global-setup.ts (sempre um build novo, nunca reaproveita servidor).
 *
 * - A API aponta para um host que não existe (`https://api.e2e.invalid`) e TODA chamada a ela
 *   é respondida por rota interceptada (tests/e2e/support/mockApi.ts). Qualquer outra origem
 *   que não seja o próprio preview é abortada e reprova o teste: nunca há chamada a API real.
 * - VITE_MOCK é forçado a `false` (o MSW nunca entra no build de produção).
 * - Viewport de celular (Pixel 7, Chromium), fuso e idioma de São Paulo.
 * - Service worker bloqueado: a interceptação só enxerga com segurança requisições que não
 *   passam pelo worker; o precache/fallback do sw.js não é coberto aqui.
 *
 * Como rodar: docs/processes/instalar-rodar-testar.md (seção "Smoke E2E").
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'tests/e2e/.results/artifacts',
  globalSetup: './tests/e2e/support/global-setup.ts',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'tests/e2e/.results/report', open: 'never' }],
  ],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 180_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: E2E_BASE_URL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'celular-chromium',
      use: { ...devices['Pixel 7'] },
    },
  ],
});
