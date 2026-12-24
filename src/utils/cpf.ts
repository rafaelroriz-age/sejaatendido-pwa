/**
 * Máscara parcial de CPF para exibição (privacidade): oculta os 3 primeiros
 * e os 2 últimos dígitos. `12345678901` -> `***.456.789-**`.
 * - vazio/undefined/sem dígitos -> `—`
 * - menos de 11 dígitos (CPF incompleto) -> `***` (nada é revelado)
 */
export function maskCpfPartial(cpf?: string | null): string {
  if (!cpf) return '—';
  const d = cpf.replace(/\D/g, '');
  if (d.length === 0) return '—';
  if (d.length < 11) return '***';
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}
