import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import { savePreferenciasNotificacao } from './api';

const PREFS = {
  pushEnabled: false, emailEnabled: true, whatsappEnabled: false, whatsappNumber: '',
  confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
  cancelamentos: true, prescricoes: false,
};
const ROTAS = ['/usuarios/me/preferencias-notificacao', '/usuarios/me/notificacoes/preferencias', '/notificacoes/preferencias'];

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => localStorage.clear());

describe('savePreferenciasNotificacao (sejaatendido-pwa)', () => {
  it('endpoint aceita o PUT: persistidoNoServidor=true e cópia local gravada', async () => {
    server.use(http.put(`${API_URL}${ROTAS[0]}`, () => HttpResponse.json({ ok: true })));
    await expect(savePreferenciasNotificacao(PREFS)).resolves.toEqual({ persistidoNoServidor: true });
    expect(localStorage.getItem('@notificationPreferences')).not.toBeNull();
  });

  it('todas as rotas 404/405: persistidoNoServidor=false, só cópia local', async () => {
    server.use(
      http.put(`${API_URL}${ROTAS[0]}`, () => new HttpResponse(null, { status: 404 })),
      http.put(`${API_URL}${ROTAS[1]}`, () => new HttpResponse(null, { status: 405 })),
      http.put(`${API_URL}${ROTAS[2]}`, () => new HttpResponse(null, { status: 404 })),
    );
    await expect(savePreferenciasNotificacao(PREFS)).resolves.toEqual({ persistidoNoServidor: false });
    expect(localStorage.getItem('@notificationPreferences')).not.toBeNull();
  });

  it('5xx continua lançando erro e não grava cópia local', async () => {
    server.use(http.put(`${API_URL}${ROTAS[0]}`, () => new HttpResponse(null, { status: 500 })));
    await expect(savePreferenciasNotificacao(PREFS)).rejects.toThrow('Não foi possível salvar');
    expect(localStorage.getItem('@notificationPreferences')).toBeNull();
  });
});
