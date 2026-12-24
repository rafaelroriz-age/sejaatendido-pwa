import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import Payment from './Payment';

// D3 (revisão pré-lançamento): a trava síncrona (submittingRef) deve impedir
// dois envios de cartão novo no mesmo tick de gerar duas cobranças.

const criarPagamentoMock = vi.fn();
const syncPagamentoMock = vi.fn();
const pagarComCartaoTokenMock = vi.fn();
const fetchCartoesSalvosMock = vi.fn();
const removerCartaoSalvoMock = vi.fn();
const fetchMinhasConsultasMock = vi.fn();
const navigateMock = vi.fn();
const getUserMock = vi.fn();
const tokenizeCreditCardMock = vi.fn();

vi.mock('../services/api', () => ({
  criarPagamento: (...args: unknown[]) => criarPagamentoMock(...args),
  syncPagamento: (...args: unknown[]) => syncPagamentoMock(...args),
  pagarComCartaoToken: (...args: unknown[]) => pagarComCartaoTokenMock(...args),
  fetchCartoesSalvos: (...args: unknown[]) => fetchCartoesSalvosMock(...args),
  removerCartaoSalvo: (...args: unknown[]) => removerCartaoSalvoMock(...args),
  fetchMinhasConsultas: (...args: unknown[]) => fetchMinhasConsultasMock(...args),
}));

vi.mock('../services/asaas', () => ({
  tokenizeCreditCard: (...args: unknown[]) => tokenizeCreditCardMock(...args),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: (...args: unknown[]) => getUserMock(...args),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

function renderPayment(consultaId = 'consulta-1', valor = 10000) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/payment', state: { consultaId, valor } }]}>
      <Payment />
    </MemoryRouter>,
  );
}

async function preencherFormularioCartaoNovo() {
  fireEvent.change(await screen.findByLabelText(/número do cartão/i), { target: { value: '4444444444444444' } });
  fireEvent.change(screen.getByLabelText(/mês de validade/i), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText(/ano de validade/i), { target: { value: String(new Date().getFullYear() + 3) } });
  fireEvent.change(screen.getByLabelText(/^cvv$/i), { target: { value: '123' } });
  fireEvent.change(screen.getByLabelText(/nome impresso no cartão/i), { target: { value: 'Fulano de Tal' } });
  fireEvent.change(screen.getByLabelText(/email do titular/i), { target: { value: 'fulano@teste.com' } });
  fireEvent.change(screen.getByLabelText(/cpf do titular/i), { target: { value: '52998224725' } });
  fireEvent.change(screen.getByLabelText(/telefone do titular/i), { target: { value: '11988887777' } });
  fireEvent.change(screen.getByLabelText(/cep do titular/i), { target: { value: '01310930' } });
  fireEvent.change(screen.getByLabelText(/número do endereço/i), { target: { value: '123' } });
}

function semPagamentoExistenteError() {
  return { response: { status: 404, data: { erro: 'Nenhum pagamento encontrado' } } };
}

describe('Payment — trava de envio do cartão novo (D3)', () => {
  beforeEach(() => {
    criarPagamentoMock.mockReset();
    syncPagamentoMock.mockReset();
    pagarComCartaoTokenMock.mockReset();
    fetchCartoesSalvosMock.mockReset();
    removerCartaoSalvoMock.mockReset();
    tokenizeCreditCardMock.mockReset();
    navigateMock.mockReset();
    getUserMock.mockReset().mockResolvedValue(null);
    window.sessionStorage.clear();
    syncPagamentoMock.mockRejectedValue(semPagamentoExistenteError());
    fetchCartoesSalvosMock.mockResolvedValue([]);
    tokenizeCreditCardMock.mockResolvedValue({
      creditCardToken: 'token-abc',
      creditCardNumber: '4444',
      creditCardBrand: 'VISA',
    });
  });

  async function abrirCartaoNovo() {
    renderPayment();
    const cartaoTab = await screen.findByRole('button', { name: 'Cartão' });
    await act(async () => { fireEvent.click(cartaoTab); });
    await preencherFormularioCartaoNovo();
    return screen.getByRole('form', { name: /formulário de novo cartão de crédito/i });
  }

  it('dois envios no mesmo tick geram uma única chamada a pagarComCartaoToken', async () => {
    let liberarPrimeira: (value: unknown) => void = () => {};
    pagarComCartaoTokenMock.mockImplementationOnce(() => new Promise(resolve => { liberarPrimeira = resolve; }));

    const form = await abrirCartaoNovo();

    // Dois submits síncronos, antes de qualquer await resolver.
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(1));
    expect(tokenizeCreditCardMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      liberarPrimeira({ pagamento: { id: 'pag-1', status: 'PAGO' }, cartao: { aprovado: true } });
    });
    await waitFor(() => expect(navigateMock).toHaveBeenCalledTimes(1));
    expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(1);
  });

  it('após o fim da primeira chamada, um novo envio de cartão é aceito', async () => {
    // Primeira chamada: recusada (sem navegação), o formulário continua disponível.
    pagarComCartaoTokenMock.mockResolvedValueOnce({
      pagamento: { id: 'pag-1', status: 'RECUSADO' },
      cartao: { status: 'declined', statusDetail: 'insufficient', aprovado: false },
    });
    pagarComCartaoTokenMock.mockResolvedValueOnce({
      pagamento: { id: 'pag-2', status: 'PAGO' },
      cartao: { status: 'approved', statusDetail: 'accredited', aprovado: true },
    });

    const form = await abrirCartaoNovo();

    fireEvent.submit(form);
    await waitFor(() => expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(1));

    fireEvent.submit(form);
    await waitFor(() => expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/dashboard', expect.objectContaining({
      state: expect.objectContaining({ paymentSuccess: true, consultaId: 'consulta-1' }),
    })));
  });
});
