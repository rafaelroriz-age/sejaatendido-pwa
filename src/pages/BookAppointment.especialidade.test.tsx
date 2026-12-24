import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import BookAppointment from './BookAppointment';
import type { Medico } from '../services/api';

vi.mock('../utils/dialog', () => ({ alertDialog: vi.fn(), confirmDialog: vi.fn(), promptDialog: vi.fn() }));

const fetchMedicosMock = vi.fn<() => Promise<Medico[]>>();
vi.mock('../services/api', () => ({
  fetchMedicos: (...args: unknown[]) => fetchMedicosMock(...(args as [])),
  fetchDisponibilidadeMedico: vi.fn().mockResolvedValue([]),
  createConsulta: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

const medico = (id: string, nome: string, especialidades: string[]): Medico =>
  ({ id, usuarioId: `u-${id}`, valorConsulta: 10000, especialidades, usuario: { id: `u-${id}`, nome, email: `${id}@x.com` } }) as Medico;

function abrir() {
  render(<MemoryRouter><BookAppointment /></MemoryRouter>);
}

describe('BookAppointment — especialidade primeiro', () => {
  beforeEach(() => fetchMedicosMock.mockReset());

  it('com mais de uma especialidade, só mostra os médicos depois de escolher a especialidade', async () => {
    fetchMedicosMock.mockResolvedValue([
      medico('c1', 'Ana Cardio', ['Cardiologia']),
      medico('p1', 'Bia Pedia', ['Pediatria']),
    ]);
    abrir();

    expect(await screen.findByTestId('especialidade-option-Cardiologia')).toBeInTheDocument();
    expect(screen.getByTestId('escolha-especialidade')).toBeInTheDocument();
    expect(screen.queryByTestId('medico-option-c1')).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId('especialidade-option-Cardiologia'));
    expect(screen.getByTestId('medico-option-c1')).toBeInTheDocument();
    expect(screen.queryByTestId('medico-option-p1')).not.toBeInTheDocument();
  });

  it('com uma única especialidade, não pergunta: mostra os médicos direto', async () => {
    fetchMedicosMock.mockResolvedValue([medico('c1', 'Ana Cardio', ['Cardiologia']), medico('c2', 'Caio Cardio', ['Cardiologia'])]);
    abrir();
    expect(await screen.findByTestId('medico-option-c1')).toBeInTheDocument();
    expect(screen.getByTestId('medico-option-c2')).toBeInTheDocument();
    expect(screen.queryByTestId('especialidade-option-Cardiologia')).not.toBeInTheDocument();
  });

  it('médico antigo sem especialidade aparece em Clínica Geral', async () => {
    fetchMedicosMock.mockResolvedValue([medico('g1', 'Gil Geral', []), medico('p1', 'Bia Pedia', ['Pediatria'])]);
    abrir();
    await userEvent.click(await screen.findByTestId('especialidade-option-Clínica Geral'));
    expect(screen.getByTestId('medico-option-g1')).toBeInTheDocument();
    expect(screen.queryByTestId('medico-option-p1')).not.toBeInTheDocument();
  });
});
