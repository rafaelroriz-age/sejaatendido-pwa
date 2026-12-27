// Checa os docs do Segundo Cerebro conforme docs/CONVENTIONS.md.
// Sem dependencias externas. Funcoes puras exportadas para teste (scripts/check-docs.test.ts).
// Decisao: docs/_preparo/ NAO e ignorado (CONVENTIONS nao o isenta e o README o indexa).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_FIELDS = ['title', 'type', 'status', 'confidence', 'owner', 'related', 'tags', 'last_updated'];
export const STALE_DAYS = 90;

function unquote(s) {
  return s.replace(/^(["'])(.*)\1$/, '$2');
}

/** Extrai o frontmatter (parser YAML minimo: escalares, listas "- x" e "[a, b]"). */
export function parseFrontmatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return null;
  const data = {};
  let key = null;
  for (const raw of m[1].split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const item = /^\s+-\s*(.*)$/.exec(raw);
    if (item && key) {
      if (!Array.isArray(data[key])) data[key] = [];
      data[key].push(unquote(item[1].trim()));
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(raw);
    if (!kv) continue;
    key = kv[1];
    const v = kv[2].trim();
    if (v === '') data[key] = [];
    else if (v.startsWith('[') && v.endsWith(']'))
      data[key] = v.slice(1, -1).split(',').map((s) => unquote(s.trim())).filter(Boolean);
    else data[key] = unquote(v);
  }
  return data;
}

export const KNOWN_KEYS = [...REQUIRED_FIELDS, 'ai-summary', 'ai_summary', 'summary'];

/** Erros estruturais do frontmatter: chave de nivel superior duplicada e item de lista com forma de chave conhecida. */
export function lintFrontmatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return [];
  const errors = [];
  const seen = new Set();
  for (const raw of m[1].split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const item = /^\s+-\s*["']?([A-Za-z_][\w-]*):(?:\s|$)/.exec(raw);
    if (item) {
      if (KNOWN_KEYS.includes(item[1])) errors.push(`item de lista com forma de chave de nivel superior: ${item[1]}`);
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):/.exec(raw);
    if (!kv) continue;
    if (seen.has(kv[1])) errors.push(`chave duplicada no frontmatter: ${kv[1]}`);
    seen.add(kv[1]);
  }
  return errors;
}

export function hasAiSummary(text) {
  return /<!--\s*ai-summary[\s\S]*?-->/.test(text);
}

/** Dias entre `last_updated` (AAAA-MM-DD) e `now`; null se invalida. */
export function ageInDays(lastUpdated, now) {
  if (typeof lastUpdated !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(lastUpdated)) return null;
  const d = new Date(`${lastUpdated}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}

/**
 * Valida um doc. `relPath` e relativo a docs/ (separador "/").
 * `exists(pathRelativeToDocs)` diz se um arquivo existe. `indexText` e o conteudo de docs/README.md.
 * Retorna { errors: string[], warnings: string[] }.
 */
export function checkDoc({ relPath, text, exists, indexText, now = new Date() }) {
  const errors = [];
  const warnings = [];
  const fm = parseFrontmatter(text);
  if (!fm) {
    errors.push('frontmatter ausente');
  } else {
    errors.push(...lintFrontmatter(text));
    for (const f of REQUIRED_FIELDS) {
      const v = fm[f];
      const missing = !(f in fm) || v === '' || (Array.isArray(v) && v.length === 0 && f !== 'related');
      if (missing) errors.push(`campo obrigatorio ausente ou vazio: ${f}`);
    }
    if ('confidence' in fm && fm.confidence !== '') {
      const n = Number(fm.confidence);
      if (!Number.isFinite(n) || n < 0 || n > 1) errors.push(`confidence fora de 0..1: ${fm.confidence}`);
    }
    if (Array.isArray(fm.related)) {
      const dir = posix.dirname(relPath);
      for (const rel of fm.related) {
        if (/^[a-z]+:\/\//i.test(rel)) continue;
        const target = posix.normalize(posix.join(dir, rel));
        if (!exists(target)) errors.push(`related aponta para arquivo inexistente: ${rel}`);
      }
    }
    if (fm.last_updated) {
      const age = ageInDays(fm.last_updated, now);
      if (age === null) errors.push(`last_updated invalido (esperado AAAA-MM-DD): ${fm.last_updated}`);
      else if (age > STALE_DAYS) warnings.push(`last_updated antigo (${age} dias): ${fm.last_updated}`);
    }
  }
  if (!hasAiSummary(text)) errors.push('bloco <!-- ai-summary --> ausente');
  if (relPath !== 'README.md' && indexText != null && !indexText.includes(relPath)) {
    errors.push('doc nao listado em docs/README.md');
  }
  return { errors, warnings };
}

export function listMarkdown(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listMarkdown(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

export function runChecks(docsDir, now = new Date()) {
  const indexPath = join(docsDir, 'README.md');
  const indexText = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
  const exists = (p) => existsSync(join(docsDir, ...p.split('/')));
  const results = [];
  for (const file of listMarkdown(docsDir).sort()) {
    const relPath = relative(docsDir, file).split(sep).join('/');
    const r = checkDoc({ relPath, text: readFileSync(file, 'utf8'), exists, indexText, now });
    results.push({ relPath, ...r });
  }
  return results;
}

export function formatReport(results) {
  const lines = [];
  let errs = 0;
  let warns = 0;
  for (const r of results) {
    for (const e of r.errors) lines.push(`ERRO  docs/${r.relPath}: ${e}`);
    for (const w of r.warnings) lines.push(`AVISO docs/${r.relPath}: ${w}`);
    errs += r.errors.length;
    warns += r.warnings.length;
  }
  lines.push(`${results.length} docs verificados: ${errs} erro(s), ${warns} aviso(s).`);
  return { text: lines.join('\n'), errors: errs, warnings: warns };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
  const report = formatReport(runChecks(docsDir));
  console.log(report.text);
  process.exit(report.errors > 0 ? 1 : 0);
}
