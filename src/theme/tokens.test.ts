import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Colors, { Gradients, Shadows } from './colors';

const SCREENS = ['LandingPage', 'DoctorSchedule', 'Earnings', 'RepasseDetail', 'CrmValidation'];
const FORBIDDEN = [/#26A69A/i, /#7C4DFF/i, /rgba\(255, ?51, ?102, ?0\.35\)/, /width: ?(50|60) ?\}\} ?\/>/];

describe('tokens de tema (item 1.10)', () => {
  it('mantém os valores originais', () => {
    expect(Colors.doctorGradientEnd).toBe('#26A69A');
    expect(Gradients.doctorHeader).toBe(`linear-gradient(135deg, ${Colors.doctor}, ${Colors.doctorGradientEnd})`);
  });

  it.each(SCREENS)('%s não reintroduz literais proibidos', (name) => {
    const src = readFileSync(`src/pages/${name}.tsx`, 'utf-8');
    for (const re of FORBIDDEN) expect(src, String(re)).not.toMatch(re);
  });

  it('mantém os tokens de cor/sombra do item 1.10 (literais)', () => {
    expect(Colors.admin).toBe('#7C4DFF');
    expect(Shadows.primaryGlow).toBe('0 6px 12px rgba(255, 51, 102, 0.35)');
  });
});

/** Literais que devem viver só em src/theme/colors.ts (tokens). */
const TOKEN_LITERALS = [/#26A69A/i, /linear-gradient\(135deg, ?\$\{Colors\.doctor\}/, /#7C4DFF/i, /rgba\(255, ?51, ?102, ?0\.35\)/];

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx|css)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** Espaçador mágico de cabeçalho (item 1.10): usar grid `1fr auto 1fr` + `justifySelf:'start'`. */
const HEADER_SPACER = /<div style=\{\{\s*width:\s*\d+\s*\}\}\s*\/>/;
const HEADER_SPACER_FILES = [
  'AdminFraudReview',
  'Payment',
  'Lgpd',
  'PrivacyPolicy',
  'TermsConditions',
  'TermsOfUse',
];

/** Remove comentários de bloco e de linha inteira, para não reprovar texto comentado. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');
}

describe('guarda de regressão: espaçadores de cabeçalho (item 1.10)', () => {
  it.each(HEADER_SPACER_FILES)('%s não reintroduz <div style={{ width: N }} />', (name) => {
    const src = stripComments(readFileSync(`src/pages/${name}.tsx`, 'utf-8'));
    expect(src).not.toMatch(HEADER_SPACER);
  });
});

describe('guarda de regressão: literais de tema fora de colors.ts', () => {
  it('nenhum arquivo de src/ (exceto colors.ts e testes) repete os literais tokenizados', () => {
    const files = collectSourceFiles('src').filter((f) => !/[\\/]theme[\\/]colors\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf-8');
      for (const re of TOKEN_LITERALS) if (re.test(text)) hits.push(`${file} ~ ${String(re)}`);
    }
    expect(hits).toEqual([]);
  });
});
