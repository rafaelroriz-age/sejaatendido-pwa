import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BookAppointment from './BookAppointment';

// O backend recusa motivo com menos de 3 caracteres com um "Dados inválidos" genérico.
const alertMock = vi.fn();
const createMock = vi.fn();
vi.mock('../utils/dialog', () => ({
  alertDialog: (...a: unknown[]) => alertMock(...a),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));
const SLOT = '2099-01-01T15:00:00.000Z';
vi.mock('../services/api', () => ({
  fetchMedicos: vi.fn().mockResolvedValue([
    { id: 'medico-1', usuarioId: 'usuario-1', valorConsulta: 10000, usuario: { id: 'usuario-1', nome: 'Dra. Ana', email: '' } },
  ]),
  fetchDisponibilidadeMedico: vi.fn().mockResolvedValue(['2099-01-01T15:00:00.000Z']),
  createConsulta: (...a: unknown[]) => createMock(...a),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

async function preencher(motivo: string) {
  const user = userEvent.setup();
  render(<MemoryRouter><BookAppointment /></MemoryRouter>);
  await user.click(await screen.findByTestId('medico-option-medico-1'));
  await user.click(screen.getAllByTestId(/^data-option-/)[0]);
  await user.click(await screen.findByTestId(`slot-option-${SLOT}`));
  await user.type(screen.getByLabelText('Motivo da consulta'), motivo);
  await user.click(screen.getByTestId('confirmar-agendamento'));
}

describe('BookAppointment — motivo curto', () => {
  beforeEach(() => {
    alertMock.mockReset();
    createMock.mockReset().mockResolvedValue({ id: 'c1' });
  });

  it('com 2 letras explica o mínimo e não chama a API', async () => {
    await preencher('oi');
    await waitFor(() => expect(alertMock).toHaveBeenCalledWith(expect.stringContaining('pelo menos 3 letras')));
    expect(createMock).not.toHaveBeenCalled();
  });

  it('só espaços vira o motivo padrão', async () => {
    await preencher('   ');
    await waitFor(() => expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ sintomas: 'Consulta geral' })));
  });
});
