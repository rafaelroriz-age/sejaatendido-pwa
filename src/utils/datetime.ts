/**
 * Helpers de formatação de data/hora para exibição ao usuário.
 *
 * O backend sempre retorna datas em UTC (ISO com `Z`). O app deve converter
 * explicitamente para o horário de São Paulo antes de exibir — sem depender
 * do fuso horário do dispositivo do usuário, que pode não ser `America/Sao_Paulo`.
 */
export const APP_TIME_ZONE = 'America/Sao_Paulo';

export function formatConsultaDate(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { timeZone: APP_TIME_ZONE });
}

export function formatConsultaTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
}

export function formatConsultaDateTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Offset fixo de São Paulo (UTC-3). Não há horário de verão desde 2019, então
 * um offset fixo é exato e não depende do fuso do dispositivo.
 */
const SAO_PAULO_OFFSET = '-03:00';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Monta o instante de `dateStr` (YYYY-MM-DD) + `timeStr` (HH:mm ou HH:mm:ss)
 * no horário de São Paulo e devolve o ISO em UTC (`...Z`).
 * Retorna `null` se data ou hora forem inválidas.
 *
 * Ex.: buildSaoPauloIso('2026-06-14', '21:00') → '2026-06-15T00:00:00.000Z'
 */
export function buildSaoPauloIso(dateStr: string, timeStr: string): string | null {
  const d = DATE_RE.exec(dateStr);
  const t = TIME_RE.exec(timeStr);
  if (!d || !t) return null;
  const hh = Number(t[1]);
  const mm = Number(t[2]);
  const ss = t[3] === undefined ? 0 : Number(t[3]);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const ssStr = String(ss).padStart(2, '0');
  const instant = new Date(`${dateStr}T${t[1]}:${t[2]}:${ssStr}${SAO_PAULO_OFFSET}`);
  if (Number.isNaN(instant.getTime())) return null;
  // Rejeita datas inexistentes (ex.: 2026-02-30), que o Date normaliza silenciosamente.
  const local = new Date(instant.getTime() - 3 * 60 * 60 * 1000);
  if (
    local.getUTCFullYear() !== Number(d[1]) ||
    local.getUTCMonth() + 1 !== Number(d[2]) ||
    local.getUTCDate() !== Number(d[3])
  ) {
    return null;
  }
  return instant.toISOString();
}

/**
 * Data de hoje em São Paulo no formato YYYY-MM-DD (para o `min` de inputs de data).
 */
export function todayIsoInSaoPaulo(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Converte um instante ISO para a data civil (YYYY-MM-DD) em São Paulo.
 * Retorna null se o valor for ausente/inválido.
 */
export function toSaoPauloYmd(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return todayIsoInSaoPaulo(d);
}

/** Soma `days` dias a uma data civil YYYY-MM-DD (aritmética em UTC, sem fuso). */
export function addDaysYmd(ymd: string, days: number): string {
  const d = DATE_RE.exec(ymd);
  if (!d) throw new RangeError(`addDaysYmd: data inválida "${ymd}"`);
  const base = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]));
  const next = new Date(base + days * 24 * 60 * 60 * 1000);
  const yyyy = String(next.getUTCFullYear()).padStart(4, '0');
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Índice do dia da semana (0 = segunda … 6 = domingo) de uma data civil YYYY-MM-DD.
 * Retorna -1 se a string não for uma data válida.
 */
export function weekdayIndexOfYmd(ymd: string): number {
  const d = DATE_RE.exec(ymd);
  if (!d) return -1;
  const dow = new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]))).getUTCDay();
  return (dow + 6) % 7;
}

/**
 * Segunda-feira (YYYY-MM-DD, em São Paulo) da semana que contém `now`.
 */
export function startOfWeekSaoPaulo(now: Date = new Date()): string {
  const today = todayIsoInSaoPaulo(now);
  return addDaysYmd(today, -weekdayIndexOfYmd(today));
}

/**
 * Os 7 dias (YYYY-MM-DD, em São Paulo) da semana seg–dom que contém `now`.
 */
export function weekDaysSaoPaulo(now: Date = new Date()): string[] {
  const monday = startOfWeekSaoPaulo(now);
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, i));
}

/**
 * Índice (0 = seg … 6 = dom) do dia de `now` em São Paulo, para destacar "hoje"
 * em gráficos da semana.
 */
export function weekdayIndexSaoPaulo(now: Date = new Date()): number {
  return weekdayIndexOfYmd(todayIsoInSaoPaulo(now));
}

/**
 * Índice (0 = seg … 6 = dom) do dia em São Paulo em que cai o instante `iso`.
 * Retorna -1 se o valor for ausente ou inválido.
 */
export function weekdayIndexOfIsoSaoPaulo(iso?: string | null): number {
  const ymd = toSaoPauloYmd(iso);
  return ymd ? weekdayIndexOfYmd(ymd) : -1;
}
