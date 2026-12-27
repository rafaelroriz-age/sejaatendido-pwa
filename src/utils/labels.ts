/**
 * Rótulos pt-BR para valores internos do backend (somente exibição:
 * nunca use estes textos em payloads ou comparações com a API).
 */

/** Fallback legível: "AGUARDANDO_X" -> "Aguardando x". */
export function humanizeFallback(value?: string | null): string {
  const s = (value ?? '').toString().trim().replace(/_+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function lookup(map: Record<string, string>, value?: string | null): string {
  const key = (value ?? '').toString().trim().toUpperCase();
  return map[key] ?? humanizeFallback(value);
}

const STATUS_LABELS: Record<string, string> = {
  // Consulta
  PENDENTE: 'Pendente',
  ACEITA: 'Aceita',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada',
  RECUSADA: 'Recusada',
  // Aprovação de médico / casos de risco
  APROVADO: 'Aprovado',
  REJEITADO: 'Rejeitado',
  BLOQUEADO: 'Bloqueado',
  ATIVO: 'Ativo',
  // Pagamento
  PAGO: 'Pago',
  CONFIRMADO: 'Confirmado',
  AGUARDANDO: 'Aguardando pagamento',
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  RECUSADO: 'Recusado',
  CANCELADO: 'Cancelado',
  EXPIRADO: 'Expirado',
};

export function formatStatusLabel(status?: string | null): string {
  return lookup(STATUS_LABELS, status);
}

const ROLE_LABELS: Record<string, string> = {
  PACIENTE: 'Paciente',
  MEDICO: 'Médico',
  ADMIN: 'Administrador',
};

export function formatRoleLabel(role?: string | null): string {
  return lookup(ROLE_LABELS, role);
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de crédito',
  CARTAO_CREDITO: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  CARTAO_DEBITO: 'Cartão de débito',
  BOLETO: 'Boleto',
};

export function formatPaymentMethodLabel(method?: string | null): string {
  return lookup(PAYMENT_METHOD_LABELS, method);
}
