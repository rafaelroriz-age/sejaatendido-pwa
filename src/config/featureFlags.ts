/**
 * Feature flags de build (Vite). Valem para todos os usuários: não há rollout percentual.
 * Padrão: ligada quando a variável está ausente; só 'false' ou '0' desligam.
 * Exceção: `pagamentoCartao` é opt-in (desligada salvo 'true' ou '1').
 */
export type FeatureFlagName = 'conexaoConsultaEfetiva' | 'pagamentoCartao';

function envFlag(raw: unknown): boolean {
  if (raw === undefined || raw === null) return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === 'false' || v === '0');
}

function envFlagOptIn(raw: unknown): boolean {
  if (raw === undefined || raw === null) return false;
  const v = String(raw).trim().toLowerCase();
  return v === 'true' || v === '1';
}

export function isFeatureEnabled(name: FeatureFlagName): boolean {
  switch (name) {
    case 'conexaoConsultaEfetiva':
      return envFlag(import.meta.env.VITE_FF_CONEXAO);
    case 'pagamentoCartao':
      // Lançamento só com PIX: o cartão volta quando VITE_FF_CARTAO=true.
      return envFlagOptIn(import.meta.env.VITE_FF_CARTAO);
    default:
      return true;
  }
}
