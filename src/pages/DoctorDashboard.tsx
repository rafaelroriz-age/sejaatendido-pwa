import { normalizeCrmStatus, readExplicitCrmStatus } from '../utils/crmStatus';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatStatusLabel } from '../utils/labels';
import { getUser, User } from '../storage/localStorage';
import { performLogout } from '../utils/logout';
import { Consulta, fetchConsultasMedico, fetchCrmStatus, fetchDadosBancarios, fetchMedicoPerfil, fetchMinhaDisponibilidade, fetchPerfil, updateConsultaMedico } from '../services/api';
import { showErrorAlert } from '../utils/errorHandler';
import { alertDialog, confirmDialog } from '../utils/dialog';
import { formatConsultaDate, formatConsultaTime, toSaoPauloYmd, todayIsoInSaoPaulo } from '../utils/datetime';
import { isConsultaAceita, isConsultaConcluida, isConsultaPendente, podeFinalizarConsulta } from '../constants/consultaStatus';
import { getConsultaEstado, podeMostrarEntrada } from '../utils/consultaState';
import { EntrarNaConsultaLink, EstadoConsulta, LinkDaSalaMedico } from '../components/ConsultaConexao';
import PrecisoDeAjuda from '../components/PrecisoDeAjuda';
import ConfirmacaoConsultaCard from '../components/ConfirmacaoConsultaCard';
import Colors, { Font, Space, Radius, Gradients } from '../theme/colors';
import Avatar from '../components/Avatar';
import Badge from '../components/Badge';
import Card from '../components/Card';
import { Icon, IconName } from '../components/Icon';

