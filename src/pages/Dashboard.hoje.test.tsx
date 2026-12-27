import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import type { Consulta } from '../services/api';

// FE-04 (sejaatendido-pwa, SA46): card "Sua consulta hoje" no Dashboard do paciente.

const fetchMinhasConsultasMock = vi.fn<() => Promise<Consulta[]>>();

vi.mock('../services/api', () => ({
  fetchMinhasConsultas: () => fetchMinhasConsultasMock(),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', nome: 'Paciente Teste' }),
  clearAuthSession: vi.fn(),
}));

const LINK = 'https://meet.google.com/SejaAtendido-abc123';
const MIN = 60_000;
// "Agora" = 2026-11-18 12:30 em São Paulo (15:30Z).
const AGORA = Date.parse('2026-11-18T15:30:00.000Z');

function consulta(overrides: Partial<Consulta>): Consulta {
  return {
    id: 'consulta-1',
    medicoId: 'medico-1',
    pacienteId: 'paciente-1',
    dataHora: '2026-11-18T17:30:00.000Z', // 14:30 SP
    status: 'ACEITA',
    meetLink: LINK,
    medico: { usuario: { nome: 'Dr. Teste' } } as any,
    ...overrides,
  } as Consulta;
}

let visibility: DocumentVisibilityState = 'visible';

async function renderDashboard(lista: Consulta[]) {
  fetchMinhasConsultasMock.mockResolvedValue(lista);
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  // Espera a lista sair do skeleton.
  if (lista.length) await screen.findAllByText(lista[0].medico?.usuario?.nome ?? 'Médico');
  else await screen.findByText('Nenhuma consulta');
}

// O card e o polling registram seus setInterval em effects; sob carga a asserção pode rodar
// antes disso e o avanço do relógio falso não dispara nada. vi.waitFor usa timers reais.
async function aguardarIntervalos() {
  await act(async () => { await Promise.resolve(); });
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThanOrEqual(2));
}

describe('Dashboard paciente: card "Sua consulta hoje" (FE-04)', () => {
  beforeEach(() => {
    fetchMinhasConsultasMock.mockReset();
    // Só setInterval/Date são falsos: setTimeout real mantém o findBy/waitFor do RTL.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(AGORA);
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    visibility = 'visible';
  });

  it('sem consulta hoje → sem card', async () => {
    await renderDashboard([consulta({ dataHora: '2026-11-25T17:30:00.000Z' })]);
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('lista vazia → sem card', async () => {
    await renderDashboard([]);
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
  });

  it('consulta daqui a 2 h → card acima da lista com contagem correta', async () => {
    await renderDashboard([consulta({})]);
    const card = screen.getByTestId('consulta-hoje-card');
    expect(within(card).getByRole('heading', { name: 'Sua consulta hoje' })).toBeInTheDocument();
    expect(within(card).getByTestId('consulta-hoje-horario')).toHaveTextContent('14:30');
    expect(within(card).getByTestId('consulta-hoje-medico')).toHaveTextContent('Dr. Teste');
    expect(within(card).getByRole('timer')).toHaveTextContent('Começa em 02:00:00');
    expect(within(card).getByRole('timer')).toHaveAttribute('aria-label', 'Começa às 14:30');
    expect(within(card).getByRole('link', { name: 'Entrar na consulta' })).toHaveAttribute('href', LINK);

    // Card antes do título da lista.
    const titulo = screen.getByRole('heading', { name: 'Próximas Consultas' });
    expect(card.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await aguardarIntervalos();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(within(card).getByRole('timer')).toHaveTextContent('Começa em 01:59:59');
  });

  it('consulta já iniciada → "Em andamento"', async () => {
    await renderDashboard([consulta({ dataHora: '2026-11-18T15:10:00.000Z' })]); // 12:10 SP
    expect(screen.getByRole('timer')).toHaveTextContent('Em andamento');
  });

  it('PENDENTE, CONCLUIDA ou CANCELADA de hoje não geram card', async () => {
    await renderDashboard([
      consulta({ id: 'p', status: 'PENDENTE' }),
      consulta({ id: 'c', status: 'CONCLUIDA' }),
      consulta({ id: 'x', status: 'CANCELADA' }),
    ]);
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
  });

  it('amanhã em SP não aparece mesmo sendo "hoje" em UTC', async () => {
    vi.setSystemTime(Date.parse('2026-11-18T22:00:00.000Z')); // 19:00 SP de 18/11
    await renderDashboard([consulta({ dataHora: '2026-11-19T03:30:00.000Z' })]); // 00:30 SP de 19/11
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
  });

  it('ontem em SP não aparece mesmo sendo "hoje" em UTC', async () => {
    vi.setSystemTime(Date.parse('2026-11-19T01:00:00.000Z')); // 22:00 SP de 18/11
    await renderDashboard([consulta({ status: 'EM_ANDAMENTO', dataHora: '2026-11-18T02:30:00.000Z' })]); // 17/11 23:30 SP
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
  });

  it('23:30 em SP ainda é hoje, mesmo já sendo amanhã em UTC', async () => {
    vi.setSystemTime(Date.parse('2026-11-18T22:00:00.000Z')); // 19:00 SP
    await renderDashboard([consulta({ dataHora: '2026-11-19T02:30:00.000Z' })]); // 23:30 SP
    expect(screen.getByRole('timer')).toHaveTextContent('Começa em 04:30:00');
  });

  it('escolhe a consulta em andamento antes da próxima futura', async () => {
    await renderDashboard([
      consulta({ id: 'futura', dataHora: '2026-11-18T19:00:00.000Z', medico: { usuario: { nome: 'Dr. Teste' } } as any }),
      consulta({ id: 'agora', dataHora: '2026-11-18T15:00:00.000Z', medico: { usuario: { nome: 'Dra. Em Curso' } } as any }),
    ]);
    expect(screen.getByTestId('consulta-hoje-medico')).toHaveTextContent('Dra. Em Curso');
  });

  it('aba oculta pausa a contagem; ao voltar, retoma', async () => {
    await renderDashboard([consulta({})]);
    expect(screen.getByRole('timer')).toHaveTextContent('Começa em 02:00:00');

    await aguardarIntervalos();
    visibility = 'hidden';
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(screen.getByRole('timer')).toHaveTextContent('Começa em 02:00:00');

    visibility = 'visible';
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByRole('timer')).toHaveTextContent('Começa em 01:59:50');
  });

  it('unmount limpa o intervalo da contagem (e o polling)', async () => {
    fetchMinhasConsultasMock.mockResolvedValue([consulta({})]);
    const { unmount } = render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await screen.findByRole('timer');
    // Polling de 30 s + contagem de 1 s. ">=" porque o waitFor do RTL (findBy*) também usa
    // setInterval (falso aqui) e, sob carga, pode ainda estar registrado neste instante.
    // O polling é registrado depois do primeiro await do Dashboard, então aguardamos (vi.waitFor
    // usa timers reais) em vez de assumir que já existe quando o card aparece.
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThanOrEqual(2));
    unmount();
    // Após o unmount nenhum intervalo do Dashboard/contagem sobrevive.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('não altera as chamadas de API: um fetch na montagem', async () => {
    await renderDashboard([consulta({})]);
    const antes = fetchMinhasConsultasMock.mock.calls.length;
    expect(antes).toBe(1);
    await aguardarIntervalos();
    act(() => { vi.advanceTimersByTime(5 * MIN); });
    // Só o polling existente de 30 s busca de novo (10 vezes em 5 min), relativo ao baseline.
    expect(fetchMinhasConsultasMock).toHaveBeenCalledTimes(antes + 10);
  });
});
