// Analise de impacto semiautomatica (fase 2 do Segundo Cerebro). Sem dependencias externas.
// Uso: node scripts/impact.mjs <caminho-em-src | simbolo>
// Funcoes puras exportadas para teste (scripts/impact.test.ts). Somente leitura; exit 0 (1 so em uso incorreto).
// Obs.: o projeto nao usa alias de import (sem "paths" em tsconfig.json nem "alias" em vite.config.ts); so imports relativos.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RISK_REMINDER =
  'RISCO DE CONTRATO: o alvo e src/services/api.ts ou src/config/*. O backend e externo e nao pode ser chamado nem confirmado; ' +
  'trate rota, metodo, payload, unidade (centavos x reais), enum de status e fallback de endpoint como mudanca de contrato. ' +
  'Ver docs/systems/api-backend-e-contratos.md e registrar duvidas em docs/plans/divergencias.md.';

const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];

/** Normaliza para "/" e remove "./" inicial. */
export function normalizePath(p) {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** O alvo parece caminho de arquivo (tem "/" ou extensao de codigo)? */
export function isPathTarget(target) {
  return /[\\/]/.test(target) || /\.(tsx?|jsx?|mjs|md)$/.test(target);
}

/** Alvo exige lembrete de contrato? */
export function needsContractReminder(target) {
  const t = normalizePath(target);
  return t === 'src/services/api.ts' || /^src\/config\/[^/]+/.test(t);
}

/** Especificadores de import/export-from/import()/require em um fonte. */
export function extractImports(text) {
  const out = new Set();
  const re = /(?:\bimport\s+(?:[^'";]*?\s+from\s+)?|\bexport\s+[^'";]*?\s+from\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
  let m;
  while ((m = re.exec(text))) out.add(m[2]);
  return [...out];
}

/** Resolve um import relativo a partir de `fromFile` para um caminho candidato sem extensao normalizada. */
export function resolveImportCandidates(fromFile, spec) {
  if (!spec.startsWith('.')) return [];
  const base = posix.normalize(posix.join(posix.dirname(normalizePath(fromFile)), spec));
  return [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => `${base}/index${e}`)];
}

/** `fromFile` importa `targetFile` (ambos relativos a raiz do repo)? */
export function importsFile(fromFile, text, targetFile) {
  const target = normalizePath(targetFile);
  return extractImports(text).some((spec) => resolveImportCandidates(fromFile, spec).includes(target));
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Linhas (1-based) que citam `needle`; simbolos casam so como palavra inteira. */
export function findCitations(text, needle, { word = false } = {}) {
  const re = new RegExp(word ? `(?<![\\w$])${escapeRe(needle)}(?![\\w$])` : escapeRe(needle));
  const hits = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (re.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 140) });
  });
  return hits;
}

/**
 * Calcula o impacto. `docs` e `sources`: [{ path, text }] com caminhos relativos a raiz.
 * Retorna { target, kind, docHits, srcHits, contractRisk }.
 */
export function analyze({ target, docs, sources }) {
  const t = normalizePath(target);
  const isPath = isPathTarget(t);
  const docHits = [];
  for (const d of docs) {
    const hits = findCitations(d.text, t, { word: !isPath });
    if (hits.length) docHits.push({ path: d.path, hits });
  }
  const srcHits = [];
  for (const s of sources) {
    const p = normalizePath(s.path);
    if (isPath) {
      if (p === t) continue;
      if (importsFile(p, s.text, t)) {
        srcHits.push({ path: p, hits: extractImportLines(s.text, p, t), via: 'import' });
      }
    } else {
      const hits = findCitations(s.text, t, { word: true });
      if (hits.length) srcHits.push({ path: p, hits, via: 'simbolo' });
    }
  }
  return { target: t, kind: isPath ? 'arquivo' : 'simbolo', docHits, srcHits, contractRisk: needsContractReminder(t) };
}

function extractImportLines(text, fromFile, targetFile) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (extractImports(line).some((spec) => resolveImportCandidates(fromFile, spec).includes(targetFile)))
      out.push({ line: i + 1, text: line.trim().slice(0, 140) });
  });
  return out;
}

export function formatReport(result) {
  const L = [];
  L.push(`Impacto de ${result.kind} "${result.target}"`);
  L.push('');
  L.push('(a) Docs que citam o alvo:');
  if (!result.docHits.length) L.push('  (nenhum)');
  for (const d of result.docHits) for (const h of d.hits) L.push(`  ${d.path}:${h.line}  ${h.text}`);
  L.push('');
  L.push(result.kind === 'arquivo' ? '(b) Arquivos de src/ que importam o alvo:' : '(b) Arquivos de src/ que referenciam o simbolo:');
  if (!result.srcHits.length) L.push('  (nenhum)');
  for (const s of result.srcHits) for (const h of s.hits) L.push(`  ${s.path}:${h.line}  ${h.text}`);
  if (result.contractRisk) {
    L.push('');
    L.push(`(c) ${RISK_REMINDER}`);
  }
  L.push('');
  const nd = result.docHits.length;
  const ns = result.srcHits.length;
  L.push(`Resumo: ${nd} doc(s), ${ns} arquivo(s) de src/${result.contractRisk ? ', risco de contrato' : ''}.`);
  return L.join('\n');
}

function walk(dir, accept, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, accept, out);
    else if (accept(name)) out.push(full);
  }
  return out;
}

export function loadFiles(root) {
  const rel = (f) => relative(root, f).split(sep).join('/');
  const read = (f) => ({ path: rel(f), text: readFileSync(f, 'utf8') });
  const docFiles = [
    ...walk(join(root, 'docs'), (n) => n.endsWith('.md')),
    ...walk(join(root, 'skills'), (n) => n.endsWith('.md')),
    ...['README.md', 'MEMORY.md'].map((n) => join(root, n)).filter(existsSync),
  ];
  const srcFiles = walk(join(root, 'src'), (n) => EXTS.some((e) => n.endsWith(e)) || n.endsWith('.tsx'));
  return { docs: docFiles.map(read), sources: srcFiles.map(read) };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const target = process.argv[2];
  if (!target || process.argv.length > 3 || target.startsWith('-')) {
    console.error('Uso: npm run impact -- <caminho-em-src | simbolo>   (ex.: src/services/api.ts ou formatBRL)');
    process.exit(1);
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { docs, sources } = loadFiles(root);
  console.log(formatReport(analyze({ target, docs, sources })));
  process.exit(0);
}
