import { afterEach, describe, expect, it, vi } from 'vitest';
import { isFeatureEnabled } from './featureFlags';

describe('featureFlags: conexaoConsultaEfetiva (VITE_FF_CONEXAO)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('ausente → ligada', () => {
    vi.stubEnv('VITE_FF_CONEXAO', undefined as unknown as string);
    expect(isFeatureEnabled('conexaoConsultaEfetiva')).toBe(true);
  });
  it("'false' e '0' desligam", () => {
    vi.stubEnv('VITE_FF_CONEXAO', 'false');
    expect(isFeatureEnabled('conexaoConsultaEfetiva')).toBe(false);
    vi.stubEnv('VITE_FF_CONEXAO', '0');
    expect(isFeatureEnabled('conexaoConsultaEfetiva')).toBe(false);
  });
  it("'true', '1' e vazio mantêm ligada", () => {
    for (const v of ['true', '1', '']) {
      vi.stubEnv('VITE_FF_CONEXAO', v);
      expect(isFeatureEnabled('conexaoConsultaEfetiva')).toBe(true);
    }
  });
});

describe('featureFlags: pagamentoCartao (VITE_FF_CARTAO, opt-in)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('ausente, vazio, false ou 0 → desligada', () => {
    vi.stubEnv('VITE_FF_CARTAO', undefined as unknown as string);
    expect(isFeatureEnabled('pagamentoCartao')).toBe(false);
    for (const v of ['', 'false', '0']) {
      vi.stubEnv('VITE_FF_CARTAO', v);
      expect(isFeatureEnabled('pagamentoCartao')).toBe(false);
    }
  });
  it("'true' e '1' ligam", () => {
    for (const v of ['true', '1', ' TRUE ']) {
      vi.stubEnv('VITE_FF_CARTAO', v);
      expect(isFeatureEnabled('pagamentoCartao')).toBe(true);
    }
  });
});
