import { describe, expect, it } from 'vitest';
import { calcularRepasseImediato, reaisParaCentavos } from './repasse';

describe('reaisParaCentavos', () => {
  it('converte sem erro de ponto flutuante', () => {
    expect(reaisParaCentavos(0.1 + 0.2)).toBe(30);
    expect(reaisParaCentavos(100)).toBe(10000);
    expect(reaisParaCentavos(NaN)).toBe(0);
  });
});

describe('calcularRepasseImediato', () => {
  it('calcula em centavos inteiros', () => {
    expect(calcularRepasseImediato(10000, 5)).toEqual({ taxaCentavos: 500, liquidoCentavos: 9500 });
  });

  it('arredonda a taxa ao centavo mais próximo (metade para cima) e taxa + líquido = saldo', () => {
    // 1001 * 5% = 50,05 -> 50 ; 1010 * 5% = 50,5 -> 51
    expect(calcularRepasseImediato(1001, 5)).toEqual({ taxaCentavos: 50, liquidoCentavos: 951 });
    expect(calcularRepasseImediato(1010, 5)).toEqual({ taxaCentavos: 51, liquidoCentavos: 959 });
  });

  it('aceita taxa 0', () => {
    expect(calcularRepasseImediato(12345, 0)).toEqual({ taxaCentavos: 0, liquidoCentavos: 12345 });
  });

  it('aceita taxa fracionária', () => {
    expect(calcularRepasseImediato(10000, 2.5)).toEqual({ taxaCentavos: 250, liquidoCentavos: 9750 });
    // 3333 * 3,75% = 124,9875 -> 125
    expect(calcularRepasseImediato(3333, 3.75)).toEqual({ taxaCentavos: 125, liquidoCentavos: 3208 });
  });

  it('saldo 0 resulta em zeros', () => {
    expect(calcularRepasseImediato(0, 5)).toEqual({ taxaCentavos: 0, liquidoCentavos: 0 });
  });

  it('retorna null quando a taxa é desconhecida ou inválida', () => {
    expect(calcularRepasseImediato(10000, null)).toBeNull();
    expect(calcularRepasseImediato(10000, undefined)).toBeNull();
    expect(calcularRepasseImediato(10000, NaN)).toBeNull();
    expect(calcularRepasseImediato(10000, -1)).toBeNull();
    expect(calcularRepasseImediato(10000, 101)).toBeNull();
  });
});
