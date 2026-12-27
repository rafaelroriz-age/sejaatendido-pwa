import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PUSH_BODY,
  DEFAULT_PUSH_TITLE,
  buildNotificationOptions,
  normalizePushPayload,
  parsePushData,
  resolveNotificationUrl,
} from './pushHandlers';

const ORIGIN = 'https://sejaatendido.com.br';

describe('resolveNotificationUrl', () => {
  it.each(['/', '/dashboard', '/payment?consultaId=abc#topo'])('mantém caminho relativo %s', (path) => {
    expect(resolveNotificationUrl(path, ORIGIN)).toBe(path);
  });

  it('aceita URL absoluta da mesma origem e devolve só caminho', () => {
    expect(resolveNotificationUrl(`${ORIGIN}/chat?consultaId=1`, ORIGIN)).toBe('/chat?consultaId=1');
  });

  it.each([
    'https://evil.example/pix',
    '//evil.example/pix',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '',
    null,
    undefined,
    42,
  ])('rejeita %s e cai em /', (value) => {
    expect(resolveNotificationUrl(value, ORIGIN)).toBe('/');
  });
});

describe('parsePushData', () => {
  it('lê objeto JSON', () => {
    expect(parsePushData('{"title":"Oi","body":"Corpo"}')).toEqual({ title: 'Oi', body: 'Corpo' });
  });

  it('JSON string vira corpo', () => {
    expect(parsePushData('"Mensagem"')).toEqual({ body: 'Mensagem' });
  });

  it('texto puro vira corpo', () => {
    expect(parsePushData('Mensagem direta')).toEqual({ body: 'Mensagem direta' });
  });

  it('vazio vira objeto vazio', () => {
    expect(parsePushData(null)).toEqual({});
    expect(parsePushData('')).toEqual({});
  });
});

describe('normalizePushPayload', () => {
  it('usa o payload completo quando válido', () => {
    expect(normalizePushPayload('{"title":"Consulta","body":"Sua consulta começou","url":"/chat/1","tag":"consulta-1"}', ORIGIN)).toEqual({
      title: 'Consulta',
      body: 'Sua consulta começou',
      url: '/chat/1',
      tag: 'consulta-1',
    });
  });

  it('aceita variações message/text/link', () => {
    expect(normalizePushPayload('{"message":"Lembrete","link":"/dashboard"}', ORIGIN)).toEqual({
      title: DEFAULT_PUSH_TITLE,
      body: 'Lembrete',
      url: '/dashboard',
    });
  });

  it('sem dados usa padrões e raiz', () => {
    expect(normalizePushPayload(null, ORIGIN)).toEqual({
      title: DEFAULT_PUSH_TITLE,
      body: DEFAULT_PUSH_BODY,
      url: '/',
    });
  });

  it('limita tamanho de título e corpo', () => {
    const payload = normalizePushPayload(JSON.stringify({ title: 'a'.repeat(500), body: 'b'.repeat(2000) }), ORIGIN);
    expect(payload.title).toHaveLength(120);
    expect(payload.body).toHaveLength(500);
  });

  it('não permite URL externa no payload', () => {
    expect(normalizePushPayload('{"url":"https://evil.example/"}', ORIGIN).url).toBe('/');
  });
});

describe('buildNotificationOptions', () => {
  const payload = { title: 'T', body: 'Corpo', url: '/dashboard' };

  it('usa os ícones do app na raiz', () => {
    const options = buildNotificationOptions(payload, '/');
    expect(options.icon).toBe('/logo192.png');
    expect(options.badge).toBe('/logo192.png');
    expect(options.data).toEqual({ url: '/dashboard' });
    expect(options.lang).toBe('pt-BR');
    expect(options.tag).toBeUndefined();
  });

  it('respeita BASE_URL com subpasta e inclui tag quando houver', () => {
    const options = buildNotificationOptions({ ...payload, tag: 'consulta-1' }, '/app/');
    expect(options.icon).toBe('/app/logo192.png');
    expect(options.tag).toBe('consulta-1');
  });
});
