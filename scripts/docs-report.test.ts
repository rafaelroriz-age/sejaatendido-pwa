// @ts-expect-error módulo .mjs sem tipos
import { buildReport, formatTable, buildRows } from './docs-report.mjs';

const mk = (c: string | null, d: string, s = 'draft') =>
  `---\ntitle: X\nstatus: ${s}\n${c === null ? '' : `confidence: ${c}\n`}last_updated: ${d}\n---\n# X\n`;
const now = new Date('2026-11-18T00:00:00Z');
const docs = [
  { relPath: 'a.md', text: mk('0.9', '2026-11-01') },
  { relPath: 'b.md', text: mk('0.5', '2026-11-10') },
  { relPath: 'c.md', text: mk('0.5', '2026-06-01', 'review') },
  { relPath: 'd.md', text: mk(null, '2026-11-17') },
  { relPath: 'e.md', text: '# sem frontmatter\n' },
];

describe('docs-report', () => {
  it('ordena por menor confidence e maior idade', () => {
    const { rows } = buildReport(docs, now);
    expect(rows.map((r: { doc: string }) => r.doc)).toEqual(['d.md', 'e.md', 'c.md', 'b.md', 'a.md']);
  });

  it('doc sem confidence fica null e e contado no resumo', () => {
    const { rows, summary } = buildReport(docs, now);
    expect(rows.find((r: { doc: string }) => r.doc === 'd.md').confidence).toBeNull();
    expect(summary.sem_confidence).toBe(2);
    expect(summary.total).toBe(5);
    expect(summary.antigos).toBe(1);
    expect(summary.confidence_media).toBe(0.63);
    expect(summary.por_status).toEqual({ draft: 3, review: 1, '(sem status)': 1 });
  });

  it('calcula idade em dias', () => {
    expect(buildRows([docs[0]], now)[0].age_days).toBe(17);
  });

  it('--json equivale ao objeto serializavel', () => {
    const report = buildReport(docs, now);
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });

  it('tabela tem cabecalho, linhas e resumo', () => {
    const lines = formatTable(buildReport(docs, now)).split('\n');
    expect(lines[0]).toBe('doc | confidence | last_updated | idade (dias) | status');
    expect(lines[1]).toBe('d.md | - | 2026-11-17 | 1 | draft');
    expect(lines[2]).toBe('e.md | - | - | - | -');
    expect(lines[lines.length - 1]).toMatch(/^Resumo: 5 docs; sem confidence: 2/);
  });
});
