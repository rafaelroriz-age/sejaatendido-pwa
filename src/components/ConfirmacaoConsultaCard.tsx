import { useState } from 'react';
import { confirmarConsulta } from '../services/api';
import { confirmDialog } from '../utils/dialog';
import { handleApiError } from '../utils/errorHandler';
import Colors, { Font, Radius, Space } from '../theme/colors';

/**
 * Faltou presença registrada no app: antes de cancelar, o backend pergunta às duas partes se a
 * consulta aconteceu (RN-055). Uma resposta por pessoa, por isso o "não" pede confirmação.
 */
export default function ConfirmacaoConsultaCard({ consultaId, papel, onRespondida }: {
  consultaId: string;
  papel: 'paciente' | 'medico';
  onRespondida: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function responder(aconteceu: boolean) {
    if (!aconteceu) {
      const ok = await confirmDialog('Confirma que a consulta não aconteceu? Ela pode ser cancelada, sem cobrança.', 'A consulta não aconteceu');
      if (!ok) return;
    }
    setEnviando(true);
    setErro(null);
    try {
      await confirmarConsulta(consultaId, aconteceu);
      onRespondida();
    } catch (error) {
      setErro(handleApiError(error));
    } finally {
      setEnviando(false);
    }
  }

  const botao = { flex: 1, borderRadius: Radius.md, padding: 12, fontWeight: 700, cursor: enviando ? 'not-allowed' : 'pointer', opacity: enviando ? 0.6 : 1 } as const;

  return (
    <div data-testid="confirmacao-consulta" style={{ marginTop: Space.md, backgroundColor: Colors.warningLight, borderRadius: Radius.md, padding: '10px 12px' }}>
      <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>A consulta aconteceu?</div>
      <div style={{ fontSize: Font.xs, color: Colors.textPrimary, marginTop: 4 }}>
        {papel === 'paciente'
          ? 'Não vimos os dois entrarem pelo app. Se ainda estiver em andamento, responda quando terminar. O pagamento só é liberado depois de confirmada.'
          : 'Não vimos os dois entrarem pelo app. Se ainda estiver em andamento, responda quando terminar. Sem resposta de ninguém em 24 horas, ela é cancelada sem cobrança.'}
      </div>
      <div style={{ display: 'flex', gap: Space.sm, marginTop: Space.sm }}>
        <button type="button" disabled={enviando} onClick={() => responder(true)} style={{ ...botao, border: 'none', backgroundColor: Colors.primary, color: '#fff' }}>
          Sim, aconteceu
        </button>
        <button type="button" disabled={enviando} onClick={() => responder(false)} style={{ ...botao, backgroundColor: Colors.card, color: Colors.primary, border: `1px solid ${Colors.primary}` }}>
          Não aconteceu
        </button>
      </div>
      {erro && (
        <div role="alert" style={{ marginTop: 6, fontSize: Font.xs, color: Colors.errorText, fontWeight: 600 }}>{erro}</div>
      )}
    </div>
  );
}
