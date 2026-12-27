import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// SA88 (sejaatendido-pwa): o botão "Sair" mantém a confirmação, tenta revogar o refresh
// token (best-effort, backend mockado), limpa a sessão local e vai para /login.

const logoutRequestMock = vi.fn<(refreshToken: string) => Promise<void>>();
const clearAuthSessionMock = vi.fn<() => Promise<void>>();
const confirmDialogMock = vi.fn<(message: string, title?: string) => Promise<boolean>>();

vi.mock('../services/api', () => ({
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
  logoutRequest: (refreshToken: string) => logoutRequestMock(refreshToken),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', nome: 'Paciente Teste' }),
  getRefreshToken: vi.fn().mockResolvedValue('refresh-abc'),
  clearAuthSession: () => clearAuthSessionMock(),
}));

vi.mock('../utils/dialog', () => ({
  confirmDialog: (message: string, title?: string) => confirmDialogMock(message, title),
  alertDialog: vi.fn().mockResolvedValue(undefined),
}));

import Dashboard from './Dashboard';

function renderDashboard() {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/login" element={<div>Tela de login</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Dashboard — botão "Sair"', () => {
  beforeEach(() => {
    logoutRequestMock.mockReset();
    clearAuthSessionMock.mockReset().mockResolvedValue(undefined);
    confirmDialogMock.mockReset();
  });

  it('confirma, tenta revogar no backend, limpa a sessão e navega para /login', async () => {
    confirmDialogMock.mockResolvedValue(true);
    logoutRequestMock.mockResolvedValue(undefined);
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Tela de login')).toBeInTheDocument();
    expect(confirmDialogMock).toHaveBeenCalledWith('Tem certeza que deseja sair?', 'Sair');
    expect(logoutRequestMock).toHaveBeenCalledWith('refresh-abc');
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('falha no backend não impede limpeza nem navegação', async () => {
    confirmDialogMock.mockResolvedValue(true);
    logoutRequestMock.mockRejectedValue(Object.assign(new Error('HTTP 404'), { response: { status: 404 } }));
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Tela de login')).toBeInTheDocument();
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('cancelar a confirmação não chama o backend nem limpa a sessão', async () => {
    confirmDialogMock.mockResolvedValue(false);
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(confirmDialogMock).toHaveBeenCalled());
    expect(logoutRequestMock).not.toHaveBeenCalled();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(screen.queryByText('Tela de login')).not.toBeInTheDocument();
  });
});
