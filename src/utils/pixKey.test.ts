import { describe, expect, it } from 'vitest';
import { maskPixKey } from './pixKey';

describe('maskPixKey', () => {
  it('mascara CPF mantendo 3 primeiros e 3 últimos dígitos', () => {
    expect(maskPixKey('12345678901')).toBe('123***901');
  });

  it('mascara CPF formatado com pontuação pelo mesmo critério', () => {
    expect(maskPixKey('123.456.789-01')).toBe('123***-01');
  });

  it('mascara e-mail (3 primeiros + *** + 3 últimos caracteres)', () => {
    expect(maskPixKey('rafael@exemplo.com.br')).toBe('raf***.br');
  });

  it('mascara telefone com DDI', () => {
    expect(maskPixKey('+5511999998888')).toBe('+55***888');
  });

  it('mascara chave aleatória (UUID)', () => {
    expect(maskPixKey('123e4567-e89b-12d3-a456-426614174000')).toBe('123***000');
  });

  it('exibe chaves com até 6 caracteres inteiras (comportamento preservado)', () => {
    expect(maskPixKey('abc123')).toBe('abc123');
    expect(maskPixKey('abc')).toBe('abc');
  });

  it('retorna "---" para valor ausente, nulo ou vazio', () => {
    expect(maskPixKey(undefined)).toBe('---');
    expect(maskPixKey(null)).toBe('---');
    expect(maskPixKey('')).toBe('---');
  });
});
