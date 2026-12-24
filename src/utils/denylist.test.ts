import { describe, expect, it } from 'vitest';
import {
  applyCpfMask,
  isValidCpf,
  maskDenylistValor,
  validateDenylistValor,
} from './denylist';

describe('applyCpfMask', () => {
  it('aplica 000.000.000-00 progressivamente', () => {
    expect(applyCpfMask('1')).toBe('1');
    expect(applyCpfMask('1234')).toBe('123.4');
    expect(applyCpfMask('123456')).toBe('123.456');
    expect(applyCpfMask('1234567')).toBe('123.456.7');
    expect(applyCpfMask('12345678909')).toBe('123.456.789-09');
  });

  it('remove não dígitos e limita a 11 dígitos', () => {
    expect(applyCpfMask('123.456.789-09 extra 99')).toBe('123.456.789-09');
    expect(applyCpfMask('abc')).toBe('');
  });
});

describe('isValidCpf', () => {
  it('aceita CPFs com dígitos verificadores corretos, com ou sem máscara', () => {
    expect(isValidCpf('11144477735')).toBe(true);
    expect(isValidCpf('111.444.777-35')).toBe(true);
  });

  it('rejeita tamanho errado, sequências repetidas e dígitos verificadores errados', () => {
    expect(isValidCpf('1114447773')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('12345678900')).toBe(false);
    expect(isValidCpf('11144477736')).toBe(false);
  });
});

describe('validateDenylistValor', () => {
  it('exige valor não vazio para todos os tipos', () => {
    expect(validateDenylistValor('CPF', '   ')).toBe('Informe o valor a bloquear.');
    expect(validateDenylistValor('EMAIL', '')).toBe('Informe o valor a bloquear.');
    expect(validateDenylistValor('CARTAO_HASH', '  ')).toBe('Informe o valor a bloquear.');
    expect(validateDenylistValor('DEVICE_ID', '')).toBe('Informe o valor a bloquear.');
  });

  it('CPF: exige 11 dígitos e dígitos verificadores válidos', () => {
    expect(validateDenylistValor('CPF', '123')).toBe('CPF deve ter 11 dígitos.');
    expect(validateDenylistValor('CPF', '123.456.789-00')).toBe('CPF inválido. Verifique os dígitos informados.');
    expect(validateDenylistValor('CPF', '111.444.777-35')).toBeNull();
  });

  it('E-mail: exige formato básico', () => {
    expect(validateDenylistValor('EMAIL', 'sem-arroba')).toBe('E-mail inválido.');
    expect(validateDenylistValor('EMAIL', 'a@b.com')).toBeNull();
  });

  it('CARTAO_HASH e DEVICE_ID: sem espaços internos e no mínimo 8 caracteres', () => {
    expect(validateDenylistValor('CARTAO_HASH', 'abc def ghi')).toBe('O identificador não pode conter espaços.');
    expect(validateDenylistValor('DEVICE_ID', 'abc1234')).toBe('Informe um identificador válido (mínimo de 8 caracteres).');
    expect(validateDenylistValor('CARTAO_HASH', 'abcd1234')).toBeNull();
    expect(validateDenylistValor('DEVICE_ID', '  dev_1234567890  ')).toBeNull();
  });
});

describe('maskDenylistValor', () => {
  it('oculta os 3 primeiros dígitos do CPF', () => {
    expect(maskDenylistValor('CPF', '11144477735')).toBe('***.444.777-35');
    expect(maskDenylistValor('CPF', '111.444.777-35')).toBe('***.444.777-35');
  });

  it('mantém CPF incompleto como veio', () => {
    expect(maskDenylistValor('CPF', '123')).toBe('123');
  });

  it('reduz identificadores longos de cartão/dispositivo a início e fim', () => {
    expect(maskDenylistValor('CARTAO_HASH', 'abcdef1234567890xyz')).toBe('abcd…0xyz');
    expect(maskDenylistValor('DEVICE_ID', 'dev_1234')).toBe('dev_1234');
  });

  it('mantém e-mail e demais valores', () => {
    expect(maskDenylistValor('EMAIL', 'fraude@teste.com')).toBe('fraude@teste.com');
  });
});
