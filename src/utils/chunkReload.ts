/**
 * Recuperação de chunk antigo: depois de um deploy, uma aba aberta pode pedir um arquivo
 * que não existe mais. Recarrega a página uma vez; se falhar de novo dentro da janela,
 * o erro segue para o ErrorBoundary (sem laço).
 */
export const CHUNK_RELOAD_KEY = 'app:chunk-reload-at';

/** Janela folgada: em rede lenta a segunda falha pode demorar a chegar. */
export const CHUNK_RELOAD_WINDOW_MS = 5 * 60 * 1000;

// Chrome, Firefox, Safari, MIME errado (404 em HTML) e CSS do preload do Vite.
const CHUNK_ERROR =
  /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|is not a valid javascript mime type|unable to preload css/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'ChunkLoadError' || CHUNK_ERROR.test(error.message);
}

/**
 * Recarrega a página se ainda não recarregou por este motivo dentro da janela.
 * Sem sessionStorage não há como garantir "uma vez só", então não recarrega.
 */
export function reloadOnceForChunkError(): boolean {
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY));
    if (last && now - last < CHUNK_RELOAD_WINDOW_MS) return false;
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/**
 * Escuta o `vite:preloadError` (falha de import dinâmico no build). Não chama
 * `preventDefault()`: isso faria o import resolver `undefined`; o erro precisa continuar
 * até o ErrorBoundary. Devolve a função de limpeza.
 */
export function installChunkReload(): () => void {
  const onPreloadError = () => {
    reloadOnceForChunkError();
  };
  window.addEventListener('vite:preloadError', onPreloadError);
  return () => window.removeEventListener('vite:preloadError', onPreloadError);
}
