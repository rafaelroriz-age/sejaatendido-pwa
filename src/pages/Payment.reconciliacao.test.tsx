// Revisão pré-lançamento (docs/plans/2026-11-30-revisao-pre-lancamento.md), sejaatendido-pwa:
// B1 (timeout sem reconciliação), R2 (cartão em análise) e R3 (troca PIX -> cartão).
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import Payment from './Payment';

const criarPagamentoMock = vi.fn();
const syncPagamentoMock = vi.fn();
const pagarComCartaoTokenMock = vi.fn();
const fetchCartoesSalvosMock = vi.fn();
const navigateMock = vi.fn();

vi.mock('../services/api', () => ({
  criarPagamento: (...args: unknown[]) => criarPagamentoMock(...args),
  syncPagamento: (...args: unknown[]) => syncPagamentoMock(...args),
  pagarComCartaoToken: (...args: unknown[]) => pagarComCartaoTokenMock(...args),
  fetchCartoesSalvos: (...args: unknown[]) => fetchCartoesSalvosMock(...args),
  removerCartaoSalvo: vi.fn(),
  fetchMinhasConsultas: vi.fn(),
}));
vi.mock('../services/asaas', () => ({ tokenizeCreditCard: vi.fn() }));
vi.mock('../storage/localStorage', () => ({ getUser: vi.fn().mockResolvedValue(null), getAuthSession: vi.fn() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

const semPagamento = () => ({ response: { status: 404, data: { erro: 'Nenhum pagamento encontrado' } } });
const timeoutAxios = () => Object.assign(new Error('timeout of 60000ms exceeded'), { code: 'ECONNABORTED' });
const PIX_PENDENTE = {
  pagamento: { id: 'pag-pix', status: 'AGUARDANDO' },
  pix: { qrCode: 'codigo-pix-1', qrCodeBase64: 'b64', validade: new Date(Date.now() + 30 * 60 * 1000).toISOString() },
};

function renderPayment() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/payment', state: { consultaId: 'consulta-1', valor: 10000 } }]}>
      <Payment />
    </MemoryRouter>,
  );
}

async function abrirCartaoSalvo() {
  renderPayment();
  const cartao = await screen.findByRole('button', { name: 'Cartão' });
  await act(async () => { fireEvent.click(cartao); });
  return screen.findByRole('button', { name: /pagar com cartão terminado em 1234/i });
}

const pagoNoPainel = () => expect(navigateMock).toHaveBeenCalledWith('/dashboard', expect.objectContaining({
  state: expect.objectContaining({ paymentSuccess: true, consultaId: 'consulta-1' }),
}));

beforeEach(() => {
  criarPagamentoMock.mockReset();
  syncPagamentoMock.mockReset().mockRejectedValueOnce(semPagamento());
  pagarComCartaoTokenMock.mockReset();
  fetchCartoesSalvosMock.mockReset().mockResolvedValue([{ id: 'card-1', ultimosDigitos: '1234', bandeira: 'visa' }]);
  navigateMock.mockReset();
  window.sessionStorage.clear();
});

afterEach(() => { vi.useRealTimers(); });

describe('B1: cartão sem resposta do servidor', () => {
  it('timeout e o sync diz PAGO: vai ao painel sem cobrar de novo', async () => {
    pagarComCartaoTokenMock.mockRejectedValue(timeoutAxios());
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PAGO' } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    await waitFor(pagoNoPainel);
    expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/tente novamente em instantes/i)).not.toBeInTheDocument();
  });

  it('timeout e o sync diz pendente: mostra "em análise" e trava cartão e PIX', async () => {
    pagarComCartaoTokenMock.mockRejectedValue(timeoutAxios());
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PENDENTE' } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect(await screen.findByText(/pagamento em análise/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'PIX' })).toBeDisabled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('erro 504 do gateway também reconcilia; sync 404 (sem cobrança) libera nova tentativa', async () => {
    pagarComCartaoTokenMock.mockRejectedValue({ response: { status: 504, data: {} } });
    syncPagamentoMock.mockRejectedValue(semPagamento());
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect(await screen.findByText(/nenhuma cobrança foi registrada/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeEnabled();
  });

  it('sync também sem resposta: mantém travado e oferece verificar de novo', async () => {
    pagarComCartaoTokenMock.mockRejectedValue(timeoutAxios());
    syncPagamentoMock.mockRejectedValue(new Error('Network Error'));
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect(await screen.findByText(/não conseguimos confirmar se o pagamento foi feito/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeDisabled();

    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PAGO' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /verificar pagamento agora/i })); });
    await waitFor(pagoNoPainel);
    expect(pagarComCartaoTokenMock).toHaveBeenCalledTimes(1);
  });

  it('recusa com resposta do servidor (4xx) continua mostrando o erro, sem reconciliar', async () => {
    pagarComCartaoTokenMock.mockRejectedValue({ response: { status: 400, data: { erro: 'Cartão inválido' } } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect(await screen.findByText('Cartão inválido')).toBeInTheDocument();
    expect(syncPagamentoMock).toHaveBeenCalledTimes(1); // só a checagem ao abrir a tela
  });
});

describe('B1.3: cobrança em andamento no servidor (409 COBRANCA_EM_ANDAMENTO)', () => {
  const emAndamento = () => ({
    response: { status: 409, data: { erro: 'Já existe uma cobrança em andamento para esta consulta.', codigo: 'COBRANCA_EM_ANDAMENTO' } },
  });

  it('reconcilia pelo sync em vez de dizer "já paga"; sync PAGO vai ao painel', async () => {
    pagarComCartaoTokenMock.mockRejectedValue(emAndamento());
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PAGO' } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    await waitFor(pagoNoPainel);
    expect(screen.queryByText(/esta consulta já foi paga/i)).not.toBeInTheDocument();
  });

  it('sync pendente: mostra "em análise" e trava novas tentativas', async () => {
    pagarComCartaoTokenMock.mockRejectedValue(emAndamento());
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PENDENTE' } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect(await screen.findByText(/pagamento em análise/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeDisabled();
  });

  it('409 sem o código continua significando "já paga"', async () => {
    pagarComCartaoTokenMock.mockRejectedValue({ response: { status: 409, data: { erro: 'Esta consulta já foi paga' } } });
    const pagar = await abrirCartaoSalvo();
    await act(async () => { fireEvent.click(pagar); });
    expect((await screen.findAllByText(/esta consulta já foi paga/i)).length).toBeGreaterThan(0);
  });
});

describe('B1: PIX sem resposta do servidor', () => {
  it('timeout ao gerar e o servidor já criou o PIX: mostra o QR existente sem criar outro', async () => {
    criarPagamentoMock.mockRejectedValue(timeoutAxios());
    syncPagamentoMock.mockResolvedValue(PIX_PENDENTE);
    renderPayment();
    const gerar = await screen.findByRole('button', { name: /gerar código pix/i });
    await act(async () => { fireEvent.click(gerar); });
    expect(await screen.findByText('codigo-pix-1')).toBeInTheDocument();
    expect(criarPagamentoMock).toHaveBeenCalledTimes(1);
  });
});

describe('R2: cartão sem resultado definitivo', () => {
  it('resposta pendente (aprovado ausente): avisa, trava e acompanha pelo polling até PAGO', async () => {
    pagarComCartaoTokenMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PENDENTE' }, cartao: { status: 'pending' } });
    const pagar = await abrirCartaoSalvo();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(pagar); });
    expect(screen.getByText(/pagamento em análise/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'PIX' })).toBeDisabled();

    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PAGO' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    pagoNoPainel();
  });

  it('pendente que depois falha: libera nova tentativa com aviso', async () => {
    pagarComCartaoTokenMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PENDENTE' } });
    const pagar = await abrirCartaoSalvo();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(pagar); });
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'FALHOU' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.getByText(/pagamento com cartão não foi concluído/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeEnabled();
  });

  it('ao reabrir /payment com pagamento pendente sem QR: mostra "em análise" no cartão', async () => {
    syncPagamentoMock.mockReset().mockResolvedValue({ pagamento: { id: 'pag-1', status: 'PENDENTE' } });
    renderPayment();
    expect(await screen.findByText(/pagamento em análise/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cartão' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'PIX' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /gerar código pix/i })).not.toBeInTheDocument();
  });
});

describe('PIX em aberto ao reabrir a tela', () => {
  it('sem o código: oferece gerar outro, nunca "cartão em análise"', async () => {
    syncPagamentoMock.mockReset().mockResolvedValue({ pagamento: { id: 'pag-1', status: 'AGUARDANDO', metodo: 'PIX' } });
    criarPagamentoMock.mockResolvedValue(PIX_PENDENTE);
    renderPayment();
    const gerar = await screen.findByRole('button', { name: /gerar novo código pix/i });
    expect(screen.queryByText(/em análise/i)).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(gerar); });
    expect(await screen.findByText('codigo-pix-1')).toBeInTheDocument();
    expect(screen.queryByText(/você já tem um pix em aberto/i)).not.toBeInTheDocument();
  });

  it('com o código no sync: mostra o mesmo QR, sem gerar outro', async () => {
    syncPagamentoMock.mockReset().mockResolvedValue({ ...PIX_PENDENTE, pagamento: { id: 'pag-pix', status: 'AGUARDANDO', metodo: 'PIX' } });
    renderPayment();
    expect(await screen.findByText('codigo-pix-1')).toBeInTheDocument();
    expect(criarPagamentoMock).not.toHaveBeenCalled();
  });

  it('cobrança venceu com a tela aberta: oferece gerar outra', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    syncPagamentoMock.mockReset().mockResolvedValueOnce({ ...PIX_PENDENTE, pagamento: { id: 'pag-pix', status: 'AGUARDANDO', metodo: 'PIX' } })
      .mockResolvedValue({ pagamento: { id: 'pag-pix', status: 'FALHOU', metodo: 'PIX' } });
    renderPayment();
    expect(await screen.findByText('codigo-pix-1')).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(5100); });
    expect(screen.getByRole('button', { name: /gerar novo código pix/i })).toBeEnabled();
  });

  it('PAGAMENTO_BLOQUEADO manda ao suporte, sem dizer "já paga"', async () => {
    criarPagamentoMock.mockRejectedValue({ response: { status: 409, data: { codigo: 'PAGAMENTO_BLOQUEADO', erro: 'x' } } });
    renderPayment();
    const gerar = await screen.findByRole('button', { name: /gerar código pix/i });
    await act(async () => { fireEvent.click(gerar); });
    expect(await screen.findByText(/fale com o suporte/i)).toBeInTheDocument();
    expect(screen.queryByText(/já foi paga/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /gerar código pix/i })).not.toBeInTheDocument();
  });
});

