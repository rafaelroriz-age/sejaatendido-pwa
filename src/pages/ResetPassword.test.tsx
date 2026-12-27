import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResetPassword from './ResetPassword';

const navigateMock = vi.hoisted(() => vi.fn());
const resetMock = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../services/api', () => ({
  resetPasswordRequest: resetMock,
}));

const SENHA_VALIDA = 'Abcdef1!';

function renderComToken() {
  return render(
    <MemoryRouter initialEntries={['/redefinir-senha?token=token-falso']}>
      <ResetPassword />
    </MemoryRouter>,
  );
}

describe('ResetPassword (sugestoes-interface-ui 3 · Autenticação)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    navigateMock.mockReset();
    resetMock.mockReset();
    resetMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('associa cada <label> ao seu input via htmlFor/id', () => {
    renderComToken();
    expect(screen.getByLabelText('Nova Senha').id).toBe('nova-senha');
    expect(screen.getByLabelText('Confirmar Senha').id).toBe('confirmar-senha');
  });

  it('cancela o redirecionamento de 1,5 s ao desmontar antes do tempo', async () => {
    const { unmount } = renderComToken();

    fireEvent.change(screen.getByLabelText('Nova Senha'), { target: { value: SENHA_VALIDA } });
    fireEvent.change(screen.getByLabelText('Confirmar Senha'), { target: { value: SENHA_VALIDA } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Redefinir Senha' }));
    });
    expect(resetMock).toHaveBeenCalledWith('token-falso', SENHA_VALIDA);
    expect(screen.getByText('Senha redefinida com sucesso!')).toBeTruthy();

    unmount();
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('redireciona para /login após 1,5 s quando permanece montada', async () => {
    renderComToken();

    fireEvent.change(screen.getByLabelText('Nova Senha'), { target: { value: SENHA_VALIDA } });
    fireEvent.change(screen.getByLabelText('Confirmar Senha'), { target: { value: SENHA_VALIDA } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Redefinir Senha' }));
    });

    act(() => {
      vi.advanceTimersByTime(1499);
    });
    expect(navigateMock).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true });
  });
});
