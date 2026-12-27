import { describe, expect, it } from 'vitest';
import { validateAgencia, validateConta } from './bankValidation';

describe('validateAgencia', () => {
  it('aceita 3 a 5 dígitos, com ou sem DV após hífen', () => {
    expect(validateAgencia('123')).toBeNull();
    expect(validateAgencia('1234')).toBeNull();
    expect(validateAgencia('12345')).toBeNull();
    expect(validateAgencia('1234-5')).toBeNull();
    expect(validateAgencia('1234-X')).toBeNull();
    expect(validateAgencia(' 0001 ')).toBeNull();
  });

  it('exige preenchimento', () => {
    expect(validateAgencia('')).toBe('Informe a agência.');
    expect(validateAgencia('   ')).toBe('Informe a agência.');
  });

  it('rejeita tamanhos fora de 3–5 dígitos', () => {
    expect(validateAgencia('12')).toMatch(/de 3 a 5 dígitos/);
    expect(validateAgencia('123456')).toMatch(/de 3 a 5 dígitos/);
    expect(validateAgencia('12-3')).toMatch(/de 3 a 5 dígitos/);
  });

  it('rejeita letras, pontos e DV malformado', () => {
    for (const v of ['12a4', '12.34', '1234-', '1234-56', '-1234', '1234 5', '1234-Y']) {
      expect(validateAgencia(v)).toMatch(/apenas números/);
    }
  });
});

describe('validateConta', () => {
  it('aceita 4 a 12 dígitos, com ou sem DV', () => {
    expect(validateConta('1234')).toBeNull();
    expect(validateConta('12345-6')).toBeNull();
    expect(validateConta('123456789012')).toBeNull();
    expect(validateConta('123456789012-x')).toBeNull();
  });

  it('exige preenchimento', () => {
    expect(validateConta('')).toBe('Informe o número da conta.');
  });

  it('rejeita tamanhos fora de 4–12 dígitos', () => {
    expect(validateConta('123')).toMatch(/de 4 a 12 dígitos/);
    expect(validateConta('123-4')).toMatch(/de 4 a 12 dígitos/);
    expect(validateConta('1234567890123')).toMatch(/de 4 a 12 dígitos/);
  });

  it('rejeita caracteres fora do formato', () => {
    expect(validateConta('abcd-1')).toMatch(/^Conta deve conter apenas números/);
    expect(validateConta('12.345-6')).toMatch(/apenas números/);
  });
});
