import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FILES = [
  'src/pages/Lgpd.tsx',
  'src/pages/TermsConditions.tsx',
  'src/pages/TermsOfUse.tsx',
  'src/pages/PrivacyPolicy.tsx',
  'src/components/LegalConsent.tsx',
];

// Formas sem acento (erradas em pt-BR) -> forma correta.
const WRONG: Record<string, string> = {
  Politica: 'Política',
  politica: 'política',
  Voce: 'Você',
  voce: 'você',
  nao: 'não',
  servico: 'serviço',
  servicos: 'serviços',
  informacao: 'informação',
  informacoes: 'informações',
  Informacao: 'Informação',
  Informacoes: 'Informações',
  Condicoes: 'Condições',
  condicoes: 'condições',
  Versao: 'Versão',
  vigencia: 'vigência',
  Execucao: 'Execução',
  obrigacao: 'obrigação',
  legitimo: 'legítimo',
  Legitimo: 'Legítimo',
  Comunicacoes: 'Comunicações',
  notificacoes: 'notificações',
  operacoes: 'operações',
  Operacoes: 'Operações',
  Endereco: 'Endereço',
  Seguranca: 'Segurança',
  seguranca: 'segurança',
  Autenticacao: 'Autenticação',
  Transferencia: 'Transferência',
  Atualizacoes: 'Atualizações',
  Retencao: 'Retenção',
  sera: 'será',
  tambem: 'também',
  ate: 'até',
  sao: 'são',
  ha: 'há',
  codigo: 'código',
  medico: 'médico',
  clinica: 'clínica',
  usuario: 'usuário',
  Usuario: 'Usuário',
  Saude: 'Saúde',
  saude: 'saúde',
  Regulatorias: 'Regulatórias',
  regulatoria: 'regulatória',
  juridica: 'jurídica',
};

/** Remove comentários e linhas de import (código, não texto exibido). */
function stripCode(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*import .*$/gm, '')
    // rotas (ex.: '/politica-de-privacidade', to="/lgpd") não são texto exibido
    .replace(/(['"`])\/[\w\-/]*\1/g, '');
}

describe('textos legais: acentuação pt-BR', () => {
  it('usa uma lista de pelo menos 15 formas erradas', () => {
    expect(Object.keys(WRONG).length).toBeGreaterThanOrEqual(15);
  });

  for (const file of FILES) {
    it(`${file} não contém formas sem acento`, () => {
      const text = stripCode(readFileSync(resolve(process.cwd(), file), 'utf8'));
      const found: string[] = [];
      for (const [wrong, right] of Object.entries(WRONG)) {
        if (new RegExp(`(?<![\\p{L}\\p{N}_])${wrong}(?![\\p{L}\\p{N}_])`, 'u').test(text)) {
          found.push(`${wrong} -> ${right}`);
        }
      }
      expect(found).toEqual([]);
    });
  }
});
