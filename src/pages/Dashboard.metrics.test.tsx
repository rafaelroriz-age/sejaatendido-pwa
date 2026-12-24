import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import type { Consulta } from '../services/api';

const fetchMinhasConsultasMock = vi.fn<() => Promise<Consulta[]>>();

vi.mock('../services/api', () => ({
  fetchMinhasConsultas: (...args: unknown[]) => fetchMinhasConsultasMock(...(args as [])),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', nome: 'Paciente Teste' }),
  clearAuthSession: vi.fn(),
}));

function consulta(id: string, status: string, extra: Partial<Consulta> = {}): Consulta {
  return {
    id,
    medicoId: 'medico-1',
    pacienteId: 'paciente-1',
    dataHora: '2026-07-20T18:00:00.000Z',
    status,
    medico: { usuario: { nome: 'Dr. Teste' } } as any,
    ...extra,
  } as Consulta;
}

/** Valor exibido ao lado do rótulo de uma métrica do cabeçalho. */
function metricValue(label: string): string | null {
  const el = screen.getByText(label);
  return el.previousElementSibling?.textContent ?? null;
}

describe('Dashboard — métricas do cabeçalho', () => {
  beforeEach(() => {
    fetchMinhasConsultasMock.mockReset();
  });

  it('"Agendadas" conta PENDENTE e ACEITA e exclui RECUSADA, CANCELADA e CONCLUIDA', async () => {
    fetchMinhasConsultasMock.mockResolvedValue([
      consulta('c1', 'PENDENTE'),
      consulta('c2', 'ACEITA'),
      consulta('c3', 'RECUSADA'),
      consulta('c4', 'CANCELADA'),
      consulta('c5', 'CONCLUIDA'),
    ]);

    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await waitFor(() => expect(fetchMinhasConsultasMock).toHaveBeenCalled());
    await screen.findByText('Agendadas');

    expect(metricValue('Consultas')).toBe('5');
    expect(metricValue('Agendadas')).toBe('2');
  });

  it('"A pagar" conta só CONCLUIDA sem pagamento (rótulo corresponde à contagem)', async () => {
    fetchMinhasConsultasMock.mockResolvedValue([
      consulta('c1', 'CONCLUIDA'),
      consulta('c2', 'CONCLUIDA', { pagamentoStatus: 'PAGO' } as Partial<Consulta>),
      consulta('c3', 'PENDENTE'),
      consulta('c4', 'RECUSADA'),
    ]);

    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await screen.findByText('A pagar');

    expect(metricValue('A pagar')).toBe('1');
    expect(screen.queryByText('Pendentes')).not.toBeInTheDocument();
  });
});
