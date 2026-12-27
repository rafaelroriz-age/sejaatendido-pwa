/**
 * Máscara de telefone brasileiro para exibição em inputs:
 * - fixo (10 dígitos): "(11) 3333-4444"
 * - celular (11 dígitos): "(11) 99999-8888"
 * Aceita qualquer entrada: remove não-dígitos e limita a 11 dígitos.
 *
 * Digitação progressiva (número de dígitos → saída):
 *   1-2  → "(1", "(11"
 *   3-6  → "(11) 9", "(11) 9999" (sem hífen ainda)
 *   7-10 → "(11) 9999-9" ... "(11) 3333-4444" (hífen após o 4º dígito do número)
 *   11   → "(11) 99999-8888" (hífen migra para após o 5º dígito)
 *
 * Opção `abreParentesePeloVazio` (padrão false): quando true, entrada sem dígitos
 * retorna "(" em vez de "". Existe só para preservar o comportamento visível do
 * campo de telefone do cartão (CreditCardForm), que sempre mostrou "(" ao esvaziar.
 *
 * Esta máscara é só de exibição: o payload enviado à API usa apenas dígitos
 * (onlyDigits / normalizePhone).
 */
export function maskPhone(
  value: string,
  opts: { abreParentesePeloVazio?: boolean } = {},
): string {
  // Colar ou autopreencher "+55 61 99999-9999" não pode virar DDD 55 com o número cortado.
  const d = value.replace(/^\s*\+55/, '').replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return opts.abreParentesePeloVazio ? '(' : '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  // 7 a 10 dígitos: fixo, hífen após o 4º dígito do número.
  // 11 dígitos: celular, hífen após o 5º dígito do número.
  const corte = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}-${d.slice(corte)}`;
}

/** Telefone vindo do servidor: dígitos sem o código do país (55), para exibir com `maskPhone`. */
export function telefoneLocal(value: string | null | undefined): string {
  const d = String(value ?? '').replace(/\D/g, '');
  return (d.length === 12 || d.length === 13) && d.startsWith('55') ? d.slice(2) : d;
}
