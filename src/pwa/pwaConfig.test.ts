// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Avalia a configuração do PWA e da CSP lendo vite.config.ts como texto (sem rodar o build,
// sem importar o plugin e sem rede). Mesmo método de src/test/pwaPrecache.test.ts.
const root = process.cwd();
const config = readFileSync(join(root, 'vite.config.ts'), 'utf8');

/** Valor de uma propriedade string simples: `key: 'valor'`. Por padrão, procura no texto inteiro. */
function readString(key: string, source: string = config): string {
  const match = source.match(new RegExp(`\\b${key}:\\s*'([^']*)'`));
  if (!match) throw new Error(`${key} não encontrado em vite.config.ts`);
  return match[1];
}

/** Lista de strings de um array: `key: ['a', 'b']`. */
function readArray(key: string): string[] {
  const match = config.match(new RegExp(`\\b${key}:\\s*\\[([^\\]]*)\\]`));
  if (!match) throw new Error(`${key} não encontrado em vite.config.ts`);
  return Array.from(match[1].matchAll(/'([^']+)'/g), ([, value]) => value);
}

/** Bloco do manifest: do `manifest: {` até o `injectManifest:` seguinte. */
const manifestBlock = config.slice(
  config.indexOf('manifest: {'),
  config.indexOf('injectManifest: {'),
);

/** Ícones declarados no manifest: `{ src: '...', sizes: '...', ... }`. */
const iconEntries = Array.from(
  manifestBlock.matchAll(/\{\s*src:\s*'([^']+)',\s*sizes:\s*'([^']+)'[^}]*\}/g),
  ([, src, sizes]) => ({ src, sizes }),
);

/** Largura e altura reais de um PNG, lidas do cabeçalho IHDR (bytes 16..23). */
function readPngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Diretivas da CSP gerada em contentSecurityPolicy(): cada string de `policy` entre aspas. */
function readCspDirectives(): Map<string, string[]> {
  const block = config.slice(config.indexOf('const policy = ['), config.indexOf("].join('; ')"));
  const directives = new Map<string, string[]>();
  for (const line of block.split('\n')) {
    const literal = line.match(/^\s*(["`])(.*)\1/);
    if (!literal) continue;
    // Os hashes de script inline são calculados em tempo de build; no teste viram só o placeholder removido.
    const text = literal[2].replace(/\$\{hashes[^}]*\}/g, '').trim();
    const [name, ...sources] = text.split(/\s+/);
    directives.set(name, sources);
  }
  return directives;
}

describe('manifest do PWA (vite.config.ts)', () => {
  it('nome, short_name, start_url, scope e display', () => {
    expect(readString('name', manifestBlock)).toBe('Seja Atendido');
    expect(readString('short_name', manifestBlock)).toBe('SejaAtendido');
    expect(readString('start_url', manifestBlock)).toBe('/');
    expect(readString('scope', manifestBlock)).toBe('/');
    expect(readString('display', manifestBlock)).toBe('standalone');
  });

  it('declara ícones 192x192 e 512x512 e cada arquivo existe em public/', () => {
    const sizes = iconEntries.map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');

    for (const { src } of iconEntries) {
      expect(existsSync(join(root, 'public', src)), `${src} ausente em public/`).toBe(true);
    }
  });

  // Divergência de SA65 (docs/plans/divergencias.md) resolvida: os PNGs eram 1080x1080 e foram
  // redimensionados para o tamanho declarado. Ver também src/pwaIcons.test.ts.
  it('o tamanho real dos PNGs de ícone bate com o declarado', () => {
    const real = Object.fromEntries(
      iconEntries.map(({ src }) => [src, readPngSize(join(root, 'public', src))]),
    );
    expect(real['logo192.png']).toEqual({ width: 192, height: 192 });
    expect(real['logo512.png']).toEqual({ width: 512, height: 512 });
  });
});

describe('service worker (vite.config.ts)', () => {
  it('registerType é autoUpdate', () => {
    expect(readString('registerType')).toBe('autoUpdate');
  });

  it('mockServiceWorker.js fica fora do precache e o arquivo existe em public/', () => {
    const globIgnores = readArray('globIgnores');
    expect(globIgnores).toContain('**/mockServiceWorker.js');
    expect(globIgnores).toContain('**/node_modules/**/*');
    expect(existsSync(join(root, 'public', 'mockServiceWorker.js'))).toBe(true);
  });

  it('usa injectManifest com o worker próprio (push/notificação)', () => {
    expect(readString('strategies')).toBe('injectManifest');
    expect(config).toMatch(/\bsrcDir:\s*'src'/);
    expect(readString('filename')).toBe('sw.ts');
    expect(existsSync(join(root, 'src', 'sw.ts'))).toBe(true);
  });

  it('o src/sw.ts faz o precache, o fallback de navegação e trata push/click', () => {
    const sw = readFileSync(join(root, 'src', 'sw.ts'), 'utf8');
    expect(sw).toContain('precacheAndRoute(self.__WB_MANIFEST)');
    expect(sw).toContain('cleanupOutdatedCaches()');
    expect(sw).toContain('NavigationRoute');
    expect(sw).toContain("addEventListener('push'");
    expect(sw).toContain("addEventListener('notificationclick'");
  });

  it('não registra runtimeCaching da API no config do PWA', () => {
    expect(config).not.toMatch(/runtimeCaching\s*:/);
  });
});

describe('CSP gerada no build (vite.config.ts)', () => {
  const csp = readCspDirectives();

  it('default-src e object-src restritos', () => {
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
  });

  it('script-src não libera origens externas nem esquemas amplos', () => {
    const sources = csp.get('script-src') ?? [];
    expect(sources[0]).toBe("'self'");
    expect(sources.some((s) => s.startsWith('http') || s === '*' || s === 'data:')).toBe(false);
  });

  it('connect-src lista só self, a API e o Asaas (produção e sandbox)', () => {
    expect(csp.get('connect-src')).toEqual([
      "'self'",
      '${apiOrigin}',
      'https://api.asaas.com',
      'https://api-sandbox.asaas.com',
    ]);
  });

  it('origens externas com esquema amplo ficam só nas diretivas já declaradas', () => {
    const wide = [...csp.entries()]
      .filter(([, sources]) => sources.includes('https:'))
      .map(([name]) => name)
      .sort();
    expect(wide).toEqual(['form-action']);
  });

  it('base-uri e worker-src restritos a self', () => {
    expect(csp.get('base-uri')).toEqual(["'self'"]);
    expect(csp.get('worker-src')).toEqual(["'self'"]);
  });
});
