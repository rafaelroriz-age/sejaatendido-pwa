import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import Payment from './Payment';

const criarPagamentoMock = vi.fn();
const syncPagamentoMock = vi.fn();
const pagarComCartaoTokenMock = vi.fn();
const fetchCartoesSalvosMock = vi.fn();
const removerCartaoSalvoMock = vi.fn();
const navigateMock = vi.fn();
const getUserMock = vi.fn();

vi.mock('../services/api', () => ({
  criarPagamento: (...args: unknown[]) => criarPagamentoMock(...args),
  syncPagamento: (...args: unknown[]) => syncPagamentoMock(...args),
  pagarComCartaoToken: (...args: unknown[]) => pagarComCartaoTokenMock(...args),
  fetchCartoesSalvos: (...args: unknown[]) => fetchCartoesSalvosMock(...args),
  removerCartaoSalvo: (...args: unknown[]) => removerCartaoSalvoMock(...args),
}));

vi.mock('../services/asaas', () => ({ tokenizeCreditCard: vi.fn() }));

vi.mock('../storage/localStorage', () => ({
  getUser: (...args: unknown[]) => getUserMock(...args),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

function renderPayment(valor = 15000) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/payment', state: { consultaId: 'consulta-1', valor } }]}>
      <Payment />
    </MemoryRouter>,
  );
}

const semPagamento = () => ({ response: { status: 404, data: { erro: 'Nenhum pagamento encontrado' } } });

describe('Payment — restante do item 3 (validade PIX, Dinheiro, parcelas)', () => {
  const originalTz = process.env.TZ;

  beforeEach(() => {
    criarPagamentoMock.mockReset();
    syncPagamentoMock.mockReset().mockRejectedValue(semPagamento());
    pagarComCartaoTokenMock.mockReset();
    fetchCartoesSalvosMock.mockReset().mockResolvedValue([]);
    removerCartaoSalvoMock.mockReset();
    navigateMock.mockReset();
    getUserMock.mockReset().mockResolvedValue(null);
    window.sessionStorage.clear();
  });

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('validade do PIX aparece em horário de São Paulo mesmo com TZ do processo diferente', async () => {
    process.env.TZ = 'Pacific/Kiritimati';
    const futuro = new Date(Date.now() + 60 * 60 * 1000);
    syncPagamentoMock.mockResolvedValue({
      pagamento: { id: 'pag-1', status: 'AGUARDANDO' },
      pix: { qrCode: 'copia-e-cola', qrCodeBase64: 'b64', validade: futuro.toISOString() },
    });
    const esperado = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
    }).format(futuro);

    renderPayment();
    expect(await screen.findByText(esperado)).toBeInTheDocument();
  });

  it('validade inválida mostra "—" sem quebrar a tela', async () => {
    syncPagamentoMock.mockResolvedValue({
      pagamento: { id: 'pag-1', status: 'AGUARDANDO' },
      pix: { qrCode: 'copia-e-cola', qrCodeBase64: 'b64', validade: 'não-é-data' },
    });
    renderPayment();
    expect(await screen.findByText('copia-e-cola')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('"Dinheiro" é botão desabilitado, com aria-disabled, texto "Indisponível" e sem efeito ao clicar', async () => {
    renderPayment();
    const dinheiro = await screen.findByRole('button', { name: /dinheiro/i });
    expect(dinheiro).toBeDisabled();
    expect(dinheiro).toHaveAttribute('aria-disabled', 'true');
    expect(dinheiro).toHaveTextContent('Indisponível');
    fireEvent.click(dinheiro);
    expect(criarPagamentoMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'PIX' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opções de parcela mostram o valor por parcela (3x de R$ 50,00)', async () => {
    renderPayment(15000);
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Cartão' })); });
    const select = await screen.findByLabelText('Parcelas');
    const labels = Array.from(select.querySelectorAll('option')).map(o => o.textContent);
    expect(labels).toContain('À vista — R$ 150,00');
    expect(labels).toContain('3x de R$ 50,00');
    expect(labels).toContain('12x de R$ 12,50');
  });

  it('parcelas com resto mostram a primeira parcela maior', async () => {
    renderPayment(10000);
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Cartão' })); });
    const select = await screen.findByLabelText('Parcelas');
    const labels = Array.from(select.querySelectorAll('option')).map(o => o.textContent);
    expect(labels).toContain('3x de R$ 33,33 (1ª de R$ 33,34)');
  });
});
