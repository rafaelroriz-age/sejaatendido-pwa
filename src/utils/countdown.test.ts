import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DURACAO_PADRAO_CONSULTA_MS,
  JANELA_INICIO_AGORA_MS,
  estadoContagem,
  formatCountdown,
  msAteConsulta,
  selecionarConsultaHoje,
} from './countdown';

// FE-04 (sejaatendido-pwa, SA46): contagem regressiva do card "Sua consulta hoje".

const MIN = 60 * 1000;
const H = 60 * MIN;
// 2026-11-18 14:30 em São Paulo (UTC-3) = 17:30Z.
const INICIO = '2026-11-18T17:30:00.000Z';
const INICIO_MS = Date.parse(INICIO);

afterEach(() => {
  vi.useRealTimers();
});

describe('msAteConsulta', () => {
  it('diferença em ms até o início; negativa depois dele', () => {
    expect(msAteConsulta(INICIO, INICIO_MS - 2 * H)).toBe(2 * H);
    expect(msAteConsulta(INICIO, INICIO_MS + 90_000)).toBe(-90_000);
  });

  it.each([undefined, null, '', '   ', 'amanhã', '2026-13-45T99:00:00Z'])('data inválida (%s) → null', v => {
    expect(msAteConsulta(v as string | null | undefined, INICIO_MS)).toBeNull();
  });

  it('agora não finito → null', () => {
    expect(msAteConsulta(INICIO, Number.NaN)).toBeNull();
  });

  it('com relógio falso, segue Date.now()', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(INICIO_MS - 10 * MIN));
    expect(msAteConsulta(INICIO, Date.now())).toBe(10 * MIN);
    vi.advanceTimersByTime(4 * MIN);
    expect(msAteConsulta(INICIO, Date.now())).toBe(6 * MIN);
  });
});

describe('estadoContagem: janelas explícitas', () => {
  it.each([
    [1, 'faltam'],
    [2 * H, 'faltam'],
    [0, 'agora'],
    [-(JANELA_INICIO_AGORA_MS - 1), 'agora'],
    [-JANELA_INICIO_AGORA_MS, 'em-andamento'],
    [-(DURACAO_PADRAO_CONSULTA_MS - 1), 'em-andamento'],
    [-DURACAO_PADRAO_CONSULTA_MS, 'encerrada'],
    [-5 * H, 'encerrada'],
  ])('%s ms → %s', (ms, esperado) => {
    expect(estadoContagem(ms)).toBe(esperado);
  });

  it('null/NaN → null', () => {
    expect(estadoContagem(null)).toBeNull();
    expect(estadoContagem(Number.NaN)).toBeNull();
  });

  it('constantes documentadas: 5 min e 60 min', () => {
    expect(JANELA_INICIO_AGORA_MS).toBe(5 * MIN);
    expect(DURACAO_PADRAO_CONSULTA_MS).toBe(H);
  });
});

describe('formatCountdown', () => {
  it.each([
    [2 * H, '02:00:00'],
    [H, '01:00:00'],
    [H - 1000, '59:59'],
    [5 * MIN + 7000, '05:07'],
    [999, '00:01'],
    [1, '00:01'],
    [0, '00:00'],
    [-5000, '00:00'],
    [Number.NaN, '00:00'],
    [10 * H + 3 * MIN + 4000, '10:03:04'],
  ])('%s ms → %s', (ms, esperado) => {
    expect(formatCountdown(ms)).toBe(esperado);
  });
});

