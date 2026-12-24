// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Lê as diretivas da CSP de vite.config.ts como texto (sem build, sem rede). Item D2 da revisão pré-lançamento.
const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');
const block = config.slice(config.indexOf('const policy = ['), config.indexOf("].join('; ')"));
const csp = new Map<string, string[]>(
  Array.from(block.matchAll(/["`]([a-z-]+)((?:\s[^"`]*)?)["`](?:\.trim\(\))?,/g), ([, name, rest]) => [
    name,
    rest.trim().split(/\s+/).filter(Boolean),
  ]),
);

describe('CSP: img-src e frame-src restritos às origens usadas (D2)', () => {
  it('img-src libera só self e data: (logo local e QR PIX em base64)', () => {
    expect(csp.get('img-src')).toEqual(["'self'", 'data:']);
  });

  it('frame-src libera só self (o app não usa iframe)', () => {
    expect(csp.get('frame-src')).toEqual(["'self'"]);
  });

  it('img-src e frame-src não têm https: nem curinga', () => {
    for (const name of ['img-src', 'frame-src']) {
      const sources = csp.get(name) ?? [];
      expect(sources).not.toContain('https:');
      expect(sources).not.toContain('*');
    }
  });

  it('script-src não ganhou unsafe-inline nem unsafe-eval', () => {
    const sources = csp.get('script-src') ?? [];
    expect(sources[0]).toBe("'self'");
    expect(sources).not.toContain("'unsafe-inline'");
    expect(sources).not.toContain("'unsafe-eval'");
  });

  it('connect-src e demais diretivas seguem como estavam', () => {
    expect(csp.get('connect-src')).toEqual(["'self'", '${apiOrigin}', 'https://api.asaas.com', 'https://api-sandbox.asaas.com']);
    expect(csp.get('form-action')).toEqual(["'self'", 'https:']);
    expect(csp.get('object-src')).toEqual(["'none'"]);
  });
});
