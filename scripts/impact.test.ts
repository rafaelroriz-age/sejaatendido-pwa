// @ts-expect-error módulo .mjs sem tipos
import { extractImports, importsFile, findCitations, analyze, formatReport, needsContractReminder, isPathTarget } from './impact.mjs';

const sources = [
  { path: 'src/utils/format.ts', text: 'export function formatBRL(v: number) { return v; }' },
  { path: 'src/pages/A.tsx', text: "import { formatBRL } from '../utils/format';\nconst x = formatBRL(1);" },
  { path: 'src/pages/B.tsx', text: "import api from '../services/api';\nconst y = formatBRLX(2);" },
  { path: 'src/services/api.ts', text: "export default {};" },
  { path: 'src/utils/idx/index.ts', text: 'export const z = 1;' },
  { path: 'src/pages/C.tsx', text: "import { z } from '../utils/idx';\nexport * from '../utils/format.ts';" },
];
const docs = [
  { path: 'docs/a.md', text: 'texto\nusa src/utils/format.ts e formatBRL aqui' },
  { path: 'README.md', text: 'nada' },
];

describe('impact', () => {
  it('extrai imports de varias formas', () => {
    const t = "import a from './a';\nimport { b } from \"../b\";\nimport './c.css';\nexport { d } from './d';\nconst e = await import('./e');";
    expect(extractImports(t).sort()).toEqual(['../b', './a', './c.css', './d', './e']);
  });

  it('resolve import relativo, com extensao e index', () => {
    expect(importsFile('src/pages/A.tsx', "import x from '../utils/format'", 'src/utils/format.ts')).toBe(true);
    expect(importsFile('src/pages/C.tsx', "import x from '../utils/idx'", 'src/utils/idx/index.ts')).toBe(true);
    expect(importsFile('src/pages/A.tsx', "import x from 'react'", 'src/utils/format.ts')).toBe(false);
  });

  it('encontra citacoes com numero de linha e palavra inteira', () => {
    expect(findCitations('a\nformatBRL(1)\nformatBRLX', 'formatBRL', { word: true })).toEqual([{ line: 2, text: 'formatBRL(1)' }]);
    expect(findCitations('x src/a.ts y', 'src/a.ts')).toHaveLength(1);
  });

  it('analisa por caminho', () => {
    const r = analyze({ target: 'src/utils/format.ts', docs, sources });
    expect(r.kind).toBe('arquivo');
    expect(r.srcHits.map((s: { path: string }) => s.path).sort()).toEqual(['src/pages/A.tsx', 'src/pages/C.tsx']);
    expect(r.docHits[0].path).toBe('docs/a.md');
    expect(r.contractRisk).toBe(false);
  });

  it('analisa por simbolo sem casar prefixos', () => {
    const r = analyze({ target: 'formatBRL', docs, sources });
    expect(r.kind).toBe('simbolo');
    expect(r.srcHits.map((s: { path: string }) => s.path).sort()).toEqual(['src/pages/A.tsx', 'src/utils/format.ts']);
  });

  it('lembra risco de contrato para api.ts e config', () => {
    expect(needsContractReminder('src/services/api.ts')).toBe(true);
    expect(needsContractReminder('src/config/env.ts')).toBe(true);
    expect(needsContractReminder('src/utils/format.ts')).toBe(false);
    const out = formatReport(analyze({ target: 'src/services/api.ts', docs, sources }));
    expect(out).toContain('RISCO DE CONTRATO');
    expect(out).toContain('src/pages/B.tsx:1');
  });

  it('distingue caminho de simbolo', () => {
    expect(isPathTarget('src/a.ts')).toBe(true);
    expect(isPathTarget('formatBRL')).toBe(false);
  });
});
