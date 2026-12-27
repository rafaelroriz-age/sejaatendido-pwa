import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import AdminDashboard from './AdminDashboard';
import { confirmDialog, promptDialog } from '../utils/dialog';

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn().mockResolvedValue(undefined),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn() }));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'a', nome: 'Admin', tipo: 'ADMIN' }),
  clearAuthSession: vi.fn(),
}));

const api = vi.hoisted(() => ({
  fetchAdminDashboard: vi.fn(),
  fetchMedicosPendentes: vi.fn(),
  fetchAdminMedicos: vi.fn(),
  aprovarMedico: vi.fn(),
  rejeitarMedico: vi.fn(),
  definirEspecialidadesMedico: vi.fn(),
  definirDisponibilidadeMedico: vi.fn(),
  fetchAdminConsultas: vi.fn(),
  definirDesfechoConsulta: vi.fn(),
  fetchAdminUsuarios: vi.fn(),
  deleteAdminUsuario: vi.fn(),
}));
vi.mock('../services/api', () => api);

const stats = { totalUsuarios: 5, totalMedicos: 3, medicosAprovados: 1, medicosPendentes: 2, totalConsultas: 4, receitaTotal: 1000 };

function medico(id: string, nome: string, extra: Record<string, unknown> = {}) {
  return { id, cpf: '12345678901', crm: '123', status: 'PENDENTE', usuario: { nome, email: `${id}@t.com` }, ...extra };
}

async function renderPage() {
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
  await waitFor(() => expect(api.fetchMedicosPendentes).toHaveBeenCalled());
}

