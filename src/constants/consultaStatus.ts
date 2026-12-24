/**
 * Status oficiais de uma Consulta, espelhando o enum do backend.
 * Centralizado aqui para evitar strings soltas ("PENDENTE", "ACEITA", ...)
 * espalhadas por múltiplas telas.
 */
export const CONSULTA_STATUS = {
  PENDENTE: 'PENDENTE',
  ACEITA: 'ACEITA',
  CONCLUIDA: 'CONCLUIDA',
  CANCELADA: 'CANCELADA',
  RECUSADA: 'RECUSADA',
} as const;

export type ConsultaStatus = (typeof CONSULTA_STATUS)[keyof typeof CONSULTA_STATUS];

function normalize(status?: string | null): string {
  return (status ?? '').toString().trim().toUpperCase();
}

export function isConsultaPendente(status?: string | null): boolean {
  return normalize(status) === CONSULTA_STATUS.PENDENTE;
}

export function isConsultaAceita(status?: string | null): boolean {
  return normalize(status) === CONSULTA_STATUS.ACEITA;
}

export function isConsultaConcluida(status?: string | null): boolean {
  return normalize(status) === CONSULTA_STATUS.CONCLUIDA;
}

export function isConsultaCancelada(status?: string | null): boolean {
  return normalize(status) === CONSULTA_STATUS.CANCELADA;
}

export function isConsultaRecusada(status?: string | null): boolean {
  return normalize(status) === CONSULTA_STATUS.RECUSADA;
}

/**
 * "Agendada" para o paciente = ainda vai acontecer: PENDENTE (aguardando o médico)
 * ou ACEITA. RECUSADA, CANCELADA e CONCLUIDA nunca contam como agendadas.
 */
export function isConsultaAgendada(status?: string | null): boolean {
  return isConsultaPendente(status) || isConsultaAceita(status);
}

/** Estados terminais: nenhuma ação adicional é esperada de paciente/médico. */
export function isConsultaEncerrada(status?: string | null): boolean {
  return isConsultaConcluida(status) || isConsultaCancelada(status) || isConsultaRecusada(status);
}

/**
 * @deprecated Desde SA35 (FE-01/FE-02) os dashboards usam `podeMostrarEntrada` de
 * `src/utils/consultaState.ts` (somente ACEITA/EM_ANDAMENTO e link `https:`).
 * Mantida para compatibilidade; não use em telas novas.
 *
 * O botão "Entrar na consulta" só deve aparecer/habilitar quando a consulta
 * foi aceita (ou já concluída, caso ainda faça sentido revisitar a sala) e o
 * meetLink já foi gerado pelo backend (gerado automaticamente ao aceitar).
 */
export function podeEntrarNaConsulta(consulta: { status?: string | null; meetLink?: string | null }): boolean {
  const statusPermiteEntrada = isConsultaAceita(consulta.status) || isConsultaConcluida(consulta.status);
  return statusPermiteEntrada && Boolean(consulta.meetLink);
}

/**
 * Status alvo aceitos pelo PATCH /medicos/me/consultas/:id no campo `status`
 * (contrato confirmado em producao em 2026-07-30; o backend nao aceita mais `acao`).
 */
export const STATUS_MEDICO_ACEITOS: Array<'ACEITA' | 'RECUSADA' | 'CONCLUIDA'> = ['ACEITA', 'RECUSADA', 'CONCLUIDA'];

type ConsultaComHorario = { status?: string | null; dataHora?: string | null; data?: string | null };

/** Horário de início da consulta em ms (UTC), ou null se ausente/inválido. */
export function inicioConsultaMs(consulta: ConsultaComHorario): number | null {
  const raw = consulta.dataHora ?? consulta.data;
  if (!raw) return null;
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Regra do backend (2026-11-15): o médico só conclui consulta ACEITA cujo horário
 * de início já passou; antes disso o PATCH responde 400.
 */
export function podeFinalizarConsulta(consulta: ConsultaComHorario, now: number = Date.now()): boolean {
  if (!isConsultaAceita(consulta.status)) return false;
  const inicio = inicioConsultaMs(consulta);
  return inicio !== null && inicio <= now;
}

/**
 * Só consulta ACEITA é concluída pelo cron depois do horário (PENDENTE sem resposta
 * do médico vira CANCELADA no horário marcado, sem cobrança).
 */
export function aguardandoConclusaoAutomatica(consulta: ConsultaComHorario, now: number = Date.now()): boolean {
  return podeFinalizarConsulta(consulta, now);
}

export const ANTECEDENCIA_MINIMA_CANCELAMENTO_MS = 24 * 60 * 60 * 1000;

/**
 * Regra única de cancelamento do backend (2026-11-15): o paciente não cancela
 * consulta ACEITA com menos de 24h de antecedência; consultas encerradas não são canceláveis.
 */
export function pacientePodeCancelar(consulta: ConsultaComHorario, now: number = Date.now()): boolean {
  if (isConsultaEncerrada(consulta.status)) return false;
  if (!isConsultaAceita(consulta.status)) return true;
  const inicio = inicioConsultaMs(consulta);
  if (inicio === null) return true;
  return inicio - now >= ANTECEDENCIA_MINIMA_CANCELAMENTO_MS;
}
