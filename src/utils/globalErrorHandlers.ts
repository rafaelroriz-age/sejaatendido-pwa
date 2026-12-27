import { trackEvent, type OrigemErroGlobal } from './telemetry';

/** Só o nome da classe do erro; nunca mensagem, pilha, URL ou dados do usuário. */
function tipoDe(valor: unknown): string {
  return valor instanceof Error ? valor.name : 'Error';
}

function emitir(origem: OrigemErroGlobal, valor: unknown): void {
  trackEvent('erro_global', { tipoErro: tipoDe(valor), origem });
}

let cleanup: (() => void) | null = null;

/**
 * Registra listeners globais para `error` e `unhandledrejection` e emite `erro_global`
 * (local, sem rede). Idempotente: chamadas repetidas devolvem a mesma função de limpeza.
 */
export function installGlobalErrorHandlers(): () => void {
  if (cleanup) return cleanup;
  if (typeof window === 'undefined') return () => {};

  const onError = (e: ErrorEvent) => emitir('error', e.error);
  const onRejection = (e: PromiseRejectionEvent) => emitir('unhandledrejection', e.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  cleanup = () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    cleanup = null;
  };
  return cleanup;
}
