import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationPreferences from './NotificationPreferences';

const fetchPerfilMock = vi.fn();
const savePerfilMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchPreferenciasNotificacao: vi.fn().mockResolvedValue({
    pushEnabled: false, emailEnabled: true, whatsappEnabled: true, whatsappNumber: '(62) 98888-7777',
    confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true, cancelamentos: true, prescricoes: true,
  }),
  fetchPerfil: (...args: unknown[]) => fetchPerfilMock(...args),
  savePerfil: (...args: unknown[]) => savePerfilMock(...args),
  registerPushToken: vi.fn(),
  savePreferenciasNotificacao: vi.fn().mockResolvedValue({ persistidoNoServidor: false }),
  testarNotificacaoWhatsapp: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'MEDICO', nome: 'Dr. Teste' }),
  saveUser: vi.fn(),
}));

const abrir = () => render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);

describe('NotificationPreferences — número que só está no aparelho', () => {
  beforeEach(() => {
    fetchPerfilMock.mockReset();
    savePerfilMock.mockReset().mockResolvedValue({ telefone: '62988887777' });
  });

  it('cadastro sem telefone: avisa e deixa salvar sem redigitar', async () => {
    fetchPerfilMock.mockResolvedValue({ nome: 'Dr. Teste', telefone: null });
    abrir();
    expect(await screen.findByTestId('numero-nao-salvo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Preferências' }));
    await waitFor(() => expect(savePerfilMock).toHaveBeenCalledWith({ nome: 'Dr. Teste', telefone: '62988887777' }));
    await waitFor(() => expect(screen.queryByTestId('numero-nao-salvo')).not.toBeInTheDocument());
  });

  it('cadastro com telefone: sem aviso e botão inativo', async () => {
    fetchPerfilMock.mockResolvedValue({ nome: 'Dr. Teste', telefone: '62988887777' });
    abrir();
    expect(await screen.findByRole('button', { name: 'Sem alterações' })).toBeDisabled();
    expect(screen.queryByTestId('numero-nao-salvo')).not.toBeInTheDocument();
  });
});
