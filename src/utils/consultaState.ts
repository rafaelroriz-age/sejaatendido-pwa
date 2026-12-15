/**
 * Estados visíveis da consulta nos dashboards de paciente e médico
 * (FE-01/FE-02, docs/plans/2026-08-05-conexao-paciente-medico-consulta-efetiva.md).
 * Funções puras: somente exibição. Nunca use estes textos em payloads da API.
 */
import { formatStatusLabel } from './labels';

export type ConsultaEstadoChave = 'PENDENTE' | 'ACEITA' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'DESCONHECIDO';

export interface ConsultaEstado {
  chave: ConsultaEstadoChave;
  /** Texto curto do selo. */
  rotulo: string;
  orientacaoPaciente: string;
  orientacaoMedico: string;
  /** O estado só faz sentido com um link de sala válido (ACEITA/EM_ANDAMENTO, BE-02). */
  exigeLink: boolean;
}

/** Código exibido ao usuário quando o estado exige link e ele está ausente/inválido. */
export const CODIGO_LINK_INDISPONIVEL = 'CONSULTA_LINK_INDISPONIVEL';

export const MENSAGEM_LINK_INDISPONIVEL =
  'Link da consulta indisponível. Atualizaremos automaticamente; se persistir, fale com o suporte.';

const ESTADOS: Record<Exclude<ConsultaEstadoChave, 'DESCONHECIDO'>, ConsultaEstado> = {
  PENDENTE: {
    chave: 'PENDENTE',
    rotulo: 'Aguardando aceite',
    orientacaoPaciente: 'Aguardando aceite do médico. Avisaremos quando a consulta for confirmada.',
    orientacaoMedico: 'Aguardando o seu aceite. Confirme ou recuse a consulta.',
    exigeLink: false,
  },
  ACEITA: {
    chave: 'ACEITA',
    rotulo: 'Pronto para entrar',
    orientacaoPaciente: 'Consulta confirmada: pronto para entrar no horário marcado.',
    orientacaoMedico: 'Consulta aceita: pronto para entrar no horário marcado.',
    exigeLink: true,
  },
  EM_ANDAMENTO: {
    chave: 'EM_ANDAMENTO',
    rotulo: 'Em andamento',
    orientacaoPaciente: 'Consulta iniciada. Entre agora para falar com o médico.',
    orientacaoMedico: 'Consulta iniciada. Entre na sala para atender o paciente.',
    exigeLink: true,
  },
  CONCLUIDA: {
    chave: 'CONCLUIDA',
    rotulo: 'Concluída',
    orientacaoPaciente: 'Consulta finalizada.',
    orientacaoMedico: 'Consulta finalizada.',
    exigeLink: false,
  },
};

export function getConsultaEstado(status?: string | null): ConsultaEstado {
  const key = (status ?? '').toString().trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (key in ESTADOS) return ESTADOS[key as keyof typeof ESTADOS];
  // Fallback neutro: CANCELADA, RECUSADA ou valor novo do backend. Sem CTA, sem alerta.
  return {
    chave: 'DESCONHECIDO',
    rotulo: formatStatusLabel(status) || 'Status indisponível',
    orientacaoPaciente: '',
    orientacaoMedico: '',
    exigeLink: false,
  };
}

/** Link de sala aceito para o CTA "Entrar na consulta": somente URL absoluta `https:` com host. */
export function isMeetLinkValido(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const value = url.trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Estado exige link e não há link válido: mostrar o alerta operacional, nunca o CTA. */
export function linkIndisponivel(consulta: { status?: string | null; meetLink?: string | null }): boolean {
  return getConsultaEstado(consulta.status).exigeLink && !isMeetLinkValido(consulta.meetLink);
}

/** CTA único "Entrar na consulta": estado exige link e o link é válido. */
export function podeMostrarEntrada(consulta: { status?: string | null; meetLink?: string | null }): boolean {
  return getConsultaEstado(consulta.status).exigeLink && isMeetLinkValido(consulta.meetLink);
}
