import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DoctorDashboard from './DoctorDashboard';

const perfilMock = vi.fn();
const agendaMock = vi.fn();
const crmMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchConsultasMedico: vi.fn().mockResolvedValue([]),
  updateConsultaMedico: vi.fn(),
  fetchCrmStatus: () => crmMock(),
  fetchMedicoPerfil: () => perfilMock(),
  fetchMinhaDisponibilidade: () => agendaMock(),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'm1', nome: 'Dra. Teste' }),
  clearAuthSession: vi.fn(),
}));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn() }));
vi.mock('../utils/dialog', () => ({ confirmDialog: vi.fn(), alertDialog: vi.fn() }));

const renderDash = () => render(<MemoryRouter><DoctorDashboard /></MemoryRouter>);

describe('DoctorDashboard — visibilidade para pacientes', () => {
  beforeEach(() => {
    // Formato real do backend: a rota da carteirinha não traz status de aprovação.
    crmMock.mockReset().mockResolvedValue({ crmCartaoValidado: true });
    perfilMock.mockReset().mockResolvedValue({ status: 'APROVADO', aprovado: true, especialidades: ['Cardiologia'] });
    agendaMock.mockReset().mockResolvedValue([{ diaSemana: 1, ativo: true }]);
  });

  it('médico aprovado e completo: status Aprovado, sem avisos', async () => {
    renderDash();
    expect(await screen.findByText(/Status: Aprovado/i)).toBeInTheDocument();
    expect(screen.queryByTestId('aviso-invisivel')).not.toBeInTheDocument();
    expect(screen.queryByText('CRM não validado')).not.toBeInTheDocument();
  });

  it('avisa quando falta especialidade e agenda', async () => {
    perfilMock.mockResolvedValue({ status: 'APROVADO', especialidades: [] });
    agendaMock.mockResolvedValue([{ diaSemana: 1, ativo: false }]);
    renderDash();
    const aviso = await screen.findByTestId('aviso-invisivel');
    await waitFor(() => expect(aviso).toHaveTextContent('especialidade no Perfil e ativar dias na Agenda'));
  });

  it('pendente com carteirinha conferida mostra que falta a aprovação', async () => {
    perfilMock.mockResolvedValue({ status: 'PENDENTE', aprovado: false, especialidades: ['Cardiologia'] });
    renderDash();
    expect(await screen.findByText('Aguardando aprovação')).toBeInTheDocument();
  });

  it('falha ao ler perfil e agenda não gera aviso falso', async () => {
    perfilMock.mockRejectedValue(new Error('rede'));
    agendaMock.mockRejectedValue(new Error('rede'));
    renderDash();
    expect(await screen.findByText('Próximas Consultas')).toBeInTheDocument();
    expect(screen.queryByTestId('aviso-invisivel')).not.toBeInTheDocument();
  });
});
