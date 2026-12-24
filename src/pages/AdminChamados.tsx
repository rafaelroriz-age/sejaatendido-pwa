import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchChamadosAdmin, suporteIndisponivel, TicketResumo, TicketStatus } from '../services/api';
import { handleApiError } from '../utils/errorHandler';
import { CATEGORIA_LABEL, PRIORIDADE_LABEL, STATUS_LABEL_ADMIN } from '../constants/tickets';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import { SkeletonCard } from '../components/Skeleton';
import { AjudaLayout, StatusBadge, SuporteIndisponivel, campoStyle, formatarDataHora } from '../components/AjudaLayout';

const COR_PRIORIDADE: Record<string, string> = { URGENTE: Colors.error, ALTA: Colors.warning, NORMAL: Colors.info, BAIXA: Colors.textSecondary };

/** Fila do suporte (ADMIN): em aberto por padrão, ordenada por urgência e prazo (o backend já ordena). */
export default function AdminChamados() {
  const navigate = useNavigate();
  const [itens, setItens] = useState<TicketResumo[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<TicketStatus | ''>('');
  const [vencidos, setVencidos] = useState(false);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [indisponivel, setIndisponivel] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro('');
    try {
      const r = await fetchChamadosAdmin({ status: status || undefined, vencidos });
      setItens(r.itens);
      setTotal(r.total);
    } catch (e) {
      if (suporteIndisponivel(e)) setIndisponivel(true);
      else setErro(handleApiError(e));
    } finally {
      setLoading(false);
    }
  }, [status, vencidos]);

  useEffect(() => { void carregar(); }, [carregar]);

  if (indisponivel) {
    return <AjudaLayout titulo="Chamados" cor={Colors.admin}><SuporteIndisponivel /><p style={{ fontSize: Font.xs, color: Colors.textSecondary }}>Defina ENABLE_TICKETS=true no Render para ligar a fila.</p></AjudaLayout>;
  }

  return (
    <AjudaLayout titulo="Chamados de suporte" cor={Colors.admin}>
      <div style={{ display: 'flex', gap: Space.md, alignItems: 'center', flexWrap: 'wrap', marginBottom: Space.lg }}>
        <select aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | '')} style={{ ...campoStyle, width: 'auto' }}>
          <option value="">Em aberto</option>
          {(Object.keys(STATUS_LABEL_ADMIN) as TicketStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL_ADMIN[s]}</option>)}
        </select>
        <label style={{ fontSize: Font.sm, color: Colors.textPrimary, display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={vencidos} onChange={(e) => setVencidos(e.target.checked)} /> Só com 1ª resposta vencida
        </label>
        <span style={{ fontSize: Font.xs, color: Colors.textSecondary }}>{total} chamado(s)</span>
      </div>
      {loading && <SkeletonCard />}
      {erro && <div role="alert" style={{ backgroundColor: Colors.errorLight, color: Colors.errorText, borderRadius: Radius.md, padding: Space.md, fontSize: Font.sm }}>{erro}</div>}
      {!loading && !erro && itens.length === 0 && <EmptyState title="Fila vazia" subtitle="Nenhum chamado com esse filtro." />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: Space.md }}>
        {itens.map((t) => (
          <button key={t.id} onClick={() => navigate(`/admin/chamados/${t.id}`)} style={{ all: 'unset', cursor: 'pointer', display: 'block' }} aria-label={`Chamado ${t.protocolo}: ${t.assunto}`}>
            <Card style={{ borderLeft: `4px solid ${COR_PRIORIDADE[t.prioridade] ?? Colors.border}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: Space.sm, alignItems: 'center' }}>
                <span style={{ fontSize: Font.xs, fontWeight: 800, color: COR_PRIORIDADE[t.prioridade] }}>
                  {PRIORIDADE_LABEL[t.prioridade]}{t.vencido ? ' · PRAZO VENCIDO' : ''}
                </span>
                <StatusBadge status={t.status} rotulos={STATUS_LABEL_ADMIN} />
              </div>
              <div style={{ fontSize: Font.md, fontWeight: 700, color: Colors.textPrimary, margin: '6px 0 2px' }}>{t.assunto}</div>
              <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
                {t.protocolo} · {CATEGORIA_LABEL[t.categoria] ?? t.categoria} · {t.usuario?.nome ?? '—'} ({t.usuario?.tipo ?? '—'})
              </div>
              <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
                {t.primeiraRespostaEm ? `Resolução até ${formatarDataHora(t.prazoResolucao)}` : `1ª resposta até ${formatarDataHora(t.prazoPrimeiraResposta)}`}
              </div>
            </Card>
          </button>
        ))}
      </div>
    </AjudaLayout>
  );
}
