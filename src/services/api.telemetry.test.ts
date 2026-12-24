import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../config/api';
import { sendFrontend404Telemetry, sendFrontendTelemetryEvent } from './api';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/rota-inexistente');
});

describe('sendFrontend404Telemetry (sejaatendido-pwa)', () => {
  const data = {
    route: '/xyz',
    host: 'app.exemplo.test',
    expectedHost: 'app.exemplo.test',
    userAgent: 'agente-de-teste',
    occurredAt: '2026-11-24T10:00:00.000Z',
  };

  it('faz POST em /telemetria/frontend-404 com o corpo recebido', async () => {
    let method = '';
    let url = '';
    let body: unknown = null;
    server.use(
      http.post(`${API_URL}/telemetria/frontend-404`, async ({ request }) => {
        method = request.method;
        url = request.url;
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(sendFrontend404Telemetry(data)).resolves.toBeUndefined();
    expect(method).toBe('POST');
    expect(url).toBe(`${API_URL}/telemetria/frontend-404`);
    expect(body).toEqual(data);
  });

  it('o corpo inclui o caminho acessado (route)', async () => {
    let body: any = null;
    server.use(
      http.post(`${API_URL}/telemetria/frontend-404`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await sendFrontend404Telemetry({ ...data, route: '/pagina/que-nao-existe' });
    expect(body.route).toBe('/pagina/que-nao-existe');
  });

  it('erro de rede não lança para quem chamou (falha silenciosa)', async () => {
    server.use(http.post(`${API_URL}/telemetria/frontend-404`, () => HttpResponse.error()));
    await expect(sendFrontend404Telemetry(data)).resolves.toBeUndefined();
  });

  it('erro HTTP 500 também não lança', async () => {
    server.use(http.post(`${API_URL}/telemetria/frontend-404`, () => new HttpResponse(null, { status: 500 })));
    await expect(sendFrontend404Telemetry(data)).resolves.toBeUndefined();
  });
});

describe('sendFrontendTelemetryEvent (sejaatendido-pwa)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('sem VITE_TELEMETRY_EVENTS_PATH não faz nenhuma requisição e grava localmente', async () => {
    vi.stubEnv('VITE_TELEMETRY_EVENTS_PATH', '');
    // onUnhandledRequest: 'error' faria o teste falhar se houvesse qualquer POST
    await expect(sendFrontendTelemetryEvent('legal_terms_view', { version: 'v2' })).resolves.toBeUndefined();
    const stored = JSON.parse(localStorage.getItem('@frontendTelemetryEvents') ?? '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].event).toBe('legal_terms_view');
  });

  it('com a rota configurada envia UM POST com event, route, occurredAt, userAgent e context', async () => {
    vi.stubEnv('VITE_TELEMETRY_EVENTS_PATH', 'telemetria/eventos-frontend');
    const calls: Array<{ url: string; body: any }> = [];
    server.use(
      http.post(`${API_URL}/telemetria/eventos-frontend`, async ({ request }) => {
        calls.push({ url: request.url, body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await sendFrontendTelemetryEvent('consulta_cancel_attempt', { consultaId: 'c-1' });

    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({
      event: 'consulta_cancel_attempt',
      context: { consultaId: 'c-1' },
      route: '/rota-inexistente',
      userAgent: navigator.userAgent,
    });
    expect(Number.isNaN(Date.parse(calls[0].body.occurredAt))).toBe(false);
  });

  it('404 na rota configurada não tenta outras rotas e não lança', async () => {
    vi.stubEnv('VITE_TELEMETRY_EVENTS_PATH', '/telemetria/eventos-frontend');
    let hits = 0;
    server.use(
      http.post(`${API_URL}/telemetria/eventos-frontend`, () => {
        hits += 1;
        return new HttpResponse(null, { status: 404 });
      }),
    );
    await expect(sendFrontendTelemetryEvent('legal_privacy_view')).resolves.toBeUndefined();
    expect(hits).toBe(1);
  });

  it('erro de rede não lança', async () => {
    vi.stubEnv('VITE_TELEMETRY_EVENTS_PATH', '/telemetria/eventos-frontend');
    server.use(http.post(`${API_URL}/telemetria/eventos-frontend`, () => HttpResponse.error()));
    await expect(sendFrontendTelemetryEvent('consulta_cancel_failure')).resolves.toBeUndefined();
  });
});
