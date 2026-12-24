import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Profile from './Profile';
import NotificationPreferences from './NotificationPreferences';
import { maskPhone, telefoneLocal } from '../utils/phone';

const MEDICO = { id: 'med-1', nome: 'Dra. Ana', email: 'ana@exemplo.com', telefone: '', tipo: 'MEDICO' as const };

const savePerfilMock = vi.fn();
const updateMedicoPerfilMock = vi.fn();
const fetchPerfilMock = vi.fn();
const fetchMedicoPerfilMock = vi.fn();
const saveUserMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchMedicoPerfil: () => fetchMedicoPerfilMock(),
  fetchPerfil: () => fetchPerfilMock(),
  savePerfil: (...args: unknown[]) => savePerfilMock(...args),
  updateMedicoPerfil: (...args: unknown[]) => updateMedicoPerfilMock(...args),
  changePasswordRequest: vi.fn(),
  fetchPreferenciasNotificacao: vi.fn().mockResolvedValue({
    pushEnabled: false, emailEnabled: false, whatsappEnabled: true, whatsappNumber: '11000000000',
    confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
    cancelamentos: true, prescricoes: true,
  }),
  savePreferenciasNotificacao: vi.fn().mockResolvedValue({ persistidoNoServidor: false }),
  registerPushToken: vi.fn(),
  testarNotificacaoWhatsapp: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: () => Promise.resolve(MEDICO),
  saveUser: (...args: unknown[]) => saveUserMock(...args),
  clearAuthSession: vi.fn(),
}));

vi.mock('../components/BalanceCard', () => ({ default: () => null }));
vi.mock('../utils/dialog', () => ({ alertDialog: vi.fn(), confirmDialog: vi.fn(), promptDialog: vi.fn() }));

const renderPerfil = () => render(<MemoryRouter><Profile /></MemoryRouter>);

async function digitarESalvar(numero: string) {
  const user = userEvent.setup();
  renderPerfil();
  const campo = await screen.findByLabelText('Telefone');
  if ((campo as HTMLInputElement).disabled) await user.click(screen.getByRole('button', { name: 'Editar dados' }));
  await user.clear(campo);
  await user.type(campo, numero);
  await user.click(screen.getByRole('button', { name: /salvar alterações/i }));
}

beforeEach(() => {
  savePerfilMock.mockReset().mockResolvedValue({ ...MEDICO, telefone: '61988887777' });
  updateMedicoPerfilMock.mockReset().mockResolvedValue({});
  fetchPerfilMock.mockReset().mockResolvedValue({ ...MEDICO, telefone: '5511999998888' });
  fetchMedicoPerfilMock.mockReset().mockResolvedValue({ valorConsulta: 500, especialidades: ['Cardiologia'] });
  saveUserMock.mockReset();
});

describe('Médico troca o telefone', () => {
  it('mostra o telefone do servidor, sem o código do país', async () => {
    renderPerfil();
    expect(await screen.findByLabelText('Telefone')).toHaveValue('(11) 99999-8888');
  });

  it('sem telefone, o Perfil já abre em edição', async () => {
    fetchPerfilMock.mockResolvedValue({ ...MEDICO, telefone: null });
    renderPerfil();
    expect(await screen.findByLabelText('Telefone')).toBeEnabled();
    expect(screen.getByRole('button', { name: /salvar alterações/i })).toBeInTheDocument();
  });

  it('valor de consulta antigo fora da faixa não impede salvar o telefone', async () => {
    await digitarESalvar('61988887777');
    await waitFor(() => expect(savePerfilMock).toHaveBeenCalledWith({ nome: 'Dra. Ana', cpf: undefined, telefone: '61988887777' }));
    expect(updateMedicoPerfilMock).not.toHaveBeenCalled();
  });

  it('falha no perfil profissional não perde o telefone já salvo', async () => {
    fetchMedicoPerfilMock.mockResolvedValue({ valorConsulta: 15000, especialidades: ['Cardiologia'] });
    updateMedicoPerfilMock.mockRejectedValue(new Error('falhou'));
    await digitarESalvar('61988887777');
    await waitFor(() => expect(saveUserMock).toHaveBeenCalledWith(expect.objectContaining({ telefone: '61988887777' })));
  });

  it('o número digitado em Notificações vai para o cadastro', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);
    const campo = await screen.findByDisplayValue('(11) 99999-8888');
    await user.clear(campo);
    await user.type(campo, '61988887777');
    await user.click(screen.getByRole('button', { name: 'Salvar Preferências' }));
    await waitFor(() => expect(savePerfilMock).toHaveBeenCalledWith({ nome: 'Dra. Ana', telefone: '61988887777' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Número salvo no seu cadastro');
  });

  it('colar o número com +55 não corta os dígitos', () => {
    expect(maskPhone('+55 61 98888-7777')).toBe('(61) 98888-7777');
    expect(telefoneLocal('+5561988887777')).toBe('61988887777');
    expect(telefoneLocal('55988887777')).toBe('55988887777'); // DDD 55 não é código do país
  });
});
