import { describe, expect, it } from 'vitest';
import { formatBRL } from './format';

describe('formatBRL', () => {
  it('formata milhar com ponto e decimal com vírgula', () => {
    expect(formatBRL(1234.56)).toBe('R$ 1.234,56');
  });

  it('formata valor abaixo de mil sem separador de milhar', () => {
    expect(formatBRL(150)).toBe('R$ 150,00');
  });

  it('formata zero', () => {
    expect(formatBRL(0)).toBe('R$ 0,00');
  });

  it('formata negativo', () => {
    expect(formatBRL(-1234.5)).toBe('-R$ 1.234,50');
  });

  it('usa espaço comum (não NBSP) entre o símbolo e o valor', () => {
    expect(formatBRL(10)).not.toMatch(/ /);
  });

  it('trata NaN e Infinity como zero', () => {
    expect(formatBRL(Number.NaN)).toBe('R$ 0,00');
    expect(formatBRL(Number.POSITIVE_INFINITY)).toBe('R$ 0,00');
  });
});
