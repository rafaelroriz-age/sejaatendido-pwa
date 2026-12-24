// Relatorio somente leitura dos docs: doc | confidence | last_updated | idade | status.
// Reaproveita as funcoes puras de scripts/check-docs.mjs. Nao escreve nada. Exit 0 (1 so para uso incorreto).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, ageInDays, listMarkdown, STALE_DAYS } from './check-docs.mjs';

/** Monta uma linha por doc a partir de [{relPath, text}]. */
export function buildRows(docs, now = new Date()) {
  return docs.map(({ relPath, text }) => {
    const fm = parseFrontmatter(text) || {};
    const c = fm.confidence;
    const n = c === undefined || c === '' ? NaN : Number(c);
    return {
      doc: relPath,
      confidence: Number.isFinite(n) ? n : null,
      last_updated: typeof fm.last_updated === 'string' && fm.last_updated ? fm.last_updated : null,
      age_days: ageInDays(fm.last_updated, now),
      status: fm.status || null,
    };
  });
}

/** Menor confidence primeiro (sem confidence vem antes), depois maior idade, depois nome. */
export function sortRows(rows) {
  return [...rows].sort((a, b) => {
    const ca = a.confidence ?? -1;
    const cb = b.confidence ?? -1;
    if (ca !== cb) return ca - cb;
    const aa = a.age_days ?? -1;
    const ab = b.age_days ?? -1;
    if (aa !== ab) return ab - aa;
    return a.doc.localeCompare(b.doc);
  });
}

export function summarize(rows) {
  const byStatus = {};
  for (const r of rows) {
    const k = r.status ?? '(sem status)';
    byStatus[k] = (byStatus[k] || 0) + 1;
  }
  const withConf = rows.filter((r) => r.confidence !== null);
  return {
    total: rows.length,
    sem_confidence: rows.length - withConf.length,
    confidence_media: withConf.length
      ? Number((withConf.reduce((s, r) => s + r.confidence, 0) / withConf.length).toFixed(2))
      : null,
    antigos: rows.filter((r) => r.age_days !== null && r.age_days > STALE_DAYS).length,
    stale_days: STALE_DAYS,
    por_status: byStatus,
  };
}

export function buildReport(docs, now = new Date()) {
  const rows = sortRows(buildRows(docs, now));
  return { rows, summary: summarize(rows) };
}

export function formatTable({ rows, summary }) {
  const cell = (v) => (v === null || v === undefined ? '-' : String(v));
  const lines = ['doc | confidence | last_updated | idade (dias) | status'];
  for (const r of rows) {
    lines.push(
      [r.doc, r.confidence === null ? '-' : r.confidence.toFixed(2), cell(r.last_updated), cell(r.age_days), cell(r.status)].join(' | '),
    );
  }
  const st = Object.entries(summary.por_status).map(([k, v]) => `${k}=${v}`).join(', ');
  lines.push(
    `Resumo: ${summary.total} docs; sem confidence: ${summary.sem_confidence}; confidence media: ${cell(summary.confidence_media)}; ` +
      `mais de ${summary.stale_days} dias: ${summary.antigos}; status: ${st}.`,
  );
  return lines.join('\n');
}

export function loadDocs(docsDir) {
  return listMarkdown(docsDir)
    .sort()
    .map((f) => ({ relPath: relative(docsDir, f).split(sep).join('/'), text: readFileSync(f, 'utf8') }));
}

export function main(argv, now = new Date()) {
  const args = argv.slice(2);
  const unknown = args.filter((a) => a !== '--json');
  if (unknown.length) {
    console.error(`Uso: node scripts/docs-report.mjs [--json]  (argumento invalido: ${unknown.join(' ')})`);
    return 1;
  }
  const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
  if (!existsSync(docsDir)) {
    console.error('Pasta docs/ nao encontrada.');
    return 1;
  }
  const report = buildReport(loadDocs(docsDir), now);
  console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : formatTable(report));
  return 0;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exit(main(process.argv));
