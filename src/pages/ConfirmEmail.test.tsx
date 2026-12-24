import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmEmail from './ConfirmEmail';
import { confirmEmailRequest, resendConfirmEmailRequest } from '../services/api';
import { removeToken, saveToken } from '../storage/localStorage';

// API mockada: a promise nunca resolve, mantendo a tela no estado de carregamento.
vi.mock('../services/api', () => ({
  confirmEmailRequest: vi.fn(() => new Promise(() => {})),
  resendConfirmEmailRequest: vi.fn(),
}));

describe('ConfirmEmail spinner (sugestoes-interface-ui 1.9)', () => {
  it('em carregamento usa spinner--primary (visível sobre card branco)', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/confirmar-email?token=token-falso']}>
        <ConfirmEmail />
      </MemoryRouter>,
    );
    expect(screen.getByText('Confirmando email...')).toBeTruthy();
    const spinner = container.querySelector('.spinner');
    expect(spinner).not.toBeNull();
    expect(spinner?.classList.contains('spinner--primary')).toBe(true);
  });
});

describe('ConfirmEmail · token inválido ou ausente (sugestoes-interface-ui 3 · Autenticação)', () => {
  beforeEach(() => {
    vi.mocked(confirmEmailRequest).mockReset();
  });

  it('sem token mostra o erro na tela, sem chamar a API e sem tela em branco', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/confirmar-email']}>
        <ConfirmEmail />
      </MemoryRouter>,
    );
    expect(screen.getByText('Erro na Confirmação')).toBeTruthy();
    expect(screen.getByText('Token de confirmação não encontrado.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar Novamente' })).toBeTruthy();
    expect(container.textContent?.trim().length).toBeGreaterThan(0);
    expect(confirmEmailRequest).not.toHaveBeenCalled();
  });

  it('token rejeitado pela API mostra a mensagem de erro e chama a API uma única vez (sem loop)', async () => {
    vi.mocked(confirmEmailRequest).mockRejectedValue(new Error('token expirado'));
    render(
      <MemoryRouter initialEntries={['/confirmar-email?token=expirado']}>
        <ConfirmEmail />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Erro na Confirmação')).toBeTruthy());
    expect(screen.getByText('Erro inesperado. Verifique sua conexão.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reenviar Email' })).toBeTruthy();
    expect(confirmEmailRequest).toHaveBeenCalledTimes(1);
    expect(confirmEmailRequest).toHaveBeenCalledWith('expirado');
  });
});

describe('ConfirmEmail · reenvio de email depende de sessão (sugestoes-interface-ui 2.2)', () => {
  beforeEach(async () => {
    vi.mocked(confirmEmailRequest).mockReset();
    vi.mocked(resendConfirmEmailRequest).mockReset();
    vi.mocked(resendConfirmEmailRequest).mockResolvedValue(undefined);
    await removeToken();
  });

  afterEach(async () => {
    await removeToken();
  });

  function renderComErro() {
    vi.mocked(confirmEmailRequest).mockRejectedValue(new Error('token expirado'));
    return render(
      <MemoryRouter initialEntries={['/confirmar-email?token=expirado']}>
        <Routes>
          <Route path="/confirmar-email" element={<ConfirmEmail />} />
          <Route path="/login" element={<p>Tela de login</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('sem sessão: não chama a API de reenvio e mostra a mensagem com o botão Entrar', async () => {
    renderComErro();
    await waitFor(() => expect(screen.getByText('Erro na Confirmação')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar Email' }));

    expect(await screen.findByText('Para reenviar o e-mail, entre na sua conta primeiro.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
    expect(resendConfirmEmailRequest).not.toHaveBeenCalled();
  });

  it('sem sessão: o botão Entrar navega para /login', async () => {
    renderComErro();
    await waitFor(() => expect(screen.getByText('Erro na Confirmação')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar Email' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Tela de login')).toBeTruthy();
  });

  it('com sessão: chama a API de reenvio uma única vez e mostra sucesso', async () => {
    await saveToken('token-sessao');
    renderComErro();
    await waitFor(() => expect(screen.getByText('Erro na Confirmação')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar Email' }));

    expect(await screen.findByText('Email de confirmação reenviado! Verifique sua caixa de entrada.')).toBeTruthy();
    expect(resendConfirmEmailRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
  });
});
