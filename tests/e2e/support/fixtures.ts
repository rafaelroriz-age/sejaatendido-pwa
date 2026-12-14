import { test as base, expect, type ConsoleMessage, type Page } from '@playwright/test';
import { E2E_API_URL } from './env';
import { MockApi, type MockApiOptions } from './mockApi';

/**
 * Fixtures do smoke:
 * - `api`: backend fictício (tests/e2e/support/mockApi.ts) instalado no contexto ANTES de
 *   qualquer navegação.
 * - `guards`: escuta `securitypolicyviolation` (via binding exposto em todas as páginas),
 *   `pageerror` (exceção/rejeição não tratada) e `console.error`. No fim de cada teste
 *   reprova se houver violação de CSP, erro não tratado, erro de console, rota da API sem
 *   mock ou qualquer requisição para fora (localhost/preview e a API fictícia são as únicas
 *   origens permitidas).
 */

export interface CspViolation {
  directive: string;
  blockedURI: string;
  sourceFile: string;
  line: number;
  sample: string;
  page: string;
}

export interface Guards {
  csp: CspViolation[];
  pageErrors: string[];
  consoleErrors: string[];
}

type Fixtures = {
  apiOptions: MockApiOptions;
  api: MockApi;
  guards: Guards;
};

// Chromium registra respostas HTTP de erro como console.error ("Failed to load resource").
// Só são toleradas as respostas de erro que o mock marcou como esperadas pelo app.
const FAILED_RESOURCE = /^Failed to load resource: the server responded with a status of \d+/;

export const test = base.extend<Fixtures>({
  apiOptions: [{}, { option: true }],

  api: async ({ context, baseURL, apiOptions }, use) => {
    const api = new MockApi(E2E_API_URL, apiOptions);
    await api.install(context, new URL(baseURL!).origin);
    await use(api);
  },

  guards: [
    async ({ context, api }, use, testInfo) => {
      const guards: Guards = { csp: [], pageErrors: [], consoleErrors: [] };

      await context.exposeBinding('__e2eReportCsp', ({ page }, v: Omit<CspViolation, 'page'>) => {
        guards.csp.push({ ...v, page: page?.url() ?? '' });
      });
      await context.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          (window as unknown as { __e2eReportCsp: (v: unknown) => void }).__e2eReportCsp({
            directive: e.violatedDirective,
            blockedURI: e.blockedURI,
            sourceFile: e.sourceFile,
            line: e.lineNumber,
            sample: e.sample,
          });
        });
      });

      const watch = (page: Page) => {
        page.on('pageerror', (err) => guards.pageErrors.push(`${page.url()} :: ${err.name}: ${err.message}`));
        page.on('console', (msg: ConsoleMessage) => {
          if (msg.type() !== 'error') return;
          const text = msg.text();
          if (FAILED_RESOURCE.test(text) && api.expectedErrorUrls.has(msg.location().url)) return;
          guards.consoleErrors.push(`${page.url()} :: ${text} @ ${msg.location().url}`);
        });
      };
      context.pages().forEach(watch);
      context.on('page', watch);

      await use(guards);

      const report = {
        csp: guards.csp,
        pageErrors: guards.pageErrors,
        consoleErrors: guards.consoleErrors,
        rotasSemMock: api.unhandled,
        requisicoesExternas: api.external,
        chamadasApi: api.calls.map(c => `${c.method} ${c.path}`),
      };
      await testInfo.attach('smoke-guards.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

      expect.soft(guards.csp, 'violação de Content-Security-Policy').toEqual([]);
      expect.soft(guards.pageErrors, 'erro não tratado (pageerror)').toEqual([]);
      expect.soft(guards.consoleErrors, 'console.error').toEqual([]);
      expect.soft(api.unhandled, 'chamada à API sem mock').toEqual([]);
      expect.soft(api.external, 'requisição para fora do app e da API fictícia').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
