import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import AdminFraudReview from './AdminFraudReview';
import type { CasoRisco } from '../services/api';
import { confirmDialog, promptDialog } from '../utils/dialog';

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

const fetchCasosRiscoMock = vi.fn();
const decidirCasoRiscoMock = vi.fn();
const navigateMock = vi.fn();
const clearAuthSessionMock = vi.fn();

vi.mock('../storage/localStorage', async () => {
  const actual = await vi.importActual<typeof import('../storage/localStorage')>('../storage/localStorage');
  return {
    ...actual,
    clearAuthSession: (...args: unknown[]) => clearAuthSessionMock(...args),
  };
});

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    fetchCasosRisco: (...args: unknown[]) => fetchCasosRiscoMock(...args),
    decidirCasoRisco: (...args: unknown[]) => decidirCasoRiscoMock(...args),
  };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

function baseCaso(overrides: Partial<CasoRisco> = {}): CasoRisco {
  return {
    id: 'caso-001',
    status: 'PENDENTE',
    criadoEm: '2026-07-20T10:00:00.000Z',
    pagamento: { id: 'pag-001', valor: 150, metodo: 'cartao' },
    paciente: { id: 'paciente-001', nome: 'Fulano de Tal', email: 'fulano@teste.com' },
    riscoAvaliacao: { score: 82, faixa: 'ALTO' },
    ...overrides,
  };
}

async function renderPage() {
  render(
    <MemoryRouter>
      <AdminFraudReview />
    </MemoryRouter>,
  );
  await waitFor(() => expect(fetchCasosRiscoMock).toHaveBeenCalled());
}

describe('AdminFraudReview: sessão expirada (401/403) e erros comuns', () => {
  beforeEach(() => {
    fetchCasosRiscoMock.mockReset().mockResolvedValue([]);
    decidirCasoRiscoMock.mockReset();
    navigateMock.mockReset();
    clearAuthSessionMock.mockReset();
    (confirmDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue(true);
    (promptDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue('Motivo de teste');
  });

  it.each([401, 403])('carga com %i limpa a sessão e vai a /login', async (status) => {
    fetchCasosRiscoMock.mockRejectedValue({ response: { status } });
    await renderPage();

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('carga com 500 mostra o erro atual, sem sair da tela', async () => {
    fetchCasosRiscoMock.mockRejectedValue({ response: { status: 500 } });
    await renderPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each([401, 403])('aprovar com %i limpa a sessão e vai a /login', async (status) => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockRejectedValue({ response: { status } });
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('bloquear com 401 limpa a sessão e vai a /login', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockRejectedValue({ response: { status: 401 } });
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Bloquear caso de Fulano de Tal/i }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('aprovar com 500 mostra o erro atual, sem sair da tela', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockRejectedValue({ response: { status: 500 } });
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe('AdminFraudReview', () => {
  beforeEach(() => {
    fetchCasosRiscoMock.mockReset().mockResolvedValue([]);
    decidirCasoRiscoMock.mockReset();
    navigateMock.mockReset();
    (confirmDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue(true);
    (promptDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue('Motivo de teste');
  });

  it('exibe estado vazio quando não há casos pendentes', async () => {
    await renderPage();
    expect(await screen.findByText('Nenhum caso')).toBeInTheDocument();
  });

  it('lista um caso pendente com faixa de risco e valor', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    await renderPage();

    expect(await screen.findByText('Fulano de Tal')).toBeInTheDocument();
    expect(screen.getByText('R$ 150,00')).toBeInTheDocument();
    expect(screen.getByText('Risco alto')).toBeInTheDocument();
  });

  it('aprova um caso e remove da lista', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockResolvedValue(baseCaso({ status: 'APROVADO' }));
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    await waitFor(() => expect(decidirCasoRiscoMock).toHaveBeenCalledWith('caso-001', 'APROVAR'));
    await waitFor(() => expect(screen.queryByText('Fulano de Tal')).not.toBeInTheDocument());
  });

  it('bloqueia um caso pedindo motivo e remove da lista', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockResolvedValue(baseCaso({ status: 'BLOQUEADO' }));
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Bloquear caso de Fulano de Tal/i }));

    await waitFor(() => expect(decidirCasoRiscoMock).toHaveBeenCalledWith('caso-001', 'BLOQUEAR', 'Motivo de teste'));
    await waitFor(() => expect(screen.queryByText('Fulano de Tal')).not.toBeInTheDocument());
  });

  it('troca de aba e recarrega os casos filtrados por status', async () => {
    fetchCasosRiscoMock.mockResolvedValue([]);
    await renderPage();

    fireEvent.click(screen.getByRole('tab', { name: 'Aprovados' }));

    await waitFor(() => expect(fetchCasosRiscoMock).toHaveBeenCalledWith('APROVADO'));
  });
  it('cancelar a confirmação não chama a API', async () => {
    (confirmDialog as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(decidirCasoRiscoMock).not.toHaveBeenCalled();
    expect(screen.getByText('Fulano de Tal')).toBeInTheDocument();
  });

  it('confirmar a aprovação chama a API e mostra status de sucesso', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockResolvedValue(baseCaso({ status: 'APROVADO' }));
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    await waitFor(() => expect(decidirCasoRiscoMock).toHaveBeenCalledWith('caso-001', 'APROVAR'));
    expect(await screen.findByRole('status')).toHaveTextContent('aprovado');
  });

  it('erro na decisão renderiza banner de erro com role alert', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockRejectedValue(new Error('falhou'));
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));

    const banner = await screen.findByRole('alert');
    expect(banner).toBeInTheDocument();
    expect(screen.queryByText(/aprovado\./)).not.toBeInTheDocument();
  });

  it('trocar de aba limpa o feedback', async () => {
    fetchCasosRiscoMock.mockResolvedValue([baseCaso()]);
    decidirCasoRiscoMock.mockResolvedValue(baseCaso({ status: 'APROVADO' }));
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Aprovar caso de Fulano de Tal/i }));
    expect(await screen.findByText(/Caso de Fulano de Tal aprovado\./)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Aprovados' }));

    await waitFor(() => expect(screen.queryByText(/aprovado\./)).not.toBeInTheDocument());
  });

  describe('data/hora do caso (America/Sao_Paulo)', () => {
    it('exibe data e hora em São Paulo, independente do TZ do processo', async () => {
      const original = process.env.TZ;
      try {
        for (const tz of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles']) {
          process.env.TZ = tz;
          fetchCasosRiscoMock.mockReset().mockResolvedValue([baseCaso({ criadoEm: '2026-07-20T10:00:00.000Z' })]);
          const { unmount } = render(
            <MemoryRouter>
              <AdminFraudReview />
            </MemoryRouter>,
          );
          expect(await screen.findByText(/20\/07\/2026/)).toHaveTextContent('07:00');
          unmount();
        }
      } finally {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
      }
    });

    it('exibe "—" quando a data é ausente ou inválida', async () => {
      fetchCasosRiscoMock.mockResolvedValue([baseCaso({ criadoEm: 'não-é-data' })]);
      await renderPage();
      expect(await screen.findByText('Fulano de Tal')).toBeInTheDocument();
      expect(screen.getByText('—')).toBeInTheDocument();
    });
  });
});
