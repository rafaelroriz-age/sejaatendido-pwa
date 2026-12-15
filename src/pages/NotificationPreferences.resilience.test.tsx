import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationPreferences from './NotificationPreferences';

const fetchPreferenciasNotificacaoMock = vi.fn();
const savePreferenciasNotificacaoMock = vi.fn();
const registerPushTokenMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchPreferenciasNotificacao: (...args: unknown[]) => fetchPreferenciasNotificacaoMock(...args),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  registerPushToken: (...args: unknown[]) => registerPushTokenMock(...args),
  savePreferenciasNotificacao: (...args: unknown[]) => savePreferenciasNotificacaoMock(...args),
  testarNotificacaoWhatsapp: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE' }),
}));

const PREFS_SALVAS = {
  pushEnabled: true, emailEnabled: false, whatsappEnabled: false, whatsappNumber: '',
  confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
  cancelamentos: true, prescricoes: true,
};

function renderPage() {
  return render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);
}

/** Simula suporte a push no navegador (Notification + serviceWorker + PushManager). */
function habilitarSuportePush(requestPermission: () => Promise<string>) {
  vi.stubGlobal('Notification', { requestPermission: vi.fn(requestPermission) });
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
}

describe('NotificationPreferences — falha na carga inicial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchPreferenciasNotificacaoMock.mockReset();
    savePreferenciasNotificacaoMock.mockReset();
  });

  it('mostra o erro visível e NÃO exibe o formulário com valores padrão', async () => {
    fetchPreferenciasNotificacaoMock.mockRejectedValue(new Error('Servidor indisponível'));

    renderPage();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível carregar suas preferências');
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /salvar preferências|sem alterações/i })).not.toBeInTheDocument();
    expect(savePreferenciasNotificacaoMock).not.toHaveBeenCalled();
  });

  it('"Tentar novamente" refaz a carga e mostra o formulário quando dá certo', async () => {
    fetchPreferenciasNotificacaoMock
      .mockRejectedValueOnce(new Error('Servidor indisponível'))
      .mockResolvedValueOnce(PREFS_SALVAS);

    renderPage();
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(screen.getAllByRole('switch').length).toBeGreaterThan(0));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchPreferenciasNotificacaoMock).toHaveBeenCalledTimes(2);
  });
});

describe('NotificationPreferences — permissão de push no salvamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchPreferenciasNotificacaoMock.mockReset().mockResolvedValue(PREFS_SALVAS);
    savePreferenciasNotificacaoMock.mockReset().mockResolvedValue(undefined);
    registerPushTokenMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });

  async function alterarEEsalvar() {
    renderPage();
    const switches = await screen.findAllByRole('switch');
    // Ordem: push, email, whatsapp, ... — ligar email gera mudança pendente.
    fireEvent.click(switches[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Preferências' }));
  }

  it('permissão negada: salva as preferências e avisa que a permissão foi negada', async () => {
    habilitarSuportePush(() => Promise.resolve('denied'));

    await alterarEEsalvar();

    expect(await screen.findByText('Preferências salvas, mas a permissão de notificação do navegador foi negada.')).toBeInTheDocument();
    expect(savePreferenciasNotificacaoMock).toHaveBeenCalledTimes(1);
    expect(savePreferenciasNotificacaoMock.mock.calls[0][0]).toMatchObject({ emailEnabled: true });
    expect(registerPushTokenMock).not.toHaveBeenCalled();
  });

  it('requestPermission que lança erro não impede o salvamento', async () => {
    habilitarSuportePush(() => Promise.reject(new Error('Permissão indisponível')));

    await alterarEEsalvar();

    expect(await screen.findByText('Preferências de notificação salvas!')).toBeInTheDocument();
    expect(savePreferenciasNotificacaoMock).toHaveBeenCalledTimes(1);
    expect(savePreferenciasNotificacaoMock.mock.calls[0][0]).toMatchObject({ emailEnabled: true });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
