/**
 * Cálculo de exibição do repasse imediato (antecipação mediante taxa).
 *
 * Tudo em centavos inteiros, para evitar divergência de ponto flutuante entre o
 * valor exibido e o cobrado pelo backend. A taxa só é calculada quando o backend
 * informa o percentual: o app NÃO assume percentual padrão (ver docs/plans/sugestoes-interface-ui.md, 2.3).
 */

export interface RepasseImediatoEstimativa {
  taxaCentavos: number;
  liquidoCentavos: number;
}

/**
 * Converte reais em centavos inteiros (arredondamento half-up via Math.round).
 */
export function reaisParaCentavos(reais: number): number {
  return Number.isFinite(reais) ? Math.round(reais * 100) : 0;
}

/**
 * Calcula taxa e líquido em centavos.
 *
 * Arredondamento: a taxa é `saldoCentavos * percentual / 100` arredondada ao
 * centavo mais próximo (metade para cima, `Math.round`), igual ao mock do backend
 * (`Math.round(valor * pct / 100)`). O líquido é `saldo - taxa`, logo
 * taxa + líquido == saldo sempre.
 *
 * Retorna `null` se a taxa for desconhecida (null/undefined/NaN/negativa/>100).
 */
export function calcularRepasseImediato(
  saldoCentavos: number,
  taxaPercentual: number | null | undefined,
): RepasseImediatoEstimativa | null {
  if (typeof taxaPercentual !== 'number' || !Number.isFinite(taxaPercentual)) return null;
  if (taxaPercentual < 0 || taxaPercentual > 100) return null;
  const saldo = Number.isFinite(saldoCentavos) ? Math.max(0, Math.round(saldoCentavos)) : 0;
  const taxaCentavos = Math.round((saldo * taxaPercentual) / 100);
  return { taxaCentavos, liquidoCentavos: saldo - taxaCentavos };
}
