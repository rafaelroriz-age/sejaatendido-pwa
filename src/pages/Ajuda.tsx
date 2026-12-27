import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchMeusChamados, suporteIndisponivel, TicketResumo } from '../services/api';
import { handleApiError } from '../utils/errorHandler';
import { CATEGORIA_LABEL, STATUS_LABEL } from '../constants/tickets';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import { SkeletonCard } from '../components/Skeleton';
import { AjudaLayout, AvisoEmergencia, StatusBadge, SuporteIndisponivel, formatarDataHora } from '../components/AjudaLayout';

/** Lista "Meus chamados" do paciente e do médico. */
export default function Ajuda() {
  const navigate = useNavigate();
  const [chamados, setChamados] = useState<TicketResumo[]>([]);
  const [loading, setLoading] = useState(true);
  const [indisponivel, setIndisponivel] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro('');
    try {
      setChamados(await fetchMeusChamados());
      setIndisponivel(false);
    } catch (e) {
      if (suporteIndisponivel(e)) setIndisponivel(true);
      else setErro(handleApiError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  return (
    <AjudaLayout titulo="Ajuda">
      <AvisoEmergencia />
      {indisponivel ? (
        <SuporteIndisponivel />
      ) : (
        <>
          <Button title="Abrir chamado" onClick={() => navigate('/ajuda/novo')} />
          <h3 style={{ fontSize: Font.md, fontWeight: 800, color: Colors.textPrimary, margin: `${Space.xl}px 0 ${Space.md}px` }}>Meus chamados</h3>
          {loading && <SkeletonCard />}
          {erro && (
            <div role="alert" style={{ backgroundColor: Colors.errorLight, color: Colors.errorText, borderRadius: Radius.md, padding: Space.md, fontSize: Font.sm }}>
              {erro}{' '}
              <button onClick={() => void carregar()} style={{ background: 'none', border: 'none', color: Colors.errorText, fontWeight: 800, cursor: 'pointer' }}>Tentar novamente</button>
            </div>
          )}
          {!loading && !erro && chamados.length === 0 && (
            <EmptyState title="Nenhum chamado" subtitle="Quando precisar de ajuda com uma consulta, pagamento ou cadastro, abra um chamado. Você acompanha tudo por aqui." />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: Space.md }}>
            {chamados.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate(`/ajuda/chamados/${t.id}`)}
                style={{ all: 'unset', cursor: 'pointer', display: 'block' }}
                aria-label={`Chamado ${t.protocolo}: ${t.assunto}`}
              >
                <Card>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: Space.sm, alignItems: 'center' }}>
                    <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>{t.protocolo}</span>
                    <StatusBadge status={t.status} rotulos={STATUS_LABEL} />
                  </div>
                  <div style={{ fontSize: Font.md, fontWeight: 700, color: Colors.textPrimary, margin: '6px 0 2px' }}>{t.assunto}</div>
                  <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
                    {CATEGORIA_LABEL[t.categoria] ?? t.categoria} · aberto em {formatarDataHora(t.criadoEm)}
                  </div>
                </Card>
              </button>
            ))}
          </div>
        </>
      )}
    </AjudaLayout>
  );
}
