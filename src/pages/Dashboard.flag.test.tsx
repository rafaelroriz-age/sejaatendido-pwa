import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';

// sejaatendido-pwa: VITE_FF_CONEXAO=false esconde o card "Sua consulta hoje"; o resto da tela segue.
vi.mock('../services/api', () => ({
  fetchMinhasConsultas: () => Promise.resolve([{
    id: 'c1', medicoId: 'm1', pacienteId: 'p1', dataHora: new Date().toISOString(), status: 'ACEITA',
    meetLink: 'https://meet.google.com/SejaAtendido-abc123', medico: { usuario: { nome: 'Dr. Flag' } },
  }]),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', nome: 'Paciente Teste' }),
  clearAuthSession: vi.fn(),
}));

describe('Dashboard com flag de conexão', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('flag desligada → sem card/contagem, lista de consultas funcional', async () => {
    vi.stubEnv('VITE_FF_CONEXAO', 'false');
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(await screen.findByText('Dr. Flag')).toBeInTheDocument();
    expect(screen.queryByTestId('consulta-hoje-card')).not.toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.getByText('Próximas Consultas')).toBeInTheDocument();
  });

  it('flag ausente → card aparece (hoje)', async () => {
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(await screen.findByTestId('consulta-hoje-card')).toBeInTheDocument();
  });
});
