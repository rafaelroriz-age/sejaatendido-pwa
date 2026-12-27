export type CrmApprovalStatus = 'PENDENTE' | 'APROVADO' | 'REJEITADO';

interface CrmLike {
  statusAprovacao?: unknown;
  status?: unknown;
  crmCartaoValidado?: unknown;
}

/** Status explícito (statusAprovacao, senão status) ou null se ausente/irreconhecível. */
export function readExplicitCrmStatus(crm: CrmLike | null | undefined): CrmApprovalStatus | null {
  for (const raw of [crm?.statusAprovacao, crm?.status]) {
    const s = String(raw ?? '').trim().toUpperCase();
    if (!s) continue;
    if (s.includes('REJEIT')) return 'REJEITADO';
    if (s.includes('APROV') || s.includes('ATIVO')) return 'APROVADO';
    if (s.includes('PEND')) return 'PENDENTE';
  }
  return null;
}

/**
 * Normaliza o CRM da API. Regra conservadora (backend desde 2026-11-15, commit 52a8f33):
 * a carteira validada não aprova o médico; sem status explícito = PENDENTE (em análise).
 */
export function normalizeCrmStatus(crm: CrmLike | null | undefined): CrmApprovalStatus {
  return readExplicitCrmStatus(crm) ?? 'PENDENTE';
}
