// Revisão pré-lançamento, R1 (sejaatendido-pwa): dados locais do usuário não sobrevivem ao logout.
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import { fetchPreferenciasNotificacao } from '../services/api';
import { clearAuthSession } from './localStorage';

const ROTAS = ['/usuarios/me/preferencias-notificacao', '/usuarios/me/notificacoes/preferencias', '/notificacoes/preferencias'];
const server = setupServer(...ROTAS.map(r => http.get(`${API_URL}${r}`, () => new HttpResponse(null, { status: 404 }))));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => localStorage.clear());

describe('clearAuthSession: dados do usuário anterior (R1)', () => {
  it('apaga preferências de notificação (com WhatsApp) e telemetria local', async () => {
    localStorage.setItem('@token', 't');
    localStorage.setItem('@notificationPreferences', JSON.stringify({ whatsappNumber: '11988887777' }));
    localStorage.setItem('@frontendTelemetryEvents', JSON.stringify([{ consultaId: 'c1' }]));
    localStorage.setItem('@last404Telemetry', JSON.stringify({ path: '/x' }));

    await clearAuthSession();

    expect(localStorage.getItem('@token')).toBeNull();
    expect(localStorage.getItem('@notificationPreferences')).toBeNull();
    expect(localStorage.getItem('@frontendTelemetryEvents')).toBeNull();
    expect(localStorage.getItem('@last404Telemetry')).toBeNull();
  });

  it('depois do logout, com as três rotas em 404, o próximo usuário não recebe o WhatsApp do anterior', async () => {
    localStorage.setItem('@notificationPreferences', JSON.stringify({ whatsappEnabled: true, whatsappNumber: '11988887777' }));
    await expect(fetchPreferenciasNotificacao()).resolves.toMatchObject({ whatsappNumber: '11988887777' });

    await clearAuthSession();

    await expect(fetchPreferenciasNotificacao()).resolves.toBeNull();
  });
});
