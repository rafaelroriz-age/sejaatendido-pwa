import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import DoctorDashboard from './DoctorDashboard';
import { Gradients } from '../theme/colors';

const fetchConsultasMock = vi.fn();
const updateConsultaMock = vi.fn();
const confirmDialogMock = vi.fn();
const alertDialogMock = vi.fn();
const confirmarConsultaMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchConsultasMedico: (...a: unknown[]) => fetchConsultasMock(...a),
  fetchCrmStatus: vi.fn().mockResolvedValue({ crmCartaoValidado: true, status: 'APROVADO' }),
  confirmarConsulta: (...a: unknown[]) => confirmarConsultaMock(...a),
  updateConsultaMedico: (...a: unknown[]) => updateConsultaMock(...a),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'm1', nome: 'Dra. Teste' }),
  clearAuthSession: vi.fn(),
}));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn() }));
vi.mock('../utils/dialog', () => ({
  confirmDialog: (...a: unknown[]) => confirmDialogMock(...a),
  alertDialog: (...a: unknown[]) => alertDialogMock(...a),
}));

function renderDash() {
  return render(<MemoryRouter><DoctorDashboard /></MemoryRouter>);
}

const pendente = { id: 'c1', status: 'PENDENTE', dataHora: '2099-01-01T15:00:00.000Z', pacienteNome: 'Ana' };
const aceita = { id: 'c2', status: 'ACEITA', dataHora: '2020-01-01T15:00:00.000Z', pacienteNome: 'Bia', meetLink: 'https://meet.google.com/x' };

describe('DoctorDashboard (sejaatendido-pwa)', () => {
  beforeEach(() => {
    fetchConsultasMock.mockReset();
    updateConsultaMock.mockReset().mockResolvedValue({});
    confirmDialogMock.mockReset();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('Recusar pede confirmação e não chama a API se cancelado', async () => {
    fetchConsultasMock.mockResolvedValue([pendente]);
    confirmDialogMock.mockResolvedValue(false);
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(confirmDialogMock).toHaveBeenCalled());
    expect(updateConsultaMock).not.toHaveBeenCalled();
  });

  it('Recusar chama a API depois de confirmar', async () => {
    fetchConsultasMock.mockResolvedValue([pendente]);
    confirmDialogMock.mockResolvedValue(true);
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(updateConsultaMock).toHaveBeenCalledWith('c1', 'RECUSADA'));
  });

  it('Finalizar pede confirmação antes de chamar a API', async () => {
    fetchConsultasMock.mockResolvedValue([aceita]);
    confirmDialogMock.mockResolvedValue(false);
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Finalizar' }));
    await waitFor(() => expect(confirmDialogMock).toHaveBeenCalled());
    expect(updateConsultaMock).not.toHaveBeenCalled();
    confirmDialogMock.mockResolvedValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));
    await waitFor(() => expect(updateConsultaMock).toHaveBeenCalledWith('c2', 'CONCLUIDA'));
  });

  it('pergunta em aberto: mostra o card e esconde Finalizar', async () => {
    fetchConsultasMock.mockResolvedValue([{ ...aceita, confirmacaoPendente: true }]);
    renderDash();
    expect(await screen.findByTestId('confirmacao-consulta')).toHaveTextContent('A consulta aconteceu?');
    expect(screen.queryByRole('button', { name: 'Finalizar' })).not.toBeInTheDocument();
  });

  it('depois de responder "Sim", Finalizar não reaparece enquanto a consulta segue ACEITA', async () => {
    fetchConsultasMock.mockResolvedValueOnce([{ ...aceita, confirmacaoPendente: true }]).mockResolvedValue([aceita]);
    confirmarConsultaMock.mockResolvedValue(undefined);
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, aconteceu' }));
    expect(await screen.findByText(/Resposta registrada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finalizar' })).not.toBeInTheDocument();
  });

  it('Finalizar com a pergunta em aberto no backend: recarrega e explica', async () => {
    fetchConsultasMock.mockResolvedValueOnce([aceita]).mockResolvedValue([{ ...aceita, confirmacaoPendente: true }]);
    confirmDialogMock.mockResolvedValue(true);
    updateConsultaMock.mockRejectedValue({ response: { status: 409, data: { codigo: 'CONFIRMACAO_PENDENTE' } } });
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Finalizar' }));
    expect(await screen.findByTestId('confirmacao-consulta')).toBeInTheDocument();
    expect(alertDialogMock).toHaveBeenCalled();
  });

  it('Finalizar sem registro de presença: mostra o motivo do backend', async () => {
    const erro = 'Ainda não há registro de que os dois entraram na consulta.';
    fetchConsultasMock.mockResolvedValue([aceita]);
    confirmDialogMock.mockResolvedValue(true);
    updateConsultaMock.mockRejectedValue({ response: { status: 409, data: { codigo: 'CONFIRMACAO_PENDENTE', erro } } });
    renderDash();
    fireEvent.click(await screen.findByRole('button', { name: 'Finalizar' }));
    await waitFor(() => expect(alertDialogMock).toHaveBeenCalledWith(erro, 'Aguardando confirmação'));
  });

  it('mostra estado vazio explícito sem consultas', async () => {
    fetchConsultasMock.mockResolvedValue([]);
    renderDash();
    expect(await screen.findByText('Nenhuma consulta agendada')).toBeInTheDocument();
  });

  it('"Hoje" usa o fuso de São Paulo', async () => {
    // 2026-06-10 01:00Z = 09/06 22:00 em SP. 02:30Z de 10/06 ainda é 09/06 em SP (hoje);
    // 04:00Z de 10/06 já é 10/06 em SP (amanhã).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-10T01:00:00.000Z'));
    fetchConsultasMock.mockResolvedValue([
      { id: 'a', status: 'ACEITA', dataHora: '2026-06-10T02:30:00.000Z' },
      { id: 'b', status: 'ACEITA', dataHora: '2026-06-10T04:00:00.000Z' },
    ]);
    renderDash();
    const label = await screen.findByText('Hoje');
    expect(label.previousSibling?.textContent).toBe('1');
  });

  it('cabeçalho usa o gradiente do token Gradients.doctorHeader', async () => {
    fetchConsultasMock.mockResolvedValue([]);
    const { container } = renderDash();
    await screen.findByText('Olá, Dr(a).');
    const header = Array.from(container.querySelectorAll<HTMLElement>('div')).find((d) => d.style.background.includes('linear-gradient'));
    expect(header).toBeTruthy();
    const probe = document.createElement('div');
    probe.style.background = Gradients.doctorHeader;
    expect(header!.style.background).toBe(probe.style.background);
  });

  it('abre a sala com noopener,noreferrer', async () => {
    fetchConsultasMock.mockResolvedValue([aceita]);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderDash();
    fireEvent.click(await screen.findByRole('link', { name: 'Entrar na consulta' }));
    expect(open).toHaveBeenCalledWith('https://meet.google.com/x', '_blank', 'noopener,noreferrer');
  });
});
