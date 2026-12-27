import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginScreen from './LoginScreen';

const apiMock = vi.hoisted(() => ({ loginRequest: vi.fn(), loginCpfRequest: vi.fn() }));
vi.mock('../services/api', () => apiMock);
vi.mock('../storage/localStorage', () => ({ saveAuthSession: vi.fn() }));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn() }));

const VALID_CPF = '52998224725';

function httpError(status: number) {
  return new AxiosError('falha', 'ERR', undefined, undefined, {
    status, data: {}, statusText: '', headers: {}, config: {} as never,
  } as never);
}

function renderTela() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/admin" element={<div>destino-admin</div>} />
        <Route path="/doctor" element={<div>destino-doctor</div>} />
        <Route path="/dashboard" element={<div>destino-dashboard</div>} />
        <Route path="/home" element={<div>destino-home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function entrarPaciente() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

function entrarMedico(cpf: string) {
  fireEvent.click(screen.getByRole('tab', { name: 'Médico (CPF)' }));
  fireEvent.change(screen.getByLabelText('CPF'), { target: { value: cpf } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

const sessao = (tipo: string) => ({
  accessToken: 't', refreshToken: 'r',
  usuario: { id: '1', nome: 'N', email: 'a@b.com', tipo },
});

describe('LoginScreen · fluxo funcional (sejaatendido-pwa)', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['PACIENTE', 'destino-dashboard'],
    ['ADMIN', 'destino-admin'],
    ['OUTRO', 'destino-home'],
  ])('login por e-mail com tipo %s redireciona para %s', async (tipo, marcador) => {
    apiMock.loginRequest.mockResolvedValue(sessao(tipo));
    renderTela();
    entrarPaciente();
    expect(await screen.findByText(marcador)).toBeTruthy();
  });

  it('login por CPF com tipo MEDICO redireciona para /doctor', async () => {
    apiMock.loginCpfRequest.mockResolvedValue(sessao('MEDICO'));
    renderTela();
    entrarMedico('529.982.247-25');
    expect(await screen.findByText('destino-doctor')).toBeTruthy();
    expect(apiMock.loginCpfRequest).toHaveBeenCalledWith({ cpf: VALID_CPF, senha: 'segredo' });
  });

  it('403 no login por CPF mostra mensagem de CRM não validado', async () => {
    apiMock.loginCpfRequest.mockRejectedValue(httpError(403));
    renderTela();
    entrarMedico(VALID_CPF);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('CRM ainda não foi validado'));
    expect(screen.queryByText('destino-doctor')).toBeNull();
  });

  it('400 no login por CPF mostra "CPF ou senha incorretos"', async () => {
    apiMock.loginCpfRequest.mockRejectedValue(httpError(400));
    renderTela();
    entrarMedico(VALID_CPF);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('CPF ou senha incorretos'));
  });

  it('401 no login por CPF e por e-mail mostra mensagens próprias', async () => {
    apiMock.loginCpfRequest.mockRejectedValue(httpError(401));
    renderTela();
    entrarMedico(VALID_CPF);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('CPF ou senha incorretos.'));

    fireEvent.click(screen.getByRole('tab', { name: 'Paciente (email)' }));
    apiMock.loginRequest.mockRejectedValue(httpError(401));
    entrarPaciente();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Email ou senha incorretos.'));
  });

  it('CPF com dígitos verificadores inválidos é barrado sem chamar a API', () => {
    renderTela();
    entrarMedico('12345678900');
    expect(screen.getByRole('alert').textContent).toContain('CPF inválido');
    expect(apiMock.loginCpfRequest).not.toHaveBeenCalled();
  });

  it('CPF vazio pede preenchimento sem chamar a API', () => {
    renderTela();
    fireEvent.click(screen.getByRole('tab', { name: 'Médico (CPF)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert').textContent).toBe('Preencha CPF e senha.');
    expect(apiMock.loginCpfRequest).not.toHaveBeenCalled();
  });
});
