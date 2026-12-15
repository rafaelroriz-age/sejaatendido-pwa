import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// Item 1.4 de docs/plans/sugestoes-interface-ui.md: nenhum <div>/<span> pode ser
// clicável sem semântica. Aceito: <button type="button"> ou um elemento com
// role="button" + tabIndex + onKeyDown (o tag precisa trazer os três).
const ROOT = resolve(process.cwd(), 'src');

// Telas auditadas (SA56 e anteriores) mais componentes, App e utils (SA56).
const FILES = [
  'src/pages/DoctorDashboard.tsx',
  'src/pages/BookAppointment.tsx',
  'src/pages/Chat.tsx',
  'src/pages/BankDetails.tsx',
  'src/pages/Earnings.tsx',
  'src/pages/LoginScreen.tsx',
  'src/pages/Signup.tsx',
];

/** Lista recursiva de .tsx/.ts sob um diretório, excluindo testes. */
function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...listSources(full));
    } else if (/\.(tsx|ts)$/.test(name) && !/\.test\.(tsx|ts)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

/** Arquivos de src/ fora de src/pages (já cobertos pela lista acima), mais App.tsx. */
export function nonPageSources(): string[] {
  const dirs = ['components', 'utils', 'hooks'].map(d => join(ROOT, d));
  const files = dirs.flatMap(listSources);
  files.push(join(ROOT, 'App.tsx'));
  return files
    .map(f => relative(process.cwd(), f).split(sep).join('/'))
    .sort();
}

/** Remove comentários de bloco e de linha para não gerar falso positivo. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/**
 * Devolve a tag de abertura que começa em `start` (no '<'), respeitando chaves
 * e strings: um `=>` dentro de `{...}` não fecha a tag, e a tag pode ocupar
 * várias linhas.
 */
function readOpeningTag(src: string, start: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start + 1; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '>' && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}

/**
 * Tag com role="button" (literal ou dentro de expressão, ex.: role={c ? 'button' : undefined}),
 * tabIndex e onKeyDown: aceita como botão acessível.
 */
function hasButtonSemantics(tag: string): boolean {
  return /\srole\s*=\s*(?:["']button["']|\{[^}]*['"]button['"][^}]*\})/.test(tag)
    && /\stabIndex\s*=/.test(tag)
    && /\sonKeyDown\s*=/.test(tag);
}

/**
 * Lista as tags <div>/<span> com onClick que NÃO têm semântica de botão,
 * com a linha em que começam.
 */
export function findClickableDivSpan(source: string): { line: number; tag: string }[] {
  const src = stripComments(source);
  const found: { line: number; tag: string }[] = [];
  const re = /<(div|span)(?=[\s>/])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const tag = readOpeningTag(src, m.index);
    if (/\sonClick\s*=/.test(tag) && !hasButtonSemantics(tag)) {
      const line = src.slice(0, m.index).split('\n').length;
      found.push({ line, tag: tag.replace(/\s+/g, ' ').slice(0, 120) });
    }
  }
  return found;
}

describe('item 1.4 — clicáveis com semântica', () => {
  it('o detector encontra div/span com onClick, inclusive em várias linhas', () => {
    const sample = [
      '<div style={{ a: 1 }} onClick={() => go()}>x</div>',
      '<span',
      '  style={{ b: 2 }}',
      '  onClick={() => go()}',
      '>y</span>',
      '<div onMouseEnter={() => a > b} onClick={go} />',
      '<button type="button" onClick={go}>ok</button>',
      '<div style={{ c: 3 }}>sem clique</div>',
      '// <div onClick={go}>comentado</div>',
    ].join('\n');
    expect(findClickableDivSpan(sample).map(f => f.line)).toEqual([1, 2, 6]);
  });

  it('aceita div com role="button", tabIndex e onKeyDown', () => {
    const sample = [
      '<div',
      '  role="button"',
      '  tabIndex={0}',
      '  onKeyDown={h}',
      '  onClick={go}',
      '>x</div>',
    ].join('\n');
    expect(findClickableDivSpan(sample)).toEqual([]);
  });

  it('rejeita div com role="button" mas sem onKeyDown', () => {
    const sample = '<div role="button" tabIndex={0} onClick={go}>x</div>';
    expect(findClickableDivSpan(sample).map(f => f.line)).toEqual([1]);
  });

  it.each(FILES)('%s não tem <div>/<span> com onClick', (file) => {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8');
    expect(findClickableDivSpan(source)).toEqual([]);
  });

  it.each(nonPageSources())('%s (fora de src/pages) não tem <div>/<span> com onClick', (file) => {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8');
    expect(findClickableDivSpan(source)).toEqual([]);
  });

  it('a varredura de componentes cobre BalanceCard e App.tsx', () => {
    const files = nonPageSources();
    expect(files).toContain('src/components/BalanceCard.tsx');
    expect(files).toContain('src/App.tsx');
    expect(files).toContain('src/utils/dialog.tsx');
  });
});
