import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatRoleLabel } from '../utils/labels';
import { getUser, clearAuthSession, User } from '../storage/localStorage';
import { performLogout } from '../utils/logout';
import {
  fetchAdminDashboard,
  fetchMedicosPendentes,
  fetchAdminMedicos,
  aprovarMedico,
  rejeitarMedico,
  definirEspecialidadesMedico,
  definirDisponibilidadeMedico,
  fetchAdminConsultas,
  definirDesfechoConsulta,
  fetchAdminUsuarios,
  deleteAdminUsuario,
  AdminDashboardStats,
  AdminMedico,
  AdminUsuario,
  Consulta,
} from '../services/api';
import { showErrorAlert } from '../utils/errorHandler';
import { alertDialog, confirmDialog, promptDialog } from '../utils/dialog';
import { formatBRL } from '../utils/format';
import { maskCpfPartial } from '../utils/cpf';
import Colors, { Font, Space, Radius } from '../theme/colors';
import Avatar from '../components/Avatar';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { SkeletonCard } from '../components/Skeleton';
import {
  isConsultaAceita,
  isConsultaCancelada,
  isConsultaConcluida,
  isConsultaPendente,
  isConsultaRecusada,
  podeFinalizarConsulta,
} from '../constants/consultaStatus';
import { formatConsultaDate, formatConsultaDateTime } from '../utils/datetime';

const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

type Tab = 'pendentes' | 'medicos' | 'consultas' | 'usuarios';
const TAB_ORDER: Tab[] = ['pendentes', 'medicos', 'consultas', 'usuarios'];
const tabId = (t: Tab) => `admin-tab-${t}`;
const panelId = (t: Tab) => `admin-panel-${t}`;

interface BatchSummary { aprovados: number; falhas: string[]; }

