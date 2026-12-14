import { configure, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import DoctorSchedule from './DoctorSchedule';

configure({ asyncUtilTimeout: 5000 });

const fetchMinhaDisponibilidadeMock = vi.fn();
const fetchHorariosBloqueadosMock = vi.fn();
const criarHorarioBloqueadoMock = vi.fn();
const alertDialogMock = vi.fn(async (..._a: unknown[]) => undefined);
const showErrorAlertMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchMinhaDisponibilidade: (...a: unknown[]) => fetchMinhaDisponibilidadeMock(...a),
  saveMinhaDisponibilidade: vi.fn(),
  fetchHorariosBloqueados: (...a: unknown[]) => fetchHorariosBloqueadosMock(...a),
  criarHorarioBloqueado: (...a: unknown[]) => criarHorarioBloqueadoMock(...a),
  deletarHorarioBloqueado: vi.fn(),
}));
vi.mock('../utils/dialog', () => ({
  alertDialog: (...a: unknown[]) => alertDialogMock(...a),
  confirmDialog: vi.fn(async () => true),
}));
vi.mock('../utils/errorHandler', () => ({
  showErrorAlert: (...a: unknown[]) => showErrorAlertMock(...a),
}));

function renderScreen() {
  return render(<MemoryRouter><DoctorSchedule /></MemoryRouter>);
}

function dateInput(): HTMLInputElement {
  return document.querySelector('input[type="date"]') as HTMLInputElement;
}
function blockTimeInput(): HTMLInputElement {
  // O último input type=time é o do formulário de bloqueio (os anteriores são dos dias ativos).
  const all = document.querySelectorAll('input[type="time"]');
  return all[all.length - 1] as HTMLInputElement;
}

describe('DoctorSchedule — bloqueio de horários pontuais', () => {
  beforeEach(() => {
    fetchMinhaDisponibilidadeMock.mockReset().mockResolvedValue([]);
    fetchHorariosBloqueadosMock.mockReset().mockResolvedValue([]);
    criarHorarioBloqueadoMock.mockReset();
    alertDialogMock.mockClear();
    showErrorAlertMock.mockClear();
  });

  it('envia o payload do bloqueio com ISO de São Paulo (UTC-3) e limpa o formulário', async () => {
    criarHorarioBloqueadoMock.mockResolvedValueOnce({
      id: 'b1', dataHora: '2030-06-14T21:00:00.000Z', duracao: 120, motivo: 'Feriado',
    });
    renderScreen();
    await screen.findByText('Bloquear Horário', { selector: 'h3' });

    fireEvent.change(dateInput(), { target: { value: '2030-06-14' } });
    fireEvent.change(blockTimeInput(), { target: { value: '18:00' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '120' } });
    fireEvent.change(screen.getByPlaceholderText('Motivo (opcional)'), { target: { value: 'Feriado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear Horário' }));

    await waitFor(() => expect(criarHorarioBloqueadoMock).toHaveBeenCalledTimes(1));
    expect(criarHorarioBloqueadoMock).toHaveBeenCalledWith({
      dataHora: '2030-06-14T21:00:00.000Z',
      duracao: 120,
      motivo: 'Feriado',
    });
    await screen.findByText('Bloqueios Ativos');
    await waitFor(() => expect(dateInput().value).toBe(''));
    expect(blockTimeInput().value).toBe('08:00');
  });

  it('omite motivo vazio do payload', async () => {
    criarHorarioBloqueadoMock.mockResolvedValueOnce({ id: 'b2', dataHora: '2030-06-14T11:00:00.000Z', duracao: 60 });
    renderScreen();
    await screen.findByText('Bloquear Horário', { selector: 'h3' });
    fireEvent.change(dateInput(), { target: { value: '2030-06-14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear Horário' }));
    await waitFor(() => expect(criarHorarioBloqueadoMock).toHaveBeenCalledTimes(1));
    expect(criarHorarioBloqueadoMock).toHaveBeenCalledWith({
      dataHora: '2030-06-14T11:00:00.000Z',
      duracao: 60,
      motivo: undefined,
    });
  });

  it('não chama a API sem data (alerta "Informe data e hora do bloqueio")', async () => {
    renderScreen();
    await screen.findByText('Bloquear Horário', { selector: 'h3' });
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear Horário' }));
    await waitFor(() => expect(alertDialogMock).toHaveBeenCalledWith('Informe data e hora do bloqueio'));
    expect(criarHorarioBloqueadoMock).not.toHaveBeenCalled();
  });

  it('não chama a API com hora apagada', async () => {
    renderScreen();
    await screen.findByText('Bloquear Horário', { selector: 'h3' });
    fireEvent.change(dateInput(), { target: { value: '2030-06-14' } });
    fireEvent.change(blockTimeInput(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear Horário' }));
    await waitFor(() => expect(alertDialogMock).toHaveBeenCalledWith('Informe data e hora do bloqueio'));
    expect(criarHorarioBloqueadoMock).not.toHaveBeenCalled();
  });

  it('mostra erro e mantém o formulário quando a API de bloqueio falha', async () => {
    criarHorarioBloqueadoMock.mockRejectedValueOnce(new Error('falha'));
    renderScreen();
    await screen.findByText('Bloquear Horário', { selector: 'h3' });
    fireEvent.change(dateInput(), { target: { value: '2030-06-14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear Horário' }));
    await waitFor(() => expect(showErrorAlertMock).toHaveBeenCalledWith(expect.any(Error), 'Erro ao bloquear horário'));
    expect(dateInput().value).toBe('2030-06-14');
    expect(screen.queryByText('Bloqueios Ativos')).toBeNull();
  });
});

describe('DoctorSchedule — falha de carga da agenda', () => {
  beforeEach(() => {
    fetchMinhaDisponibilidadeMock.mockReset();
    fetchHorariosBloqueadosMock.mockReset().mockResolvedValue([]);
    showErrorAlertMock.mockClear();
  });

  it('mostra mensagem visível, desativa a edição e "Tentar novamente" recarrega', async () => {
    fetchMinhaDisponibilidadeMock
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([{ diaSemana: 1, horaInicio: '09:00', horaFim: '12:00', duracaoSlot: 30, ativo: true }]);
    renderScreen();

    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/Não foi possível carregar sua agenda/);
    expect(showErrorAlertMock).toHaveBeenCalledWith(expect.any(Error), 'Erro ao carregar agenda');
    expect(screen.queryByRole('button', { name: /salvar disponibilidade/i })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await screen.findByText('Seg');
    expect(fetchMinhaDisponibilidadeMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /salvar disponibilidade/i })).toBeTruthy();
  });

  it('falha em fetchHorariosBloqueados também cai no estado de erro', async () => {
    fetchMinhaDisponibilidadeMock.mockResolvedValue([]);
    fetchHorariosBloqueadosMock.mockRejectedValueOnce(new Error('rede'));
    renderScreen();
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
  });
});
