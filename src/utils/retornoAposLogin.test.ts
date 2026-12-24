import { beforeEach, describe, expect, it } from 'vitest';
import { consumirRetornoAposLogin, guardarRetornoAposLogin } from './retornoAposLogin';

describe('retornoAposLogin', () => {
  beforeEach(() => sessionStorage.clear());

  it('guarda e devolve uma vez o link de entrada na consulta', () => {
    guardarRetornoAposLogin('/consulta/abc-123/entrar');
    expect(consumirRetornoAposLogin()).toBe('/consulta/abc-123/entrar');
    expect(consumirRetornoAposLogin()).toBeNull();
  });

  it('ignora outros caminhos (sem redirecionamento aberto)', () => {
    guardarRetornoAposLogin('/payment');
    guardarRetornoAposLogin('//evil.com/consulta/x/entrar');
    guardarRetornoAposLogin('https://evil.com');
    expect(consumirRetornoAposLogin()).toBeNull();
  });
});
