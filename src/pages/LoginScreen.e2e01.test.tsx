import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginScreen from './LoginScreen';

const apiMock = vi.hoisted(() => ({ loginRequest: vi.fn(), loginCpfRequest: vi.fn() }));
vi.mock('../services/api', () => apiMock);
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn() }));

describe('E2E-01 · login por e-mail preserva usuario.cpf (sejaatendido-pwa)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('grava o CPF em @user e chama o fluxo de paciente', async () => {
    apiMock.loginRequest.mockResolvedValue({
      accessToken: 't', refreshToken: 'r',
      usuario: { id: '7', nome: 'Paciente', email: 'p@x.com', cpf: '52998224725', tipo: 'PACIENTE' },
    });
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/dashboard" element={<div>destino-dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'p@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await screen.findByText('destino-dashboard');
    expect(apiMock.loginRequest).toHaveBeenCalledTimes(1);
    expect(apiMock.loginCpfRequest).not.toHaveBeenCalled();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('@user') ?? '{}').cpf).toBe('52998224725'));
  });
});
