import { describe, expect, it } from 'vitest';
import {
  buildSaoPauloIso,
  formatConsultaDate,
  formatConsultaDateTime,
  formatConsultaTime,
  todayIsoInSaoPaulo,
} from './datetime';

describe('datetime helpers (America/Sao_Paulo)', () => {
  // O backend sempre retorna UTC (ISO com "Z"). São Paulo é UTC-3 (sem horário de
  // verão atualmente), então 18:00 UTC deve ser exibido como 15:00 para o usuário,
  // independentemente do fuso horário configurado no dispositivo/navegador.
  const utcIso = '2026-06-14T18:00:00.000Z';

  it('formatConsultaTime converte UTC para o horário de São Paulo (-03:00)', () => {
    expect(formatConsultaTime(utcIso)).toBe('15:00');
  });

  it('formatConsultaDate mantém o dia correto em São Paulo', () => {
    expect(formatConsultaDate(utcIso)).toBe('14/06/2026');
  });

  it('formatConsultaDateTime combina data e hora já convertidas', () => {
    expect(formatConsultaDateTime(utcIso)).toContain('15:00');
    expect(formatConsultaDateTime(utcIso)).toContain('14/06/2026');
  });

  it('um horário perto da virada do dia em UTC pode cair no dia anterior em São Paulo', () => {
    // 02:00 UTC de um dia = 23:00 do dia anterior em São Paulo (UTC-3).
    expect(formatConsultaTime('2026-06-15T02:00:00.000Z')).toBe('23:00');
    expect(formatConsultaDate('2026-06-15T02:00:00.000Z')).toBe('14/06/2026');
  });

  it('retorna string vazia para valores ausentes ou inválidos', () => {
    expect(formatConsultaTime(undefined)).toBe('');
    expect(formatConsultaTime(null)).toBe('');
    expect(formatConsultaTime('data-invalida')).toBe('');
    expect(formatConsultaDate(undefined)).toBe('');
    expect(formatConsultaDateTime(undefined)).toBe('');
  });
});

describe('buildSaoPauloIso (bloqueio de horário, horário de São Paulo UTC-3)', () => {
  it('meia-noite em São Paulo vira 03:00Z do mesmo dia', () => {
    expect(buildSaoPauloIso('2026-06-14', '00:00')).toBe('2026-06-14T03:00:00.000Z');
  });

  it('23:59 em São Paulo ainda cai no mesmo dia em UTC (02:59Z do dia seguinte)', () => {
    expect(buildSaoPauloIso('2026-06-14', '23:59')).toBe('2026-06-15T02:59:00.000Z');
  });

  it('21:00 em São Paulo é exatamente meia-noite UTC do dia seguinte', () => {
    expect(buildSaoPauloIso('2026-06-14', '21:00')).toBe('2026-06-15T00:00:00.000Z');
  });

  it('20:59 em São Paulo ainda é 23:59Z do mesmo dia', () => {
    expect(buildSaoPauloIso('2026-06-14', '20:59')).toBe('2026-06-14T23:59:00.000Z');
  });

  it('aceita HH:mm:ss', () => {
    expect(buildSaoPauloIso('2026-06-14', '10:30:15')).toBe('2026-06-14T13:30:15.000Z');
  });

  it('o resultado não depende do fuso do dispositivo (TZ)', () => {
    const original = process.env.TZ;
    const expected = '2026-06-15T00:00:00.000Z';
    try {
      for (const tz of ['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Pago_Pago']) {
        process.env.TZ = tz;
        expect(buildSaoPauloIso('2026-06-14', '21:00')).toBe(expected);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it('retorna null para data ou hora inválidas', () => {
    expect(buildSaoPauloIso('', '08:00')).toBeNull();
    expect(buildSaoPauloIso('2026-06-14', '')).toBeNull();
    expect(buildSaoPauloIso('14/06/2026', '08:00')).toBeNull();
    expect(buildSaoPauloIso('2026-06-14', '25:00')).toBeNull();
    expect(buildSaoPauloIso('2026-06-14', '08:70')).toBeNull();
    expect(buildSaoPauloIso('2026-02-30', '08:00')).toBeNull();
  });
});

describe('todayIsoInSaoPaulo', () => {
  it('usa o dia de São Paulo, não o UTC: 02:30Z ainda é o dia anterior', () => {
    expect(todayIsoInSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe('2026-06-14');
  });

  it('a partir de 03:00Z já é o novo dia em São Paulo', () => {
    expect(todayIsoInSaoPaulo(new Date('2026-06-15T03:00:00.000Z'))).toBe('2026-06-15');
  });

  it('não depende do fuso do dispositivo (TZ)', () => {
    const original = process.env.TZ;
    try {
      for (const tz of ['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles']) {
        process.env.TZ = tz;
        expect(todayIsoInSaoPaulo(new Date('2026-06-15T02:30:00.000Z'))).toBe('2026-06-14');
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
