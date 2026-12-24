import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPassword from './ForgotPassword';
import Toast from '../components/Toast';

const forgotMock = vi.hoisted(() => vi.fn());

vi.mock('../services/api', () => ({
  forgotPasswordRequest: forgotMock,
}));

function renderTela() {
  return render(
    <MemoryRouter>
      <ForgotPassword />
      <Toast />
    </MemoryRouter>,
  );
}

describe('ForgotPassword (sugestoes-interface-ui 3 · Autenticação)', () => {
  beforeEach(() => {
    forgotMock.mockReset();
  });

  it('mostra o erro de envio na tela (toast global role="alert"), não só no console', async () => {
    forgotMock.mockRejectedValue(new Error('falha de rede'));
    renderTela();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'paciente@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar Link' }));

    expect(forgotMock).toHaveBeenCalledWith('paciente@exemplo.com');
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Erro inesperado. Verifique sua conexão.');
    // A tela de envio não deve ter sido exibida após a falha.
    expect(screen.queryByText('Email Enviado!')).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar Link' })).toBeTruthy();
  });

  it('exibe a tela de sucesso quando o envio funciona (sem toast de erro)', async () => {
    forgotMock.mockResolvedValue(undefined);
    renderTela();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'paciente@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar Link' }));

    await waitFor(() => expect(screen.getByText('Email Enviado!')).toBeTruthy());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
