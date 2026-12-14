import { act, configure, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from './Chat';

// Estabilidade (SA55): findBy*/waitFor com 1s default estouram sob carga (render da página +
// getUser assíncrono). 5s só cobre a espera por elementos; não mascara asserções.
configure({ asyncUtilTimeout: 5000 });

const fetchChatsUsuarioMock = vi.fn();
const fetchMensagensChatMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchChatsUsuario: (...args: unknown[]) => fetchChatsUsuarioMock(...args),
  fetchMensagensChat: (...args: unknown[]) => fetchMensagensChatMock(...args),
  enviarMensagem: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
  fetchConsultasMedico: vi.fn().mockResolvedValue([]),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'paciente-1', tipo: 'PACIENTE', nome: 'Paciente Teste' }),
}));

// delay: null evita setTimeout entre ações do user-event (real ou fake) e o torna independente de carga.
const user = () => userEvent.setup({ delay: null });
const CHAT = {
  chatId: 'chat-1',
  consultaId: 'consulta-1',
  outraParte: { id: 'medico-1', nome: 'Dr. Carlos' },
};

const MENSAGEM = {
  id: 'm1',
  texto: 'Olá, doutor',
  remetente: { id: 'medico-1' },
  criadoEm: '2026-07-20T18:00:00.000Z',
};

/** Abre a conversa e espera a primeira tentativa de carregar mensagens. */
async function abrirConversa() {
  render(
    <MemoryRouter>
      <Chat />
    </MemoryRouter>,
  );
  await user().click(await screen.findByText('Dr. Carlos'));
}

describe('Chat — erro ao carregar mensagens', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    fetchChatsUsuarioMock.mockReset().mockResolvedValue([CHAT]);
    fetchMensagensChatMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mostra aviso visível (role="alert") quando as mensagens não carregam', async () => {
    fetchMensagensChatMock.mockRejectedValue(new Error('Falha de rede'));

    await abrirConversa();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível carregar as mensagens');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });

  it('"Tentar novamente" recarrega e remove o aviso quando dá certo', async () => {
    fetchMensagensChatMock
      .mockRejectedValueOnce(new Error('Falha de rede'))
      .mockResolvedValueOnce([MENSAGEM]);

    await abrirConversa();
    await screen.findByRole('alert');

    await user().click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Olá, doutor')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMensagensChatMock).toHaveBeenCalledTimes(2);
  });

  it('o polling continua após o erro e a próxima leitura bem-sucedida limpa o aviso', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMensagensChatMock
      .mockRejectedValueOnce(new Error('Falha de rede'))
      .mockResolvedValue([MENSAGEM]);

    await abrirConversa();
    await screen.findByRole('alert');
    expect(fetchMensagensChatMock).toHaveBeenCalledTimes(1);

    // Intervalo de polling do Chat é 5s: a segunda tentativa acontece sem ação do usuário.
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });

    expect(fetchMensagensChatMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText('Olá, doutor')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
