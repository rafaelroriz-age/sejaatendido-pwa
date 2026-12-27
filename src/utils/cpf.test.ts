import { describe, expect, it } from 'vitest';
import { maskCpfPartial } from './cpf';

describe('maskCpfPartial', () => {
  it('mascara CPF válido (com ou sem pontuação)', () => {
    expect(maskCpfPartial('12345678901')).toBe('***.456.789-**');
    expect(maskCpfPartial('123.456.789-01')).toBe('***.456.789-**');
  });
  it('CPF curto não revela dígitos', () => {
    expect(maskCpfPartial('1234')).toBe('***');
  });
  it('vazio/undefined/null/sem dígitos', () => {
    expect(maskCpfPartial('')).toBe('—');
    expect(maskCpfPartial(undefined)).toBe('—');
    expect(maskCpfPartial(null)).toBe('—');
    expect(maskCpfPartial('abc')).toBe('—');
  });
});
