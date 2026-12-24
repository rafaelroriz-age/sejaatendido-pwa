import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginScreen from './LoginScreen';

const apiMock = vi.hoisted(() => ({ loginRequest: vi.fn(), loginCpfRequest: vi.fn() }));
vi.mock('../services/api', () => apiMock);
vi.mock('../storage/localStorage', () => ({ saveAuthSession: vi.fn() }));

const usuario = { id: '1', nome: 'N', email: 'a@b.com', tipo: 'PACIENTE' };

function renderTela() {
  return render(<MemoryRouter><LoginScreen /></MemoryRouter>);
}

describe('LoginScreen · acessibilidade (sugestoes-interface-ui 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.loginRequest.mockResolvedValue({ accessToken: 't', refreshToken: 'r', usuario });
    apiMock.loginCpfRequest.mockResolvedValue({ accessToken: 't', refreshToken: 'r', usuario: { ...usuario, tipo: 'MEDICO' } });
  });

  it('toggle é tablist rotulado com tabs e aria-selected', () => {
    renderTela();
    expect(screen.getByRole('tablist', { name: 'Entrar como' })).toBeTruthy();
    const paciente = screen.getByRole('tab', { name: 'Paciente (email)' });
    const medico = screen.getByRole('tab', { name: 'Médico (CPF)' });
    expect(paciente.getAttribute('aria-selected')).toBe('true');
    expect(medico.getAttribute('aria-selected')).toBe('false');
    fireEvent.click(medico);
    expect(medico.getAttribute('aria-selected')).toBe('true');
    expect(paciente.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByLabelText('CPF')).toBeTruthy();
  });

  it('campos têm rótulo e Enter (submit) envia login do paciente por e-mail', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await waitFor(() => expect(apiMock.loginRequest).toHaveBeenCalledTimes(1));
    expect(apiMock.loginRequest).toHaveBeenCalledWith({ email: 'a@b.com', senha: 'segredo' });
    expect(apiMock.loginCpfRequest).not.toHaveBeenCalled();
  });

  it('médico entra por CPF', async () => {
    renderTela();
    fireEvent.click(screen.getByRole('tab', { name: 'Médico (CPF)' }));
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '52998224725' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(apiMock.loginCpfRequest).toHaveBeenCalledWith({ cpf: '52998224725', senha: 'segredo' }));
    expect(apiMock.loginRequest).not.toHaveBeenCalled();
  });

  it('erro de validação é anunciado (role=alert)', () => {
    renderTela();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert').textContent).toBe('Preencha email e senha.');
  });

  it('sem outline:none inline; foco visível via classe global', () => {
    const src = readFileSync('src/pages/LoginScreen.tsx', 'utf8');
    expect(src).not.toMatch(/outline:\s*'none'/);
    const css = readFileSync('src/styles/global.css', 'utf8');
    expect(css).toContain('.focus-ring-wrap:focus-within');
  });
});
