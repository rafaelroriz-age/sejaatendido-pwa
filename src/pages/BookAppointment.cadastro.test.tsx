import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BookAppointment from './BookAppointment';

// 2026-12-18: sem CPF o Pix do ASAAS não é criado e sem celular não há aviso por WhatsApp.
const alertMock = vi.fn();
const createMock = vi.fn();
const perfilMock = vi.fn();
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
  fetchPerfil: () => perfilMock(),
}));

async function agendar() {
  const user = userEvent.setup();
  render(<MemoryRouter><BookAppointment /></MemoryRouter>);
  await user.click(await screen.findByTestId('medico-option-medico-1'));
  await user.click(screen.getAllByTestId(/^data-option-/)[0]);
  await user.click(await screen.findByTestId(`slot-option-${SLOT}`));
  await user.click(screen.getByTestId('confirmar-agendamento'));
}

describe('BookAppointment — cadastro completo antes de agendar', () => {
  beforeEach(() => {
    alertMock.mockReset();
    createMock.mockReset().mockResolvedValue({ id: 'c1' });
    perfilMock.mockReset();
  });

  it('sem CPF e sem celular: avisa, não chama a API', async () => {
    perfilMock.mockResolvedValue({ id: 'p', nome: 'Pac', email: 'p@x.com', tipo: 'PACIENTE' });
    await agendar();
    expect(await screen.findByTestId('cadastro-incompleto')).toBeTruthy();
    await waitFor(() => expect(alertMock).toHaveBeenCalledWith(expect.stringContaining('CPF e celular com DDD')));
    expect(createMock).not.toHaveBeenCalled();
  });

  it('com CPF e celular: agenda normalmente', async () => {
    perfilMock.mockResolvedValue({ id: 'p', nome: 'Pac', email: 'p@x.com', tipo: 'PACIENTE', cpf: '52998224725', telefone: '11999998888' });
    await agendar();
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(screen.queryByTestId('cadastro-incompleto')).toBeNull();
  });
});
