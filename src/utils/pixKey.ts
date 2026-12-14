/**
 * Máscara de chave Pix para exibição. Função pura.
 *
 * Mantém o comportamento original de RepasseDetail: chaves com até 6 caracteres
 * são exibidas inteiras; as demais mostram os 3 primeiros e os 3 últimos
 * caracteres com `***` no meio (ex.: CPF `12345678901` → `123***901`).
 * Valor ausente ou vazio vira `---`.
 */
export function maskPixKey(key?: string | null): string {
  if (!key) return '---';
  if (key.length <= 6) return key;
  return key.slice(0, 3) + '***' + key.slice(-3);
}
