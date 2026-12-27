import Colors, { Font, Space, Radius } from '../theme/colors';

export type RepasseStatusSize = 'sm' | 'lg';

/** Rótulo e cores de um status de repasse (concluido | erro | processando | pendente). */
export function getRepasseStatusConfig(status?: string | null) {
  switch (status) {
    case 'concluido':
      return { bg: Colors.successLight, color: Colors.success, label: 'Concluído' };
    case 'erro':
      return { bg: Colors.errorLight, color: Colors.error, label: 'Erro no repasse' };
    case 'processando':
      return { bg: Colors.infoLight, color: Colors.info, label: 'Processando' };
    default:
      return { bg: Colors.warningLight, color: Colors.warning, label: 'Pendente' };
  }
}

/** Badge de status de repasse compartilhado entre Earnings (sm) e RepasseDetail (lg). */
export default function RepasseStatusBadge({ status, size = 'sm' }: { status?: string | null; size?: RepasseStatusSize }) {
  const cfg = getRepasseStatusConfig(status);
  const lg = size === 'lg';
  return (
    <div style={{ display: 'flex', alignItems: 'center', backgroundColor: cfg.bg, padding: lg ? `${Space.sm}px ${Space.lg}px` : '5px 10px', borderRadius: Radius.full, gap: lg ? Space.sm : 6 }}>
      <div style={{ width: lg ? 8 : 6, height: lg ? 8 : 6, borderRadius: 4, backgroundColor: cfg.color }} />
      <span style={{ fontSize: lg ? Font.sm : Font.xs, fontWeight: 700, color: cfg.color }}>{cfg.label}</span>
    </div>
  );
}
