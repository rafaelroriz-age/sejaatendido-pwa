import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchSaldoMedico,
  fetchRepasses,
  fetchConsultasMedico,
  fetchDadosBancarios,
  solicitarRepasseImediato,
  SaldoMedico,
  Repasse,
  Consulta,
  RepasseImediatoResult,
} from '../services/api';
import Colors, { Font, Space, Radius, Gradients } from '../theme/colors';
import Card from '../components/Card';
import Avatar from '../components/Avatar';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import RepasseStatusBadge from '../components/RepasseStatusBadge';
import Skeleton, { SkeletonCard } from '../components/Skeleton';
import { formatConsultaTime, toSaoPauloYmd, weekDaysSaoPaulo, weekdayIndexSaoPaulo } from '../utils/datetime';
import { formatBRL } from '../utils/format';
import { calcularRepasseImediato, reaisParaCentavos } from '../utils/repasse';
import { isConsultaConcluida, isConsultaPendente } from '../constants/consultaStatus';
import { SEMANA_SEG_DOM_CURTO as DAYS_LABELS } from '../utils/weekdays';
import { useVoltar } from '../hooks/useVoltar';
type Tab = 'semana' | 'historico';

function formatCurrency(value: number): string {
  return formatBRL(value);
}

// Consulta.valor vem do backend em centavos (mesma convenção usada em
// Payment.tsx e BookAppointment.tsx). Formata já convertido para reais.
function formatConsultaValor(valorCentavos?: number): string | null {
  if (typeof valorCentavos !== 'number' || Number.isNaN(valorCentavos)) return null;
  return formatCurrency(valorCentavos / 100);
}

// Cartão fica retido por janela de segurança antifraude (48h) antes de poder
// ser antecipado — o backend responde 400 com `previsaoLiberacao` nesse caso.
// Tratamos separado do erro genérico para exibir a data ao médico, em vez de
// uma mensagem de erro sem contexto.
function getRepasseImediatoErrorMessage(error: unknown): string {
  const anyErr = error as any;
  const payload = anyErr?.response?.data;
  const previsaoLiberacao = payload?.previsaoLiberacao;
  if (previsaoLiberacao) {
    const data = new Date(previsaoLiberacao);
    const dataFormatada = Number.isNaN(data.getTime()) ? previsaoLiberacao : data.toLocaleString('pt-BR');
    return `Este valor está retido por segurança (antifraude) e só pode ser antecipado a partir de ${dataFormatada}.`;
  }
  return 'Não foi possível solicitar o repasse imediato agora. Tente novamente em instantes.';
}

// Diferencia visualmente: aguardando aceite do médico, aceita mas ainda não
// concluída/paga, concluída aguardando pagamento e efetivamente paga. Antes,
// tudo que não era "Pendente" aparecia como "Confirmado", inclusive consultas
// já concluídas e pagas — sem indicar se o valor já entrou no saldo do médico.
function getConsultaPaymentStatus(c: Consulta): { label: string; bg: string; color: string } {
  if (isConsultaPendente(c.status)) {
    return { label: 'Pendente', bg: Colors.warningLight, color: Colors.warning };
  }
  const pago = (c.pagamentoStatus ?? '').toUpperCase() === 'PAGO';
  if (pago) {
    return { label: 'Pago', bg: Colors.successLight, color: Colors.success };
  }
  if (isConsultaConcluida(c.status)) {
    return { label: 'Aguardando pagamento', bg: Colors.infoLight, color: Colors.info };
  }
  return { label: 'Confirmada', bg: Colors.successLight, color: Colors.success };
}

interface AntecipacaoCardProps {
  saldoDisponivel: number;
  taxaPercentual: number | null;
  confirming: boolean;
  loading: boolean;
  errorText: string;
  successResult: RepasseImediatoResult | null;
  onAbrirConfirmacao: () => void;
  onCancelar: () => void;
  onConfirmar: () => void;
}

