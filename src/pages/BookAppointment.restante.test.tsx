import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BookAppointment from './BookAppointment';
import type { Medico } from '../services/api';

// Item 3 (Paciente: BookAppointment) de docs/plans/sugestoes-interface-ui.md (SA30,
// sejaatendido-pwa). Nenhuma API real é chamada: tudo via vi.mock.
vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

const showErrorAlertMock = vi.fn();
vi.mock('../utils/errorHandler', () => ({
  showErrorAlert: (...args: unknown[]) => showErrorAlertMock(...args),
}));

const fetchMedicosMock = vi.fn<() => Promise<Medico[]>>();
vi.mock('../services/api', () => ({
  fetchMedicos: () => fetchMedicosMock(),
  fetchDisponibilidadeMedico: vi.fn().mockResolvedValue([]),
  createConsulta: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <BookAppointment />
    </MemoryRouter>,
  );
}

const MEDICO_REAL = {
  id: 'medico-real',
  valorConsulta: 15000,
  usuario: { id: 'u-real', nome: 'Ana Souza', email: 'ana@exemplo.com' },
} as Medico;

const MEDICO_TESTE = {
  id: 'medico-teste',
  valorConsulta: 10,
  usuario: { id: 'u-teste', nome: 'Fulano', email: 'f@exemplo.com' },
} as Medico;

describe('BookAppointment — médicos, motivo e conta de teste', () => {
  beforeEach(() => {
    fetchMedicosMock.mockReset();
    showErrorAlertMock.mockReset();
  });

  it('lista vazia: mostra estado vazio, sem erro e com confirmar desabilitado', async () => {
    fetchMedicosMock.mockResolvedValue([]);
    renderPage();

    const vazio = await screen.findByTestId('sem-medicos');
    expect(vazio).toHaveTextContent(/nenhum médico disponível/i);
    expect(screen.queryByTestId('erro-medicos')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(showErrorAlertMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId(/^medico-option-/)).not.toBeInTheDocument();
    expect(screen.getByTestId('confirmar-agendamento')).toBeDisabled();
  });

  it('só contas de teste (valorConsulta de validação): também cai no estado vazio', async () => {
    fetchMedicosMock.mockResolvedValue([MEDICO_TESTE]);
    renderPage();

    expect(await screen.findByTestId('sem-medicos')).toBeInTheDocument();
    expect(screen.queryByTestId('medico-option-medico-teste')).not.toBeInTheDocument();
  });

  it('com médicos reais: lista o médico e não mostra o estado vazio', async () => {
    fetchMedicosMock.mockResolvedValue([MEDICO_REAL, MEDICO_TESTE]);
    renderPage();

    expect(await screen.findByTestId('medico-option-medico-real')).toBeInTheDocument();
    expect(screen.queryByTestId('medico-option-medico-teste')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sem-medicos')).not.toBeInTheDocument();
  });

  it('falha ao carregar: mostra erro (role="alert") e não o estado vazio', async () => {
    fetchMedicosMock.mockRejectedValue(new Error('rede'));
    renderPage();

    expect(await screen.findByTestId('erro-medicos')).toHaveAttribute('role', 'alert');
    expect(screen.queryByTestId('sem-medicos')).not.toBeInTheDocument();
    expect(showErrorAlertMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('confirmar-agendamento')).toBeDisabled();
  });

  it('campo Motivo tem <label htmlFor> associado', async () => {
    fetchMedicosMock.mockResolvedValue([MEDICO_REAL]);
    renderPage();

    const motivo = await screen.findByLabelText('Motivo da consulta');
    expect(motivo.tagName).toBe('TEXTAREA');
    expect(motivo).toHaveAttribute('id', 'motivo-consulta');
  });
});
