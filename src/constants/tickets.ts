import type { TicketCategoria, TicketPrioridade, TicketStatus } from '../services/api';

/** Rótulos e regras de quem pode abrir cada categoria (espelha `ticket.service.ts` do backend). */
export const CATEGORIA_LABEL: Record<TicketCategoria, string> = {
  MEDICO_NAO_COMPARECEU: 'O médico não entrou na consulta',
  PACIENTE_NAO_COMPARECEU: 'O paciente não entrou na consulta',
  LINK_VIDEO: 'Problema com o link da videochamada',
  PROBLEMA_TECNICO: 'Problema técnico no app',
  PAGAMENTO_REEMBOLSO: 'Pagamento ou reembolso',
  REPASSE: 'Repasse (recebimento do médico)',
  CADASTRO_CRM: 'Cadastro e validação do CRM',
  CONDUTA: 'Conduta do profissional ou do paciente',
  LGPD_TITULAR: 'Meus dados (LGPD)',
  OUTRO: 'Outro assunto',
};

const SO_PACIENTE: TicketCategoria[] = ['MEDICO_NAO_COMPARECEU'];
const SO_MEDICO: TicketCategoria[] = ['PACIENTE_NAO_COMPARECEU', 'REPASSE', 'CADASTRO_CRM'];
/** Sem a consulta o suporte não tem o que verificar (o backend recusa). */
const EXIGE_CONSULTA: TicketCategoria[] = ['MEDICO_NAO_COMPARECEU', 'PACIENTE_NAO_COMPARECEU', 'LINK_VIDEO', 'PAGAMENTO_REEMBOLSO'];

export function categoriasDoPapel(papel: 'PACIENTE' | 'MEDICO'): TicketCategoria[] {
  return (Object.keys(CATEGORIA_LABEL) as TicketCategoria[]).filter((c) =>
    papel === 'PACIENTE' ? !SO_MEDICO.includes(c) : !SO_PACIENTE.includes(c),
  );
}

export function categoriaExigeConsulta(c: TicketCategoria): boolean {
  return EXIGE_CONSULTA.includes(c);
}

export function categoriaValida(valor: string | null, papel: 'PACIENTE' | 'MEDICO'): TicketCategoria | null {
  return valor && categoriasDoPapel(papel).includes(valor as TicketCategoria) ? (valor as TicketCategoria) : null;
}

export const STATUS_LABEL: Record<TicketStatus, string> = {
  ABERTO: 'Aberto',
  EM_ATENDIMENTO: 'Em atendimento',
  AGUARDANDO_USUARIO: 'Aguardando sua resposta',
  RESOLVIDO: 'Resolvido',
  FECHADO: 'Fechado',
};

export const STATUS_LABEL_ADMIN: Record<TicketStatus, string> = {
  ...STATUS_LABEL,
  AGUARDANDO_USUARIO: 'Aguardando usuário',
};

export const PRIORIDADE_LABEL: Record<TicketPrioridade, string> = {
  BAIXA: 'Baixa',
  NORMAL: 'Normal',
  ALTA: 'Alta',
  URGENTE: 'Urgente',
};

/** Transições que o suporte pode fazer (espelha `TRANSICOES_TICKET` do backend). */
export const TRANSICOES_ADMIN: Record<TicketStatus, TicketStatus[]> = {
  ABERTO: ['EM_ATENDIMENTO', 'AGUARDANDO_USUARIO', 'RESOLVIDO', 'FECHADO'],
  EM_ATENDIMENTO: ['AGUARDANDO_USUARIO', 'RESOLVIDO', 'FECHADO'],
  AGUARDANDO_USUARIO: ['EM_ATENDIMENTO', 'RESOLVIDO', 'FECHADO'],
  RESOLVIDO: ['ABERTO', 'FECHADO'],
  FECHADO: [],
};

/**
 * Categoria sugerida pelo contexto da consulta ao tocar em "Preciso de ajuda":
 * passou do horário e o outro lado não entrou → "não compareceu"; sem link → link; concluída → pagamento.
 */
export function categoriaSugerida(
  papel: 'PACIENTE' | 'MEDICO',
  consulta: { status?: string | null; meetLink?: string | null; data?: string | null },
  agora = new Date(),
): TicketCategoria {
  const status = (consulta.status ?? '').toUpperCase();
  const quando = consulta.data ? new Date(consulta.data).getTime() : NaN;
  if (status === 'CONCLUIDA') return papel === 'PACIENTE' ? 'PAGAMENTO_REEMBOLSO' : 'REPASSE';
  if (status === 'ACEITA' && !Number.isNaN(quando) && quando < agora.getTime()) {
    return papel === 'PACIENTE' ? 'MEDICO_NAO_COMPARECEU' : 'PACIENTE_NAO_COMPARECEU';
  }
  if (status === 'ACEITA' && !consulta.meetLink) return 'LINK_VIDEO';
  return 'OUTRO';
}
