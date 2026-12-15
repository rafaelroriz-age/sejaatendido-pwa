import { describe, expect, it } from 'vitest';
import {
  DIA_SEMANA_API_CURTO,
  DIA_SEMANA_API_LONGO,
  SEMANA_SEG_DOM_CURTO,
  SEMANA_SEG_DOM_LONGO,
  diaSemanaApiToUiIndex,
  labelDiaSemanaApiCurto,
  labelDiaSemanaApiLongo,
  labelSemanaUiCurto,
  labelSemanaUiLongo,
  uiIndexToDiaSemanaApi,
} from './weekdays';

describe('convenção de dias da semana', () => {
  // UI seg–dom (0 = Seg … 6 = Dom) → API (0 = Dom … 6 = Sáb)
  const esperado: Array<[number, number, string]> = [
    [0, 1, 'Seg'],
    [1, 2, 'Ter'],
    [2, 3, 'Qua'],
    [3, 4, 'Qui'],
    [4, 5, 'Sex'],
    [5, 6, 'Sáb'],
    [6, 0, 'Dom'],
  ];

  it.each(esperado)('UI %i (%s) → API %i', (ui, api) => {
    expect(uiIndexToDiaSemanaApi(ui)).toBe(api);
    expect(diaSemanaApiToUiIndex(api)).toBe(ui);
  });

  it('converte todos os valores 0..6 nos dois sentidos sem perda (ida e volta)', () => {
    for (let i = 0; i <= 6; i++) {
      const api = uiIndexToDiaSemanaApi(i);
      expect(api).not.toBeNull();
      expect(diaSemanaApiToUiIndex(api as number)).toBe(i);
    }
    for (let d = 0; d <= 6; d++) {
      const ui = diaSemanaApiToUiIndex(d);
      expect(ui).not.toBeNull();
      expect(uiIndexToDiaSemanaApi(ui as number)).toBe(d);
    }
  });

  it('valores inválidos devolvem null nas conversões', () => {
    for (const v of [-1, 7, 8, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(uiIndexToDiaSemanaApi(v)).toBeNull();
      expect(diaSemanaApiToUiIndex(v)).toBeNull();
    }
  });

  it('rótulos de índice inválido são string vazia', () => {
    for (const v of [-1, 7, 2.5, Number.NaN]) {
      expect(labelDiaSemanaApiCurto(v)).toBe('');
      expect(labelDiaSemanaApiLongo(v)).toBe('');
      expect(labelSemanaUiCurto(v)).toBe('');
      expect(labelSemanaUiLongo(v)).toBe('');
    }
  });

  it('rótulos da API seguem domingo=0 (contrato de diaSemana)', () => {
    expect(DIA_SEMANA_API_CURTO).toEqual(['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']);
    expect(labelDiaSemanaApiCurto(0)).toBe('Dom');
    expect(labelDiaSemanaApiCurto(1)).toBe('Seg');
    expect(labelDiaSemanaApiCurto(6)).toBe('Sáb');
    expect(labelDiaSemanaApiLongo(0)).toBe('Domingo');
    expect(labelDiaSemanaApiLongo(1)).toBe('Segunda-feira');
    expect(DIA_SEMANA_API_LONGO).toHaveLength(7);
  });

  it('rótulos seg–dom da UI começam em segunda=0', () => {
    expect(SEMANA_SEG_DOM_CURTO).toEqual(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
    expect(labelSemanaUiCurto(0)).toBe('Seg');
    expect(labelSemanaUiCurto(6)).toBe('Dom');
    expect(labelSemanaUiLongo(0)).toBe('Segunda-feira');
    expect(labelSemanaUiLongo(6)).toBe('Domingo');
    expect(SEMANA_SEG_DOM_LONGO).toHaveLength(7);
  });

  it('o mesmo dia tem rótulo igual nas duas convenções', () => {
    for (let ui = 0; ui <= 6; ui++) {
      const api = uiIndexToDiaSemanaApi(ui) as number;
      expect(labelDiaSemanaApiCurto(api)).toBe(labelSemanaUiCurto(ui));
      expect(labelDiaSemanaApiLongo(api)).toBe(labelSemanaUiLongo(ui));
    }
  });
});
