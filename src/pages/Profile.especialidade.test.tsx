import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Profile from './Profile';

// Sem especialidade o backend não lista o médico (MEDICO_LISTAVEL_WHERE).
const fetchMedicoPerfilMock = vi.fn();
const savePerfilMock = vi.fn();
const updateMedicoPerfilMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchMedicoPerfil: () => fetchMedicoPerfilMock(),
  savePerfil: (...args: unknown[]) => savePerfilMock(...args),
  updateMedicoPerfil: (...args: unknown[]) => updateMedicoPerfilMock(...args),
  changePasswordRequest: vi.fn(),
}));

const MEDICO = { id: 'u-med', nome: 'Ana Souza', email: 'ana@exemplo.com', telefone: '11999998888', tipo: 'MEDICO' as const };

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn(() => Promise.resolve(MEDICO)),
  saveUser: vi.fn().mockResolvedValue(undefined),
  clearAuthSession: vi.fn(),
}));
vi.mock('../utils/dialog', () => ({ alertDialog: vi.fn(), confirmDialog: vi.fn(), promptDialog: vi.fn() }));
vi.mock('../components/BalanceCard', () => ({ default: () => null }));

async function editar() {
  const user = userEvent.setup();
  render(<MemoryRouter><Profile /></MemoryRouter>);
  await screen.findByLabelText('Telefone');
  await user.click(screen.getByRole('button', { name: 'Editar' }));
  return user;
}
const salvar = () => screen.getByRole('button', { name: /salvar alterações/i });

describe('Profile — especialidade do médico', () => {
  beforeEach(() => {
    fetchMedicoPerfilMock.mockReset().mockResolvedValue({ valorConsulta: 15000, especialidades: [] });
    savePerfilMock.mockReset().mockResolvedValue(MEDICO);
    updateMedicoPerfilMock.mockReset().mockResolvedValue({});
  });

  it('avisa que sem especialidade o médico não aparece e não salva', async () => {
    const user = await editar();
    expect(screen.getByText(/sem especialidade você não aparece/i)).toBeInTheDocument();
    await user.click(salvar());
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha sua especialidade');
    expect(savePerfilMock).not.toHaveBeenCalled();
    expect(updateMedicoPerfilMock).not.toHaveBeenCalled();
  });

  it('envia a especialidade escolhida junto com o valor', async () => {
    const user = await editar();
    await user.selectOptions(screen.getByLabelText('Especialidade'), 'Cardiologia');
    await user.click(salvar());
    await waitFor(() => expect(updateMedicoPerfilMock).toHaveBeenCalledWith({ valorConsulta: 15000, especialidades: ['Cardiologia'] }));
  });

  it('não reenvia a especialidade que não mudou (mantém as demais cadastradas)', async () => {
    fetchMedicoPerfilMock.mockResolvedValue({ valorConsulta: 15000, especialidades: ['Clinico antigo', 'Pediatria'] });
    const user = await editar();
    expect(screen.getByLabelText('Especialidade')).toHaveValue('Clinico antigo');
    await user.click(salvar());
    await waitFor(() => expect(updateMedicoPerfilMock).toHaveBeenCalledWith({ valorConsulta: 15000 }));
  });

  it('ao trocar a principal, preserva as outras', async () => {
    fetchMedicoPerfilMock.mockResolvedValue({ valorConsulta: 15000, especialidades: ['Cardiologia', 'Pediatria'] });
    const user = await editar();
    await user.selectOptions(screen.getByLabelText('Especialidade'), 'Geriatria');
    await user.click(salvar());
    await waitFor(() => expect(updateMedicoPerfilMock).toHaveBeenCalledWith({ valorConsulta: 15000, especialidades: ['Geriatria', 'Pediatria'] }));
  });

  it('se o perfil do médico não carregar, não mostra o campo nem sobrescreve a especialidade', async () => {
    fetchMedicoPerfilMock.mockRejectedValue(new Error('rede'));
    const user = await editar();
    expect(screen.queryByLabelText('Especialidade')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Valor da consulta (R$)'), '150,00');
    await user.click(salvar());
    await waitFor(() => expect(updateMedicoPerfilMock).toHaveBeenCalledWith({ valorConsulta: 15000 }));
  });
});