function AntecipacaoCard({
  saldoDisponivel,
  taxaPercentual,
  confirming,
  loading,
  errorText,
  successResult,
  onAbrirConfirmacao,
  onCancelar,
  onConfirmar,
}: AntecipacaoCardProps) {
  if (successResult) {
    return (
      <Card style={{ marginBottom: Space.lg, backgroundColor: Colors.successLight }}>
        <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.success, display: 'block', marginBottom: 4 }}>Repasse imediato solicitado</span>
<span style={{ fontSize: Font.xs, color: Colors.textSecondary, display: 'block' }}>Taxa retida: {formatCurrency(successResult.taxa)} • Valor líquido a receber: {formatCurrency(successResult.valor_liquido)}</span>
      </Card>
    );
  }

  if (saldoDisponivel <= 0) return null;

  const estimativa = calcularRepasseImediato(reaisParaCentavos(saldoDisponivel), taxaPercentual);

  return (
    <Card style={{ marginBottom: Space.lg }}>
      <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, marginBottom: Space.xs, display: 'block' }}>Repasse imediato</span>
      <span style={{ fontSize: Font.xs, color: Colors.textMuted, display: 'block', marginBottom: Space.md }}>
        O repasse automático ocorre toda segunda-feira, sem taxa de antecipação. Se preferir receber agora, {estimativa ? `é cobrada uma taxa de ${taxaPercentual}% retida pela plataforma.` : 'é cobrada uma taxa retida pela plataforma.'}
      </span>

      {!confirming ? (
        <button
          type="button"
          onClick={onAbrirConfirmacao}
          style={{ backgroundColor: Colors.doctor, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '10px 14px', fontWeight: 700, cursor: 'pointer', fontSize: Font.sm }}
        >
          Solicitar repasse imediato
        </button>
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ fontSize: Font.xs, color: Colors.textSecondary }}>Saldo disponível</span>
            <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textPrimary }}>{formatCurrency(saldoDisponivel)}</span>
          </div>
          {estimativa ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <span style={{ fontSize: Font.xs, color: Colors.textSecondary }}>Taxa ({taxaPercentual}%)</span>
                <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.error }}>- {formatCurrency(estimativa.taxaCentavos / 100)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', marginBottom: Space.md }}>
                <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>Você recebe</span>
                <span style={{ fontSize: Font.sm, fontWeight: 800, color: Colors.textPrimary }}>{formatCurrency(estimativa.liquidoCentavos / 100)}</span>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', marginBottom: Space.md }}>
              <span style={{ fontSize: Font.xs, color: Colors.textSecondary }}>Taxa</span>
              <span style={{ fontSize: Font.xs, fontWeight: 700, color: Colors.textPrimary }}>Taxa definida pela plataforma</span>
            </div>
          )}

          {errorText && (
            <span style={{ fontSize: Font.xs, color: Colors.error, fontWeight: 600, display: 'block', marginBottom: Space.sm }}>{errorText}</span>
          )}

          <div style={{ display: 'flex', gap: Space.sm }}>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirmar}
              style={{ backgroundColor: Colors.doctor, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '10px 14px', fontWeight: 700, cursor: loading ? 'default' : 'pointer', fontSize: Font.sm, opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Processando...' : 'Confirmar solicitação'}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onCancelar}
              style={{ backgroundColor: 'transparent', color: Colors.textSecondary, border: `1px solid ${Colors.border}`, borderRadius: Radius.md, padding: '10px 14px', fontWeight: 600, cursor: 'pointer', fontSize: Font.sm }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function WeekChart({ data }: { data: number[] }) {
  const max = Math.max(...data, 1);
  const today = weekdayIndexSaoPaulo();
  const chartLabel = 'Ganhos por dia da semana: ' + DAYS_LABELS.map((l, i) => `${l} ${formatCurrency(data[i] ?? 0)}`).join(', ');
  return (
    <Card style={{ marginBottom: Space.lg }}>
      <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, marginBottom: Space.md, display: 'block' }}>Ganhos por dia</span>
      <div role="img" aria-label={chartLabel} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: 110 }}>
        {DAYS_LABELS.map((label, i) => {
          const pct = (data[i] ?? 0) / max;
          const barH = Math.max(6, pct * 80);
          const isToday = i === today;
          return (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, justifyContent: 'flex-end' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: Colors.textMuted, marginBottom: 4 }}>{data[i] > 0 ? formatCurrency(data[i]) : ''}</span>
              <div style={{ width: 16, borderRadius: 8, marginBottom: Space.xs, height: barH, backgroundColor: isToday ? Colors.primary : Colors.border }} />
              <span style={{ fontSize: 12, color: isToday ? Colors.primary : Colors.textMuted, fontWeight: isToday ? 700 : 600 }}>{label}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default function Earnings() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const [tab, setTab] = useState<Tab>('semana');
  const [saldo, setSaldo] = useState<SaldoMedico | null>(null);
  const [repasses, setRepasses] = useState<Repasse[]>([]);
  const [consultasSemana, setConsultasSemana] = useState<Consulta[]>([]);
  const [loading, setLoading] = useState(true);
  const [semDadosBancarios, setSemDadosBancarios] = useState(false);
  const [saldoError, setSaldoError] = useState('');
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [antecipacaoConfirmando, setAntecipacaoConfirmando] = useState(false);
  const [antecipacaoLoading, setAntecipacaoLoading] = useState(false);
  const [antecipacaoError, setAntecipacaoError] = useState('');
  const [antecipacaoResultado, setAntecipacaoResultado] = useState<RepasseImediatoResult | null>(null);

  useEffect(() => { loadData(); }, []);

  function abrirConfirmacaoAntecipacao() {
    setAntecipacaoError('');
    setAntecipacaoConfirmando(true);
  }

  function cancelarAntecipacao() {
    setAntecipacaoConfirmando(false);
    setAntecipacaoError('');
  }

  async function confirmarAntecipacao() {
    setAntecipacaoLoading(true);
    setAntecipacaoError('');
    try {
      const resultado = await solicitarRepasseImediato();
      setAntecipacaoResultado(resultado);
      setAntecipacaoConfirmando(false);
      // Atualiza o saldo apos a antecipacao ser processada.
      const saldoAtualizado = await fetchSaldoMedico().catch(() => null);
      if (saldoAtualizado) setSaldo(saldoAtualizado);
    } catch (error) {
      setAntecipacaoError(getRepasseImediatoErrorMessage(error));
    } finally {
      setAntecipacaoLoading(false);
    }
  }

  async function loadData() {
    setLoading(true);
    try {
      // O saldo nunca deve ser mascarado com um fallback de R$ 0,00 silencioso:
      // isso passaria a informacao (errada) de que o medico nao tem nada a receber
      // quando na verdade a chamada falhou. Falhas aqui viram um erro visivel + retry.
      let saldoData: SaldoMedico | null = null;
      let saldoFetchError = '';
      try {
        saldoData = await fetchSaldoMedico();
      } catch {
        saldoFetchError = 'Não foi possível carregar seu saldo agora. Tente novamente em instantes.';
      }

      // Falhas aqui NÃO podem virar "sem dados": registramos o erro para
      // exibir um banner distinto (role="alert").
      const errors: string[] = [];
      const [repassesData, consultasData, dadosBancarios] = await Promise.all([
        fetchRepasses().catch((): Repasse[] => { errors.push('histórico de repasses'); return []; }),
        fetchConsultasMedico().catch((): Consulta[] => { errors.push('consultas da semana'); return []; }),
        fetchDadosBancarios().catch(() => { errors.push('dados bancários'); return null; }),
      ]);
      setLoadErrors(errors);
      const dadosBancariosFalhou = errors.includes('dados bancários');
      setSaldo(saldoData);
      setSaldoError(saldoFetchError);
      setRepasses(repassesData);
      setSemDadosBancarios(!dadosBancariosFalhou && !dadosBancarios?.chavePix);
      // Semana seg–dom no fuso de São Paulo (não no do dispositivo). Cada consulta
      // é atribuída ao dia pela data civil em SP do seu horário.
      const diasDaSemana = weekDaysSaoPaulo();
      setConsultasSemana(consultasData.filter(c => {
        const ymd = toSaoPauloYmd(c.dataHora ?? c.data);
        return ymd !== null && diasDaSemana.includes(ymd);
      }));
    } finally { setLoading(false); }
  }

  function renderSkeleton() {
    return (
      <div style={{ padding: 20 }}>
        <Skeleton height={40} radius={Radius.md} style={{ marginBottom: Space.lg }} />
        <SkeletonCard />
        <Skeleton height={60} radius={Radius.md} style={{ marginBottom: Space.md }} />
        <Skeleton height={60} radius={Radius.md} />
      </div>
    );
  }

  function renderSemana() {
    return (
      <>
        <WeekChart data={saldo?.ganhos_semana ?? [0, 0, 0, 0, 0, 0, 0]} />
        <span style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.md, display: 'block', letterSpacing: -0.3 }}>Consultas da semana</span>
        {consultasSemana.length === 0 ? (
          <EmptyState title="Nenhuma consulta" subtitle="Você ainda não teve consultas esta semana" />
        ) : consultasSemana.map(c => {
          const anyC = c as any;
          const pacienteNome = anyC.paciente?.usuario?.nome || anyC.paciente?.nome || anyC.pacienteNome || anyC.nomePaciente || 'Paciente';
          const horario = formatConsultaTime(c.dataHora ?? c.data);
          const valorFormatado = formatConsultaValor(c.valor);
          const paymentStatus = getConsultaPaymentStatus(c);
          return (
          <Card key={c.id} style={{ marginBottom: Space.md }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Avatar name={pacienteNome} size={40} color={Colors.doctor} />
              <div style={{ flex: 1, marginLeft: Space.md }}>
                <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary, display: 'block' }}>{pacienteNome}</span>
                <span style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 2, display: 'block' }}>{horario}</span>
              </div>
              <div style={{ textAlign: 'right' as const }}>
                {valorFormatado && (
                  <span style={{ fontSize: Font.sm, fontWeight: 800, color: Colors.textPrimary, display: 'block' }}>{valorFormatado}</span>
                )}
                <div style={{ paddingLeft: 8, paddingRight: 8, paddingTop: 2, paddingBottom: 2, borderRadius: Radius.full, marginTop: 4, backgroundColor: paymentStatus.bg, display: 'inline-block' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: paymentStatus.color }}>{paymentStatus.label}</span>
                </div>
              </div>
            </div>
          </Card>
        );
        })}
      </>
    );
  }

  function renderHistorico() {
    if (repasses.length === 0) {
      return <EmptyState title="Sem histórico" subtitle="Nenhum repasse realizado ainda. Os valores serão repassados toda segunda-feira." />;
    }
    const itens = repasses.map(r => (
      <button
        key={r.id}
        type="button"
        onClick={() =>
          // Sempre navega com o id do repasse individual (GET /medicos/me/repasses/:id),
          // nunca com o id do ciclo de repasse. Tambem enviamos o repasse ja carregado
          // via state para a tela de detalhe exibir os dados de imediato.
          navigate('/repasse/' + r.id, { state: { repasse: r } })
        }
        style={{ cursor: 'pointer', width: '100%', background: 'none', border: 'none', padding: 0, textAlign: 'left', fontFamily: 'inherit', display: 'block' }}
      >
        <Card style={{ marginBottom: Space.md }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary, display: 'block', marginBottom: 4 }}>{r.periodo}</span>
              <span style={{ fontSize: Font.lg, fontWeight: 800, color: Colors.textPrimary }}>{formatCurrency(r.valor)}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: Space.md }}>
              <RepasseStatusBadge size="sm" status={r.status} />
              <Icon name="chevron-right" size={20} color={Colors.textMuted} />
            </div>
          </div>
        </Card>
      </button>
    ));
    return (
      <>
        <span style={{ fontSize: Font.xs, color: Colors.textSecondary, display: 'block', marginBottom: Space.md }}>
          Valores já com a taxa da plataforma e o custo do processamento do pagamento descontados. Toque em um repasse para ver a conta.
        </span>
        {itens}
      </>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ background: Gradients.doctorHeader, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800, letterSpacing: -0.3 }}>Meus Ganhos</span>
      </div>

      {saldoError && !loading && (
        <div role="alert" style={{ margin: '12px 20px 0', backgroundColor: Colors.errorLight, border: `1px solid ${Colors.error}`, borderRadius: Radius.md, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, fontSize: 13, color: Colors.error, fontWeight: 600 }}>{saldoError}</span>
          <button type="button" onClick={loadData} style={{ backgroundColor: Colors.error, color: '#fff', border: 'none', borderRadius: Radius.sm, padding: '6px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
            Tentar novamente
          </button>
        </div>
      )}

      {loadErrors.length > 0 && !loading && (
        <div role="alert" style={{ margin: '12px 20px 0', backgroundColor: Colors.errorLight, border: `1px solid ${Colors.error}`, borderRadius: Radius.md, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, fontSize: 13, color: Colors.error, fontWeight: 600 }}>Não foi possível carregar: {loadErrors.join(', ')}. Os dados exibidos podem estar incompletos.</span>
          <button type="button" onClick={loadData} style={{ backgroundColor: Colors.error, color: '#fff', border: 'none', borderRadius: Radius.sm, padding: '6px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
            Tentar novamente
          </button>
        </div>
      )}

      {semDadosBancarios && !loading && (
        <button
          type="button"
          onClick={() => navigate('/bank-details')}
          style={{
            margin: '12px 20px 0', backgroundColor: '#FFF3CD', border: '1px solid #FFC107',
            borderRadius: Radius.md, padding: '12px 16px', display: 'flex',
            alignItems: 'center', gap: 10, cursor: 'pointer', width: 'calc(100% - 40px)',
            textAlign: 'left', fontFamily: 'inherit',
          }}
        >
          <Icon name="landmark" size={20} color="#856404" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#856404' }}>Dados bancários não cadastrados</div>
            <div style={{ fontSize: 12, color: '#856404', marginTop: 2 }}>Cadastre sua chave Pix para receber repasses. Toque aqui.</div>
          </div>
          <Icon name="chevron-right" size={18} color="#856404" />
        </button>
      )}

      <div style={{ display: 'flex', margin: '16px 20px', backgroundColor: Colors.inputBg, borderRadius: Radius.md, padding: 4 }}>
        {(['semana', 'historico'] as Tab[]).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            flex: 1, padding: `${Space.md}px 0`, borderRadius: Radius.sm, border: 'none', cursor: 'pointer',
            backgroundColor: tab === t ? Colors.card : 'transparent',
            color: tab === t ? Colors.textPrimary : Colors.textMuted,
            fontSize: Font.sm, fontWeight: tab === t ? 700 : 600,
            boxShadow: tab === t ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}>{t === 'semana' ? 'Esta semana' : 'Histórico'}</button>
        ))}
      </div>

      <div style={{ padding: 20, paddingTop: Space.lg }}>
        {!loading && !semDadosBancarios && (
          <AntecipacaoCard
            // Nunca o saldo a liberar: esse valor já está no repasse de segunda-feira.
            saldoDisponivel={saldo?.saldo_disponivel_antecipacao ?? 0}
            taxaPercentual={saldo?.taxa_repasse_imediato_percentual ?? null}
            confirming={antecipacaoConfirmando}
            loading={antecipacaoLoading}
            errorText={antecipacaoError}
            successResult={antecipacaoResultado}
            onAbrirConfirmacao={abrirConfirmacaoAntecipacao}
            onCancelar={cancelarAntecipacao}
            onConfirmar={confirmarAntecipacao}
          />
        )}
        {loading ? renderSkeleton() : tab === 'semana' ? renderSemana() : renderHistorico()}
      </div>
    </div>
  );
}
