import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { avaliarChamado, fetchChamado, responderChamado, suporteIndisponivel, TicketDetalhe } from '../services/api';
import { handleApiError, showToast } from '../utils/errorHandler';
import { CATEGORIA_LABEL, STATUS_LABEL } from '../constants/tickets';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Button from '../components/Button';
import Card from '../components/Card';
import { SkeletonCard } from '../components/Skeleton';
import { AjudaLayout, StatusBadge, SuporteIndisponivel, campoStyle, formatarDataHora } from '../components/AjudaLayout';

/** Detalhe do chamado (é o link dos e-mails): conversa, resposta e avaliação do atendimento. */
export default function AjudaChamado() {
  const { id = '' } = useParams();
  const [t, setT] = useState<TicketDetalhe | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [indisponivel, setIndisponivel] = useState(false);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [nota, setNota] = useState(0);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro('');
    try {
      setT(await fetchChamado(id));
    } catch (e) {
      if (suporteIndisponivel(e)) setIndisponivel(true);
      else setErro(handleApiError(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function enviar() {
    if (texto.trim().length < 5) return setErro('Escreva pelo menos 5 letras.');
    setEnviando(true);
    setErro('');
    try {
      await responderChamado(id, texto.trim());
      setTexto('');
      await carregar();
    } catch (e) {
      setErro(handleApiError(e));
    } finally {
      setEnviando(false);
    }
  }

  async function avaliar(n: number) {
    setNota(n);
    try {
      await avaliarChamado(id, n);
      showToast('Obrigado pela avaliação!');
      await carregar();
    } catch (e) {
      setErro(handleApiError(e));
      setNota(0);
    }
  }

  if (indisponivel) return <AjudaLayout titulo="Chamado"><SuporteIndisponivel /></AjudaLayout>;

  return (
    <AjudaLayout titulo="Chamado">
      {loading && <SkeletonCard />}
      {erro && <div role="alert" style={{ backgroundColor: Colors.errorLight, color: Colors.errorText, borderRadius: Radius.md, padding: Space.md, fontSize: Font.sm, marginBottom: Space.md }}>{erro}</div>}
      {t && (
        <>
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm }}>
              <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>Protocolo {t.protocolo}</span>
              <StatusBadge status={t.status} rotulos={STATUS_LABEL} />
            </div>
            <div style={{ fontSize: Font.md, fontWeight: 800, color: Colors.textPrimary, margin: '8px 0 4px' }}>{t.assunto}</div>
            <div style={{ fontSize: Font.xs, color: Colors.textSecondary }}>
              {CATEGORIA_LABEL[t.categoria] ?? t.categoria} · aberto em {formatarDataHora(t.criadoEm)}
            </div>
            {t.status !== 'RESOLVIDO' && t.status !== 'FECHADO' && (
              <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 6 }}>
                {t.primeiraRespostaEm ? `Resolução prevista até ${formatarDataHora(t.prazoResolucao)}` : `Primeira resposta até ${formatarDataHora(t.prazoPrimeiraResposta)}`}
              </div>
            )}
          </Card>

          <div style={{ display: 'flex', flexDirection: 'column', gap: Space.sm, margin: `${Space.lg}px 0` }} aria-label="Conversa">
            {t.mensagens.map((m) => {
              const meu = m.autorTipo === 'USUARIO';
              return (
                <div key={m.id} style={{
                  alignSelf: meu ? 'flex-end' : 'flex-start', maxWidth: '85%', borderRadius: Radius.md, padding: '10px 12px',
                  backgroundColor: meu ? Colors.accent : Colors.card, boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                }}>
                  <div style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>
                    {meu ? 'Você' : m.autorTipo === 'ADMIN' ? 'Suporte SejaAtendido' : 'Sistema'} · {formatarDataHora(m.criadoEm)}
                  </div>
                  <div style={{ fontSize: Font.sm, color: Colors.textPrimary, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{m.mensagem}</div>
                </div>
              );
            })}
          </div>

          {t.status === 'RESOLVIDO' && t.notaAtendimento == null && (
            <Card style={{ marginBottom: Space.lg }}>
              <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary, marginBottom: Space.sm }}>Como foi o atendimento?</div>
              <div role="radiogroup" aria-label="Nota de 1 a 5" style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} role="radio" aria-checked={nota === n} aria-label={`${n} de 5`} onClick={() => void avaliar(n)}
                    style={{ fontSize: 28, background: 'none', border: 'none', cursor: 'pointer', color: n <= nota ? Colors.warning : Colors.border }}>★</button>
                ))}
              </div>
            </Card>
          )}
          {t.notaAtendimento != null && (
            <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginBottom: Space.lg }}>Sua avaliação: {t.notaAtendimento} de 5 ★</div>
          )}

          {t.status !== 'FECHADO' && (
            <>
              <label htmlFor="aj-resp" style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textSecondary }}>
                {t.status === 'RESOLVIDO' ? 'Ainda precisa de ajuda? Responda para reabrir (até 7 dias).' : 'Responder'}
              </label>
              <textarea id="aj-resp" value={texto} maxLength={4000} rows={4} onChange={(e) => setTexto(e.target.value)} style={{ ...campoStyle, marginTop: 6, resize: 'vertical' }} />
              <div style={{ marginTop: Space.md }}>
                <Button title="Enviar resposta" onClick={() => void enviar()} loading={enviando} />
              </div>
            </>
          )}
        </>
      )}
    </AjudaLayout>
  );
}