// Mesma cadência do Dashboard do paciente: sincroniza aceite/meetLink sem recarregar
// a página (o banner de link indisponível promete atualização automática).
const CONSULTAS_POLL_INTERVAL_MS = 30000;

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [consultas, setConsultas] = useState<Consulta[]>([]);
  const [loading, setLoading] = useState(true);
  const [crmValidado, setCrmValidado] = useState<boolean | null>(null);
  const [statusCrm, setStatusAprovacao] = useState<'PENDENTE' | 'APROVADO' | 'REJEITADO' | null>(null);
  // O status de aprovação vem do perfil: GET /medicos/me/crm/status só traz a carteirinha.
  const [statusPerfil, setStatusPerfil] = useState<'PENDENTE' | 'APROVADO' | 'REJEITADO' | null>(null);
  const [faltaEspecialidade, setFaltaEspecialidade] = useState(false);
  const [faltaAgenda, setFaltaAgenda] = useState(false);
  // Não impedem aparecer na busca, mas quebram a ponte: sem celular o médico não recebe os
  // avisos por WhatsApp; sem chave Pix o repasse da consulta não é pago.
  const [faltaCelular, setFaltaCelular] = useState(false);
  const [faltaPix, setFaltaPix] = useState(false);
  // Já respondeu "A consulta aconteceu?": falta a outra parte ou o fim do horário; Finalizar daria 409.
  const [respondidas, setRespondidas] = useState<string[]>([]);
  const statusAprovacao = statusPerfil ?? statusCrm;

  async function loadConsultas() {
    try {
      setConsultas(await fetchConsultasMedico());
    } catch (error) {
      showErrorAlert(error, 'Erro ao carregar consultas do médico');
    }
  }

  // O que impede o médico de aparecer na busca. Em caso de erro não mostra aviso (evita alarme falso).
  async function loadVisibilidade() {
    try {
      const medico = await fetchMedicoPerfil();
      setStatusPerfil(medico.aprovado === true ? 'APROVADO' : readExplicitCrmStatus(medico));
      setFaltaEspecialidade(!medico.especialidades?.length);
    } catch { /* aviso é opcional */ }
    try {
      const agenda = await fetchMinhaDisponibilidade();
      setFaltaAgenda(!agenda.some(d => d.ativo));
    } catch { /* aviso é opcional */ }
    try {
      const perfil = await fetchPerfil();
      setFaltaCelular(String(perfil?.telefone ?? '').replace(/\D/g, '').length < 10);
    } catch { /* aviso é opcional */ }
    try {
      const banco = await fetchDadosBancarios('MEDICO');
      setFaltaPix(!String(banco?.chavePix ?? '').trim());
    } catch { /* aviso é opcional */ }
  }

  useEffect(() => {
    void loadVisibilidade();
    async function loadData() {
      setLoading(true);
      try {
        const [userData, consultasData] = await Promise.all([getUser(), fetchConsultasMedico()]);
        setUser(userData);
        setConsultas(consultasData);
        // Fetch CRM status independently (don't block main load on failure)
        fetchCrmStatus()
          .then(s => {
            setCrmValidado(s.crmCartaoValidado);
            setStatusAprovacao(normalizeCrmStatus(s));
          })
          .catch(() => {
            const fallback = userData?.crmCartaoValidado ?? null;
            setCrmValidado(fallback);
            setStatusAprovacao(normalizeCrmStatus({ crmCartaoValidado: fallback }));
          });
      } catch (error) {
        showErrorAlert(error, 'Erro ao carregar consultas do médico');
      } finally {
        setLoading(false);
      }
    }
    loadData();

    // Polling silencioso: aba oculta não consulta; erro passageiro não gera alerta
    // nem apaga a lista já exibida.
    const poll = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      fetchConsultasMedico().then(setConsultas).catch(() => {});
    }, CONSULTAS_POLL_INTERVAL_MS);
    return () => clearInterval(poll);
  }, []);

  async function handleLogout() {
    await performLogout();
    navigate('/login', { replace: true });
  }

  async function handleUpdateConsulta(id: string, acao: 'ACEITA' | 'RECUSADA' | 'CONCLUIDA') {
    if (acao === 'RECUSADA') {
      const confirmed = await confirmDialog('Deseja realmente recusar esta consulta?', 'Recusar consulta');
      if (!confirmed) return;
    }
    if (acao === 'CONCLUIDA') {
      const confirmed = await confirmDialog('Deseja finalizar esta consulta?', 'Finalizar consulta');
      if (!confirmed) return;
    }
    try {
      await updateConsultaMedico(id, acao);
      // Atualização otimista para feedback imediato...
      setConsultas(prev => prev.map(c => c.id === id ? { ...c, status: acao } : c));
      // ...seguida de um refetch para alinhar com o backend. O link da sala é do médico
      // (2026-12-17): ele informa no campo "Link da videochamada" do card.
      void loadConsultas();
    } catch (error) {
      const codigo = (error as { response?: { data?: { codigo?: string } } })?.response?.data?.codigo;
      if (codigo === 'CONFIRMACAO_PENDENTE') {
        // Lista antiga (a pergunta acabou de ser feita) ou resposta dada antes de recarregar a tela.
        await loadConsultas();
        const erro = (error as { response?: { data?: { erro?: string } } }).response?.data?.erro ?? '';
        // Falta registro de presença: a pergunta ainda não foi feita, então o motivo é outro.
        void alertDialog(/não há registro/i.test(erro) ? erro : 'Se o card perguntar "A consulta aconteceu?", responda por lá. Se você já respondeu, não precisa fazer mais nada: a consulta é concluída automaticamente.', 'Aguardando confirmação');
        return;
      }
      showErrorAlert(error, 'Erro ao atualizar consulta');
      // Aceite recusado por falta de WhatsApp: leva direto ao campo que resolve.
      const resposta = (error as { response?: { status?: number; data?: { erro?: string } } })?.response;
      if (resposta?.status === 409 && /cadastre seu whatsapp/i.test(resposta.data?.erro ?? '')) navigate('/profile');
    }
  }

  // A entrada na sala é o CTA único (EntrarNaConsultaLink); sem link válido o médico
  // segue com a conversa da consulta.
  function handleVerConsulta(c: Consulta) {
    navigate(`/chat?consultaId=${c.id}`);
  }

  function formatDate(dateIso: string | undefined) {
    return formatConsultaDate(dateIso);
  }

  function formatHour(dateIso: string | undefined) {
    return formatConsultaTime(dateIso);
  }

  function getPatientName(c: Consulta) {
    const anyConsulta = c as any;
    return anyConsulta.paciente?.nome || anyConsulta.pacienteNome || anyConsulta.nomePaciente || 'Paciente';
  }

  const stats = {
    hoje: consultas.filter(c => toSaoPauloYmd(c.dataHora ?? c.data) === todayIsoInSaoPaulo()).length,
    pendentes: consultas.filter(c => isConsultaPendente(c.status)).length,
    confirmadas: consultas.filter(c => isConsultaAceita(c.status)).length,
  };

  if (loading) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: Colors.bg }}><div role="status" aria-label="Carregando" className="spinner--primary spinner" /></div>;
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{
        background: Gradients.doctorHeader,
        padding: '28px 20px 20px', borderRadius: `0 0 ${Radius.xl}px ${Radius.xl}px`,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: 600 }}>Olá, Dr(a).</div>
            <div style={{ color: '#fff', fontSize: 22, fontWeight: 800, letterSpacing: -0.3, marginTop: 2 }}>{user?.nome || 'Médico'}</div>
          </div>
          <button onClick={handleLogout} style={{
            backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: Radius.md,
            padding: `${Space.sm}px ${Space.lg}px`, color: '#fff', fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer',
          }}>Sair</button>
        </div>

        <div style={{ marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: Radius.full, backgroundColor: statusAprovacao === 'APROVADO' ? Colors.successLight : statusAprovacao === 'REJEITADO' ? Colors.errorLight : Colors.warningLight }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusAprovacao === 'APROVADO' ? Colors.success : statusAprovacao === 'REJEITADO' ? Colors.error : Colors.warning }} />
          <span style={{ fontSize: 12, fontWeight: 800, color: statusAprovacao === 'APROVADO' ? Colors.success : statusAprovacao === 'REJEITADO' ? Colors.error : Colors.warning }}>
            Status: {formatStatusLabel(statusAprovacao ?? 'PENDENTE')}
          </span>
        </div>
      </div>

      {statusAprovacao !== 'REJEITADO' && (faltaEspecialidade || faltaAgenda) && (
        <button
          type="button"
          data-testid="aviso-invisivel"
          onClick={() => navigate(faltaEspecialidade ? '/profile' : '/doctor/schedule')}
          style={{ margin: '12px 20px 0', backgroundColor: '#FFF3CD', border: '1px solid #FFC107', borderRadius: Radius.md, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', width: 'calc(100% - 40px)', textAlign: 'left', fontFamily: 'inherit' }}
        >
          <Icon name="alert-triangle" size={20} color="#856404" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#856404' }}>Você ainda não aparece para os pacientes</div>
            <div style={{ fontSize: 12, color: '#856404', marginTop: 2 }}>
              Falta {[faltaEspecialidade && 'escolher a especialidade no Perfil', faltaAgenda && 'ativar dias na Agenda'].filter(Boolean).join(' e ')}. Toque aqui.
            </div>
          </div>
          <Icon name="chevron-right" size={18} color="#856404" />
        </button>
      )}

      {(faltaCelular || faltaPix) && (
        <button
          type="button"
          data-testid="aviso-cadastro-medico"
          onClick={() => navigate(faltaCelular ? '/profile' : '/bank-details')}
          style={{ margin: '12px 20px 0', backgroundColor: '#FFF3CD', border: '1px solid #FFC107', borderRadius: Radius.md, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', width: 'calc(100% - 40px)', textAlign: 'left', fontFamily: 'inherit' }}
        >
          <Icon name="alert-triangle" size={20} color="#856404" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#856404' }}>Complete seu cadastro</div>
            <div style={{ fontSize: 12, color: '#856404', marginTop: 2 }}>
              Falta {[faltaCelular && 'o celular com DDD no Perfil (avisos por WhatsApp)', faltaPix && 'a chave Pix em Conta (para receber o repasse)'].filter(Boolean).join(' e ')}. Toque aqui.
            </div>
          </div>
          <Icon name="chevron-right" size={18} color="#856404" />
        </button>
      )}

      {statusAprovacao !== 'APROVADO' && (statusAprovacao === 'PENDENTE' || crmValidado === false) && (
        <button
          type="button"
          onClick={() => navigate('/crm-validation')}
          style={{
            margin: '12px 20px 0',
            backgroundColor: '#FFF3CD',
            border: '1px solid #FFC107',
            borderRadius: Radius.md,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            width: 'calc(100% - 40px)',
            textAlign: 'left',
            fontFamily: 'inherit',
          }}
        >
          <Icon name="alert-triangle" size={20} color="#856404" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#856404' }}>{crmValidado ? 'Aguardando aprovação' : 'CRM não validado'}</div>
            <div style={{ fontSize: 12, color: '#856404', marginTop: 2 }}>
              {crmValidado ? 'Carteirinha conferida. Falta o administrador aprovar seu cadastro.' : 'Valide sua carteirinha para receber pacientes. Toque aqui.'}
            </div>
          </div>
          <Icon name="chevron-right" size={18} color="#856404" />
        </button>
      )}

      {statusAprovacao === 'REJEITADO' && (
        <div style={{ margin: '12px 20px 0', backgroundColor: Colors.errorLight, border: `1px solid ${Colors.error}`, borderRadius: Radius.md, padding: '12px 16px' }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: Colors.error }}>Seu CRM foi rejeitado</div>
          <div style={{ fontSize: 12, color: Colors.error, marginTop: 4 }}>Revise seus dados e envie uma nova validação.</div>
        </div>
      )}

      <div style={{ padding: 20 }}>
        {/* Stats */}
        <div style={{ display: 'flex', gap: 8, marginBottom: Space.xl }}>
          {[
            { n: stats.hoje, l: 'Hoje', bg: Colors.doctorLight, icon: 'calendar' as IconName, color: Colors.doctor },
            { n: stats.pendentes, l: 'Pendentes', bg: Colors.warningLight, icon: 'clock' as IconName, color: Colors.warning },
            { n: stats.confirmadas, l: 'Confirmadas', bg: Colors.successLight, icon: 'check-circle' as IconName, color: Colors.success },
          ].map(s => (
            <Card key={s.l} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px' }}><Icon name={s.icon} size={18} color={s.color} /></div>
              <div style={{ fontSize: Font.xl, fontWeight: 800, color: Colors.textPrimary }}>{s.n}</div>
              <div style={{ fontSize: Font.xs, color: Colors.textSecondary, fontWeight: 600, marginTop: 2 }}>{s.l}</div>
            </Card>
          ))}
        </div>

        <h3 style={{ fontSize: Font.lg, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.md + 2, letterSpacing: -0.3 }}>Próximas Consultas</h3>
        {consultas.length === 0 && (
          <div style={{ backgroundColor: Colors.card, borderRadius: Radius.lg, padding: Space.xl, textAlign: 'center', marginBottom: Space.md, boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
            <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>Nenhuma consulta agendada</div>
            <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 4 }}>Quando um paciente agendar, a consulta aparecerá aqui.</div>
          </div>
        )}
        {consultas.map(c => {
          const estado = getConsultaEstado(c.status);
          const mostrarEntrada = podeMostrarEntrada(c);
          return (
          <Card key={c.id} style={{ marginBottom: Space.md }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Space.md }}>
              <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                <Avatar name={getPatientName(c)} size={42} color={Colors.doctor} />
                <div style={{ marginLeft: Space.md }}>
                  <div style={{ fontSize: Font.sm + 1, fontWeight: 700, color: Colors.textPrimary }}>{getPatientName(c)}</div>
                  <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>{c.sintomas ?? c.motivo}</div>
                </div>
              </div>
              {estado.chave === 'DESCONHECIDO' && <Badge status={c.status} />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span style={{ backgroundColor: Colors.inputBg, borderRadius: Radius.sm, padding: '6px 10px', fontSize: Font.xs + 1, fontWeight: 700, color: Colors.textPrimary, marginRight: Space.md }}>{formatHour(c.dataHora ?? c.data)}</span>
              <span style={{ fontSize: Font.xs + 1, color: Colors.textSecondary }}>{formatDate(c.dataHora ?? c.data)}</span>
            </div>
            {estado.chave !== 'DESCONHECIDO' && <EstadoConsulta estado={estado} papel="medico" />}
            {c.confirmacaoPendente && (
              <ConfirmacaoConsultaCard consultaId={c.id} papel="medico" onRespondida={() => { setRespondidas(ids => [...ids, c.id]); void loadConsultas(); }} />
            )}
            {isConsultaAceita(c.status) && !c.confirmacaoPendente && respondidas.includes(c.id) && (
              <div role="status" style={{ marginTop: Space.md, fontSize: Font.xs, color: Colors.textSecondary }}>
                Resposta registrada. A consulta é atualizada automaticamente.
              </div>
            )}
            {/* FE-02: CTA único somente com link https válido em ACEITA/EM_ANDAMENTO. */}
            {mostrarEntrada && <EntrarNaConsultaLink meetLink={c.meetLink} cor={Colors.doctor} corTexto="#fff" consultaId={c.id} papel="medico" />}
            {/* 2026-12-17: o médico cria a sala (Meet, Zoom, Teams) e informa o link aqui. */}
            {(isConsultaPendente(c.status) || isConsultaAceita(c.status)) && (
              <LinkDaSalaMedico
                consultaId={c.id}
                meetLink={c.meetLink}
                onSalvo={(link) => setConsultas(prev => prev.map(x => x.id === c.id ? { ...x, meetLink: link } : x))}
              />
            )}
            <PrecisoDeAjuda consulta={c} papel="MEDICO" />
            <div style={{ display: 'flex', gap: 10, marginTop: Space.md }}>
              {(() => {
                const isPending = isConsultaPendente(c.status);
                const isActive = isConsultaAceita(c.status);
                const isConcluded = isConsultaConcluida(c.status);
                return (
                  <>
                    {!isConcluded && !mostrarEntrada && (
                      <button
                        onClick={() => handleVerConsulta(c)}
                        style={{ flex: 1, backgroundColor: Colors.card, borderRadius: Radius.md, padding: 12, border: `1px solid ${Colors.doctor}`, color: Colors.doctor, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
                      >
                        Ver Consulta
                      </button>
                    )}
                    {isPending && (
                      <>
                        <button onClick={() => handleUpdateConsulta(c.id, 'ACEITA')} style={{ flex: 1, backgroundColor: Colors.successLight, borderRadius: Radius.md, padding: 12, border: 'none', color: Colors.success, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Confirmar</button>
                        <button onClick={() => handleUpdateConsulta(c.id, 'RECUSADA')} style={{ flex: 1, backgroundColor: Colors.errorLight, borderRadius: Radius.md, padding: 12, border: 'none', color: Colors.error, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Recusar</button>
                      </>
                    )}
                    {/* Backend só aceita CONCLUIDA para ACEITA depois do horário de início. */}
                    {isActive && podeFinalizarConsulta(c) && !c.confirmacaoPendente && !respondidas.includes(c.id) && (
                      <button
                        onClick={() => handleUpdateConsulta(c.id, 'CONCLUIDA')}
                        style={{ flex: 1, backgroundColor: Colors.successLight, borderRadius: Radius.md, padding: 12, border: 'none', color: Colors.success, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
                      >
                        Finalizar
                      </button>
                    )}
                    {isConcluded && (
                      <div style={{ flex: 1, backgroundColor: Colors.successLight, borderRadius: Radius.md, padding: 12, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <Icon name="check-circle" size={16} color={Colors.success} />
                        <span style={{ color: Colors.success, fontSize: 14, fontWeight: 700 }}>Concluída</span>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </Card>
          );
        })}

        <h3 style={{ fontSize: Font.lg, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.md + 2, letterSpacing: -0.3 }}>Ações Rápidas</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {[
            { l: 'Agenda', icon: 'calendar' as IconName, color: Colors.doctor, bg: Colors.doctorLight, path: '/doctor/schedule' },
            { l: 'Mensagens', icon: 'message-circle' as IconName, color: Colors.primary, bg: Colors.accent, path: '/chat' },
            { l: 'Ganhos', icon: 'dollar-sign' as IconName, color: Colors.success, bg: Colors.successLight, path: '/earnings' },
            { l: 'Conta', icon: 'landmark' as IconName, color: Colors.info, bg: '#E3F2FD', path: '/bank-details' },
            { l: 'Perfil', icon: 'user' as IconName, color: Colors.warning, bg: Colors.warningLight, path: '/profile' },
            { l: 'Ajuda', icon: 'clipboard-list' as IconName, color: Colors.info, bg: '#E3F2FD', path: '/ajuda' },
          ].map(a => (
            <button key={a.l} type="button" onClick={() => a.path && navigate(a.path)}
              style={{ flex: '1 1 80px', backgroundColor: Colors.card, borderRadius: Radius.lg, padding: Space.lg, textAlign: 'center', cursor: a.path ? 'pointer' : 'default', boxShadow: '0 2px 6px rgba(0,0,0,0.04)', border: 'none', fontFamily: 'inherit' }}
            >
              <div style={{ width: 44, height: 44, borderRadius: Radius.md, backgroundColor: a.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px' }}><Icon name={a.icon} size={20} color={a.color} /></div>
              <div style={{ fontSize: 12, fontWeight: 700, color: Colors.textPrimary }}>{a.l}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
