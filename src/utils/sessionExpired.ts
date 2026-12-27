/**
 * Sessão expirada (Fase 2.4 do roteiro, docs/plans/roteiro-testes-producao.md).
 *
 * O interceptor de resposta (src/services/api.ts) limpa a sessão quando um 401 não pode
 * ser renovado e chama {@link emitSessionExpired}. O App (src/App.tsx) escuta o evento
 * {@link SESSION_EXPIRED_EVENT} e navega para /login pelo roteador, sem recarregar.
 *
 * Só emite evento local (`CustomEvent` no `window`); nunca lança erro.
 */

export const SESSION_EXPIRED_EVENT = 'app:session-expired';

/** Janela em que vários 401 simultâneos viram um único evento. */
export const SESSION_EXPIRED_DEBOUNCE_MS = 1500;

export const SESSION_EXPIRED_MESSAGE = 'Sua sessão expirou. Entre novamente para continuar.';

/** Rotas públicas de src/App.tsx: nelas a perda de sessão não redireciona. */
export const PUBLIC_ROUTES: readonly string[] = [
  '/',
  '/login',
  '/signup',
  '/confirmar-email',
  '/termos-e-condicoes',
  '/termos-de-uso',
  '/politica-de-privacidade',
  '/lgpd',
  '/resetar-senha',
  '/esqueci-senha',
  '/payment/success',
  '/payment/pending',
  '/payment/failure',
];

/**
 * Requisições de autenticação: login (e-mail, CPF, médico, Apple), cadastro, refresh,
 * logout (revogação best-effort, SA88) e os fluxos de e-mail (confirmação, recuperação
 * e redefinição de senha). Um 401 nelas nunca dispara o redirecionamento.
 */
const AUTH_REQUEST_RE = /(^|\/)(auth|emails)(\/|$)/;

function requestPath(requestUrl: string): string {
  try {
    return new URL(requestUrl, 'http://local.invalid').pathname;
  } catch {
    return requestUrl.split(/[?#]/)[0] ?? '';
  }
}

export function isAuthRequestUrl(requestUrl: string | undefined | null): boolean {
  if (typeof requestUrl !== 'string' || requestUrl.trim() === '') return false;
  return AUTH_REQUEST_RE.test(requestPath(requestUrl.trim()));
}

export function isPublicRoute(pathname: string | undefined | null): boolean {
  if (typeof pathname !== 'string') return false;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PUBLIC_ROUTES.includes(normalized || '/');
}

/**
 * Decide se a perda de sessão deve levar ao /login. Cada campo é opcional: o interceptor
 * informa só `requestUrl`; o listener do App informa só `pathname`.
 */
export function shouldRedirectOnSessionLoss({
  pathname,
  requestUrl,
}: {
  pathname?: string | null;
  requestUrl?: string | null;
}): boolean {
  if (requestUrl != null && isAuthRequestUrl(requestUrl)) return false;
  if (pathname != null && isPublicRoute(pathname)) return false;
  return true;
}

let lastEmitAt: number | null = null;

/**
 * Dispara `app:session-expired` no `window`. Chamadas dentro de
 * {@link SESSION_EXPIRED_DEBOUNCE_MS} após a última emissão são ignoradas (borda de subida:
 * o primeiro 401 redireciona na hora, os simultâneos são descartados).
 * Retorna `true` se o evento foi emitido.
 */
export function emitSessionExpired(now: number = Date.now()): boolean {
  if (lastEmitAt !== null && now - lastEmitAt < SESSION_EXPIRED_DEBOUNCE_MS && now >= lastEmitAt) {
    return false;
  }
  lastEmitAt = now;
  try {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return false;
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** Só para testes: zera a janela de debounce. */
export function resetSessionExpiredDebounce(): void {
  lastEmitAt = null;
}
