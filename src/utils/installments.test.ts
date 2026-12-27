import { describe, expect, it } from 'vitest';
import { formatPixValidade, installmentLabel, splitInstallments } from './installments';

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

describe('splitInstallments', () => {
  it('1x devolve o total', () => expect(splitInstallments(15000, 1)).toEqual([15000]));
  it('divisão exata', () => expect(splitInstallments(15000, 3)).toEqual([5000, 5000, 5000]));
  it('com resto: diferença na primeira parcela, soma exata', () => {
    const r = splitInstallments(10000, 3);
    expect(r).toEqual([3334, 3333, 3333]);
    expect(sum(r)).toBe(10000);
    const r2 = splitInstallments(10001, 12);
    expect(sum(r2)).toBe(10001);
    expect(r2[0]).toBeGreaterThanOrEqual(r2[1]);
  });
  it('total 0', () => expect(splitInstallments(0, 3)).toEqual([0, 0, 0]));
  it('n inválido devolve []', () => {
    expect(splitInstallments(1000, 0)).toEqual([]);
    expect(splitInstallments(1000, -1)).toEqual([]);
    expect(splitInstallments(1000, 1.5)).toEqual([]);
    expect(splitInstallments(1000, NaN)).toEqual([]);
  });
  it('total inválido devolve []', () => {
    expect(splitInstallments(-1, 2)).toEqual([]);
    expect(splitInstallments(NaN, 2)).toEqual([]);
  });
});

describe('installmentLabel', () => {
  it('formata parcelas exatas', () => expect(installmentLabel(15000, 3)).toBe('3x de R$ 50,00'));
  it('à vista', () => expect(installmentLabel(15000, 1)).toBe('À vista — R$ 150,00'));
  it('com resto mostra a 1ª parcela', () =>
    expect(installmentLabel(10000, 3)).toBe('3x de R$ 33,33 (1ª de R$ 33,34)'));
});

describe('formatPixValidade', () => {
  it('converte UTC para São Paulo', () => {
    expect(formatPixValidade('2026-06-14T18:00:00.000Z')).toContain('15:00');
  });
  it('inválido ou ausente vira —', () => {
    expect(formatPixValidade('xx')).toBe('—');
    expect(formatPixValidade(undefined)).toBe('—');
  });
});
