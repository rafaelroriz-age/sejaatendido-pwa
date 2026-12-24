// Revisão pré-lançamento, R5 e R6 (sejaatendido-pwa): zoom liberado, campos sem zoom
// automático no iOS e cabeçalho fora da barra de status do iPhone.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('index.html e estilos para celular', () => {
  const html = read('index.html');
  const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1] ?? '';

  it('R5: o viewport não bloqueia o zoom (WCAG 1.4.4)', () => {
    expect(viewport).toContain('width=device-width');
    expect(viewport).not.toMatch(/user-scalable\s*=\s*no/);
    expect(viewport).not.toMatch(/maximum-scale/);
  });

  it('R5: campos com pelo menos 16px no iOS e no formulário de cartão', () => {
    const css = read('src/styles/global.css');
    expect(css).toMatch(/@supports \(-webkit-touch-callout: none\)\s*\{\s*input, textarea, select\s*\{\s*font-size: max\(16px, 1em\) !important;/);
    const form = read('src/components/CreditCardForm.tsx');
    const inputStyle = form.match(/const inputStyle[\s\S]*?fontSize: (\d+)/)?.[1];
    expect(Number(inputStyle)).toBeGreaterThanOrEqual(16);
  });

  it('R6: a barra de status do iOS não cobre o conteúdo (sem black-translucent)', () => {
    const style = html.match(/name="apple-mobile-web-app-status-bar-style" content="([^"]+)"/)?.[1];
    expect(style).toBe('default');
  });
});
