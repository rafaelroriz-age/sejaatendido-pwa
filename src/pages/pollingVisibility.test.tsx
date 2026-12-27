import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from './Chat';
import Dashboard from './Dashboard';
import DoctorDashboard from './DoctorDashboard';
import Payment from './Payment';
import ConsultaHojeCard from '../components/ConsultaHojeCard';
import type { Consulta } from '../services/api';

// Item 1.12 (sejaatendido-pwa, SA110): todos os pollings pausam com a aba oculta e retomam ao voltar.

const fetchMinhasConsultasMock = vi.fn();
const fetchConsultasMedicoMock = vi.fn();
const fetchChatsUsuarioMock = vi.fn();
const fetchMensagensChatMock = vi.fn();
const syncPagamentoMock = vi.fn();
const criarPagamentoMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchMinhasConsultas: (...a: unknown[]) => fetchMinhasConsultasMock(...a),
  fetchConsultasMedico: (...a: unknown[]) => fetchConsultasMedicoMock(...a),
  fetchChatsUsuario: (...a: unknown[]) => fetchChatsUsuarioMock(...a),
  fetchMensagensChat: (...a: unknown[]) => fetchMensagensChatMock(...a),
  enviarMensagem: vi.fn(),
  syncPagamento: (...a: unknown[]) => syncPagamentoMock(...a),
  criarPagamento: (...a: unknown[]) => criarPagamentoMock(...a),
  pagarComCartaoToken: vi.fn(),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  removerCartaoSalvo: vi.fn(),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  fetchCrmStatus: vi.fn().mockResolvedValue({ crmCartaoValidado: true, status: 'APROVADO' }),
  updateConsultaMedico: vi.fn(),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock('../services/asaas', () => ({ tokenizeCreditCard: vi.fn() }));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE', nome: 'Paciente Teste', cpf: '52998224725' }),
  clearAuthSession: vi.fn(),
}));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn(), handleApiError: () => 'erro' }));
vi.mock('../utils/dialog', () => ({ confirmDialog: vi.fn().mockResolvedValue(true), alertDialog: vi.fn() }));

let visibility: DocumentVisibilityState = 'visible';
const INTERVAL = 60_000; // acima de qualquer período de polling (5 s / 30 s)

function setVisibility(v: DocumentVisibilityState) {
  visibility = v;
}

const AGORA = Date.parse('2026-11-18T15:30:00.000Z');

function consulta(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    status: 'ACEITA',
    dataHora: '2026-11-18T17:30:00.000Z',
    meetLink: 'https://meet.google.com/x',
    pacienteNome: 'Ana',
    medico: { usuario: { nome: 'Dr. Teste' } },
    ...overrides,
  };
}

beforeEach(() => {
  [fetchMinhasConsultasMock, fetchConsultasMedicoMock, fetchChatsUsuarioMock, fetchMensagensChatMock,
    syncPagamentoMock, criarPagamentoMock].forEach(m => m.mockReset());
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  visibility = 'visible';
});

// Só relógios falsos de intervalo: setTimeout real mantém findBy/waitFor do RTL.
function fakeIntervals() {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(AGORA);
}

async function avancar(ms: number) {
  await act(async () => { vi.advanceTimersByTime(ms); });
}

describe('pollings pausam em aba oculta (item 1.12)', () => {
  it('Dashboard (paciente): fetchMinhasConsultas', async () => {
    fakeIntervals();
    fetchMinhasConsultasMock.mockResolvedValue([consulta()]);
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await screen.findAllByText('Dr. Teste');
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1));
    const base = fetchMinhasConsultasMock.mock.calls.length;

    setVisibility('hidden');
    await avancar(INTERVAL);
    expect(fetchMinhasConsultasMock).toHaveBeenCalledTimes(base);

    setVisibility('visible');
    await avancar(INTERVAL);
    expect(fetchMinhasConsultasMock.mock.calls.length).toBeGreaterThan(base);
  });

  it('DoctorDashboard: fetchConsultasMedico', async () => {
    fakeIntervals();
    fetchConsultasMedicoMock.mockResolvedValue([consulta({ status: 'PENDENTE' })]);
    render(<MemoryRouter><DoctorDashboard /></MemoryRouter>);
    await screen.findAllByText('Ana');
    const base = fetchConsultasMedicoMock.mock.calls.length;

    setVisibility('hidden');
    await avancar(INTERVAL);
    expect(fetchConsultasMedicoMock).toHaveBeenCalledTimes(base);

    setVisibility('visible');
    await avancar(INTERVAL);
    expect(fetchConsultasMedicoMock.mock.calls.length).toBeGreaterThan(base);
  });

  it('Chat: fetchMensagensChat', async () => {
    fakeIntervals();
    fetchChatsUsuarioMock.mockResolvedValue([
      { chatId: 'chat-1', consultaId: 'c1', outraParte: { id: 'm1', nome: 'Dr. Carlos' } },
    ]);
    fetchMensagensChatMock.mockResolvedValue([]);
    fetchMinhasConsultasMock.mockResolvedValue([]);
    fetchConsultasMedicoMock.mockResolvedValue([]);
    render(<MemoryRouter initialEntries={['/chat?consultaId=c1']}><Chat /></MemoryRouter>);
    await vi.waitFor(() => expect(fetchMensagensChatMock).toHaveBeenCalled());
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1));
    const base = fetchMensagensChatMock.mock.calls.length;

    setVisibility('hidden');
    await avancar(INTERVAL);
    expect(fetchMensagensChatMock).toHaveBeenCalledTimes(base);

    setVisibility('visible');
    await avancar(INTERVAL);
    expect(fetchMensagensChatMock.mock.calls.length).toBeGreaterThan(base);
  });

  it('Payment: syncPagamento (polling de status do PIX)', async () => {
    syncPagamentoMock.mockRejectedValueOnce({ response: { status: 404, data: { erro: 'Nenhum pagamento encontrado' } } });
    criarPagamentoMock.mockResolvedValue({
      pagamento: { id: 'pag-1', status: 'AGUARDANDO' },
      pix: { qrCode: 'codigo-1', qrCodeBase64: 'b64', validade: new Date(Date.now() + 10 * 60 * 1000).toISOString() },
    });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/payment', state: { consultaId: 'consulta-1', valor: 10000 } }]}>
        <Payment />
      </MemoryRouter>,
    );
    const btn = await screen.findByRole('button', { name: /gerar código pix/i });

    vi.useFakeTimers();
    await act(async () => { fireEvent.click(btn); });
    expect(screen.getByText('codigo-1')).toBeInTheDocument();
    syncPagamentoMock.mockResolvedValue({ pagamento: { id: 'pag-1', status: 'AGUARDANDO' } });
    const base = syncPagamentoMock.mock.calls.length;

    setVisibility('hidden');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(syncPagamentoMock).toHaveBeenCalledTimes(base);

    setVisibility('visible');
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(syncPagamentoMock.mock.calls.length).toBeGreaterThan(base);
  });

  it('ConsultaHojeCard: contagem regressiva congela oculta e retoma visível', () => {
    vi.useFakeTimers();
    vi.setSystemTime(AGORA);
    render(<ConsultaHojeCard consulta={consulta() as unknown as Consulta} />);
    const timer = () => screen.getByRole('timer').textContent;
    act(() => { vi.advanceTimersByTime(1000); });
    const antes = timer();

    setVisibility('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(INTERVAL); });
    expect(timer()).toBe(antes);

    setVisibility('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(timer()).not.toBe(antes);
  });
});