describe('selecionarConsultaHoje', () => {
  const base = { status: 'ACEITA' } as const;

  it('sem consulta hoje → null', () => {
    expect(selecionarConsultaHoje([], INICIO_MS)).toBeNull();
    expect(selecionarConsultaHoje([{ ...base, dataHora: '2026-11-19T17:30:00.000Z' }], INICIO_MS)).toBeNull();
  });

  it('só ACEITA/EM_ANDAMENTO; PENDENTE, CONCLUIDA e CANCELADA ficam de fora', () => {
    const outros = ['PENDENTE', 'CONCLUIDA', 'CANCELADA', 'RECUSADA', ''].map(status => ({ status, dataHora: INICIO }));
    expect(selecionarConsultaHoje(outros, INICIO_MS - H)).toBeNull();
    expect(selecionarConsultaHoje([{ status: 'em andamento', dataHora: INICIO }], INICIO_MS - H)).not.toBeNull();
  });

  it('em andamento vem antes da próxima futura; entre futuras, a mais próxima', () => {
    const emCurso = { id: 'a', ...base, dataHora: '2026-11-18T17:00:00.000Z' };
    const proxima = { id: 'b', ...base, dataHora: '2026-11-18T19:00:00.000Z' };
    const depois = { id: 'c', ...base, dataHora: '2026-11-18T21:00:00.000Z' };
    expect(selecionarConsultaHoje([depois, proxima, emCurso], INICIO_MS)?.id).toBe('a');
    expect(selecionarConsultaHoje([depois, proxima], INICIO_MS)?.id).toBe('b');
  });

  it('ACEITA encerrada pela janela é descartada; EM_ANDAMENTO do backend não', () => {
    const agora = INICIO_MS + DURACAO_PADRAO_CONSULTA_MS;
    expect(selecionarConsultaHoje([{ ...base, dataHora: INICIO }], agora)).toBeNull();
    expect(selecionarConsultaHoje([{ status: 'EM_ANDAMENTO', dataHora: INICIO }], agora)).not.toBeNull();
  });

  it('usa `data` quando não há `dataHora`; data inválida é ignorada', () => {
    expect(selecionarConsultaHoje([{ ...base, data: INICIO }], INICIO_MS - H)).not.toBeNull();
    expect(selecionarConsultaHoje([{ ...base, dataHora: 'xx' }], INICIO_MS - H)).toBeNull();
  });

  it('virada de dia em SP: 23:30 de hoje aparece; 00:30 de amanhã (ainda "hoje" em UTC) não', () => {
    const agora = Date.parse('2026-11-18T22:00:00.000Z'); // 19:00 em SP
    const hoje2330 = { ...base, dataHora: '2026-11-19T02:30:00.000Z' }; // 18/11 23:30 SP, 19/11 em UTC
    const amanha0030 = { ...base, dataHora: '2026-11-19T03:30:00.000Z' }; // 19/11 00:30 SP
    expect(selecionarConsultaHoje([hoje2330], agora)).toBe(hoje2330);
    expect(selecionarConsultaHoje([amanha0030], agora)).toBeNull();
  });

  it('ontem em SP não aparece mesmo sendo "hoje" em UTC', () => {
    const agora = Date.parse('2026-11-19T00:30:00.000Z'); // 18/11 21:30 em SP
    const ontemSp = { status: 'EM_ANDAMENTO', dataHora: '2026-11-17T23:00:00.000Z' }; // 17/11 20:00 SP
    const hojeUtcOntemSp = { ...base, dataHora: '2026-11-19T02:00:00.000Z' }; // 18/11 23:00 SP
    expect(selecionarConsultaHoje([ontemSp], agora)).toBeNull();
    expect(selecionarConsultaHoje([hojeUtcOntemSp], agora)).toBe(hojeUtcOntemSp);
  });

  it('o resultado não depende do fuso do dispositivo (TZ)', () => {
    const original = process.env.TZ;
    try {
      const agora = Date.parse('2026-11-18T22:00:00.000Z');
      const lista = [
        { id: 'amanha', ...base, dataHora: '2026-11-19T03:30:00.000Z' },
        { id: 'hoje', ...base, dataHora: '2026-11-19T02:30:00.000Z' },
      ];
      for (const tz of ['UTC', 'Asia/Tokyo', 'Pacific/Kiritimati', 'America/Sao_Paulo']) {
        process.env.TZ = tz;
        expect(selecionarConsultaHoje(lista, agora)?.id).toBe('hoje');
        expect(msAteConsulta(lista[1].dataHora, agora)).toBe(4.5 * H);
        expect(formatCountdown(msAteConsulta(lista[1].dataHora, agora)!)).toBe('04:30:00');
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
