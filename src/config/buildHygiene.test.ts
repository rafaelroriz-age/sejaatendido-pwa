import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const lines = (p: string) =>
  read(p)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

describe('higiene do contexto de build Docker (SA124)', () => {
  const ignore = lines('.dockerignore');

  it.each(['.env', '.env.*', '.claude', 'backlog-auto', '*.vsix'])('.dockerignore exclui %s', (entry) => {
    expect(ignore).toContain(entry);
  });

  it('não exclui o que o Dockerfile precisa copiar', () => {
    const needed = ['package.json', 'package-lock.json', 'src', 'public', 'index.html', 'nginx.conf', 'vite.config.ts'];
    for (const f of needed) expect(ignore).not.toContain(f);
  });

  it('.nvmrc tem a mesma versão de Node dos workflows e do Dockerfile', () => {
    const nvm = read('.nvmrc').trim();
    expect(nvm).toBe('20');
    for (const wf of ['.github/workflows/ci.yml', '.github/workflows/deploy.yml', '.github/workflows/deploy-homolog.yml']) {
      expect(read(wf)).toMatch(new RegExp(`node-version:\\s*${nvm}\\b`));
    }
    expect(read('Dockerfile')).toMatch(new RegExp(`FROM node:${nvm}-alpine`));
  });
});

describe('deploy: FRONTEND_URL chega ao bundle', () => {
  it('deploy.yml define VITE_FRONTEND_URL a partir do secret', () => {
    expect(read('.github/workflows/deploy.yml')).toMatch(
      /VITE_FRONTEND_URL:\s*\$\{\{\s*secrets\.NEXT_PUBLIC_FRONTEND_URL\s*\|\|\s*secrets\.VITE_FRONTEND_URL\s*\}\}/,
    );
  });

  it('deploy-homolog.yml define VITE_FRONTEND_URL com o domínio de homologação', () => {
    expect(read('.github/workflows/deploy-homolog.yml')).toMatch(
      /VITE_FRONTEND_URL:\s*['"]?https:\/\/homolog\.sejaatendido\.com\.br/,
    );
  });

  it('deploy-homolog.yml usa o backend de homologação, marca o ambiente e barra a API de produção', () => {
    const wf = read('.github/workflows/deploy-homolog.yml');
    expect(wf).toContain("|| 'https://sejaatendido-backend-staging.onrender.com'");
    expect(wf).toMatch(/VITE_AMBIENTE:\s*homologacao/);
    expect(wf).toContain('*sejaatendido-backend.onrender.com*');
    expect(wf).not.toContain('sejaatendido-staging-backend');
  });

  it('deploy.yml (produção) não liga a marca de homologação', () => {
    expect(read('.github/workflows/deploy.yml')).not.toContain('VITE_AMBIENTE');
  });

  it('src/config/api.ts lê VITE_FRONTEND_URL (única forma de o Vite expor ao bundle)', () => {
    expect(read('src/config/api.ts')).toContain('import.meta.env.VITE_FRONTEND_URL');
  });
});

describe('higiene do repositório (2026-12-08)', () => {
  it('nenhum .vsix versionado na raiz', () => {
    expect(readdirSync(root).filter((f) => f.endsWith('.vsix'))).toEqual([]);
  });

  it('public/404.html não existe: o deploy gera dist/404.html a partir do index', () => {
    expect(existsSync(resolve(root, 'public/404.html'))).toBe(false);
  });

  it('package.json declara engines de Node compatível com o .nvmrc', () => {
    const pkg = JSON.parse(read('package.json')) as { engines?: { node?: string } };
    expect(pkg.engines?.node).toMatch(/>=\s*20/);
  });
});
