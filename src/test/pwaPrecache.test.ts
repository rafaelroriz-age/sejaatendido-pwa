// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getManifest } from 'workbox-build';

// Lê globPatterns/globIgnores do workbox em vite.config.ts e aplica no public/,
// do mesmo jeito que o vite-plugin-pwa faz no dist/ durante o build.
const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

function readArray(key: string): string[] {
  const match = config.match(new RegExp(`${key}:\\s*\\[([^\\]]*)\\]`));
  if (!match) throw new Error(`${key} não encontrado em vite.config.ts`);
  return Array.from(match[1].matchAll(/'([^']+)'/g), ([, value]) => value);
}

describe('precache do service worker (vite.config.ts)', () => {
  const globPatterns = readArray('globPatterns');
  const globIgnores = readArray('globIgnores');

  it('mantém o padrão do workbox-build e exclui o worker do MSW', () => {
    expect(globIgnores).toContain('**/node_modules/**/*');
    expect(globIgnores).toContain('**/mockServiceWorker.js');
  });

  it('mockServiceWorker.js fica fora do manifesto; os ícones continuam', async () => {
    const { manifestEntries } = await getManifest({
      globDirectory: join(process.cwd(), 'public'),
      globPatterns,
      globIgnores,
    });
    const urls = (manifestEntries ?? []).map((entry) => entry.url);
    expect(urls).not.toContain('mockServiceWorker.js');
    expect(urls).toEqual(expect.arrayContaining(['logo192.png', 'logo512.png', 'favicon.svg']));
  });
});
