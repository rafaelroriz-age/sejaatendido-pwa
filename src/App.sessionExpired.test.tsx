import { act, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionExpiredListener } from './App';
import { API_URL } from './config/api';
import api, { loginRequest, logoutRequest } from './services/api';
import { SESSION_EXPIRED_EVENT, emitSessionExpired, resetSessionExpiredDebounce } from './utils/sessionExpired';

// Backend simulado (msw): o token expirou e o refresh é recusado. Nenhuma chamada real.
const server = setupServer(
  http.post(`${API_URL}/auth/refresh-token`, () => HttpResponse.json({ erro: 'Refresh inválido' }, { status: 401 })),
  http.post(`${API_URL}/auth/login`, () => HttpResponse.json({ erro: 'Credenciais inválidas' }, { status: 401 })),
  http.post(`${API_URL}/auth/logout`, () => HttpResponse.json({ erro: 'Token expirado' }, { status: 401 })),
  http.get(`${API_URL}/protegido/:n`, () => HttpResponse.json({ erro: 'Token expirado' }, { status: 401 })),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function Where() {
  const location = useLocation();
  const state = location.state as { sessionExpired?: boolean } | null;
  return (
    <div>
      <span data-testid="path">{location.pathname}</span>
      <span data-testid="expired">{state?.sessionExpired ? 'sim' : 'nao'}</span>
    </div>
  );
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SessionExpiredListener />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const events = vi.fn();
const toasts = vi.fn();

beforeEach(() => {
  resetSessionExpiredDebounce();
  events.mockClear();
  toasts.mockClear();
  window.addEventListener(SESSION_EXPIRED_EVENT, events);
  window.addEventListener('app:toast', toasts);
  localStorage.clear();
  localStorage.setItem('@token', 'token-expirado');
  localStorage.setItem('@refreshToken', 'refresh-revogado');
});

afterEach(() => {
  window.removeEventListener(SESSION_EXPIRED_EVENT, events);
  window.removeEventListener('app:toast', toasts);
  resetSessionExpiredDebounce();
});

describe('sessão expirada (Fase 2.4)', () => {
  it('401 autenticado sem refresh limpa a sessão e redireciona para /login uma única vez', async () => {
    renderAt('/dashboard');
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard');

    let results: PromiseSettledResult<unknown>[] = [];
    await act(async () => {
      results = await Promise.allSettled([1, 2, 3].map((n) => api.get(`/protegido/${n}`)));
    });

    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/login'));
    expect(screen.getByTestId('expired')).toHaveTextContent('sim');
    expect(localStorage.getItem('@token')).toBeNull();
    expect(events).toHaveBeenCalledTimes(1);
    expect(toasts).toHaveBeenCalledTimes(1);
    expect((toasts.mock.calls[0][0] as CustomEvent).detail).toMatchObject({ type: 'info' });
  });

  it('401 de login não redireciona', async () => {
    renderAt('/dashboard');
    await act(async () => {
      await expect(loginRequest({ email: 'p@exemplo.test', senha: 'errada' })).rejects.toBeTruthy();
    });
    expect(events).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard');
  });

  it('401 do logout com revogação best-effort (SA88) não redireciona', async () => {
    renderAt('/profile');
    await act(async () => {
      await expect(logoutRequest('refresh-revogado')).rejects.toBeTruthy();
    });
    expect(events).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/profile');
  });

  it('em rota pública o evento não redireciona', () => {
    renderAt('/signup');
    act(() => {
      emitSessionExpired();
    });
    expect(events).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('path')).toHaveTextContent('/signup');
    expect(toasts).not.toHaveBeenCalled();
  });

  it('sem token, o 401 não emite o evento', async () => {
    localStorage.clear();
    renderAt('/dashboard');
    await act(async () => {
      await expect(api.get('/protegido/1')).rejects.toBeTruthy();
    });
    expect(events).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard');
  });

  it('remove o listener ao desmontar', () => {
    const { unmount } = renderAt('/dashboard');
    unmount();
    act(() => {
      emitSessionExpired();
    });
    expect(events).toHaveBeenCalledTimes(1);
    expect(toasts).not.toHaveBeenCalled();
  });
});
