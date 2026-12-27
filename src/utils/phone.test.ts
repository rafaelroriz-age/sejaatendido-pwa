import { describe, expect, it } from 'vitest';
import { maskPhone } from './phone';

describe('maskPhone', () => {
  it('retorna vazio para entrada vazia', () => {
    expect(maskPhone('')).toBe('');
  });

  it('abre o parêntese já com 1 e 2 dígitos', () => {
    expect(maskPhone('1')).toBe('(1');
    expect(maskPhone('11')).toBe('(11');
  });

  it('separa DDD com parênteses e espaço a partir de 3 dígitos', () => {
    expect(maskPhone('119')).toBe('(11) 9');
    expect(maskPhone('119999')).toBe('(11) 9999');
    expect(maskPhone('1199999')).toBe('(11) 9999-9'); // 7 dígitos: hífen já entra
  });

  it('usa hífen após o 5º dígito do número (celular completo)', () => {
    expect(maskPhone('11999998888')).toBe('(11) 99999-8888');
  });

  it('remove caracteres não numéricos antes de mascarar (colagem com máscara)', () => {
    expect(maskPhone('(11) 99999-8888')).toBe('(11) 99999-8888');
  });

  it('limita a 11 dígitos', () => {
    expect(maskPhone('119999988889999')).toBe('(11) 99999-8888');
  });

  it('fixo de 10 dígitos formata como (DD) XXXX-XXXX', () => {
    expect(maskPhone('1133334444')).toBe('(11) 3333-4444');
    expect(maskPhone('2140001234')).toBe('(21) 4000-1234');
  });

  it('celular de 11 dígitos formata como (DD) XXXXX-XXXX', () => {
    expect(maskPhone('11999998888')).toBe('(11) 99999-8888');
    expect(maskPhone('21987654321')).toBe('(21) 98765-4321');
  });

  it('digitação progressiva de 1 a 11 dígitos (tabela completa)', () => {
    const esperado: Array<[string, string]> = [
      ['1', '(1'],
      ['11', '(11'],
      ['119', '(11) 9'],
      ['1199', '(11) 99'],
      ['11999', '(11) 999'],
      ['119999', '(11) 9999'],
      ['1199999', '(11) 9999-9'],
      ['11999998', '(11) 9999-98'],
      ['119999988', '(11) 9999-988'],
      ['1199999888', '(11) 9999-9888'], // 10 dígitos: fixo
      ['11999998888', '(11) 99999-8888'], // 11 dígitos: celular, hífen migra
    ];
    for (const [entrada, saida] of esperado) {
      expect(maskPhone(entrada), `entrada ${entrada}`).toBe(saida);
    }
  });

  it('o hífen migra de posição ao digitar o 11º dígito', () => {
    expect(maskPhone('1133334444')).toBe('(11) 3333-4444');
    expect(maskPhone('11333344445')).toBe('(11) 33334-4445');
  });

  // Casos por tela (Signup, Profile, BankDetails, NotificationPreferences: vazio → "")
  it('vazio, parcial, 10 e 11 dígitos (telas Signup/Profile/BankDetails/Notificações)', () => {
    expect(maskPhone('')).toBe('');
    expect(maskPhone('11')).toBe('(11');
    expect(maskPhone('11999')).toBe('(11) 999');
    expect(maskPhone('1133334444')).toBe('(11) 3333-4444'); // 10 dígitos (fixo)
    expect(maskPhone('11999998888')).toBe('(11) 99999-8888'); // 11 dígitos (celular)
  });

  it('excesso de dígitos é cortado em 11 (telas com colagem)', () => {
    expect(maskPhone('11999998888123')).toBe('(11) 99999-8888');
  });

  it('letras e símbolos são descartados (telas com colagem)', () => {
    expect(maskPhone('abc')).toBe('');
    expect(maskPhone('(11)a 9-9999b8888')).toBe('(11) 99999-8888');
  });

  // Campo de telefone do cartão (CreditCardForm): vazio mostra "(" (comportamento preservado)
  describe('opção abreParentesePeloVazio (CreditCardForm)', () => {
    const opts = { abreParentesePeloVazio: true };

    it('entrada vazia retorna "("', () => {
      expect(maskPhone('', opts)).toBe('(');
    });

    it('letras sem dígitos também retornam "("', () => {
      expect(maskPhone('abc', opts)).toBe('(');
    });

    it('demais casos são idênticos ao padrão', () => {
      expect(maskPhone('1', opts)).toBe('(1');
      expect(maskPhone('119', opts)).toBe('(11) 9');
      expect(maskPhone('11999998888', opts)).toBe('(11) 99999-8888');
      expect(maskPhone('119999988889999', opts)).toBe('(11) 99999-8888');
    });
  });
});
