import { describe, expect, it } from 'vitest';
import {
  addDaysYmd,
  startOfWeekSaoPaulo,
  toSaoPauloYmd,
  weekDaysSaoPaulo,
  weekdayIndexOfIsoSaoPaulo,
  weekdayIndexOfYmd,
  weekdayIndexSaoPaulo,
} from './datetime';

// Semana de 2026-06-08 (segunda) a 2026-06-14 (domingo), em São Paulo.
const WEEK = [
  '2026-06-08',
  '2026-06-09',
  '2026-06-10',
  '2026-06-11',
  '2026-06-12',
  '2026-06-13',
  '2026-06-14',
];

const ZONES = ['UTC', 'Pacific/Pago_Pago', 'Pacific/Kiritimati'];
const originalTz = process.env.TZ;

function forEachZone(fn: () => void) {
  try {
    for (const tz of ZONES) {
      process.env.TZ = tz;
      fn();
    }
  } finally {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  }
}

describe('helpers de semana (America/Sao_Paulo)', () => {
  it('addDaysYmd atravessa meses e anos sem depender de fuso', () => {
    expect(addDaysYmd('2026-06-30', 1)).toBe('2026-07-01');
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysYmd('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysYmd('2026-06-08', 0)).toBe('2026-06-08');
  });

  it('weekdayIndexOfYmd: segunda = 0, domingo = 6, entrada inválida = -1', () => {
    expect(weekdayIndexOfYmd('2026-06-08')).toBe(0);
    expect(weekdayIndexOfYmd('2026-06-14')).toBe(6);
    expect(weekdayIndexOfYmd('nope')).toBe(-1);
  });

  it('weekDaysSaoPaulo devolve segunda a domingo da semana que contém a data', () => {
    // 2026-06-10T15:00Z = quarta 10/06 12:00 em SP.
    expect(weekDaysSaoPaulo(new Date('2026-06-10T15:00:00.000Z'))).toEqual(WEEK);
  });

  it('startOfWeekSaoPaulo é a segunda-feira mesmo quando o domingo começa cedo em UTC', () => {
    // 2026-06-15T02:30Z = domingo 14/06 23:30 em SP: ainda é a semana de 08/06.
    expect(startOfWeekSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe('2026-06-08');
  });

  it('weekdayIndexSaoPaulo usa o dia de SP, não o de UTC', () => {
    // 02:30Z do dia 15 ainda é domingo 14 em SP → índice 6 (Dom), não 0 (Seg).
    expect(weekdayIndexSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe(6);
    // 03:30Z do dia 15 já é segunda 15 em SP (00:30) → índice 0.
    expect(weekdayIndexSaoPaulo(new Date('2026-06-15T03:30:00.000Z'))).toBe(0);
  });

  it('weekdayIndexOfIsoSaoPaulo atribui cada instante ao dia civil de SP', () => {
    expect(weekdayIndexOfIsoSaoPaulo('2026-06-15T02:59:00.000Z')).toBe(6);
    expect(weekdayIndexOfIsoSaoPaulo('2026-06-15T03:00:00.000Z')).toBe(0);
    expect(weekdayIndexOfIsoSaoPaulo(null)).toBe(-1);
    expect(weekdayIndexOfIsoSaoPaulo('lixo')).toBe(-1);
  });

  it('o resultado não depende do fuso do dispositivo (TZ)', () => {
    forEachZone(() => {
      expect(weekDaysSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toEqual(WEEK);
      expect(startOfWeekSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe('2026-06-08');
      expect(weekdayIndexSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe(6);
      expect(toSaoPauloYmd('2026-06-15T02:30:00.000Z')).toBe('2026-06-14');
      expect(weekdayIndexOfIsoSaoPaulo('2026-06-08T02:30:00.000Z')).toBe(6);
    });
  });
});
