/**
 * Links externos (sala da consulta, comprovante, boleto/PIX) vêm do backend ou de
 * campos digitados por usuários. Só http(s) é aceito, para impedir `javascript:` ou
 * `data:` em window.open / href (XSS).
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Abre um link externo em nova aba sem dar acesso ao window.opener. Retorna false se o link for inválido. */
export function openExternal(raw: unknown): boolean {
  const url = safeExternalUrl(raw);
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
