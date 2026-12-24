import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationPreferences from './NotificationPreferences';

const fetchPreferenciasNotificacaoMock = vi.fn();
const savePreferenciasNotificacaoMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchPreferenciasNotificacao: (...args: unknown[]) => fetchPreferenciasNotificacaoMock(...args),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  registerPushToken: vi.fn(),
  savePreferenciasNotificacao: (...args: unknown[]) => savePreferenciasNotificacaoMock(...args),
  testarNotificacaoWhatsapp: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE' }),
}));

const PREFS = {
  pushEnabled: false, emailEnabled: false, whatsappEnabled: false, whatsappNumber: '',
  confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
  cancelamentos: true, prescricoes: true,
};

async function alterarEEsalvar() {
  render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);
  const switches = await screen.findAllByRole('switch');
  fireEvent.click(switches[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Preferências' }));
}

describe('NotificationPreferences — aviso de gravação só local (sejaatendido-pwa)', () => {
  beforeEach(() => {
    fetchPreferenciasNotificacaoMock.mockReset().mockResolvedValue(PREFS);
    savePreferenciasNotificacaoMock.mockReset();
  });

  it('persistidoNoServidor=false: mostra aviso distinto em role="status"', async () => {
    savePreferenciasNotificacaoMock.mockResolvedValue({ persistidoNoServidor: false });
    await alterarEEsalvar();
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('salvas apenas neste dispositivo');
    expect(screen.queryByText('Preferências de notificação salvas!')).not.toBeInTheDocument();
  });

  it('persistidoNoServidor=true: mantém a mensagem de sucesso', async () => {
    savePreferenciasNotificacaoMock.mockResolvedValue({ persistidoNoServidor: true });
    await alterarEEsalvar();
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Preferências de notificação salvas!');
    expect(status).not.toHaveTextContent('apenas neste dispositivo');
  });
});
