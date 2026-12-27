import { useNavigate } from 'react-router-dom';
import Colors, { Font, Space } from '../theme/colors';
import { categoriaSugerida } from '../constants/tickets';

/** "Preciso de ajuda" no card da consulta: abre o chamado já ligado à consulta, com a categoria pelo contexto. */
export default function PrecisoDeAjuda({
  consulta,
  papel,
}: {
  consulta: { id: string; status?: string | null; meetLink?: string | null; dataHora?: string; data?: string };
  papel: 'PACIENTE' | 'MEDICO';
}) {
  const navigate = useNavigate();
  const categoria = categoriaSugerida(papel, { status: consulta.status, meetLink: consulta.meetLink, data: consulta.dataHora ?? consulta.data });
  return (
    <button
      type="button"
      onClick={() => navigate(`/ajuda/novo?consultaId=${encodeURIComponent(consulta.id)}&categoria=${categoria}`)}
      style={{
        display: 'block', margin: `${Space.md}px auto 0`, background: 'none', border: 'none', cursor: 'pointer',
        color: Colors.textSecondary, fontSize: Font.xs, fontWeight: 700, textDecoration: 'underline', fontFamily: 'inherit',
      }}
    >
      Preciso de ajuda com esta consulta
    </button>
  );
}
