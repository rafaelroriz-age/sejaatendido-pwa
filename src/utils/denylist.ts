import { DENYLIST_TIPO, DenylistTipo } from '../constants/riscoStatus';

/**
 * Helpers puros da tela de lista de bloqueio (AdminDenylist).
 *
 * Regras de validação antes do envio (ver docs/plans/sugestoes-interface-ui.md, seção 3):
 * - CPF: exatamente 11 dígitos, não todos iguais, com os dois dígitos verificadores válidos.
 * - E-mail: formato `algo@algo.algo` (sem espaços).
 * - CARTAO_HASH e DEVICE_ID: não vazio, sem espaços em branco internos e com no mínimo
 *   8 caracteres (`DENYLIST_IDENTIFICADOR_MIN_LENGTH`).
 *
 * O valor enviado à API não é alterado por estes helpers: a tela continua enviando
 * `valor.trim()`, exatamente como antes (para CPF, o valor mascarado).
 */

export const DENYLIST_IDENTIFICADOR_MIN_LENGTH = 8;

/** Máscara 000.000.000-00 aplicada enquanto o usuário digita (máximo de 11 dígitos). */
export function applyCpfMask(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Valida CPF pelos dígitos verificadores (aceita máscara ou só dígitos). */
export function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(digits[i], 10) * (10 - i);
  let rem = (sum * 10) % 11;
  if (rem === 10 || rem === 11) rem = 0;
  if (rem !== parseInt(digits[9], 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(digits[i], 10) * (11 - i);
  rem = (sum * 10) % 11;
  if (rem === 10 || rem === 11) rem = 0;
  return rem === parseInt(digits[10], 10);
}

/** Retorna a mensagem de erro para o par (tipo, valor), ou null quando válido. */
export function validateDenylistValor(tipo: DenylistTipo, valor: string): string | null {
  const trimmed = valor.trim();
  if (!trimmed) return 'Informe o valor a bloquear.';

  if (tipo === DENYLIST_TIPO.CPF) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length !== 11) return 'CPF deve ter 11 dígitos.';
    if (!isValidCpf(digits)) return 'CPF inválido. Verifique os dígitos informados.';
  }

  if (tipo === DENYLIST_TIPO.EMAIL) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'E-mail inválido.';
  }

  if (tipo === DENYLIST_TIPO.CARTAO_HASH || tipo === DENYLIST_TIPO.DEVICE_ID) {
    if (/\s/.test(trimmed)) return 'O identificador não pode conter espaços.';
    if (trimmed.length < DENYLIST_IDENTIFICADOR_MIN_LENGTH) {
      return `Informe um identificador válido (mínimo de ${DENYLIST_IDENTIFICADOR_MIN_LENGTH} caracteres).`;
    }
  }

  return null;
}

/**
 * Valor mascarado para uso em rótulos de acessibilidade (aria-label), sem expor o dado completo:
 * - CPF: `***.444.777-35` (oculta os 3 primeiros dígitos).
 * - CARTAO_HASH / DEVICE_ID longos: `abcd…wxyz` (4 primeiros e 4 últimos caracteres).
 * - E-mail e demais valores: mantidos, pois o administrador precisa reconhecer o item.
 */
export function maskDenylistValor(tipo: DenylistTipo, valor: string): string {
  if (tipo === DENYLIST_TIPO.CPF) {
    const d = valor.replace(/\D/g, '');
    if (d.length !== 11) return valor;
    return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  if (tipo === DENYLIST_TIPO.CARTAO_HASH || tipo === DENYLIST_TIPO.DEVICE_ID) {
    if (valor.length <= 12) return valor;
    return `${valor.slice(0, 4)}…${valor.slice(-4)}`;
  }
  return valor;
}
