import { configure, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import DoctorSchedule from './DoctorSchedule';

// Estabilidade (SA55): findBy*/waitFor com 1s default estouram sob carga (render da página +
// getUser assíncrono). 5s só cobre a espera por elementos; não mascara asserções.
configure({ asyncUtilTimeout: 5000 });

const fetchMinhaDisponibilidadeMock = vi.fn();
const saveMinhaDisponibilidadeMock = vi.fn();
const fetchHorariosBloqueadosMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchMinhaDisponibilidade: (...a: unknown[]) => fetchMinhaDisponibilidadeMock(...a),
  saveMinhaDisponibilidade: (...a: unknown[]) => saveMinhaDisponibilidadeMock(...a),
  fetchHorariosBloqueados: (...a: unknown[]) => fetchHorariosBloqueadosMock(...a),
  criarHorarioBloqueado: vi.fn(),
  deletarHorarioBloqueado: vi.fn(),
}));
vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(async () => undefined),
  confirmDialog: vi.fn(async () => true),
}));

function renderScreen() {
  return render(<MemoryRouter><DoctorSchedule /></MemoryRouter>);
}

describe('DoctorSchedule — rótulos e envio de diaSemana', () => {
  beforeEach(() => {
    fetchMinhaDisponibilidadeMock.mockReset();
    saveMinhaDisponibilidadeMock.mockReset();
    fetchHorariosBloqueadosMock.mockReset();
    fetchHorariosBloqueadosMock.mockResolvedValue([]);
    saveMinhaDisponibilidadeMock.mockResolvedValue([]);
  });

  it('mostra os rótulos corretos para os dias de diaSemana 1..6 (Seg a Sáb)', async () => {
    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([
      { diaSemana: 1, horaInicio: '09:00', horaFim: '12:00', duracaoSlot: 30, ativo: true },
    ]);
    renderScreen();

    for (const label of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
    // Segunda ativa: o horário salvo do backend aparece no formulário.
    expect(screen.getByText('Ativo')).toBeTruthy();
  });

  it('envia o mesmo diaSemana de antes (Seg = 1, Sáb = 6) ao salvar', async () => {
    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([]);
    renderScreen();

    await screen.findByText('Seg');
    const checkboxes = screen.getAllByRole('checkbox');
    // Ordem renderizada = DEFAULT_DISPONIBILIDADE: diaSemana 1..6.
    expect(checkboxes).toHaveLength(6);
    fireEvent.click(checkboxes[0]); // Seg (diaSemana 1)
    fireEvent.click(checkboxes[5]); // Sáb (diaSemana 6)

    fireEvent.click(screen.getByRole('button', { name: /salvar disponibilidade/i }));

    await waitFor(() => expect(saveMinhaDisponibilidadeMock).toHaveBeenCalledTimes(1));
    const payload = saveMinhaDisponibilidadeMock.mock.calls[0][0] as Array<{ diaSemana: number; ativo: boolean }>;
    expect(payload.map(d => d.diaSemana)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(payload.filter(d => d.ativo).map(d => d.diaSemana)).toEqual([1, 6]);
  });

  it('valor de diaSemana recebido da API é lido sem deslocamento (0 = Dom não aparece no formulário)', async () => {
    // Comportamento atual: a tela só monta os dias de DEFAULT_DISPONIBILIDADE (1..6).
    // Um item diaSemana 0 vindo da API não gera linha editável; o payload enviado
    // continua com os mesmos 6 dias de antes.
    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([
      { diaSemana: 0, horaInicio: '08:00', horaFim: '10:00', duracaoSlot: 60, ativo: true },
    ]);
    renderScreen();

    await screen.findByText('Seg');
    expect(screen.queryByText('Dom')).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(6);
  });
});
