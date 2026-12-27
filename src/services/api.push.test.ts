import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import { registerPushToken } from './api';

// Valores fictícios — nunca usar endpoint/chaves VAPID reais.
const SUB = {
  endpoint: 'https://push.example.test/fake-endpoint-123',
  keys: { p256dh: 'fake-p256dh', auth: 'fake-auth' },
  platform: 'web',
};
const ROTAS = ['/usuarios/me/push-token', '/usuarios/me/notificacoes/push-token', '/notificacoes/push-token'];

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('registerPushToken (sejaatendido-pwa)', () => {
  it('faz POST na primeira rota com token e plataforma WEB_PWA', async () => {
    const chamadas: Array<{ method: string; body: unknown }> = [];
    server.use(
      http.post(`${API_URL}${ROTAS[0]}`, async ({ request }) => {
        chamadas.push({ method: request.method, body: await request.json() });
        return HttpResponse.json({ ok: true });
      }),
    );
    await expect(registerPushToken(SUB)).resolves.toBeUndefined();
    expect(chamadas).toEqual([{ method: 'POST', body: { token: SUB.endpoint, plataforma: 'WEB_PWA' } }]);
  });

  it('400 no primeiro formato tenta o próximo corpo (endpoint + keys)', async () => {
    const corpos: unknown[] = [];
    server.use(
      http.post(`${API_URL}${ROTAS[0]}`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        corpos.push(body);
        return 'token' in body ? new HttpResponse(null, { status: 400 }) : HttpResponse.json({ ok: true });
      }),
    );
    await registerPushToken(SUB);
    expect(corpos[1]).toMatchObject({ endpoint: SUB.endpoint, keys: SUB.keys, platform: 'WEB_PWA', expirationTime: null });
  });

  it('404 na rota passa para a rota alternativa', async () => {
    let alternativa = false;
    server.use(
      http.post(`${API_URL}${ROTAS[0]}`, () => new HttpResponse(null, { status: 404 })),
      http.post(`${API_URL}${ROTAS[1]}`, () => {
        alternativa = true;
        return HttpResponse.json({ ok: true });
      }),
    );
    await registerPushToken(SUB);
    expect(alternativa).toBe(true);
  });

  it('5xx propaga o erro', async () => {
    server.use(http.post(`${API_URL}${ROTAS[0]}`, () => new HttpResponse(null, { status: 500 })));
    await expect(registerPushToken(SUB)).rejects.toBeTruthy();
  });

  it('todas as rotas 404 lança o último erro', async () => {
    server.use(...ROTAS.map((r) => http.post(`${API_URL}${r}`, () => new HttpResponse(null, { status: 404 }))));
    await expect(registerPushToken(SUB)).rejects.toBeTruthy();
  });

  it('plataforma desconhecida ou endpoint vazio não chama a API', async () => {
    // onUnhandledRequest: 'error' falharia se houvesse requisição
    await expect(registerPushToken({ ...SUB, platform: 'desktop' })).resolves.toBeUndefined();
    await expect(registerPushToken({ ...SUB, endpoint: '' })).resolves.toBeUndefined();
  });
});
