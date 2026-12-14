import Colors, { Radius } from '../theme/colors';
import { Icon } from './Icon';
import { formatStatusLabel } from '../utils/labels';

export type PaymentResultVariant = 'success' | 'pending' | 'failure';

interface PaymentResultProps {
  variant: PaymentResultVariant;
  syncStatus?: string | null;
  syncError?: string;
  supportCode?: string;
  primaryAction: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
}

const CONFIG: Record<PaymentResultVariant, { iconBg: string; iconColor: string; icon: 'check-circle' | 'clock' | 'x-circle'; title: string; message: string }> = {
  success: {
    iconBg: Colors.successLight,
    iconColor: Colors.success,
    icon: 'check-circle',
    title: 'Pagamento Aprovado!',
    message: 'Seu pagamento foi processado com sucesso. Sua consulta está confirmada.',
  },
  pending: {
    iconBg: '#FFF8E1',
    iconColor: Colors.warning,
    icon: 'clock',
    title: 'Pagamento Pendente',
    message: 'Seu pagamento está aguardando confirmação. Assim que o processamento for concluído, você será notificado.',
  },
  failure: {
    iconBg: '#FFEBEE',
    iconColor: Colors.error,
    icon: 'x-circle',
    title: 'Pagamento Recusado',
    message: 'Seu pagamento não pôde ser processado. Verifique os dados informados e tente novamente.',
  },
};

export function formatPaymentStatusLabel(status?: string | null): string {
  return formatStatusLabel(status);
}

/** Código curto de suporte derivado do consultaId (últimos 8 caracteres, em maiúsculas). Sem consultaId, não há código. */
export function supportCodeFromConsulta(consultaId?: string | null): string | undefined {
  const id = consultaId?.trim();
  if (!id) return undefined;
  return id.slice(-8).toUpperCase();
}

export default function PaymentResultScreen({ variant, syncStatus, syncError, supportCode, primaryAction, secondaryAction }: PaymentResultProps) {
  const cfg = CONFIG[variant];
  const statusLabel = formatPaymentStatusLabel(syncStatus);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', flexDirection: 'column' }}>
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800 }}>Confirmação de Pagamento</span>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ backgroundColor: Colors.card, borderRadius: 24, padding: 32, width: '100%', maxWidth: 400, textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
          <div style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: cfg.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
            <Icon name={cfg.icon} size={40} color={cfg.iconColor} />
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 900, color: Colors.textPrimary, marginBottom: 8 }}>
            {cfg.title}
          </h1>
          <p style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: '22px', marginBottom: 24 }}>
            {cfg.message}
          </p>

          {statusLabel && statusLabel.toUpperCase() !== 'PAGO' && statusLabel.toUpperCase() !== 'CONFIRMADO' && (
            <p style={{ fontSize: 13, color: Colors.textSecondary, marginBottom: 12 }}>
              Última sincronização: <strong>{statusLabel}</strong>
            </p>
          )}

          {syncError && (
            <p style={{ fontSize: 13, color: '#B00020', marginBottom: 12 }} role="alert">
              {syncError}
            </p>
          )}

          {supportCode && (
            <p style={{ fontSize: 12, color: Colors.textSecondary, marginBottom: 12 }}>
              Código de suporte: <strong>{supportCode}</strong>
            </p>
          )}

          <button
            onClick={primaryAction.onClick}
            style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: 18, border: 'none', cursor: 'pointer', color: '#fff', fontSize: 16, fontWeight: 700, marginBottom: 12, boxShadow: `0 6px 12px ${Colors.primary}59` }}
          >
            {primaryAction.label}
          </button>

          {secondaryAction && (
            <button
              onClick={secondaryAction.onClick}
              style={{ width: '100%', backgroundColor: 'transparent', borderRadius: Radius.md, padding: 16, border: `1px solid ${Colors.border}`, cursor: 'pointer', color: Colors.textSecondary, fontSize: 15, fontWeight: 600 }}
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
