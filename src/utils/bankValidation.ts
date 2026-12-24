/**
 * Validação de agência e conta bancária (sejaatendido-pwa, item 3 Paciente/SA30).
 *
 * Funções puras: recebem o texto digitado e devolvem `null` quando válido ou uma
 * mensagem pt-BR. Formato aceito: só dígitos, com dígito verificador opcional
 * depois de hífen (`1234-5`; `X` também é aceito como DV, usado por alguns bancos).
 * Tamanhos plausíveis contam só os dígitos antes do hífen:
 * agência 3–5, conta 4–12. Nenhuma normalização é aplicada ao valor enviado à API.
 */

export const AGENCIA_MIN_DIGITOS = 3;
export const AGENCIA_MAX_DIGITOS = 5;
export const CONTA_MIN_DIGITOS = 4;
export const CONTA_MAX_DIGITOS = 12;

const FORMATO = /^(\d+)(?:-([\dXx]))?$/;

function validateNumeroBancario(
  value: string,
  campo: 'Agência' | 'Conta',
  min: number,
  max: number,
  exemplo: string,
): string | null {
  const v = value.trim();
  if (!v) return campo === 'Agência' ? 'Informe a agência.' : 'Informe o número da conta.';
  const match = FORMATO.exec(v);
  if (!match) {
    return `${campo} deve conter apenas números, com dígito verificador opcional após o hífen (ex.: ${exemplo}).`;
  }
  const digitos = match[1].length;
  if (digitos < min || digitos > max) {
    return `${campo} deve ter de ${min} a ${max} dígitos (sem contar o dígito verificador).`;
  }
  return null;
}

export function validateAgencia(value: string): string | null {
  return validateNumeroBancario(value, 'Agência', AGENCIA_MIN_DIGITOS, AGENCIA_MAX_DIGITOS, '1234-5');
}

/**
 * Filtra a digitação do campo Agência enquanto o usuário digita: mantém só os
 * dígitos antes do hífen (até 6, para deixar a validação acusar excesso) e, se
 * houver hífen, um único caractere de DV (dígito ou `X`), na mesma regra de
 * `validateAgencia`. Não valida: só impede caracteres que a regra não aceita.
 */
export function filtrarAgenciaInput(text: string): string {
  const hifen = text.indexOf('-');
  const base = (hifen === -1 ? text : text.slice(0, hifen)).replace(/\D/g, '').slice(0, 6);
  if (hifen === -1) return base;
  const dv = text.slice(hifen + 1).replace(/[^\dXx]/g, '').slice(0, 1).toUpperCase();
  return `${base}-${dv}`;
}

export function validateConta(value: string): string | null {
  return validateNumeroBancario(value, 'Conta', CONTA_MIN_DIGITOS, CONTA_MAX_DIGITOS, '12345-6');
}