describe('R3: trocar de PIX pendente para cartão', () => {
  async function gerarPix() {
    criarPagamentoMock.mockResolvedValue(PIX_PENDENTE);
    renderPayment();
    const gerar = await screen.findByRole('button', { name: /gerar código pix/i });
    await act(async () => { fireEvent.click(gerar); });
    expect(await screen.findByText('codigo-pix-1')).toBeInTheDocument();
  }

  it('pede confirmação e mantém o QR ao escolher "Continuar com o PIX"', async () => {
    await gerarPix();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cartão' })); });
    expect(screen.getByText(/já gerou um PIX para esta consulta/i)).toBeInTheDocument();
    expect(screen.getByText('codigo-pix-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PIX' })).toHaveAttribute('aria-pressed', 'true');

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /continuar com o pix/i })); });
    expect(screen.queryByText(/já gerou um PIX para esta consulta/i)).not.toBeInTheDocument();
    expect(screen.getByText('codigo-pix-1')).toBeInTheDocument();
  });

  it('troca para cartão só depois de "Pagar com cartão mesmo assim"', async () => {
    await gerarPix();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cartão' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /pagar com cartão mesmo assim/i })); });
    expect(screen.getByRole('button', { name: 'Cartão' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('button', { name: /pagar com cartão terminado em 1234/i })).toBeInTheDocument();
  });

  it('sem PIX gerado, troca direto, sem confirmação', async () => {
    renderPayment();
    const cartao = await screen.findByRole('button', { name: 'Cartão' });
    await act(async () => { fireEvent.click(cartao); });
    expect(screen.queryByText(/já gerou um PIX/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cartão' })).toHaveAttribute('aria-pressed', 'true');
  });
});