function StatusBadge({ status }: { status?: string }) {
  const s = (status ?? '').toUpperCase();
  let bg: string = Colors.warningLight, color: string = Colors.warning, label = status ?? '—';
  // Status de aprovação de médico (CRM) — não faz parte do enum de Consulta.
  if (s === 'APROVADO' || s === 'ATIVO') { bg = Colors.successLight; color = Colors.success; label = 'Aprovado'; }
  else if (s === 'REJEITADO') { bg = Colors.errorLight; color = Colors.error; label = 'Rejeitado'; }
  // Status oficiais de Consulta (ver src/constants/consultaStatus.ts) têm prioridade sobre os fallbacks textuais abaixo.
  else if (isConsultaAceita(status)) { bg = Colors.successLight; color = Colors.success; label = 'Confirmada'; }
  else if (isConsultaCancelada(status) || isConsultaRecusada(status)) { bg = Colors.errorLight; color = Colors.error; label = 'Cancelada'; }
  else if (isConsultaConcluida(status)) { bg = Colors.infoLight; color = Colors.info; label = 'Concluída'; }
  else if (isConsultaPendente(status)) { bg = Colors.warningLight; color = Colors.warning; label = 'Pendente'; }
  // Fallbacks textuais para valores legados/variações que não seguem o enum.
  else if (s.includes('CONFIRM')) { bg = Colors.successLight; color = Colors.success; label = 'Confirmada'; }
  else if (s.includes('CANCEL') || s.includes('RECUS')) { bg = Colors.errorLight; color = Colors.error; label = 'Cancelada'; }
  else if (s.includes('CONCLU') || s.includes('FINALIZ')) { bg = Colors.infoLight; color = Colors.info; label = 'Concluída'; }
  return (
    <span style={{ backgroundColor: bg, color, fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: Radius.full }}>
      {label}
    </span>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('pendentes');

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [pendentes, setPendentes] = useState<AdminMedico[]>([]);
  const [medicos, setMedicos] = useState<AdminMedico[]>([]);
  const [agendaAberta, setAgendaAberta] = useState<string | null>(null);
  const [agendaDias, setAgendaDias] = useState<number[]>([]);
  const [agendaInicio, setAgendaInicio] = useState('08:00');
  const [agendaFim, setAgendaFim] = useState('18:00');
  const [agendaSlot, setAgendaSlot] = useState(30);
  const [consultas, setConsultas] = useState<Consulta[]>([]);
  const [usuarios, setUsuarios] = useState<AdminUsuario[]>([]);

  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingTab, setLoadingTab] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchSummary | null>(null);

  useEffect(() => {
    async function init() {
      try {
        const [userData, statsData] = await Promise.all([
          getUser(),
          fetchAdminDashboard().catch(() => null),
        ]);
        setUser(userData);
        if (statsData) setStats(statsData);
      } catch (error) {
        showErrorAlert(error, 'Erro ao carregar painel admin');
      } finally {
        setLoadingInit(false);
      }
    }
    init();
  }, []);

  const loadTab = useCallback(async (t: Tab) => {
    setLoadingTab(true);
    try {
      if (t === 'pendentes') setPendentes(await fetchMedicosPendentes());
      else if (t === 'medicos') setMedicos(await fetchAdminMedicos());
      else if (t === 'consultas') setConsultas(await fetchAdminConsultas());
      else if (t === 'usuarios') setUsuarios(await fetchAdminUsuarios());
    } catch (error) {
      const httpStatus = (error as any)?.response?.status;
      if (httpStatus === 401 || httpStatus === 403) {
        await clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }
      showErrorAlert(error, 'Erro ao carregar dados');
    } finally {
      setLoadingTab(false);
    }
  }, [navigate]);

  useEffect(() => { loadTab(tab); }, [tab, loadTab]);

  async function handleLogout() {
    await performLogout();
    navigate('/login', { replace: true });
  }

  async function aprovarEmLote(lista: AdminMedico[]) {
    setBatchSummary(null);
    const results = await Promise.allSettled(lista.map(m => aprovarMedico(m.id)));
    const falhas: string[] = [];
    let aprovados = 0;
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') aprovados++;
      else falhas.push(lista[i].usuario?.nome ?? lista[i].id);
    });
    if (aprovados > 0 && stats) {
      setStats({
        ...stats,
        medicosPendentes: Math.max(0, stats.medicosPendentes - aprovados),
        medicosAprovados: stats.medicosAprovados + aprovados,
      });
    }
    setBatchSummary({ aprovados, falhas });
    setActionId(null);
    await loadTab('pendentes');
  }

  async function handleAprovarTodos() {
    if (pendentes.length === 0) return;
    const confirmed = await confirmDialog(`Aprovar todos os ${pendentes.length} médicos pendentes? Um email será enviado a cada um.`, 'Aprovar todos');
    if (!confirmed) return;
    setActionId('__all__');
    await aprovarEmLote(pendentes);
  }

  function hasCrmValidado(m: AdminMedico): boolean {
    const anyM = m as any;
    const status = String(anyM?.status ?? '').toUpperCase();
    if (anyM?.crmCartaoValidado === true) return true;
    if (anyM?.crmValidado === true) return true;
    if (anyM?.usuario?.crmCartaoValidado === true) return true;
    if (status.includes('CRM_VALIDADO') || status.includes('VALIDADO')) return true;
    return false;
  }

  async function handleAutoAprovarCrmValidado() {
    const candidatos = pendentes.filter(hasCrmValidado);
    if (candidatos.length === 0) return;
    const confirmed = await confirmDialog(`Autoaprovar ${candidatos.length} médico(s) com CRM validado?`, 'Autoaprovar CRM validado');
    if (!confirmed) return;
    setActionId('__crm__');
    await aprovarEmLote(candidatos);
  }

  function handleTabKeyDown(e: React.KeyboardEvent, current: Tab) {
    const i = TAB_ORDER.indexOf(current);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (i + 1) % TAB_ORDER.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TAB_ORDER.length - 1;
    if (next === null) return;
    e.preventDefault();
    const t = TAB_ORDER[next];
    setTab(t);
    document.getElementById(tabId(t))?.focus();
  }

  async function handleDesfecho(id: string, status: 'CONCLUIDA' | 'CANCELADA') {
    const confirmed = status === 'CONCLUIDA'
      ? await confirmDialog('Marcar que a consulta aconteceu? O paciente recebe o aviso para pagar por Pix.', 'A consulta aconteceu')
      : await confirmDialog('Cancelar esta consulta, sem cobrança? Paciente e médico são avisados.', 'A consulta não aconteceu');
    if (!confirmed) return;
    setActionId(id);
    try {
      await definirDesfechoConsulta(id, status);
      setConsultas(cs => cs.map(c => (c.id === id ? { ...c, status } : c)));
    } catch (error) {
      showErrorAlert(error, 'Erro ao atualizar consulta');
    } finally { setActionId(null); }
  }

  async function handleAprovar(id: string) {
    const confirmed = await confirmDialog('Aprovar este médico? Um email será enviado automaticamente.', 'Aprovar médico');
    if (!confirmed) return;
    setActionId(id);
    try {
      await aprovarMedico(id);
      setPendentes(p => p.filter(m => m.id !== id));
      if (stats) setStats({ ...stats, medicosPendentes: Math.max(0, stats.medicosPendentes - 1), medicosAprovados: stats.medicosAprovados + 1 });
      await alertDialog('Médico aprovado! Email enviado ao médico.', 'Sucesso');
    } catch (error) {
      showErrorAlert(error, 'Erro ao aprovar médico');
    } finally { setActionId(null); }
  }

  async function handleRejeitar(id: string) {
    const motivo = await promptDialog('Informe o motivo da rejeição:', 'Rejeitar médico');
    if (!motivo || !motivo.trim()) { await alertDialog('Informe o motivo da rejeição.'); return; }
    const confirmed = await confirmDialog('Rejeitar este médico com o motivo informado?', 'Rejeitar médico');
    if (!confirmed) return;
    setActionId(id);
    try {
      await rejeitarMedico(id, motivo.trim());
      setPendentes(p => p.filter(m => m.id !== id));
      if (stats) setStats({ ...stats, medicosPendentes: Math.max(0, stats.medicosPendentes - 1) });
      await alertDialog('Médico rejeitado.', 'Sucesso');
    } catch (error) {
      showErrorAlert(error, 'Erro ao rejeitar médico');
    } finally { setActionId(null); }
  }

  async function handleDefinirEspecialidade(m: AdminMedico) {
    const valor = await promptDialog(
      'Informe a(s) especialidade(s), separadas por vírgula:',
      'Especialidade do médico',
      (m.especialidades ?? []).join(', '),
    );
    if (valor === null) return;
    const lista = valor.split(',').map(e => e.trim()).filter(Boolean);
    if (!lista.length) { await alertDialog('Informe ao menos uma especialidade.'); return; }
    setActionId(m.id);
    try {
      await definirEspecialidadesMedico(m.id, lista);
      setMedicos(await fetchAdminMedicos());
    } catch (error) {
      showErrorAlert(error, 'Erro ao definir especialidade');
    } finally { setActionId(null); }
  }

  function abrirAgenda(m: AdminMedico) {
    setAgendaAberta(m.id);
    setAgendaDias([]);
  }

  async function salvarAgenda(m: AdminMedico, ativo: boolean) {
    const diasAlvo = ativo ? agendaDias : (m.disponibilidades ?? []).filter(d => d.ativo).map(d => d.diaSemana);
    if (!diasAlvo.length) { await alertDialog(ativo ? 'Marque ao menos um dia da semana.' : 'Este médico não tem dias ativos.'); return; }
    if (ativo && agendaInicio >= agendaFim) { await alertDialog('O horário inicial deve ser anterior ao final.'); return; }
    if (!ativo && !(await confirmDialog('Desativar todos os dias ativos da agenda deste médico? Ele deixa de aparecer para o paciente.', 'Desativar agenda'))) return;
    const itens = diasAlvo.map(diaSemana => {
      const atual = (m.disponibilidades ?? []).find(d => d.diaSemana === diaSemana);
      return ativo
        ? { diaSemana, horaInicio: agendaInicio, horaFim: agendaFim, duracaoSlot: agendaSlot, ativo: true }
        : { diaSemana, horaInicio: atual?.horaInicio ?? '08:00', horaFim: atual?.horaFim ?? '18:00', duracaoSlot: atual?.duracaoSlot ?? 60, ativo: false };
    });
    setActionId(m.id);
    try {
      await definirDisponibilidadeMedico(m.id, itens);
      setMedicos(await fetchAdminMedicos());
      setAgendaAberta(null);
    } catch (error) {
      showErrorAlert(error, 'Erro ao salvar agenda');
    } finally { setActionId(null); }
  }

  async function handleDeleteUsuario(id: string, nome: string) {
    const confirmed = await confirmDialog(`Deletar "${nome}" e todos os dados vinculados?\n\nEsta ação é irreversível.`, 'Deletar usuário');
    if (!confirmed) return;
    setActionId(id);
    try {
      await deleteAdminUsuario(id);
      setUsuarios(u => u.filter(x => x.id !== id));
      await alertDialog('Usuário deletado com sucesso.', 'Sucesso');
    } catch (error) {
      showErrorAlert(error, 'Erro ao deletar usuário');
    } finally { setActionId(null); }
  }

  function formatDate(iso?: string) {
    if (!iso) return '—';
    return formatConsultaDate(iso) || '—';
  }

  function formatDateTime(iso?: string) {
    if (!iso) return '—';
    return formatConsultaDateTime(iso) || '—';
  }

  if (loadingInit) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: Colors.bg }}>
        <div className="spinner--primary spinner" />
      </div>
    );
  }

  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: 'pendentes', label: 'Pendentes', count: stats?.medicosPendentes ?? pendentes.length },
    { key: 'medicos', label: 'Médicos' },
    { key: 'consultas', label: 'Consultas' },
    { key: 'usuarios', label: 'Usuários' },
  ];

  const statCards = stats ? [
    { label: 'Usuários', value: stats.totalUsuarios, icon: 'users' as const, color: Colors.primary, bg: Colors.accent },
    { label: 'Médicos', value: stats.totalMedicos, icon: 'stethoscope' as const, color: Colors.doctor, bg: Colors.doctorLight },
    { label: 'Aprovados', value: stats.medicosAprovados, icon: 'check-circle' as const, color: Colors.success, bg: Colors.successLight },
    { label: 'Pendentes', value: stats.medicosPendentes, icon: 'clock' as const, color: Colors.warning, bg: Colors.warningLight },
    { label: 'Consultas', value: stats.totalConsultas, icon: 'clipboard-list' as const, color: Colors.info, bg: Colors.infoLight },
    { label: 'Receita', value: formatBRL((stats.receitaTotal ?? 0) / 100), icon: 'dollar-sign' as const, color: Colors.success, bg: Colors.successLight },
  ] : [];

  const crmCandidatosCount = pendentes.filter(hasCrmValidado).length;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{
        background: `linear-gradient(135deg, ${Colors.admin}, #9C7CFF)`,
        padding: '28px 20px 20px', borderRadius: `0 0 ${Radius.xl}px ${Radius.xl}px`,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: 600 }}>Painel Admin</div>
            <div style={{ color: '#fff', fontSize: 22, fontWeight: 800, letterSpacing: -0.3, marginTop: 2 }}>{user?.nome || 'Administrador'}</div>
          </div>
          <button onClick={handleLogout} style={{
            backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: Radius.md,
            padding: `${Space.sm}px ${Space.lg}px`, color: '#fff', fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer',
          }}>Sair</button>
        </div>
      </div>

      <div style={{ padding: '20px 16px' }}>
        {statCards.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8, marginBottom: Space.xl, maxWidth: 560, width: '100%', marginLeft: 'auto', marginRight: 'auto' }}>
            {statCards.map(s => (
              <Card key={s.label} style={{ textAlign: 'center', padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}><Icon name={s.icon} color={s.color} size={20} /></div>
                <div style={{ fontSize: Font.lg, fontWeight: 800, color: Colors.textPrimary }}>{s.value}</div>
                <div style={{ fontSize: Font.xs, color: Colors.textSecondary, fontWeight: 600 }}>{s.label}</div>
              </Card>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: Space.lg }}>
          <button
            onClick={() => navigate('/admin/risco')}
            aria-label="Abrir revisão de risco e antifraude"
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.card, borderRadius: Radius.lg, padding: 14, border: `1px solid ${Colors.border}`, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
          >
            <Icon name="alert-triangle" color={Colors.warning} size={18} />
            <span style={{ fontSize: Font.xs + 1, fontWeight: 700, color: Colors.textPrimary }}>Revisão de risco</span>
          </button>
          <button
            onClick={() => navigate('/admin/denylist')}
            aria-label="Abrir lista de bloqueio antifraude"
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.card, borderRadius: Radius.lg, padding: 14, border: `1px solid ${Colors.border}`, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
          >
            <Icon name="lock" color={Colors.error} size={18} />
            <span style={{ fontSize: Font.xs + 1, fontWeight: 700, color: Colors.textPrimary }}>Lista de bloqueio</span>
          </button>
          <button
            onClick={() => navigate('/admin/chamados')}
            aria-label="Abrir fila de chamados de suporte"
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.card, borderRadius: Radius.lg, padding: 14, border: `1px solid ${Colors.border}`, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
          >
            <Icon name="clipboard-list" color={Colors.info} size={18} />
            <span style={{ fontSize: Font.xs + 1, fontWeight: 700, color: Colors.textPrimary }}>Chamados</span>
          </button>
        </div>

        <div role="tablist" aria-label="Seções do painel" style={{ display: 'flex', gap: 4, backgroundColor: Colors.inputBg, borderRadius: Radius.md, padding: 4, marginBottom: Space.lg, overflowX: 'auto' }}>
          {TABS.map(t => (
            <button key={t.key} id={tabId(t.key)} role="tab" aria-selected={tab === t.key} aria-controls={panelId(t.key)} tabIndex={tab === t.key ? 0 : -1} onKeyDown={e => handleTabKeyDown(e, t.key)} onClick={() => setTab(t.key)} style={{
              flex: '0 0 auto', padding: `${Space.sm}px ${Space.md}px`, borderRadius: Radius.sm,
              border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontSize: Font.xs + 1, fontWeight: 700,
              backgroundColor: tab === t.key ? Colors.admin : 'transparent',
              color: tab === t.key ? '#fff' : Colors.textSecondary,
              boxShadow: tab === t.key ? `0 2px 6px ${Colors.admin}66` : 'none',
            }}>
              {t.label}{t.count !== undefined && t.count > 0 ? ` (${t.count})` : ''}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={panelId(tab)} aria-labelledby={tabId(tab)} tabIndex={0}>
        {batchSummary && tab === 'pendentes' && (
          <div
            role={batchSummary.falhas.length > 0 ? 'alert' : 'status'}
            style={{ backgroundColor: batchSummary.falhas.length > 0 ? Colors.errorLight : Colors.successLight, color: batchSummary.falhas.length > 0 ? Colors.error : Colors.success, borderRadius: Radius.md, padding: 12, marginBottom: Space.md, fontSize: Font.xs + 1, fontWeight: 600 }}
          >
            {batchSummary.aprovados} aprovados, {batchSummary.falhas.length} falharam
            {batchSummary.falhas.length > 0 && <>: {batchSummary.falhas.join(', ')}</>}
          </div>
        )}
        {loadingTab ? (
          <><SkeletonCard /><SkeletonCard /></>
        ) : (
          <>
            {tab === 'pendentes' && (
              pendentes.length === 0
                ? <EmptyState title="Nenhum pendente" subtitle="Nenhum médico aguardando aprovação" />
                : <>
                  <button
                    disabled={actionId === '__crm__' || crmCandidatosCount === 0}
                    aria-disabled={actionId === '__crm__' || crmCandidatosCount === 0}
                    onClick={handleAutoAprovarCrmValidado}
                    title={crmCandidatosCount === 0 ? 'Nenhum médico pendente com CRM validado' : undefined}
                    style={{ width: '100%', backgroundColor: Colors.info, borderRadius: Radius.md, padding: 14, border: 'none', color: '#fff', fontSize: 15, fontWeight: 800, cursor: actionId === '__crm__' || crmCandidatosCount === 0 ? 'not-allowed' : 'pointer', marginBottom: Space.sm, opacity: actionId === '__crm__' || crmCandidatosCount === 0 ? 0.6 : 1 }}
                  >
                    {actionId === '__crm__' ? 'Processando...' : crmCandidatosCount === 0 ? 'Autoaprovar CRM validado (nenhum elegível)' : `Autoaprovar CRM validado (${crmCandidatosCount})`}
                  </button>
                  {pendentes.length > 1 && (
                    <button
                      disabled={actionId === '__all__'}
                      onClick={handleAprovarTodos}
                      style={{ width: '100%', backgroundColor: Colors.success, borderRadius: Radius.md, padding: 14, border: 'none', color: '#fff', fontSize: 15, fontWeight: 800, cursor: actionId === '__all__' ? 'not-allowed' : 'pointer', marginBottom: Space.md, opacity: actionId === '__all__' ? 0.6 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    >
                      {actionId === '__all__' ? 'Aprovando...' : <><Icon name="check-circle" size={18} color="#fff" /> Aprovar Todos ({pendentes.length})</>}
                    </button>
                  )}
                  {pendentes.map(m => (
                  <Card key={m.id} style={{ marginBottom: Space.md }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', marginBottom: Space.md }}>
                      <Avatar name={m.usuario?.nome ?? '?'} size={48} color={Colors.admin} />
                      <div style={{ flex: 1, marginLeft: Space.md }}>
                        <div style={{ fontSize: Font.md, fontWeight: 700, color: Colors.textPrimary }}>{m.usuario?.nome ?? '—'}</div>
                        <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>{m.usuario?.email ?? '—'}</div>
                        {m.cpf && <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>CPF: {maskCpfPartial(m.cpf)}</div>}
                        {m.crm && <div style={{ fontSize: Font.xs + 1, color: Colors.admin, marginTop: 2, fontWeight: 700 }}>CRM: {m.crm}</div>}
                        {m.especialidades && m.especialidades.length > 0 && (
                          <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 2 }}>{m.especialidades.join(', ')}</div>
                        )}
                      </div>
                      <StatusBadge status={m.status ?? 'PENDENTE'} />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {actionId === m.id ? (
                        <div style={{ flex: 1, textAlign: 'center', padding: 12 }}><div className="spinner--primary spinner" style={{ margin: '0 auto' }} /></div>
                      ) : (
                        <>
                          <button aria-label={`Aprovar médico ${m.usuario?.nome ?? m.id}`} onClick={() => handleAprovar(m.id)} style={{ flex: 1, backgroundColor: Colors.success, borderRadius: Radius.md, padding: 12, border: 'none', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="check-circle" size={16} color="#fff" /> Aprovar</button>
                          <button aria-label={`Rejeitar médico ${m.usuario?.nome ?? m.id}`} onClick={() => handleRejeitar(m.id)} style={{ flex: 1, backgroundColor: Colors.errorLight, borderRadius: Radius.md, padding: 12, border: 'none', color: Colors.error, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="x-circle" size={16} color={Colors.error} /> Rejeitar</button>
                        </>
                      )}
                    </div>
                  </Card>
                  ))}
                </>
            )}

            {tab === 'medicos' && (
              medicos.length === 0
                ? <EmptyState title="Nenhum médico" subtitle="Nenhum médico cadastrado ainda" />
                : medicos.map(m => (
                  <Card key={m.id} style={{ marginBottom: Space.md }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar name={m.usuario?.nome ?? '?'} size={44} color={Colors.doctor} />
                      <div style={{ flex: 1, marginLeft: Space.md }}>
                        <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>{m.usuario?.nome ?? '—'}</div>
                        <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>{m.usuario?.email ?? '—'}</div>
                        {m.crm && <div style={{ fontSize: Font.xs, color: Colors.doctor, marginTop: 2, fontWeight: 600 }}>CRM: {m.crm}</div>}
                        {m.cpf && <div style={{ fontSize: Font.xs, color: Colors.textMuted, marginTop: 2 }}>CPF: {maskCpfPartial(m.cpf)}</div>}
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    {m.visibilidade && (
                      <div data-testid={`visibilidade-${m.id}`} style={{ marginTop: Space.sm, paddingTop: Space.sm, borderTop: `1px solid ${Colors.border}`, fontSize: Font.xs, color: Colors.textSecondary }}>
                        <div style={{ fontWeight: 700, color: m.visibilidade.visivel ? Colors.success : Colors.warning }}>
                          {m.visibilidade.visivel ? 'Visível ao paciente' : 'Não aparece para o paciente'}
                        </div>
                        <div style={{ marginTop: 2 }}>
                          Especialidade: {(m.especialidades ?? []).length ? (m.especialidades ?? []).join(', ') : 'não informada'} · Agenda ativa: {m.visibilidade.agendaAtiva ? 'sim' : 'não'}
                        </div>
                        {(m.disponibilidades ?? []).filter(d => d.ativo).map(d => (
                          <div key={`${d.diaSemana}-${d.horaInicio}`} style={{ marginTop: 2 }}>
                            {DIAS_SEMANA[d.diaSemana] ?? d.diaSemana}: {d.horaInicio}–{d.horaFim} ({d.duracaoSlot} min)
                          </div>
                        ))}
                        {m.visibilidade.motivos.map(motivo => (
                          <div key={motivo} style={{ marginTop: 2, color: Colors.warning }}>• {motivo}</div>
                        ))}
                        <button
                          type="button"
                          disabled={actionId === m.id}
                          onClick={() => handleDefinirEspecialidade(m)}
                          style={{ marginTop: Space.sm, background: 'none', border: `1px solid ${Colors.doctor}`, color: Colors.doctor, borderRadius: Radius.md, padding: '4px 10px', fontSize: Font.xs, fontWeight: 600, cursor: 'pointer' }}
                        >
                          {(m.especialidades ?? []).length ? 'Alterar especialidade' : 'Definir especialidade'}
                        </button>
                        <button
                          type="button"
                          onClick={() => (agendaAberta === m.id ? setAgendaAberta(null) : abrirAgenda(m))}
                          style={{ marginTop: Space.sm, marginLeft: Space.sm, background: 'none', border: `1px solid ${Colors.doctor}`, color: Colors.doctor, borderRadius: Radius.md, padding: '4px 10px', fontSize: Font.xs, fontWeight: 600, cursor: 'pointer' }}
                        >
                          {agendaAberta === m.id ? 'Fechar agenda' : 'Editar agenda'}
                        </button>
                        {agendaAberta === m.id && (
                          <div data-testid={`agenda-${m.id}`} style={{ marginTop: Space.sm }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {DIAS_SEMANA.map((nome, i) => (
                                <label key={nome} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <input
                                    type="checkbox"
                                    checked={agendaDias.includes(i)}
                                    onChange={e => setAgendaDias(d => (e.target.checked ? [...d, i] : d.filter(x => x !== i)))}
                                  />
                                  {nome.slice(0, 3)}
                                </label>
                              ))}
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: Space.sm, alignItems: 'center' }}>
                              <label>Início <input type="time" value={agendaInicio} onChange={e => setAgendaInicio(e.target.value)} /></label>
                              <label>Fim <input type="time" value={agendaFim} onChange={e => setAgendaFim(e.target.value)} /></label>
                              <label>
                                Consulta{' '}
                                <select value={agendaSlot} onChange={e => setAgendaSlot(Number(e.target.value))}>
                                  {[15, 20, 30, 45, 60].map(n => <option key={n} value={n}>{n} min</option>)}
                                </select>
                              </label>
                            </div>
                            <div style={{ display: 'flex', gap: 8, marginTop: Space.sm }}>
                              <button type="button" disabled={actionId === m.id} onClick={() => salvarAgenda(m, true)}
                                style={{ background: Colors.doctor, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '6px 12px', fontSize: Font.xs, fontWeight: 600, cursor: 'pointer' }}>
                                Salvar horários
                              </button>
                              <button type="button" disabled={actionId === m.id} onClick={() => salvarAgenda(m, false)}
                                style={{ background: 'none', color: Colors.warning, border: `1px solid ${Colors.warning}`, borderRadius: Radius.md, padding: '6px 12px', fontSize: Font.xs, fontWeight: 600, cursor: 'pointer' }}>
                                Desativar agenda
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                ))
            )}

            {tab === 'consultas' && (
              consultas.length === 0
                ? <EmptyState title="Nenhuma consulta" subtitle="Nenhuma consulta no sistema" />
                : consultas.map(c => {
                  const anyC = c as any;
                  const pacNome = anyC.paciente?.usuario?.nome || anyC.pacienteNome || 'Paciente';
                  const medNome = anyC.medico?.usuario?.nome || anyC.medicoNome || 'Médico';
                  // ACEITA com o horário passado espera um desfecho; CANCELADA pode ter sido engano.
                  const aguardaDesfecho = podeFinalizarConsulta(c);
                  const canceladaPassada = isConsultaCancelada(c.status) && new Date(c.data ?? '').getTime() <= Date.now();
                  const ocupado = actionId === c.id;
                  const botao = { flex: 1, border: 'none', borderRadius: Radius.sm, padding: '8px 12px', fontSize: 12, fontWeight: 700, cursor: ocupado ? 'not-allowed' : 'pointer', opacity: ocupado ? 0.5 : 1 } as const;
                  return (
                    <Card key={c.id} style={{ marginBottom: Space.md }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>{pacNome}</div>
                          <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>Dr. {medNome}</div>
                          <div style={{ fontSize: Font.xs, color: Colors.textMuted, marginTop: 2 }}>{formatDateTime(c.data)}</div>
                          {c.motivo && <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 2 }}>{c.motivo}</div>}
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                      {(aguardaDesfecho || canceladaPassada) && (
                        <div style={{ display: 'flex', gap: Space.sm, marginTop: Space.md }}>
                          <button type="button" disabled={ocupado} aria-label={`A consulta de ${pacNome} aconteceu`} onClick={() => handleDesfecho(c.id, 'CONCLUIDA')}
                            style={{ ...botao, backgroundColor: Colors.successLight, color: Colors.successText }}>
                            A consulta aconteceu
                          </button>
                          {aguardaDesfecho && (
                            <button type="button" disabled={ocupado} aria-label={`A consulta de ${pacNome} não aconteceu`} onClick={() => handleDesfecho(c.id, 'CANCELADA')}
                              style={{ ...botao, backgroundColor: Colors.errorLight, color: Colors.errorText }}>
                              Não aconteceu
                            </button>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })
            )}

            {tab === 'usuarios' && (
              usuarios.length === 0
                ? <EmptyState title="Nenhum usuário" subtitle="Nenhum usuário cadastrado" />
                : usuarios.map(u => (
                  <Card key={u.id} style={{ marginBottom: Space.md }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar name={u.nome} size={40} color={u.tipo === 'MEDICO' ? Colors.doctor : u.tipo === 'ADMIN' ? Colors.admin : Colors.primary} />
                      <div style={{ flex: 1, marginLeft: Space.md }}>
                        <div style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textPrimary }}>{u.nome}</div>
                        <div style={{ fontSize: Font.xs + 1, color: Colors.textSecondary, marginTop: 2 }}>{u.email}</div>
                        <div style={{ fontSize: Font.xs, color: Colors.textMuted, marginTop: 2 }}>
                          {formatRoleLabel(u.tipo)}{u.criadoEm ? ` · ${formatDate(u.criadoEm)}` : ''}
                        </div>
                      </div>
                      {u.tipo !== 'ADMIN' && (
                        <button
                          disabled={actionId === u.id}
                          aria-label={`Excluir usuário ${u.nome}`}
                          onClick={() => handleDeleteUsuario(u.id, u.nome)}
                          style={{ backgroundColor: Colors.errorLight, border: 'none', borderRadius: Radius.sm, padding: '6px 12px', color: Colors.error, fontSize: 12, fontWeight: 700, cursor: actionId === u.id ? 'not-allowed' : 'pointer', opacity: actionId === u.id ? 0.5 : 1 }}>
                          {actionId === u.id ? 'Excluindo...' : 'Excluir'}
                        </button>
                      )}
                    </div>
                  </Card>
                ))
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );
}
