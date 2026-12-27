/**
 * Formatação de valores monetários centralizada.
 * Todos os valores monetários do app devem ser exibidos através deste helper
 * para garantir separador de milhar, vírgula decimal e prefixo "R$" consistentes.
 */
const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(value: number): string {
  return brlFormatter.format(Number.isFinite(value) ? value : 0).replace(/\u00A0/g, ' ');
}
