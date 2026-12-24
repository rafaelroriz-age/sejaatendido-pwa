import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TELEMETRY_EVENT_TYPE,
  sanitizeTelemetryData,
  setTelemetrySink,
  trackEvent,
  type TelemetryDetail,
} from './telemetry';

// FE-05 (sejaatendido-pwa, SA64): telemetria local, sem rede e sem PII.

const MEET = 'https://meet.google.com/SejaAtendido-abc123';

function capturar() {
  const eventos: TelemetryDetail[] = [];
  const listener = (e: Event) => eventos.push((e as CustomEvent<TelemetryDetail>).detail);
  window.addEventListener(TELEMETRY_EVENT_TYPE, listener);
  return { eventos, parar: () => window.removeEventListener(TELEMETRY_EVENT_TYPE, listener) };
}

describe('trackEvent', () => {
  let cap: ReturnType<typeof capturar>;
  beforeEach(() => {
    cap = capturar();
  });
  afterEach(() => {
    cap.parar();
    setTelemetrySink(null);
    vi.restoreAllMocks();
  });

  it('consulta_cta_visualizado: despacha CustomEvent app:telemetry com consultaId e papel', () => {
    expect(trackEvent('consulta_cta_visualizado', { consultaId: 'c-1', papel: 'paciente' })).toBe(true);
    expect(cap.eventos).toEqual([{ nome: 'consulta_cta_visualizado', dados: { consultaId: 'c-1', papel: 'paciente' } }]);
  });

  it('consulta_cta_clicado: papel medico', () => {
    expect(trackEvent('consulta_cta_clicado', { consultaId: 'c-2', papel: 'medico' })).toBe(true);
    expect(cap.eventos).toEqual([{ nome: 'consulta_cta_clicado', dados: { consultaId: 'c-2', papel: 'medico' } }]);
  });

  it.each(['link_indisponivel', 'link_invalido'] as const)('consulta_entrada_falha com motivo %s', (motivo) => {
    expect(trackEvent('consulta_entrada_falha', { consultaId: 'c-3', papel: 'paciente', motivo })).toBe(true);
    expect(cap.eventos).toEqual([{ nome: 'consulta_entrada_falha', dados: { consultaId: 'c-3', papel: 'paciente', motivo } }]);
  });

  it('consulta_entrada_falha sem motivo ou com motivo fora da lista é ignorado', () => {
    expect(trackEvent('consulta_entrada_falha', { consultaId: 'c-3', papel: 'paciente' })).toBe(false);
    expect(trackEvent('consulta_entrada_falha', { consultaId: 'c-3', papel: 'paciente', motivo: 'timeout' as any })).toBe(false);
    expect(cap.eventos).toEqual([]);
  });

  it('motivo é descartado nos eventos que não são de falha', () => {
    trackEvent('consulta_cta_clicado', { consultaId: 'c-4', papel: 'paciente', motivo: 'link_invalido' });
    expect(cap.eventos[0].dados).toEqual({ consultaId: 'c-4', papel: 'paciente' });
  });

  it('whitelist: nome, e-mail, telefone e link do Meet nunca chegam ao detail', () => {
    const dadosComPii = {
      consultaId: 'c-5',
      papel: 'paciente',
      nome: 'Maria da Silva',
      email: 'maria@example.com',
      telefone: '+55 11 99999-0000',
      meetLink: MEET,
      link: MEET,
    } as any;
    trackEvent('consulta_cta_clicado', dadosComPii);
    expect(cap.eventos).toHaveLength(1);
    expect(Object.keys(cap.eventos[0])).toEqual(['nome', 'dados']);
    expect(Object.keys(cap.eventos[0].dados).sort()).toEqual(['consultaId', 'papel']);
    const serializado = JSON.stringify(cap.eventos[0]);
    for (const pii of ['Maria', 'maria@example.com', '99999', 'meet.jit.si', 'https:']) {
      expect(serializado).not.toContain(pii);
    }
  });

  it('consultaId com cara de e-mail/URL/texto livre é rejeitado (não vira canal de PII)', () => {
    for (const consultaId of ['maria@example.com', MEET, 'Maria da Silva', '', '   ', 'x'.repeat(65)]) {
      expect(trackEvent('consulta_cta_visualizado', { consultaId, papel: 'paciente' })).toBe(false);
    }
    expect(cap.eventos).toEqual([]);
  });

  it('evento ou papel fora da lista é ignorado; dados nulos não lançam', () => {
    expect(trackEvent('qualquer' as any, { consultaId: 'c-6', papel: 'paciente' })).toBe(false);
    expect(trackEvent('consulta_cta_clicado', { consultaId: 'c-6', papel: 'admin' as any })).toBe(false);
    expect(trackEvent('consulta_cta_clicado', null as any)).toBe(false);
    expect(trackEvent('consulta_cta_clicado', undefined as any)).toBe(false);
    expect(cap.eventos).toEqual([]);
  });

  it('não chama rede (fetch, XHR nem sendBeacon)', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const xhrOpen = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const beacon = vi.fn();
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    try {
      trackEvent('consulta_cta_visualizado', { consultaId: 'c-7', papel: 'medico' });
      trackEvent('consulta_cta_clicado', { consultaId: 'c-7', papel: 'medico' });
      trackEvent('consulta_entrada_falha', { consultaId: 'c-7', papel: 'medico', motivo: 'link_indisponivel' });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(xhrOpen).not.toHaveBeenCalled();
      expect(beacon).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      delete (navigator as any).sendBeacon;
    }
  });

  it('listener que lança não quebra trackEvent nem os demais listeners', () => {
    const quebrado = () => {
      throw new Error('listener quebrado');
    };
    // jsdom reporta exceção de listener como evento "error" no window; evita ruído no teste.
    const onError = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener('error', onError);
    window.addEventListener(TELEMETRY_EVENT_TYPE, quebrado);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => trackEvent('consulta_cta_clicado', { consultaId: 'c-8', papel: 'paciente' })).not.toThrow();
      expect(cap.eventos).toHaveLength(1);
    } finally {
      window.removeEventListener(TELEMETRY_EVENT_TYPE, quebrado);
      window.removeEventListener('error', onError);
      consoleSpy.mockRestore();
    }
  });

  it('destino (sink) que lança é contido e devolve false', () => {
    setTelemetrySink(() => {
      throw new Error('sink quebrado');
    });
    expect(() => trackEvent('consulta_cta_clicado', { consultaId: 'c-9', papel: 'paciente' })).not.toThrow();
    expect(trackEvent('consulta_cta_clicado', { consultaId: 'c-9', papel: 'paciente' })).toBe(false);
  });

  it('setTelemetrySink(null) restaura o CustomEvent no window', () => {
    const sink = vi.fn();
    setTelemetrySink(sink);
    trackEvent('consulta_cta_clicado', { consultaId: 'c-10', papel: 'paciente' });
    expect(sink).toHaveBeenCalledWith({ nome: 'consulta_cta_clicado', dados: { consultaId: 'c-10', papel: 'paciente' } });
    expect(cap.eventos).toEqual([]);
    setTelemetrySink(null);
    trackEvent('consulta_cta_clicado', { consultaId: 'c-10', papel: 'paciente' });
    expect(cap.eventos).toHaveLength(1);
  });
});

describe('sanitizeTelemetryData', () => {
  it('apara espaços do consultaId e monta objeto novo (não reaproveita a referência de entrada)', () => {
    const entrada = { consultaId: '  abc-123  ', papel: 'medico' };
    const out = sanitizeTelemetryData('consulta_cta_visualizado', entrada);
    expect(out).toEqual({ nome: 'consulta_cta_visualizado', dados: { consultaId: 'abc-123', papel: 'medico' } });
    expect(out?.dados).not.toBe(entrada);
  });
});
