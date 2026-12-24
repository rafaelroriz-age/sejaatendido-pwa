import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../config/api';
import NotificationPreferences from './NotificationPreferences';

// Usa a função real de api.ts contra MSW (nenhuma chamada de rede real).
vi.mock('../storage/localStorage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../storage/localStorage')>()),
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE' }),
}));

const ROTAS = ['/usuarios/me/preferencias-notificacao', '/usuarios/me/notificacoes/preferencias', '/notificacoes/preferencias'];
const PREFS = {
  pushEnabled: false, emailEnabled: true, whatsappEnabled: false, whatsappNumber: '',
  confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true, cancelamentos: true, prescricoes: true,
};

const server = setupServer(
  http.get(`${API_URL}/usuarios/me`, () => HttpResponse.json({ telefone: '11999999999' })),
);
let puts = 0;
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  localStorage.clear();
  puts = 0;
  for (const r of ROTAS) server.use(http.put(`${API_URL}${r}`, () => { puts++; return HttpResponse.json({ ok: true }); }));
});

const renderPage = () => render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);

describe('NotificationPreferences — falha de carga (sejaatendido-pwa)', () => {
  it('500: mostra aviso, sem botão de salvar e sem chamada de save', async () => {
    server.use(http.get(`${API_URL}${ROTAS[0]}`, () => new HttpResponse(null, { status: 500 })));
    renderPage();
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível carregar suas preferências');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /salvar preferências|sem alterações/i })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    expect(puts).toBe(0);
  });

  it('retry com sucesso: formulário habilitado com os dados do servidor', async () => {
    let calls = 0;
    server.use(http.get(`${API_URL}${ROTAS[0]}`, () => (++calls === 1 ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(PREFS))));
    renderPage();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(screen.getAllByRole('switch').length).toBeGreaterThan(0));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByRole('switch')[1]).toHaveAttribute('aria-checked', 'true'); // email vindo do servidor
    fireEvent.click(screen.getAllByRole('switch')[1]);
    expect(screen.getByRole('button', { name: 'Salvar Preferências' })).toBeEnabled();
  });

  it('404 em todas as rotas: usa cache local, sem aviso', async () => {
    localStorage.setItem('@notificationPreferences', JSON.stringify(PREFS));
    for (const r of ROTAS) server.use(http.get(`${API_URL}${r}`, () => new HttpResponse(null, { status: 404 })));
    renderPage();
    await waitFor(() => expect(screen.getAllByRole('switch').length).toBeGreaterThan(0));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByRole('switch')[1]).toHaveAttribute('aria-checked', 'true');
  });
});
