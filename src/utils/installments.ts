import { formatBRL } from './format';

/** Fuso de exibição do app (sem depender do fuso do dispositivo). */
const validadeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Validade do PIX em horário de São Paulo; '—' se ausente ou inválida. */
export function formatPixValidade(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return validadeFormatter.format(date);
}

/**
 * Divide o total (centavos inteiros) em n parcelas. A diferença de arredondamento
 * fica na primeira parcela; a soma é sempre exatamente o total.
 * Entrada inválida (n não inteiro < 1, total negativo/não finito) devolve [].
 */
export function splitInstallments(totalCentavos: number, n: number): number[] {
  if (!Number.isInteger(n) || n < 1) return [];
  if (!Number.isFinite(totalCentavos) || totalCentavos < 0) return [];
  const total = Math.round(totalCentavos);
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + resto : base));
}

/** Rótulo da opção de parcelas, p.ex. '3x de R$ 50,00'. */
export function installmentLabel(totalCentavos: number, n: number): string {
  const parts = splitInstallments(totalCentavos, n);
  if (parts.length === 0) return `${n}x`;
  if (n === 1) return `À vista — ${formatBRL(totalCentavos / 100)}`;
  const base = parts[1];
  if (parts[0] === base) return `${n}x de ${formatBRL(base / 100)}`;
  return `${n}x de ${formatBRL(base / 100)} (1ª de ${formatBRL(parts[0] / 100)})`;
}
