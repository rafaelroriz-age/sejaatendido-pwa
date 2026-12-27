import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_WINDOW_MS,
  installChunkReload,
  isChunkLoadError,
  reloadOnceForChunkError,
} from './chunkReload';

const originalLocation = window.location;
const reload = vi.fn();

beforeEach(() => {
  reload.mockReset();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, reload } });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/Chat-abc.js',
    'error loading dynamically imported module: https://x/assets/Chat-abc.js',
    'Importing a module script failed.',
    "'text/html' is not a valid JavaScript MIME type.",
    'Unable to preload CSS for /assets/Chat-abc.css',
  ])('reconhece "%s"', (mensagem) => {
    expect(isChunkLoadError(new TypeError(mensagem))).toBe(true);
  });

  it('ignora erros comuns e valores que não são Error', () => {
    expect(isChunkLoadError(new TypeError('x is undefined'))).toBe(false);
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
  });
});

describe('reloadOnceForChunkError', () => {
  it('recarrega uma única vez dentro da janela', () => {
    expect(reloadOnceForChunkError()).toBe(true);
    expect(reloadOnceForChunkError()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('volta a recarregar depois da janela (deploy seguinte)', () => {
    vi.useFakeTimers();
    reloadOnceForChunkError();
    vi.advanceTimersByTime(CHUNK_RELOAD_WINDOW_MS);
    expect(reloadOnceForChunkError()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('não recarrega se o sessionStorage falhar', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(reloadOnceForChunkError()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('installChunkReload', () => {
  it('recarrega uma vez no vite:preloadError sem cancelar o erro', () => {
    const cleanup = installChunkReload();
    const primeiro = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(primeiro);
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    cleanup();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(primeiro.defaultPrevented).toBe(false);
  });
});
