import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import type { Consulta } from '../services/api';

type FetchMinhasConsultasFn = () => Promise<Consulta[]>;
const fetchMinhasConsultasMock = vi.fn<FetchMinhasConsultasFn>();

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

function baseConsulta(overrides: Partial<Consulta>): Consulta {
  return {
    id: 'consulta-1',
    medicoId: 'medico-1',
    pacienteId: 'paciente-1',
    dataHora: '2026-07-20T18:00:00.000Z',
    status: 'PENDENTE',
    medico: { usuario: { nome: 'Dr. Teste' } } as any,
    ...overrides,
  } as Consulta;
}

describe('Dashboard — botão "Tentar novamente" no banner de erro', () => {
  beforeEach(() => {
    fetchMinhasConsultasMock.mockReset();
    vi.useRealTimers();
  });

  it('falha na 1ª carga mostra o banner; "Tentar novamente" recarrega e o banner some', async () => {
    fetchMinhasConsultasMock
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce([baseConsulta({ status: 'PENDENTE' })]);

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    const banner = await screen.findByRole('alert');
    expect(banner).toBeInTheDocument();
    expect(fetchMinhasConsultasMock).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(fetchMinhasConsultasMock).toHaveBeenCalledTimes(2));
    await screen.findByText('Dr. Teste');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
