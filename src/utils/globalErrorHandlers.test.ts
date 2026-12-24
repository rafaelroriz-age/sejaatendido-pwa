import { afterEach, describe, expect, it } from 'vitest';
import { installGlobalErrorHandlers } from './globalErrorHandlers';
import { TELEMETRY_EVENT_TYPE, type TelemetryDetail } from './telemetry';

const recebidos: TelemetryDetail[] = [];
const ouvinte = (e: Event) => recebidos.push((e as CustomEvent<TelemetryDetail>).detail);

function disparaRejection(reason: unknown) {
  const ev = new Event('unhandledrejection') as Event & { reason: unknown };
  ev.reason = reason;
  window.dispatchEvent(ev);
}

const suprime = (e: Event) => e.preventDefault();

function setup() {
  window.addEventListener('error', suprime);
  window.addEventListener(TELEMETRY_EVENT_TYPE, ouvinte);
  return installGlobalErrorHandlers();
}

describe('installGlobalErrorHandlers', () => {
  afterEach(() => {
    window.removeEventListener(TELEMETRY_EVENT_TYPE, ouvinte);
    window.removeEventListener('error', suprime);
    recebidos.length = 0;
  });

  it('é idempotente: segunda chamada não duplica eventos', () => {
    const a = setup();
    const b = installGlobalErrorHandlers();
    expect(b).toBe(a);
    window.dispatchEvent(new ErrorEvent('error', { cancelable: true, error: new TypeError('x') }));
    expect(recebidos).toHaveLength(1);
    a();
  });

  it('emite erro_global para error e unhandledrejection só com o tipo', () => {
    const stop = setup();
    window.dispatchEvent(
      new ErrorEvent('error', { cancelable: true, error: new TypeError('segredo token=abc'), message: 'segredo', filename: 'http://x/?t=1' }),
    );
    disparaRejection(new RangeError('outro segredo'));
    expect(recebidos).toEqual([
      { nome: 'erro_global', dados: { tipoErro: 'TypeError', origem: 'error' } },
      { nome: 'erro_global', dados: { tipoErro: 'RangeError', origem: 'unhandledrejection' } },
    ]);
    expect(JSON.stringify(recebidos)).not.toMatch(/segredo|token|http|stack/);
    stop();
  });

  it('valor não-Error vira "Error"', () => {
    const stop = setup();
    disparaRejection('texto com dados do usuário');
    expect(recebidos[0].dados).toEqual({ tipoErro: 'Error', origem: 'unhandledrejection' });
    stop();
  });

  it('função de limpeza remove os listeners e permite reinstalar', () => {
    const stop = setup();
    stop();
    window.dispatchEvent(new ErrorEvent('error', { cancelable: true, error: new Error('x') }));
    disparaRejection(new Error('y'));
    expect(recebidos).toHaveLength(0);
    const again = installGlobalErrorHandlers();
    window.dispatchEvent(new ErrorEvent('error', { cancelable: true, error: new Error('x') }));
    expect(recebidos).toHaveLength(1);
    again();
  });
});
