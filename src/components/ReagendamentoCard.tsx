import { useState } from 'react';
import { fetchSlotsReagendamento, reagendarConsulta } from '../services/api';
import { formatConsultaDateTime } from '../utils/datetime';
import { handleApiError } from '../utils/errorHandler';
import Colors, { Font, Radius, Space } from '../theme/colors';

/**
 * ADR-0009: o médico não entrou na consulta dentro da tolerância. Nada é cobrado e o paciente
 * pode remarcar uma vez, num dos próximos horários livres do mesmo médico.
 */
export default function ReagendamentoCard({ consultaId, onReagendada }: { consultaId: string; onReagendada: () => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function verHorarios() {
    setCarregando(true);
    setErro(null);
    try {
      setSlots(await fetchSlotsReagendamento(consultaId));
    } catch (error) {
      setErro(handleApiError(error));
    } finally {
      setCarregando(false);
    }
  }

  async function confirmar(slot: string) {
    setEscolhendo(slot);
    setErro(null);
    try {
      await reagendarConsulta(consultaId, slot);
      onReagendada();
    } catch (error) {
      setErro(handleApiError(error));
    } finally {
      setEscolhendo(null);
    }
  }

  const botao = { border: 'none', borderRadius: Radius.md, padding: 12, fontWeight: 700, cursor: 'pointer', width: '100%' } as const;

  return (
    <div data-testid="reagendamento-card" style={{ marginTop: Space.md, backgroundColor: Colors.warningLight, borderRadius: Radius.md, padding: '10px 12px' }}>
      <div style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textPrimary }}>
        O médico não entrou na consulta. Nada foi cobrado. Você pode remarcar com o mesmo médico.
      </div>
      {slots === null && (
        <button type="button" onClick={verHorarios} disabled={carregando} style={{ ...botao, marginTop: Space.sm, backgroundColor: Colors.primary, color: '#fff' }}>
          {carregando ? 'Buscando horários...' : 'Remarcar consulta'}
        </button>
      )}
      {slots !== null && slots.length === 0 && (
        <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: Space.sm }}>
          Não há horários livres nos próximos dias. Agende outro horário pela busca de médicos.
        </div>
      )}
      {slots !== null && slots.length > 0 && (
        <div style={{ display: 'grid', gap: Space.sm, marginTop: Space.sm }}>
          {slots.map((slot) => (
            <button
              key={slot}
              type="button"
              disabled={escolhendo !== null}
              onClick={() => confirmar(slot)}
              style={{ ...botao, backgroundColor: Colors.card, color: Colors.primary, border: `1px solid ${Colors.primary}` }}
            >
              {escolhendo === slot ? 'Remarcando...' : formatConsultaDateTime(slot)}
            </button>
          ))}
        </div>
      )}
      {erro && (
        <div role="alert" style={{ marginTop: 6, fontSize: Font.xs, color: Colors.errorText, fontWeight: 600 }}>
          {erro}
        </div>
      )}
    </div>
  );
}
