// @ts-expect-error módulo .mjs sem tipos
import { parseFrontmatter, lintFrontmatter, checkDoc, ageInDays, formatReport } from './check-docs.mjs';

const good = `---
title: X
type: plan
status: draft
confidence: 0.5
owner: eng
related:
  - outro.md
tags: [a, b]
last_updated: 2026-11-01
---

<!-- ai-summary
System: x
-->
# X
`;
const now = new Date('2026-11-17T00:00:00Z');
const base = { relPath: 'plans/x.md', exists: (p: string) => p === 'plans/outro.md', indexText: 'plans/x.md', now };

describe('check-docs', () => {
  it('parseia frontmatter com listas', () => {
    const fm = parseFrontmatter(good);
    expect(fm.related).toEqual(['outro.md']);
    expect(fm.tags).toEqual(['a', 'b']);
    expect(fm.confidence).toBe('0.5');
  });

  it('doc válido não tem erros', () => {
    expect(checkDoc({ ...base, text: good })).toEqual({ errors: [], warnings: [] });
  });

  it('detecta frontmatter ausente', () => {
    const r = checkDoc({ ...base, text: '# sem nada' });
    expect(r.errors).toContain('frontmatter ausente');
    expect(r.errors).toContain('bloco <!-- ai-summary --> ausente');
  });

  it('detecta campo faltando e confidence fora de 0..1', () => {
    const r = checkDoc({ ...base, text: good.replace('owner: eng\n', '').replace('0.5', '1.5') });
    expect(r.errors.some((e: string) => e.includes('owner'))).toBe(true);
    expect(r.errors.some((e: string) => e.includes('confidence fora'))).toBe(true);
  });

  it('detecta related quebrado (relativo ao doc)', () => {
    const r = checkDoc({ ...base, exists: () => false, text: good });
    expect(r.errors.some((e: string) => e.includes('related aponta'))).toBe(true);
  });

  it('detecta doc fora do índice', () => {
    const r = checkDoc({ ...base, indexText: 'nada', text: good });
    expect(r.errors).toContain('doc nao listado em docs/README.md');
  });

  it('avisa (sem erro) quando last_updated passa de 90 dias', () => {
    const r = checkDoc({ ...base, text: good.replace('2026-11-01', '2026-01-01') });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });

  it('ageInDays e formatReport', () => {
    expect(ageInDays('2026-11-07', now)).toBe(10);
    expect(ageInDays('xx', now)).toBeNull();
    const rep = formatReport([{ relPath: 'a.md', errors: ['e'], warnings: ['w'] }]);
    expect(rep.errors).toBe(1);
    expect(rep.warnings).toBe(1);
  });

  it('frontmatter válido não gera erros estruturais', () => {
    expect(lintFrontmatter(good)).toEqual([]);
  });

  it('detecta chave de nível superior duplicada', () => {
    const text = good.replace('owner: eng\n', 'owner: eng\nstatus: validated\n');
    expect(checkDoc({ ...base, text }).errors).toContain('chave duplicada no frontmatter: status');
  });

  it('detecta item de lista com forma de chave conhecida (ex.: last_updated em related)', () => {
    const text = good.replace('  - outro.md\n', '  - outro.md\n  - last_updated: 2026-11-01\n');
    expect(checkDoc({ ...base, text }).errors).toContain(
      'item de lista com forma de chave de nivel superior: last_updated',
    );
  });
});
