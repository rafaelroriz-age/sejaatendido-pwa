import { CSSProperties, ReactNode } from 'react';
import Colors, { Font, Radius, Space } from '../theme/colors';
import { useVoltar } from '../hooks/useVoltar';
import type { TicketStatus } from '../services/api';
import { STATUS_LABEL_ADMIN } from '../constants/tickets';

/** E-mail de contato já usado nas páginas legais; fallback enquanto o suporte por chamados não está ligado. */
export const EMAIL_CONTATO = 'contato@sejaatendido.api.br';

export function AjudaLayout({
  titulo,
  cor = Colors.primary,
  children,
}: {
  titulo: string;
  cor?: string;
  children: ReactNode;
}) {
  const voltar = useVoltar();
  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ backgroundColor: cor, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={voltar} style={{ color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>{titulo}</span>
      </div>
      <div style={{ padding: Space.lg, maxWidth: 720, margin: '0 auto' }}>{children}</div>
    </div>
  );
}

export function SuporteIndisponivel() {
  return (
    <div role="status" style={{ backgroundColor: Colors.infoLight, borderRadius: Radius.md, padding: Space.lg, color: Colors.info, fontSize: Font.sm, lineHeight: '20px' }}>
      Os chamados pelo app ainda não estão disponíveis. Fale com a gente por e-mail:{' '}
      <a href={`mailto:${EMAIL_CONTATO}`} style={{ color: Colors.info, fontWeight: 800 }}>{EMAIL_CONTATO}</a>.
    </div>
  );
}

export function AvisoEmergencia() {
  return (
    <div style={{ backgroundColor: Colors.warningLight, borderRadius: Radius.md, padding: '10px 12px', fontSize: Font.xs, color: Colors.warning, fontWeight: 600, marginBottom: Space.lg }}>
      Em emergência médica não use o app: ligue 192 (SAMU) ou procure um pronto-socorro.
    </div>
  );
}

const COR_STATUS: Record<TicketStatus, { bg: string; fg: string }> = {
  ABERTO: { bg: Colors.infoLight, fg: Colors.info },
  EM_ATENDIMENTO: { bg: Colors.warningLight, fg: Colors.warning },
  AGUARDANDO_USUARIO: { bg: Colors.errorLight, fg: Colors.errorText },
  RESOLVIDO: { bg: Colors.successLight, fg: Colors.successText },
  FECHADO: { bg: Colors.inputBg, fg: Colors.textSecondary },
};

export function StatusBadge({ status, rotulos }: { status: TicketStatus; rotulos: Record<TicketStatus, string> }) {
  const c = COR_STATUS[status] ?? COR_STATUS.ABERTO;
  return (
    <span style={{ backgroundColor: c.bg, color: c.fg, borderRadius: Radius.full, padding: '3px 10px', fontSize: Font.xs, fontWeight: 700, whiteSpace: 'nowrap' }}>
      {rotulos[status] ?? status}
    </span>
  );
}

export const campoStyle: CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: Radius.md,
  border: `1px solid ${Colors.border}`, backgroundColor: Colors.card, fontSize: Font.sm, fontFamily: 'inherit', color: Colors.textPrimary,
};

export const rotuloStyle: CSSProperties = {
  display: 'block', fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary, margin: `${Space.md}px 0 6px`,
};

export function formatarDataHora(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export { STATUS_LABEL_ADMIN };
