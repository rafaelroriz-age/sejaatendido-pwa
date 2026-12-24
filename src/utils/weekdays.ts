/**
 * Convenção canônica de dias da semana (sejaatendido-pwa).
 *
 * Há dois índices de dia da semana no app, e eles NÃO são iguais:
 *
 * 1. **Índice da API (`diaSemana`)** — 0 = Domingo … 6 = Sábado (mesma convenção de
 *    `Date.prototype.getDay()`). É o valor enviado em `PUT /medicos/me/disponibilidade`
 *    e recebido de volta (`DisponibilidadeItem.diaSemana`). Use `DIA_SEMANA_API_*`
 *    para rótulos desse índice.
 *
 * 2. **Índice da semana seg–dom da UI** — 0 = Segunda … 6 = Domingo. É o índice usado
 *    para posições em gráficos da semana (ex.: `saldo.ganhos_semana` em `Earnings`) e
 *    é o mesmo de `weekdayIndexOfYmd` em `src/utils/datetime.ts`. Use `SEMANA_SEG_DOM_*`.
 *
 * Nunca use um índice como se fosse o outro. A conversão entre os dois é feita só
 * pelas funções deste módulo (`uiIndexToDiaSemanaApi`, `diaSemanaApiToUiIndex`).
 *
 * Este módulo não faz chamadas de rede e não altera payloads: apenas converte índices
 * e rotula dias.
 */

/** Rótulos curtos pt-BR na ordem da API (0 = Dom … 6 = Sáb). */
export const DIA_SEMANA_API_CURTO: readonly string[] = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Rótulos longos pt-BR na ordem da API (0 = Domingo … 6 = Sábado). */
export const DIA_SEMANA_API_LONGO: readonly string[] = [
  'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado',
];

/** Rótulos curtos pt-BR na ordem seg–dom da UI (0 = Seg … 6 = Dom). */
export const SEMANA_SEG_DOM_CURTO: readonly string[] = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Rótulos longos pt-BR na ordem seg–dom da UI (0 = Segunda … 6 = Domingo). */
export const SEMANA_SEG_DOM_LONGO: readonly string[] = [
  'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo',
];

function isWeekdayIndex(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 6;
}

/**
 * Converte o índice seg–dom da UI (0 = Seg … 6 = Dom) para o `diaSemana` da API
 * (0 = Dom … 6 = Sáb). Ex.: 0 (Seg) → 1; 6 (Dom) → 0.
 * Retorna `null` para valores fora de 0..6 ou não inteiros.
 */
export function uiIndexToDiaSemanaApi(uiIndex: number): number | null {
  if (!isWeekdayIndex(uiIndex)) return null;
  return (uiIndex + 1) % 7;
}

/**
 * Converte o `diaSemana` da API (0 = Dom … 6 = Sáb) para o índice seg–dom da UI
 * (0 = Seg … 6 = Dom). Ex.: 0 (Dom) → 6; 1 (Seg) → 0.
 * Retorna `null` para valores fora de 0..6 ou não inteiros.
 */
export function diaSemanaApiToUiIndex(diaSemana: number): number | null {
  if (!isWeekdayIndex(diaSemana)) return null;
  return (diaSemana + 6) % 7;
}

/** Rótulo curto de um `diaSemana` da API. `''` se inválido. */
export function labelDiaSemanaApiCurto(diaSemana: number): string {
  return isWeekdayIndex(diaSemana) ? DIA_SEMANA_API_CURTO[diaSemana] : '';
}

/** Rótulo longo de um `diaSemana` da API. `''` se inválido. */
export function labelDiaSemanaApiLongo(diaSemana: number): string {
  return isWeekdayIndex(diaSemana) ? DIA_SEMANA_API_LONGO[diaSemana] : '';
}

/** Rótulo curto de um índice seg–dom da UI. `''` se inválido. */
export function labelSemanaUiCurto(uiIndex: number): string {
  return isWeekdayIndex(uiIndex) ? SEMANA_SEG_DOM_CURTO[uiIndex] : '';
}

/** Rótulo longo de um índice seg–dom da UI. `''` se inválido. */
export function labelSemanaUiLongo(uiIndex: number): string {
  return isWeekdayIndex(uiIndex) ? SEMANA_SEG_DOM_LONGO[uiIndex] : '';
}