describe('AdminDashboard', () => {
  beforeEach(() => {
    Object.values(api).forEach(f => f.mockReset());
    api.fetchAdminDashboard.mockResolvedValue(stats);
    api.fetchMedicosPendentes.mockResolvedValue([medico('m1', 'Ana'), medico('m2', 'Bia')]);
    api.fetchAdminMedicos.mockResolvedValue([]);
    api.fetchAdminConsultas.mockResolvedValue([]);
    api.fetchAdminUsuarios.mockResolvedValue([]);
    vi.mocked(confirmDialog).mockReset().mockResolvedValue(true);
  });

  it('tabs com roles, aria-controls, tabpanel e navegação por setas', async () => {
    await renderPage();
    const tablist = await screen.findByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel');
    expect(tabs[0].getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id);

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    await waitFor(() => expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true'));
    expect(document.activeElement).toBe(screen.getAllByRole('tab')[1]);
    fireEvent.keyDown(screen.getAllByRole('tab')[1], { key: 'ArrowLeft' });
    await waitFor(() => expect(screen.getAllByRole('tab')[0]).toHaveAttribute('aria-selected', 'true'));
  });

  it('aba Médicos mostra visibilidade e permite definir a especialidade', async () => {
    const sem = medico('m9', 'Arthur', {
      status: 'APROVADO',
      especialidades: [],
      disponibilidades: [],
      visibilidade: { aprovado: true, especialidade: false, agendaAtiva: false, visivel: false, motivos: ['Sem horário ativo na agenda'] },
    });
    api.fetchAdminMedicos.mockResolvedValue([sem]);
    api.definirEspecialidadesMedico.mockResolvedValue(undefined);
    vi.mocked(promptDialog).mockReset().mockResolvedValue('Cardiologia, Clínica Geral');
    await renderPage();
    fireEvent.click(screen.getAllByRole('tab')[1]);
    const box = await screen.findByTestId('visibilidade-m9');
    expect(box).toHaveTextContent('Não aparece para o paciente');
    expect(box).toHaveTextContent('Sem horário ativo na agenda');
    fireEvent.click(within(box).getByRole('button', { name: 'Definir especialidade' }));
    await waitFor(() => expect(api.definirEspecialidadesMedico).toHaveBeenCalledWith('m9', ['Cardiologia', 'Clínica Geral']));
  });

  it('consulta passada: admin corrige o desfecho; futura e concluída não têm botão', async () => {
    const nome = (n: string) => ({ paciente: { usuario: { nome: n } }, medico: { usuario: { nome: 'Dr. X' } } });
    api.fetchAdminConsultas.mockResolvedValue([
      { id: 'c1', status: 'ACEITA', data: '2020-01-01T12:00:00.000Z', ...nome('Ana') },
      { id: 'c2', status: 'CANCELADA', data: '2020-01-01T12:00:00.000Z', ...nome('Bia') },
      { id: 'c3', status: 'ACEITA', data: '2099-01-01T12:00:00.000Z', ...nome('Caio') },
      { id: 'c4', status: 'CONCLUIDA', data: '2020-01-01T12:00:00.000Z', ...nome('Davi') },
    ]);
    api.definirDesfechoConsulta.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(screen.getAllByRole('tab')[2]);
    fireEvent.click(await screen.findByRole('button', { name: 'A consulta de Bia aconteceu' }));
    await waitFor(() => expect(api.definirDesfechoConsulta).toHaveBeenCalledWith('c2', 'CONCLUIDA'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'A consulta de Bia aconteceu' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'A consulta de Ana não aconteceu' }));
    await waitFor(() => expect(api.definirDesfechoConsulta).toHaveBeenCalledWith('c1', 'CANCELADA'));
    expect(screen.queryByRole('button', { name: /Caio|Davi/ })).not.toBeInTheDocument();
  });

  it('admin abre a agenda de domingo de um médico sem horários', async () => {
    const sem = medico('m8', 'Edras', {
      status: 'APROVADO',
      especialidades: ['Clínica Geral'],
      disponibilidades: [],
      visibilidade: { aprovado: true, especialidade: true, agendaAtiva: false, visivel: false, motivos: ['Sem horário ativo na agenda'] },
    });
    api.fetchAdminMedicos.mockResolvedValue([sem]);
    api.definirDisponibilidadeMedico.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(screen.getAllByRole('tab')[1]);
    const box = await screen.findByTestId('visibilidade-m8');
    fireEvent.click(within(box).getByRole('button', { name: 'Editar agenda' }));
    const agenda = await screen.findByTestId('agenda-m8');
    fireEvent.click(within(agenda).getByLabelText('Dom'));
    fireEvent.click(within(agenda).getByRole('button', { name: 'Salvar horários' }));
    await waitFor(() =>
      expect(api.definirDisponibilidadeMedico).toHaveBeenCalledWith('m8', [
        { diaSemana: 0, horaInicio: '08:00', horaFim: '18:00', duracaoSlot: 30, ativo: true },
      ]),
    );
  });

  it('CPF aparece mascarado, nunca integral', async () => {
    await renderPage();
    expect((await screen.findAllByText('CPF: ***.456.789-**')).length).toBe(2);
    expect(screen.queryByText(/123\.456\.789-01/)).toBeNull();
  });

  it('lote com 1 falha: resumo em role=alert com nome, recarrega lista', async () => {
    api.aprovarMedico.mockImplementation((id: string) => (id === 'm2' ? Promise.reject(new Error('x')) : Promise.resolve()));
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Aprovar Todos/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('1 aprovados, 1 falharam');
    expect(alert).toHaveTextContent('Bia');
    expect(api.aprovarMedico).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(api.fetchMedicosPendentes).toHaveBeenCalledTimes(2));
  });

  it('lote sem falhas usa role=status', async () => {
    api.aprovarMedico.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Aprovar Todos/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 aprovados, 0 falharam');
  });

  it('Autoaprovar CRM validado desabilitado sem elegíveis, com title', async () => {
    await renderPage();
    const btn = await screen.findByRole('button', { name: /Autoaprovar CRM validado/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('title', 'Nenhum médico pendente com CRM validado');
  });

  it('Autoaprovar habilitado quando há elegível', async () => {
    api.fetchMedicosPendentes.mockResolvedValue([medico('m1', 'Ana', { crmValidado: true })]);
    await renderPage();
    expect(await screen.findByRole('button', { name: /Autoaprovar CRM validado/ })).toBeEnabled();
  });

  it('botão Excluir tem aria-label com o nome e preserva confirmação', async () => {
    api.fetchAdminUsuarios.mockResolvedValue([{ id: 'u1', nome: 'Carlos', email: 'c@t.com', tipo: 'PACIENTE' }]);
    api.deleteAdminUsuario.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: /Usuários/ }));
    const btn = await screen.findByRole('button', { name: 'Excluir usuário Carlos' });
    expect(btn).toHaveTextContent('Excluir');
    vi.mocked(confirmDialog).mockResolvedValueOnce(false);
    fireEvent.click(btn);
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(api.deleteAdminUsuario).not.toHaveBeenCalled();
    fireEvent.click(btn);
    await waitFor(() => expect(api.deleteAdminUsuario).toHaveBeenCalledWith('u1'));
  });

  it('rejeitar com motivo chama a API; botões têm aria-label; sem window.prompt', async () => {
    const spy = vi.spyOn(window, 'prompt');
    vi.mocked(promptDialog).mockReset().mockResolvedValue('  documento inválido ');
    api.rejeitarMedico.mockResolvedValue(undefined);
    await renderPage();
    expect(await screen.findByRole('button', { name: 'Aprovar médico Ana' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rejeitar médico Ana' }));
    await waitFor(() => expect(api.rejeitarMedico).toHaveBeenCalledWith('m1', 'documento inválido'));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('cancelar o motivo não chama a API', async () => {
    vi.mocked(promptDialog).mockReset().mockResolvedValue(null);
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Rejeitar médico Ana' }));
    await waitFor(() => expect(promptDialog).toHaveBeenCalled());
    expect(api.rejeitarMedico).not.toHaveBeenCalled();
  });

  it('rejeitar: pede confirmação após o motivo e só chama a API ao confirmar', async () => {
    vi.mocked(promptDialog).mockReset().mockResolvedValue('documento inválido');
    vi.mocked(confirmDialog).mockReset().mockResolvedValue(true);
    api.rejeitarMedico.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Rejeitar médico Ana' }));
    await waitFor(() => expect(api.rejeitarMedico).toHaveBeenCalledWith('m1', 'documento inválido'));
    expect(confirmDialog).toHaveBeenCalledTimes(1);
    expect(vi.mocked(confirmDialog).mock.calls[0][0]).toMatch(/Rejeitar este médico/);
  });

  it('rejeitar: cancelar a confirmação não chama a API e mantém o médico na lista', async () => {
    vi.mocked(promptDialog).mockReset().mockResolvedValue('documento inválido');
    vi.mocked(confirmDialog).mockReset().mockResolvedValue(false);
    api.rejeitarMedico.mockResolvedValue(undefined);
    await renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Rejeitar médico Ana' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(api.rejeitarMedico).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Rejeitar médico Ana' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aprovar médico Ana' })).toBeEnabled();
  });

  it('Autoaprovar desabilitado expõe aria-disabled', async () => {
    await renderPage();
    expect(await screen.findByRole('button', { name: /Autoaprovar CRM validado/ })).toHaveAttribute('aria-disabled', 'true');
  });
});
