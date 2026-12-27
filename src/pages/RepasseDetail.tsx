import React, { useEffect, useState } from 'react';
import { openExternal } from '../utils/safeUrl';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchRepasseById, Repasse } from '../services/api';
import Colors, { Font, Space, Radius, Gradients } from '../theme/colors';
import Card from '../components/Card';
import Avatar from '../components/Avatar';
import RepasseStatusBadge from '../components/RepasseStatusBadge';
import Skeleton from '../components/Skeleton';
import { formatBRL } from '../utils/format';
import { alertDialog } from '../utils/dialog';
import { maskPixKey } from '../utils/pixKey';
import { useVoltar } from '../hooks/useVoltar';

function formatCurrency(value: number): string {
  return formatBRL(value);
}

export default function RepasseDetail() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  // Quando o usuario chega vindo do Historico (Earnings.tsx), o repasse ja
  // foi carregado na listagem e e enviado via state. Usamos esses dados de
  // imediato para uma exibicao instantanea, e buscamos o detalhe completo em
  // segundo plano via GET /medicos/me/repasses/:id (id do repasse individual).
  const repasseFromState = (location.state as { repasse?: Repasse } | null)?.repasse ?? null;
  const [repasse, setRepasse] = useState<Repasse | null>(repasseFromState);
  const [loading, setLoading] = useState(!repasseFromState);
  const [errorText, setErrorText] = useState('');
  // A chave Pix começa sempre mascarada; volta a mascarar ao trocar de repasse.
  const [chaveRevelada, setChaveRevelada] = useState(false);

  useEffect(() => {
    setChaveRevelada(false);
  }, [id]);

  useEffect(() => {
    if (repasseFromState) {
      // Tenta enriquecer os dados em segundo plano (ex.: lista completa de
      // consultas do ciclo), mas sem exibir erro caso falhe — os dados vindos
      // da listagem ja sao suficientes para a tela.
      refreshInBackground();
    } else {
      loadRepasse();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshInBackground() {
    if (!id) return;
    try {
      const data = await fetchRepasseById(id);
      setRepasse(data);
    } catch {
      // mantem os dados ja exibidos, vindos da listagem
    }
  }

  async function loadRepasse() {
    if (!id) {
      setErrorText('Repasse inválido.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorText('');
    try {
      const data = await fetchRepasseById(id);
      setRepasse(data);
    } catch {
      setRepasse(null);
      setErrorText('Não foi possível carregar os detalhes do repasse. Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  }

  const headerStyle: React.CSSProperties = {
    background: Gradients.doctorHeader,
    padding: '28px 16px 16px', borderRadius: '0 0 20px 20px',
    display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center',
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
        <div style={headerStyle}>
          <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
          <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800, letterSpacing: -0.3 }}>Detalhe do Repasse</span>
        </div>
        <div style={{ padding: 20, paddingTop: Space.lg }}>
          <Skeleton height={120} radius={Radius.lg} style={{ marginBottom: Space.md }} />
          <Skeleton height={80} radius={Radius.lg} style={{ marginBottom: Space.md }} />
          <Skeleton height={60} radius={Radius.md} style={{ marginBottom: Space.md }} />
          <Skeleton height={60} radius={Radius.md} />
        </div>
      </div>
    );
  }

  if (errorText) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
        <div style={headerStyle}>
          <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
          <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800, letterSpacing: -0.3 }}>Detalhe do Repasse</span>
        </div>

        <div style={{ padding: 20, paddingTop: Space.lg }}>
          <Card>
            <p style={{ margin: 0, fontSize: Font.sm, color: Colors.error, fontWeight: 700 }}>{errorText}</p>
            <div style={{ display: 'flex', gap: Space.sm, marginTop: Space.md }}>
              <button
                type="button"
                onClick={loadRepasse}
                style={{ backgroundColor: Colors.primary, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '10px 14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={voltar}
                style={{ backgroundColor: 'transparent', color: Colors.textSecondary, border: `1px solid ${Colors.border}`, borderRadius: Radius.md, padding: '10px 14px', fontWeight: 600, cursor: 'pointer' }}
              >
                Voltar
              </button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={headerStyle}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800, letterSpacing: -0.3 }}>Detalhe do Repasse</span>
      </div>

      <div style={{ padding: 20, paddingTop: Space.lg }}>
        {/* Amount card */}
        <Card style={{ textAlign: 'center' as const, paddingTop: Space.xl, paddingBottom: Space.xl, marginBottom: Space.lg }}>
          <span style={{ fontSize: Font.xs, fontWeight: 600, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block' }}>Valor repassado</span>
          <span style={{ fontSize: Font.xxl, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.xs, marginBottom: Space.md, display: 'block' }}>{repasse?.valor != null ? formatCurrency(repasse.valor) : '—'}</span>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <RepasseStatusBadge size="lg" status={repasse?.status ?? 'pendente'} />
          </div>
        </Card>

        {/* Info rows */}
        <Card style={{ marginBottom: Space.lg }}>
          {[
            ...(repasse?.valor_consulta != null && repasse.descontos != null
              ? [
                  { label: 'Valor da consulta', value: formatCurrency(repasse.valor_consulta), acao: null as React.ReactNode },
                  { label: 'Taxas descontadas (plataforma e pagamento)', value: `- ${formatCurrency(repasse.descontos)}`, acao: null as React.ReactNode },
                ]
              : []),
            { label: 'Período', value: repasse?.periodo ?? '---', acao: null as React.ReactNode },
            { label: 'Data do repasse', value: repasse?.data_repasse ? new Date(repasse.data_repasse).toLocaleDateString('pt-BR') : '---', acao: null as React.ReactNode },
            {
              label: 'Chave Pix destino',
              value: chaveRevelada ? (repasse?.chave_pix_destino || '---') : maskPixKey(repasse?.chave_pix_destino),
              acao: repasse?.chave_pix_destino ? (
                <button
                  type="button"
                  aria-pressed={chaveRevelada}
                  onClick={() => setChaveRevelada(v => !v)}
                  style={{ background: 'none', border: 'none', padding: '2px 0', color: Colors.doctor, fontSize: Font.xs, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  {chaveRevelada ? 'Ocultar chave' : 'Mostrar chave'}
                </button>
              ) : null,
            },
          ].map((row, i, arr) => (
            <React.Fragment key={row.label}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', padding: `${Space.md}px 0`, gap: Space.sm }}>
                <span style={{ fontSize: Font.sm, color: Colors.textSecondary, fontWeight: 600 }}>{row.label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: Space.sm, minWidth: 0 }}>
                  <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary, wordBreak: 'break-all', textAlign: 'right' }}>{row.value}</span>
                  {row.acao}
                </div>
              </div>
              {i < arr.length - 1 && <div style={{ height: 1, backgroundColor: Colors.borderLight }} />}
            </React.Fragment>
          ))}
        </Card>

        {/* Comprovante */}
        {repasse?.status === 'concluido' && repasse.comprovante_url && (
          <button onClick={() => {
            if (!openExternal(repasse?.comprovante_url)) void alertDialog('Comprovante ainda não disponível.');
          }} style={{
            width: '100%', backgroundColor: Colors.doctor, borderRadius: 14, padding: 16, border: 'none',
            cursor: 'pointer', marginBottom: Space.lg, boxShadow: `0 6px 12px ${Colors.doctor}59`,
          }}>
            <span style={{ color: '#fff', fontSize: 15, fontWeight: 700 }}>Ver comprovante</span>
          </button>
        )}

        {/* Consultas list */}
        {(repasse?.consultas?.length ?? 0) > 0 && (
          <>
            <span style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.md, display: 'block', letterSpacing: -0.3 }}>Consultas do período</span>
            {repasse!.consultas!.map(c => (
              <Card key={c.id} style={{ marginBottom: Space.md }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar name={c.paciente} size={38} color={Colors.doctor} />
                  <div style={{ flex: 1, marginLeft: Space.md }}>
                    <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary, display: 'block' }}>{c.paciente}</span>
                    <span style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 2, display: 'block' }}>{c.horario}</span>
                  </div>
                  <span style={{ fontSize: Font.sm, fontWeight: 800, color: Colors.textPrimary }}>{formatCurrency(c.valor)}</span>
                </div>
              </Card>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
