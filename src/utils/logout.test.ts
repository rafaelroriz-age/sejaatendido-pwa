import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// SA88 (sejaatendido-pwa): logout tenta revogar o refresh token no backend (best-effort)
// e SEMPRE limpa a sessão local. Backend externo: logoutRequest é sempre mockado.

const logoutRequestMock = vi.fn<(refreshToken: string) => Promise<void>>();

vi.mock('../services/api', () => ({
  logoutRequest: (refreshToken: string) => logoutRequestMock(refreshToken),
}));

import { LOGOUT_REQUEST_TIMEOUT_MS, performLogout } from './logout';

const USER = JSON.stringify({ id: 'u1', nome: 'Paciente', email: 'p@example.com', tipo: 'PACIENTE' });

function seedSession(refreshToken: string | null = 'refresh-abc') {
  localStorage.setItem('@token', 'access-abc');
  if (refreshToken) localStorage.setItem('@refreshToken', refreshToken);
  localStorage.setItem('@user', USER);
  sessionStorage.setItem('sejaatendido:lastConsultaId', 'c1');
}

function expectSessionCleared() {
  expect(localStorage.getItem('@token')).toBeNull();
  expect(localStorage.getItem('@refreshToken')).toBeNull();
  expect(localStorage.getItem('@user')).toBeNull();
  expect(sessionStorage.getItem('sejaatendido:lastConsultaId')).toBeNull();
}

function httpError(status: number) {
  return Object.assign(new Error(`HTTP ${status}`), { response: { status } });
}

describe('performLogout', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    logoutRequestMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sucesso: revoga o refresh token no backend e depois limpa a sessão local', async () => {
    seedSession('refresh-abc');
    let tokenDuranteRequisicao: string | null = 'não chamado';
    logoutRequestMock.mockImplementation(async () => {
      // A requisição sai ANTES da limpeza (precisa do access token no header).
      tokenDuranteRequisicao = localStorage.getItem('@token');
    });

    await performLogout();

    expect(logoutRequestMock).toHaveBeenCalledTimes(1);
    expect(logoutRequestMock).toHaveBeenCalledWith('refresh-abc');
    expect(tokenDuranteRequisicao).toBe('access-abc');
    expectSessionCleared();
  });

  it.each([401, 404, 405, 500])('falha HTTP %i: é ignorada e a sessão local é limpa', async (status) => {
    seedSession();
    logoutRequestMock.mockRejectedValue(httpError(status));

    await expect(performLogout()).resolves.toBeUndefined();

    expect(logoutRequestMock).toHaveBeenCalledTimes(1);
    expectSessionCleared();
  });

  it('falha de rede: é ignorada e a sessão local é limpa', async () => {
    seedSession();
    logoutRequestMock.mockRejectedValue(new Error('Network Error'));

    await expect(performLogout()).resolves.toBeUndefined();
    expectSessionCleared();
  });

  it('erro síncrono em logoutRequest também não impede a limpeza', async () => {
    seedSession();
    logoutRequestMock.mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(performLogout()).resolves.toBeUndefined();
    expectSessionCleared();
  });

  it('timeout: não espera o backend além do limite e limpa a sessão local', async () => {
    vi.useFakeTimers();
    seedSession();
    logoutRequestMock.mockImplementation(() => new Promise<void>(() => {})); // nunca responde

    let done = false;
    const p = performLogout().then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(LOGOUT_REQUEST_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    expect(localStorage.getItem('@token')).toBe('access-abc');

    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(done).toBe(true);
    expectSessionCleared();
  });

  it('timeout: se o interceptor regravar tokens depois da limpeza, eles são removidos ao fim da requisição', async () => {
    vi.useFakeTimers();
    seedSession();
    let finish!: () => void;
    logoutRequestMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    const p = performLogout();
    await vi.advanceTimersByTimeAsync(LOGOUT_REQUEST_TIMEOUT_MS);
    await p;
    expectSessionCleared();

    // Simula o refresh tardio do interceptor (grava só @token/@refreshToken, nunca @user).
    localStorage.setItem('@token', 'access-ressuscitado');
    localStorage.setItem('@refreshToken', 'refresh-ressuscitado');
    finish();
    await vi.runAllTimersAsync();

    expect(localStorage.getItem('@token')).toBeNull();
    expect(localStorage.getItem('@refreshToken')).toBeNull();
  });

  it('timeout: um novo login feito antes da requisição terminar NÃO é apagado', async () => {
    vi.useFakeTimers();
    seedSession();
    let fail!: (e: unknown) => void;
    logoutRequestMock.mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );

    const p = performLogout();
    await vi.advanceTimersByTimeAsync(LOGOUT_REQUEST_TIMEOUT_MS);
    await p;

    // Novo login grava @user junto com os tokens.
    seedSession('refresh-novo');
    fail(httpError(401));
    await vi.runAllTimersAsync();

    expect(localStorage.getItem('@token')).toBe('access-abc');
    expect(localStorage.getItem('@refreshToken')).toBe('refresh-novo');
    expect(localStorage.getItem('@user')).toBe(USER);
  });

  it('sem refresh token: não chama o backend e limpa a sessão local', async () => {
    seedSession(null);

    await performLogout();

    expect(logoutRequestMock).not.toHaveBeenCalled();
    expectSessionCleared();
  });

  it('sem sessão nenhuma: não chama o backend e não lança', async () => {
    await expect(performLogout()).resolves.toBeUndefined();
    expect(logoutRequestMock).not.toHaveBeenCalled();
  });
});
