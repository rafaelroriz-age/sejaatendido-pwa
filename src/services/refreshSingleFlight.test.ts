import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import api from './api';

// Rotação atômica do refresh no backend (achado M4): só o PRIMEIRO uso de um refresh token
// funciona. O PWA precisa fazer um único refresh para várias requisições 401 simultâneas.
let refreshCalls = 0;
let validRefresh = 'refresh-1';

const server = setupServer(
  http.post(`${API_URL}/auth/refresh-token`, async ({ request }) => {
    refreshCalls += 1;
    const body = (await request.json()) as { refreshToken?: string };
    await new Promise((r) => setTimeout(r, 20));
    if (body.refreshToken !== validRefresh) {
      return HttpResponse.json({ erro: 'Refresh token inválido' }, { status: 401 });
    }
    validRefresh = 'refresh-2';
    return HttpResponse.json({ accessToken: 'token-novo', refreshToken: 'refresh-2' });
  }),
  http.get(`${API_URL}/protegido/:n`, ({ request, params }) => {
    if (request.headers.get('Authorization') !== 'Bearer token-novo') {
      return HttpResponse.json({ erro: 'Token expirado' }, { status: 401 });
    }
    return HttpResponse.json({ n: params.n });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  refreshCalls = 0;
  validRefresh = 'refresh-1';
  localStorage.clear();
  localStorage.setItem('@token', 'token-expirado');
  localStorage.setItem('@refreshToken', 'refresh-1');
});

describe('refresh de token single-flight', () => {
  it('três 401 simultâneos geram um único refresh e todas as requisições completam', async () => {
    const results = await Promise.all([1, 2, 3].map((n) => api.get(`/protegido/${n}`)));
    expect(results.map((r) => r.data.n)).toEqual(['1', '2', '3']);
    expect(refreshCalls).toBe(1);
    expect(localStorage.getItem('@token')).toBe('token-novo');
    expect(localStorage.getItem('@refreshToken')).toBe('refresh-2');
  });

  it('refresh recusado derruba a sessão e rejeita as requisições', async () => {
    localStorage.setItem('@refreshToken', 'refresh-revogado');
    const results = await Promise.allSettled([1, 2].map((n) => api.get(`/protegido/${n}`)));
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(localStorage.getItem('@token')).toBeNull();
  });
});
