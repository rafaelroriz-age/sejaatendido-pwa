import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  atualizarChamadoAdmin, fetchChamadoAdmin, responderChamadoAdmin, TicketDetalhe, TicketStatus,
} from '../services/api';
import { handleApiError } from '../utils/errorHandler';
import { CATEGORIA_LABEL, PRIORIDADE_LABEL, STATUS_LABEL_ADMIN, TRANSICOES_ADMIN } from '../constants/tickets';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Button from '../components/Button';
import Card from '../components/Card';
import { SkeletonCard } from '../components/Skeleton';
import { AjudaLayout, StatusBadge, campoStyle, formatarDataHora } from '../components/AjudaLayout';

/** Atendimento de um chamado (ADMIN): conversa com notas internas, resposta pública/interna e mudança de status. */
export default function AdminChamadoDetalhe() {
  const { id = '' } = useParams();
  const [t, setT] = useState<TicketDetalhe | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [interna, setInterna] = useState(false);
  const [novoStatus, setNovoStatus] = useState<TicketStatus | ''>('');
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro('');
    try {
      setT(await fetchChamadoAdmin(id));
    } catch (e) {
      setErro(handleApiError(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function responder() {
    if (texto.trim().length < 5) return setErro('Escreva pelo menos 5 letras.');
    setEnviando(true);
    setErro('');
    try {
      await responderChamadoAdmin(id, { mensagem: texto.trim(), interna, ...(novoStatus ? { status: novoStatus } : {}) });
      setTexto('');
      setInterna(false);
      setNovoStatus('');
      await carregar();
    } catch (e) {
      setErro(handleApiError(e));
    } finally {
      setEnviando(false);
    }
  }

  async function mudarStatus(status: TicketStatus) {
    setErro('');
    try {
      await atualizarChamadoAdmin(id, { status });
      await carregar();
    } catch (e) {
      setErro(handleApiError(e));
    }
  }

  const proximos = t ? TRANSICOES_ADMIN[t.status] ?? [] : [];

  return (
    <AjudaLayout titulo="Atender chamado" cor={Colors.admin}>
      {loading && <SkeletonCard />}
      {erro && <div role="alert" style={{ backgroundColor: Colors.errorLight, color: Colors.errorText, borderRadius: Radius.md, padding: Space.md, fontSize: Font.sm, marginBottom: Space.md }}>{erro}</div>}
      {t && (
        <>
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm }}>
              <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>{t.protocolo} · {PRIORIDADE_LABEL[t.prioridade]}</span>
              <StatusBadge status={t.status} rotulos={STATUS_LABEL_ADMIN} />
            </div>
            <div style={{ fontSize: Font.md, fontWeight: 800, color: Colors.textPrimary, margin: '8px 0 4px' }}>{t.assunto}</div>
            <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
              {CATEGORIA_LABEL[t.categoria] ?? t.categoria} · {t.usuario?.nome} ({t.usuario?.tipo}) · {t.usuario?.email}
            </div>
            <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
              Aberto {formatarDataHora(t.criadoEm)} · 1ª resposta até {formatarDataHora(t.prazoPrimeiraResposta)} · resolução até {formatarDataHora(t.prazoResolucao)}
              {t.consultaId ? ` · consulta ${t.consultaId}` : ''}
            </div>
            {proximos.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: Space.md }}>
                {proximos.map((s) => (
                  <button key={s} onClick={() => void mudarStatus(s)} style={{ border: `1px solid ${Colors.admin}`, background: Colors.card, color: Colors.admin, borderRadius: Radius.full, padding: '6px 12px', fontSize: Font.xs, fontWeight: 700, cursor: 'pointer' }}>
                    → {STATUS_LABEL_ADMIN[s]}
                  </button>
                ))}
              </div>
            )}
          </Card>

          <div style={{ display: 'flex', flexDirection: 'column', gap: Space.sm, margin: `${Space.lg}px 0` }} aria-label="Conversa">
            {t.mensagens.map((m) => {
              const admin = m.autorTipo === 'ADMIN';
              return (
                <div key={m.id} style={{
                  alignSelf: admin ? 'flex-end' : 'flex-start', maxWidth: '88%', borderRadius: Radius.md, padding: '10px 12px',
                  backgroundColor: m.interna ? Colors.warningLight : admin ? Colors.adminLight : Colors.card, boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                }}>
                  <div style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>
                    {m.interna ? 'NOTA INTERNA · ' : ''}{m.autorTipo === 'USUARIO' ? t.usuario?.nome : m.autorTipo === 'ADMIN' ? 'Suporte' : 'Sistema'} · {formatarDataHora(m.criadoEm)}
                  </div>
                  <div style={{ fontSize: Font.sm, color: Colors.textPrimary, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{m.mensagem}</div>
                </div>
              );
            })}
          </div>

          {t.status !== 'FECHADO' && (
            <>
              <label htmlFor="adm-resp" style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>Responder</label>
              <textarea id="adm-resp" value={texto} rows={5} maxLength={4000} onChange={(e) => setTexto(e.target.value)} style={{ ...campoStyle, marginTop: 6, resize: 'vertical' }} />
              <div style={{ display: 'flex', gap: Space.md, alignItems: 'center', flexWrap: 'wrap', marginTop: Space.sm }}>
                <label style={{ fontSize: Font.sm, display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={interna} onChange={(e) => setInterna(e.target.checked)} /> Nota interna (o usuário não vê)
                </label>
                <select aria-label="Novo status" value={novoStatus} onChange={(e) => setNovoStatus(e.target.value as TicketStatus | '')} style={{ ...campoStyle, width: 'auto' }}>
                  <option value="">Status automático</option>
                  {proximos.map((s) => <option key={s} value={s}>{STATUS_LABEL_ADMIN[s]}</option>)}
                </select>
              </div>
              <div style={{ marginTop: Space.md }}>
                <Button title={interna ? 'Salvar nota' : 'Enviar resposta'} onClick={() => void responder()} loading={enviando} />
              </div>
            </>
          )}
        </>
      )}
    </AjudaLayout>
  );
}
