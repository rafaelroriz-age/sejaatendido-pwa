import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SESSION_EXPIRED_DEBOUNCE_MS,
  SESSION_EXPIRED_EVENT,
  emitSessionExpired,
  isAuthRequestUrl,
  isPublicRoute,
  resetSessionExpiredDebounce,
  shouldRedirectOnSessionLoss,
} from './sessionExpired';

describe('isAuthRequestUrl', () => {
  it.each([
    '/auth/login',
    '/auth/medicos/login',
    '/auth/apple',
    '/auth/registro',
    '/auth/logout',
    '/auth/refresh-token',
    '/emails/confirmar-email',
    '/emails/recuperar-senha',
    '/emails/resetar-senha',
    '/emails/reenviar-confirmacao',
    'https://api.exemplo.test/api/auth/login?x=1',
  ])('%s é requisição de autenticação', (url) => {
    expect(isAuthRequestUrl(url)).toBe(true);
  });

  it.each(['/consultas', '/usuarios/me', '/medicos/autorizados', '', undefined, null])(
    '%s não é requisição de autenticação',
    (url) => {
      expect(isAuthRequestUrl(url as string | undefined)).toBe(false);
    },
  );
});

describe('isPublicRoute', () => {
  it('reconhece rotas públicas, com ou sem barra final', () => {
    for (const p of ['/', '/login', '/signup', '/esqueci-senha', '/resetar-senha', '/confirmar-email', '/payment/success', '/login/']) {
      expect(isPublicRoute(p)).toBe(true);
    }
  });

  it('rotas protegidas não são públicas', () => {
    for (const p of ['/dashboard', '/doctor', '/admin/risco', '/payment', '/repasse/1']) {
      expect(isPublicRoute(p)).toBe(false);
    }
  });
});

describe('shouldRedirectOnSessionLoss', () => {
  it('redireciona em requisição comum numa rota protegida', () => {
    expect(shouldRedirectOnSessionLoss({ pathname: '/dashboard', requestUrl: '/consultas' })).toBe(true);
  });

  it('não redireciona em requisição de login/cadastro/recuperação/logout', () => {
    expect(shouldRedirectOnSessionLoss({ requestUrl: '/auth/login' })).toBe(false);
    expect(shouldRedirectOnSessionLoss({ requestUrl: '/auth/registro' })).toBe(false);
    expect(shouldRedirectOnSessionLoss({ requestUrl: '/emails/recuperar-senha' })).toBe(false);
    expect(shouldRedirectOnSessionLoss({ requestUrl: '/auth/logout' })).toBe(false);
  });

  it('não redireciona estando em rota pública', () => {
    expect(shouldRedirectOnSessionLoss({ pathname: '/login' })).toBe(false);
    expect(shouldRedirectOnSessionLoss({ pathname: '/signup', requestUrl: '/consultas' })).toBe(false);
  });
});

describe('emitSessionExpired', () => {
  const listener = vi.fn();

  beforeEach(() => {
    resetSessionExpiredDebounce();
    listener.mockClear();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
  });

  afterEach(() => {
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    resetSessionExpiredDebounce();
  });

  it('vários disparos simultâneos geram um único evento', () => {
    expect(emitSessionExpired(1000)).toBe(true);
    expect(emitSessionExpired(1000)).toBe(false);
    expect(emitSessionExpired(1000 + SESSION_EXPIRED_DEBOUNCE_MS - 1)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('volta a emitir depois da janela de debounce', () => {
    emitSessionExpired(1000);
    expect(emitSessionExpired(1000 + SESSION_EXPIRED_DEBOUNCE_MS)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
