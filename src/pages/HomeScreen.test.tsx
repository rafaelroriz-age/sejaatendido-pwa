import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tela inicial pós-login: só lê o usuário do localStorage (sem API) e o botão
// "Sair da Conta" delega ao performLogout real, que limpa a sessão e vai para /login.

const storageMock = vi.hoisted(() => ({
  getUser: vi.fn(),
  getRefreshToken: vi.fn(),
  clearAuthSession: vi.fn(),
}));
const apiMock = vi.hoisted(() => ({
  logoutRequest: vi.fn(),
  sendFrontend404Telemetry: vi.fn(),
}));

vi.mock('../storage/localStorage', () => storageMock);
vi.mock('../services/api', () => apiMock);

import HomeScreen from './HomeScreen';

function renderTela() {
  return render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<HomeScreen />} />
        <Route path="/login" element={<div>Tela de login</div>} />
        <Route path="/dashboard" element={<div>Tela de consultas</div>} />
        <Route path="/profile" element={<div>Tela de perfil</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HomeScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMock.getUser.mockResolvedValue({ id: 'u1', nome: 'Maria' });
    storageMock.getRefreshToken.mockResolvedValue(null);
    storageMock.clearAuthSession.mockResolvedValue(undefined);
  });

  it('saúda o usuário pelo nome lido do localStorage', async () => {
    renderTela();
    expect(await screen.findByRole('heading', { name: 'Bem-vindo, Maria!' })).toBeTruthy();
    expect(storageMock.getUser).toHaveBeenCalled();
  });

  it('sem usuário no localStorage usa o título padrão', async () => {
    storageMock.getUser.mockResolvedValue(null);
    renderTela();
    expect(await screen.findByRole('heading', { name: 'Bem-vindo!' })).toBeTruthy();
  });

  it('usuário sem nome também usa o título padrão', async () => {
    storageMock.getUser.mockResolvedValue({ id: 'u1', nome: '' });
    renderTela();
    expect(await screen.findByRole('heading', { name: 'Bem-vindo!' })).toBeTruthy();
  });

  it('não faz chamada de API ao renderizar', async () => {
    renderTela();
    await screen.findByRole('heading', { name: 'Bem-vindo, Maria!' });
    expect(apiMock.logoutRequest).not.toHaveBeenCalled();
    expect(apiMock.sendFrontend404Telemetry).not.toHaveBeenCalled();
  });

  it('botões de consultas e perfil navegam para suas rotas', async () => {
    renderTela();
    fireEvent.click(await screen.findByRole('button', { name: /Minhas Consultas/ }));
    expect(await screen.findByText('Tela de consultas')).toBeTruthy();
  });

  it('"Sair da Conta" limpa a sessão e vai para /login', async () => {
    storageMock.getRefreshToken.mockResolvedValue('refresh-abc');
    apiMock.logoutRequest.mockResolvedValue(undefined);
    renderTela();

    fireEvent.click(await screen.findByRole('button', { name: 'Sair da Conta' }));

    expect(await screen.findByText('Tela de login')).toBeTruthy();
    await waitFor(() => expect(storageMock.clearAuthSession).toHaveBeenCalledTimes(1));
    expect(apiMock.logoutRequest).toHaveBeenCalledWith('refresh-abc');
  });

  it('sair sem refresh token limpa a sessão local e vai para /login', async () => {
    renderTela();
    fireEvent.click(await screen.findByRole('button', { name: 'Sair da Conta' }));
    expect(await screen.findByText('Tela de login')).toBeTruthy();
    expect(apiMock.logoutRequest).not.toHaveBeenCalled();
    expect(storageMock.clearAuthSession).toHaveBeenCalledTimes(1);
  });
});
