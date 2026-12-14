import { configure, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import DoctorSchedule from './DoctorSchedule';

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

const DOMINGO_API = { diaSemana: 0, horaInicio: '08:00', horaFim: '10:00', duracaoSlot: 60, ativo: true };

describe('DoctorSchedule — preservação de diaSemana fora da grade (domingo)', () => {
  beforeEach(() => {
    fetchMinhaDisponibilidadeMock.mockReset();
    saveMinhaDisponibilidadeMock.mockReset();
    fetchHorariosBloqueadosMock.mockReset();
    fetchHorariosBloqueadosMock.mockResolvedValue([]);
    saveMinhaDisponibilidadeMock.mockResolvedValue([]);
  });

  it('mantém o item diaSemana 0 da API no payload salvo, sem alterá-lo e sem exibir domingo', async () => {
    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([
      { diaSemana: 1, horaInicio: '09:00', horaFim: '12:00', duracaoSlot: 30, ativo: true },
      { ...DOMINGO_API },
    ]);
    renderScreen();

    await screen.findByText('Seg');
    expect(screen.queryByText('Dom')).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: /salvar disponibilidade/i }));

    await waitFor(() => expect(saveMinhaDisponibilidadeMock).toHaveBeenCalledTimes(1));
    const payload = saveMinhaDisponibilidadeMock.mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(payload.map(d => d.diaSemana)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    // O item de domingo sai idêntico ao que a API devolveu.
    expect(payload[6]).toEqual(DOMINGO_API);
    // Segunda continua ativa com o horário vindo da API.
    expect(payload[0]).toMatchObject({ diaSemana: 1, horaInicio: '09:00', horaFim: '12:00', ativo: true });
  });

  it('quando a API não devolve domingo, o payload salvo continua sem diaSemana 0', async () => {
    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([
      { diaSemana: 6, horaInicio: '08:00', horaFim: '13:00', duracaoSlot: 60, ativo: true },
    ]);
    renderScreen();

    await screen.findByText('Sáb');
    fireEvent.click(screen.getByRole('button', { name: /salvar disponibilidade/i }));

    await waitFor(() => expect(saveMinhaDisponibilidadeMock).toHaveBeenCalledTimes(1));
    const payload = saveMinhaDisponibilidadeMock.mock.calls[0][0] as Array<{ diaSemana: number }>;
    expect(payload.map(d => d.diaSemana)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(payload.some(d => d.diaSemana === 0)).toBe(false);
  });
});
