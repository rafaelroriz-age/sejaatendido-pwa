import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Arquivos de página cujo texto visível ao usuário é verificado.
// Próximas tarefas do item 1.7 acrescentam arquivos aqui.
const FILES = [
  'src/pages/Signup.tsx',
  'src/pages/CrmValidation.tsx',
  'src/pages/BankDetails.tsx',
  'src/pages/Chat.tsx',
  'src/pages/Profile.tsx',
  'src/pages/DoctorDashboard.tsx',
  'src/pages/RepasseDetail.tsx',
];

// Formas sem acento / com erro (pt-BR). Só são checadas com limite de palavra
// e sem hífen/letra colada, então identificadores como `crmNumero` ou
// enums como 'nao-enviado' não disparam.
const WRONG_FORMS = [
  'Ola', 'Voce', 'voce', 'nao', 'Nao', 'invalido', 'Invalido', 'possivel', 'Possivel',
  'numero', 'Numero', 'maiuscula', 'minuscula', 'Politica', 'politica',
  // 'medico' minúsculo fica de fora: aparece como identificador (c.medico, const medico).
  'Medico', 'Email', 'Aleatoria', 'bancarios', 'Senha invalida',
  'Conexao', 'Seguranca', 'Endereco', 'Informacao', 'informacao',
  'Itau', 'Sessao', 'Atencao', 'Codigo', 'Pagina', 'indisponivel', 'Indisponivel',
  'Dados bancarios', 'Chave Aleatoria', 'Ola,',
];

const FORBIDDEN_PHRASES = ['fluxo legado'];

function wordRegex(form: string): RegExp {
  // Limite de palavra próprio: não casa dentro de identificadores (letras/dígitos/_/$)
  // nem com hífen colado (ex.: enum 'nao-enviado').
  const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Também ignora acesso por propriedade (ex.: `c.medico`).
  return new RegExp(`(?<![\\wÀ-ÿ$.-])${escaped}(?![\\wÀ-ÿ-])`);
}

// Remove comentários (//, /* */) e linhas de import. Não toca em strings.
export function stripCommentsAndImports(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')
    .split('\n')
    .filter(line => !/^\s*import\s/.test(line))
    .join('\n');
}

export function findAccentProblems(source: string): string[] {
  const code = stripCommentsAndImports(source);
  const problems: string[] = [];
  for (const form of WRONG_FORMS) {
    if (wordRegex(form).test(code)) problems.push(`forma sem acento: "${form}"`);
  }
  for (const phrase of FORBIDDEN_PHRASES) {
    if (code.includes(phrase)) problems.push(`expressão proibida: "${phrase}"`);
  }
  return problems;
}

function readSource(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

describe('textos de UI com acentuação correta (item 1.7)', () => {
  for (const file of FILES) {
    it(`${file} não contém formas sem acento nem "fluxo legado" em texto visível`, () => {
      expect(findAccentProblems(readSource(file))).toEqual([]);
    });
  }

  it('o detector realmente acusa as formas proibidas (controle positivo)', () => {
    const sample = "setStepError('Ola, Voce precisa de um numero');\n<span>Senha invalida</span>";
    const problems = findAccentProblems(sample);
    expect(problems).toEqual(expect.arrayContaining([
      'forma sem acento: "Ola"',
      'forma sem acento: "Voce"',
      'forma sem acento: "numero"',
      'forma sem acento: "Senha invalida"',
    ]));
  });

  it('não acusa identificadores nem enums com hífen', () => {
    const sample = "const crmNumero = 'nao-enviado'; const setEmail = 1; type = 'email';";
    expect(findAccentProblems(sample)).toEqual([]);
  });

  it('detecta "fluxo legado" em texto visível', () => {
    expect(findAccentProblems('<span>Opção do fluxo legado</span>')).toEqual([
      'expressão proibida: "fluxo legado"',
    ]);
  });
});
