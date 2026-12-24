import { describe, expect, it } from 'vitest';
import { validatePassword } from './password';

describe('validatePassword (política do cliente, sejaatendido-pwa)', () => {
  it('aceita senha que cumpre todas as regras', () => {
    expect(validatePassword('Abcdef1!')).toBeNull();
  });

  it('rejeita senha com menos de 8 caracteres', () => {
    expect(validatePassword('Abc1!xy')).toBe('A senha deve ter pelo menos 8 caracteres');
  });

  it('aceita exatamente 8 caracteres', () => {
    expect(validatePassword('Abcde1!x')).toBeNull();
  });

  it('aceita 72 caracteres e rejeita 73 (teto do backend)', () => {
    const base = 'Abcde1!x';
    expect(validatePassword(base + 'a'.repeat(64))).toBeNull();
    expect(validatePassword(base + 'a'.repeat(65))).toBe('A senha deve ter no máximo 72 caracteres');
  });

  it('rejeita falta de letra maiúscula', () => {
    expect(validatePassword('abcdef1!')).toBe('A senha deve conter pelo menos uma letra maiúscula');
  });

  it('rejeita falta de letra minúscula', () => {
    expect(validatePassword('ABCDEF1!')).toBe('A senha deve conter pelo menos uma letra minúscula');
  });

  it('rejeita falta de número', () => {
    expect(validatePassword('Abcdefg!')).toBe('A senha deve conter pelo menos um número');
  });

  it('rejeita falta de caractere especial', () => {
    expect(validatePassword('Abcdefg1')).toBe('A senha deve conter pelo menos um caractere especial');
  });

  it('reporta a primeira regra violada (tamanho antes das demais)', () => {
    expect(validatePassword('')).toBe('A senha deve ter pelo menos 8 caracteres');
  });
});
