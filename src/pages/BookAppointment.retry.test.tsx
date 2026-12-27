import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import BookAppointment from './BookAppointment';
import type { Medico } from '../services/api';

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

type FetchMedicosFn = () => Promise<Medico[]>;
const fetchMedicosMock = vi.fn<FetchMedicosFn>();

vi.mock('../services/api', () => ({
  fetchMedicos: (...args: unknown[]) => fetchMedicosMock(...(args as [])),
  fetchDisponibilidadeMedico: vi.fn().mockResolvedValue([]),
  createConsulta: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

const MEDICO: Medico = {
  id: 'medico-1',
  usuarioId: 'usuario-1',
  valorConsulta: 10000,
  usuario: { id: 'usuario-1', nome: 'Dr. Teste', email: 'dr@teste.com' },
} as Medico;

describe('BookAppointment — botão "Tentar novamente" no erro ao carregar médicos', () => {
  beforeEach(() => {
    fetchMedicosMock.mockReset();
  });

  it('falha na 1ª carga mostra o erro com o botão; clique recarrega, o erro some e o médico aparece', async () => {
    fetchMedicosMock
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce([MEDICO]);

    render(
      <MemoryRouter>
        <BookAppointment />
      </MemoryRouter>,
    );

    const erro = await screen.findByTestId('erro-medicos');
    expect(erro).toHaveAttribute('role', 'alert');
    expect(fetchMedicosMock).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(fetchMedicosMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByTestId('medico-option-medico-1')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-medicos')).not.toBeInTheDocument();
  });
});
