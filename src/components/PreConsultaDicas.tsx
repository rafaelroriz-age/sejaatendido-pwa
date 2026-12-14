import Colors, { Font, Space } from '../theme/colors';

export const DICAS_PRE_CONSULTA = [
  'Confirme que sua internet está estável.',
  'Escolha um local silencioso e bem iluminado.',
  'Deixe um documento com foto em mãos.',
] as const;

/** Mensagens padronizadas de pré-consulta (Fase 2, FE-3). Texto fixo, sem estado. */
export default function PreConsultaDicas() {
  return (
    <div data-testid="pre-consulta-dicas" style={{ marginTop: Space.sm }}>
      <h4 style={{ margin: 0, fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>Antes de entrar</h4>
      <ul style={{ margin: `${Space.xs}px 0 0`, paddingLeft: Space.lg, fontSize: Font.sm, color: Colors.textSecondary }}>
        {DICAS_PRE_CONSULTA.map(d => (
          <li key={d}>{d}</li>
        ))}
      </ul>
    </div>
  );
}
