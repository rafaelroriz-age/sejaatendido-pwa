import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReagendamentoCard from './ReagendamentoCard';

const slotsMock = vi.fn();
const reagendarMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchSlotsReagendamento: (...a: unknown[]) => slotsMock(...a),
  reagendarConsulta: (...a: unknown[]) => reagendarMock(...a),
}));
vi.mock('../utils/errorHandler', () => ({ handleApiError: () => 'Consulta já foi reagendada' }));

// ADR-0009: ausência do médico -> paciente remarca uma vez num dos próximos horários.
describe('ReagendamentoCard', () => {
  beforeEach(() => {
    slotsMock.mockReset();
    reagendarMock.mockReset();
  });

  it('busca os horários e confirma o escolhido', async () => {
    const onReagendada = vi.fn();
    slotsMock.mockResolvedValue(['2099-01-02T12:00:00.000Z', '2099-01-02T13:00:00.000Z']);
    reagendarMock.mockResolvedValue({ id: 'nova' });
    render(<ReagendamentoCard consultaId="c1" onReagendada={onReagendada} />);
    expect(screen.getByText(/Nada foi cobrado/)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remarcar consulta' })); });
    expect(slotsMock).toHaveBeenCalledWith('c1');
    const opcoes = screen.getAllByRole('button');
    expect(opcoes).toHaveLength(2);
    await act(async () => { fireEvent.click(opcoes[0]); });
    expect(reagendarMock).toHaveBeenCalledWith('c1', '2099-01-02T12:00:00.000Z');
    expect(onReagendada).toHaveBeenCalled();
  });

  it('sem horários livres, orienta a agendar pela busca', async () => {
    slotsMock.mockResolvedValue([]);
    render(<ReagendamentoCard consultaId="c1" onReagendada={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remarcar consulta' })); });
    expect(screen.getByText(/Não há horários livres/)).toBeInTheDocument();
  });

  it('erro da API aparece e não chama onReagendada', async () => {
    const onReagendada = vi.fn();
    slotsMock.mockResolvedValue(['2099-01-02T12:00:00.000Z']);
    reagendarMock.mockRejectedValue(new Error('409'));
    render(<ReagendamentoCard consultaId="c1" onReagendada={onReagendada} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Remarcar consulta' })); });
    await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
    expect(screen.getByRole('alert')).toHaveTextContent('Consulta já foi reagendada');
    expect(onReagendada).not.toHaveBeenCalled();
  });
});
