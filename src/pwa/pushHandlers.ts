/**
 * Lógica pura do service worker de push (testável fora do SW).
 *
 * O contrato do payload ainda não está fechado com o backend; por isso a
 * normalização é tolerante: JSON `{title, body, url, tag}`, variações comuns
 * (`message`, `text`, `link`) e texto puro. A URL é sempre restrita à origem do
 * app para impedir que um payload abra um destino externo.
 */

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export const DEFAULT_PUSH_TITLE = 'Seja Atendido';
export const DEFAULT_PUSH_BODY = 'Você tem uma nova notificação.';

const MAX_TITLE = 120;
const MAX_BODY = 500;
const MAX_TAG = 100;

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Só permite caminho relativo ou URL absoluta da mesma origem; o resto cai em '/'. */
export function resolveNotificationUrl(value: unknown, origin: string): string {
  const raw = asString(value);
  if (!raw) return '/';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return '/';
    return `${url.pathname}${url.search}${url.hash}` || '/';
  } catch {
    return '/';
  }
}

/** JSON objeto vira dados; JSON string vira corpo; texto inválido vira corpo. */
export function parsePushData(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'string') return { body: parsed };
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return { body: raw };
  }
}

export function normalizePushPayload(raw: string | null | undefined, origin: string): PushPayload {
  const data = parsePushData(raw);
  const title = (asString(data.title) ?? DEFAULT_PUSH_TITLE).slice(0, MAX_TITLE);
  const body = (
    asString(data.body) ??
    asString(data.message) ??
    asString(data.text) ??
    DEFAULT_PUSH_BODY
  ).slice(0, MAX_BODY);
  const url = resolveNotificationUrl(data.url ?? data.link, origin);
  const tag = asString(data.tag)?.slice(0, MAX_TAG);
  return { title, body, url, ...(tag ? { tag } : {}) };
}

/** Opções de `showNotification`; `baseUrl` é o BASE_URL do Vite (`/` ou `/sub/`). */
export function buildNotificationOptions(payload: PushPayload, baseUrl: string): NotificationOptions {
  const base = !baseUrl || baseUrl === '/' ? '/' : baseUrl.replace(/\/+$/, '') + '/';
  const icon = `${base}logo192.png`;
  return {
    body: payload.body,
    icon,
    badge: icon,
    lang: 'pt-BR',
    data: { url: payload.url },
    ...(payload.tag ? { tag: payload.tag } : {}),
  };
}
