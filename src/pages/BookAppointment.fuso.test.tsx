import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import BookAppointment, { nextSevenDaysSaoPaulo } from './BookAppointment';
import type { Medico } from '../services/api';

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn().mockResolvedValue(undefined),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

const fetchMedicosMock = vi.fn();
const fetchDisponibilidadeMedicoMock = vi.fn();
const createConsultaMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchMedicos: (...a: unknown[]) => fetchMedicosMock(...a),
  fetchDisponibilidadeMedico: (...a: unknown[]) => fetchDisponibilidadeMedicoMock(...a),
  createConsulta: (...a: unknown[]) => createConsultaMock(...a),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

const MEDICO = {
  id: 'medico-1',
  usuarioId: 'usuario-1',
  valorConsulta: 10000,
  usuario: { id: 'usuario-1', nome: 'Dr. Teste', email: 'dr@teste.com' },
} as Medico;

// Resultado deve ser idêntico com TZ=UTC, TZ=Asia/Tokyo etc.
describe('BookAppointment — fuso America/Sao_Paulo (SA92)', () => {
  beforeEach(() => {
    fetchMedicosMock.mockReset().mockResolvedValue([MEDICO]);
    fetchDisponibilidadeMedicoMock.mockReset();
    createConsultaMock.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('nextSevenDaysSaoPaulo usa a data civil de SP (02:30Z ainda é o dia anterior em SP)', () => {
    expect(nextSevenDaysSaoPaulo(new Date('2026-06-15T02:30:00Z'))).toEqual([
      '2026-06-14', '2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20',
    ]);
    expect(nextSevenDaysSaoPaulo(new Date('2026-06-15T03:00:00Z'))[0]).toBe('2026-06-15');
  });

  it('renderiza as 7 datas de SP e envia o slot "HH:MM" como instante de SP', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T02:30:00Z')); // 14/06 23:30 em SP
    fetchDisponibilidadeMedicoMock.mockResolvedValue(['10:00']);
    createConsultaMock.mockResolvedValue({ id: 'c1' });
    const user = userEvent.setup();
    render(<MemoryRouter><BookAppointment /></MemoryRouter>);
    await user.click(await screen.findByTestId('medico-option-medico-1'));
    const opts = document.querySelectorAll('[data-testid^="data-option-"]');
    expect(opts.length).toBe(7);
    expect((opts[0] as HTMLElement).dataset.testid).toBe('data-option-2026-06-14');
    expect((opts[6] as HTMLElement).dataset.testid).toBe('data-option-2026-06-20');
    expect(opts[0].textContent).toContain('Dom');
    await user.click(opts[1] as HTMLElement); // 15/06
    await user.click(await screen.findByTestId('slot-option-10:00'));
    await user.click(screen.getByTestId('confirmar-agendamento'));
    await waitFor(() => expect(createConsultaMock).toHaveBeenCalled());
    expect(createConsultaMock.mock.calls[0][0].dataHora).toBe('2026-06-15T13:00:00.000Z');
  });
});
