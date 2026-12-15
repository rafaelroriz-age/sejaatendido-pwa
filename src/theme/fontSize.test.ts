// Guarda de regressão (sugestões de UI, item 1.6): nenhuma fonte de src/ abaixo de 12px.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_FONT_PX = 12;
const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXTENSIONS = new Set(['.ts', '.tsx', '.css']);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (EXTENSIONS.has(extname(name)) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

// Inline style (React): fontSize: 11  |  fontSize: '11px'  — número sem unidade = px.
const INLINE_RE = /fontSize:\s*['"]?(\d+(?:\.\d+)?)(px|rem|em)?['"]?/g;
// CSS: font-size: 11px | 0.7rem | 11
const CSS_RE = /font-size\s*:\s*(\d+(?:\.\d+)?)(px|rem|em)?/g;

function toPx(value: number, unit: string | undefined): number {
  if (unit === 'rem' || unit === 'em') return value * 16; // raiz padrão de 16px
  return value;
}

function findSmallFonts(file: string, source: string): string[] {
  const problems: string[] = [];
  const re = file.endsWith('.css') ? CSS_RE : INLINE_RE;
  for (const match of source.matchAll(re)) {
    const px = toPx(Number(match[1]), match[2]);
    if (px > 0 && px < MIN_FONT_PX) {
      const line = source.slice(0, match.index).split('\n').length;
      problems.push(`${file}:${line} -> ${match[0]}`);
    }
  }
  return problems;
}

describe('tamanho mínimo de fonte (>= 12px)', () => {
  it('nenhum fontSize / font-size abaixo de 12px em src/', () => {
    const problems = walk(SRC_DIR).flatMap((f) => findSmallFonts(f, readFileSync(f, 'utf8')));
    expect(problems).toEqual([]);
  });

  it('o detector pega valores pequenos (sanidade do próprio teste)', () => {
    expect(findSmallFonts('x.tsx', "style={{ fontSize: 11 }}")).toHaveLength(1);
    expect(findSmallFonts('x.css', 'font-size: 0.6rem;')).toHaveLength(1);
    expect(findSmallFonts('x.tsx', "style={{ fontSize: 12 }}")).toHaveLength(0);
    expect(findSmallFonts('x.css', 'font-size: 0.8rem;')).toHaveLength(0);
  });
});
