import { logoutRequest } from '../services/api';
import { clearAuthSession, getRefreshToken, getUser } from '../storage/localStorage';

/** Tempo máximo que o logout espera o backend antes de seguir com a limpeza local. */
export const LOGOUT_REQUEST_TIMEOUT_MS = 2000;

const TIMED_OUT = Symbol('logout-timeout');

/**
 * Logout iniciado pelo usuário (botões "Sair" / "Sair da Conta").
 *
 * 1. Se houver refresh token, tenta revogá-lo no backend (`POST /auth/logout`) em modo
 *    best-effort: erro de rede, 401 (token expirado), 404/405 (endpoint ausente) ou
 *    demora acima de {@link LOGOUT_REQUEST_TIMEOUT_MS} são ignorados.
 * 2. SEMPRE executa a limpeza local (`clearAuthSession`), mesmo se o passo 1 falhar.
 *
 * Nunca lança: quem chama pode navegar para /login logo em seguida.
 * Confirmação ("Tem certeza que deseja sair?") e navegação continuam nas telas.
 */
export async function performLogout(): Promise<void> {
  let pending: Promise<void> | null = null;
  try {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      pending = Promise.resolve().then(() => logoutRequest(refreshToken));
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), LOGOUT_REQUEST_TIMEOUT_MS);
      });
      try {
        const outcome = await Promise.race([pending.then(() => null), timeout]);
        if (outcome !== TIMED_OUT) pending = null;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    }
  } catch {
    // Best-effort: falha na revogação não impede o logout local.
    pending = null;
  }

  await safeClear();

  if (pending) {
    // A requisição estourou o timeout e continua em voo. Se ela receber 401, o interceptor
    // pode renovar a sessão e gravar @token/@refreshToken DEPOIS da limpeza acima.
    // O refresh nunca grava @user (só o login grava), então: se ao terminar não houver
    // @user, qualquer token presente é resto desta sessão e é removido de novo.
    void pending
      .catch(() => undefined)
      .then(async () => {
        try {
          if (!(await getUser())) await clearAuthSession();
        } catch {
          // nada a fazer
        }
      });
  }
}

async function safeClear(): Promise<void> {
  try {
    await clearAuthSession();
  } catch {
    // clearAuthSession já trata storage/caches indisponíveis; nunca bloquear a navegação.
  }
}
