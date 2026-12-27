import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { fetchMedicos, createConsulta, fetchDisponibilidadeMedico, fetchMinhasConsultas, fetchPerfil, Medico } from '../services/api';
import { showErrorAlert } from '../utils/errorHandler';
import { alertDialog } from '../utils/dialog';
import { formatConsultaTime, buildSaoPauloIso, todayIsoInSaoPaulo, addDaysYmd, weekdayIndexOfYmd } from '../utils/datetime';
import { formatBRL } from '../utils/format';
import Colors, { Font, Space, Radius } from '../theme/colors';
import Avatar from '../components/Avatar';
import { useVoltar } from '../hooks/useVoltar';

/** Format a slot for display. Slots from API are ISO timestamps (UTC); "HH:MM" (já em horário local) também é aceito. */
function formatSlotDisplay(slot: string): string {
  if (slot.includes('T')) {
    return formatConsultaTime(slot);
  }
  return slot;
}

function getMedicoNome(m: Medico): string {
  const anyMedico = m as any;
  return m.usuario?.nome || anyMedico.nome || anyMedico.usuarioNome || 'Médico';
}

// Contas de teste criadas em producao (ver docs/processes/agendamento-consulta.md) nao devem
// aparecer para pacientes reais em /book: nomes conhecidos de contas de validacao, o padrao
// gerado "Medico <timestamp>" e o valor de consulta de validacao (R$ 0,10).
const NOMES_MEDICO_TESTE_CONHECIDOS = new Set(['dr. carlos teste', 'dr(a). carlos teste', 'carlos teste']);

// Valor de consulta usado nas contas de teste/validacao (R$ 0,10 em centavos).
// Medico real nao chega a esse valor pela UI: Profile exige R$ 30,00 a R$ 1.500,00
// (MIN_VALOR_CONSULTA_CENTAVOS). Mesmo assim, um valor gravado direto no backend seria
// ocultado aqui (risco registrado em docs/plans/divergencias.md, item 3 Paciente/SA30).
// Usado so para filtrar a listagem; nao altera nenhum valor enviado a API.
const VALOR_CONSULTA_TESTE_CENTAVOS = 10;

function isMedicoDeTeste(m: Medico): boolean {
  if (m.valorConsulta === VALOR_CONSULTA_TESTE_CENTAVOS) return true;
  const nome = getMedicoNome(m).trim();
  if (NOMES_MEDICO_TESTE_CONHECIDOS.has(nome.toLowerCase())) return true;
  return /^medico\s+\d{8,}$/i.test(nome);
}

function getMedicoCandidateIds(m: Medico): string[] {
  const anyMedico = m as any;
  const candidates = [
    m.id,
    m.usuarioId,
    anyMedico.medicoId,
    anyMedico.usuario?.id,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  return [...new Set(candidates)];
}

/** Os 7 dias (YYYY-MM-DD) a partir de "hoje" em São Paulo, independente do fuso do dispositivo. */
export function nextSevenDaysSaoPaulo(now: Date = new Date()): string[] {
  const today = todayIsoInSaoPaulo(now);
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(today, i));
}

/** Instante do slot: ISO da API, ou "HH:MM" interpretado em São Paulo (não no fuso do dispositivo). */
function parseSlotDate(selectedDate: string, slot: string): Date {
  if (slot.includes('T')) return new Date(slot);
  const iso = buildSaoPauloIso(selectedDate, slot);
  return iso ? new Date(iso) : new Date(NaN);
}

function areDatesClose(a?: string, b?: string, toleranceMinutes = 3): boolean {
  if (!a || !b) return false;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (Number.isNaN(ta) || Number.isNaN(tb)) return false;
  return Math.abs(ta - tb) <= toleranceMinutes * 60 * 1000;
}

function formatCurrencyCentavos(value?: number): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'A combinar';
  return formatBRL(Math.max(0, value) / 100);
}

export default function BookAppointment() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const [medicos, setMedicos] = useState<Medico[]>([]);
  const [selectedMedico, setSelectedMedico] = useState<Medico | null>(null);
  const [especialidadeSel, setEspecialidadeSel] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [medicosLoadError, setMedicosLoadError] = useState(false);
  // Dados que faltam no cadastro do paciente para a consulta funcionar de ponta a ponta:
  // CPF (o Pix do ASAAS não é criado sem ele) e celular (avisos por WhatsApp). Falha ao ler
  // o perfil não bloqueia o agendamento.
  const [cadastroFaltando, setCadastroFaltando] = useState<string[]>([]);

  const dates = nextSevenDaysSaoPaulo();

  const loadMedicos = useCallback(() => {
    setMedicosLoadError(false);
    return fetchMedicos()
      .then(setMedicos)
      .catch(e => { setMedicosLoadError(true); showErrorAlert(e, 'Erro ao carregar médicos'); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadMedicos();
  }, [loadMedicos]);

  useEffect(() => {
    let ativo = true;
    Promise.resolve()
      .then(() => fetchPerfil())
      .then((perfil) => {
        if (!ativo || !perfil) return;
        const falta: string[] = [];
        if (String(perfil.cpf ?? '').replace(/\D/g, '').length !== 11) falta.push('CPF');
        if (String(perfil.telefone ?? '').replace(/\D/g, '').length < 10) falta.push('celular com DDD');
        setCadastroFaltando(falta);
      })
      .catch(() => { /* sem perfil: o backend e a tela de pagamento ainda orientam */ });
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    async function loadDisponibilidade() {
      if (!selectedMedico || !selectedDate) {
        setAvailableSlots([]);
        setAvailabilityError(false);
        return;
      }
      setAvailabilityLoading(true);
      setAvailabilityError(false);
      try {
        const slots = await fetchDisponibilidadeMedico(getMedicoCandidateIds(selectedMedico), selectedDate);
        setAvailableSlots(slots);
        if (selectedTime && !slots.includes(selectedTime)) setSelectedTime(null);
      } catch (error) {
        setAvailableSlots([]);
        setAvailabilityError(true);
        showErrorAlert(error, 'Erro ao consultar disponibilidade');
      } finally {
        setAvailabilityLoading(false);
      }
    }

    loadDisponibilidade();
  }, [selectedMedico, selectedDate]);

  async function findRecentlyCreatedConsulta(expectedIso: string, medicoIds: string[]) {
    try {
      const consultas = await fetchMinhasConsultas();
      return consultas.find((c) => {
        const consultaMedicoId = String(c.medicoId ?? c.medico?.id ?? c.medico?.usuarioId ?? '');
        return medicoIds.includes(consultaMedicoId)
          && areDatesClose(c.dataHora ?? c.data, expectedIso);
      }) ?? null;
    } catch {
      return null;
    }
  }

  async function handleConfirm() {
    // Guarda extra contra clique duplo/concorrência, além do `disabled` do botão.
    if (submitting) return;
    if (cadastroFaltando.length > 0) {
      await alertDialog(`Antes de agendar, complete seu cadastro no Perfil: ${cadastroFaltando.join(' e ')}.`);
      navigate('/profile');
      return;
    }
    if (!selectedMedico || !selectedDate || !selectedTime) { await alertDialog('Selecione médico, data e horário'); return; }
    if (availabilityError) {
      await alertDialog('Não foi possível validar a disponibilidade do médico. Tente novamente em instantes.');
      return;
    }
    if (!availableSlots.includes(selectedTime)) { await alertDialog('Este horário não está mais disponível. Escolha outro.'); return; }

    const selectedSlotDate = parseSlotDate(selectedDate, selectedTime);
    if (selectedSlotDate.getTime() <= Date.now()) {
      await alertDialog('Selecione um horário futuro para concluir o agendamento.');
      return;
    }

    // Build ISO dataHora: API slots are already ISO; slots "HH:MM"
    let dataHora: string;
    if (selectedTime.includes('T')) {
      dataHora = selectedTime;
    } else {
      const iso = buildSaoPauloIso(selectedDate, selectedTime);
      if (!iso) { await alertDialog('Horário inválido. Escolha outro.'); return; }
      dataHora = iso;
    }

    const motivoLimpo = motivo.trim();
    if (motivoLimpo && motivoLimpo.length < 3) {
      await alertDialog('Descreva o motivo com pelo menos 3 letras ou deixe o campo em branco.');
      return;
    }

    setSubmitting(true);
    try {
      const candidateIds = getMedicoCandidateIds(selectedMedico);
      let consulta: Awaited<ReturnType<typeof createConsulta>> | null = null;
      let lastError: unknown = null;

      for (const medicoId of candidateIds) {
        try {
          consulta = await createConsulta({ medicoId, dataHora, sintomas: motivoLimpo || 'Consulta geral' });
          break;
        } catch (error) {
          lastError = error;
          if (!axios.isAxiosError(error)) break;
          const status = error.response?.status;
          const msg = String((error.response?.data as Record<string, string> | undefined)?.erro || (error.response?.data as Record<string, string> | undefined)?.message || '').toLowerCase();
          const doctorIdMismatch = status === 404 || (status === 400 && msg.includes('médico') && msg.includes('não encontrado'));
          if (!doctorIdMismatch) break;
        }
      }

      if (!consulta) {
        const maybeCreated = await findRecentlyCreatedConsulta(dataHora, candidateIds);
        if (maybeCreated) {
          consulta = maybeCreated;
        } else {
          throw lastError ?? new Error('Não foi possível criar consulta para o médico selecionado.');
        }
      }

      // Nao redireciona direto para /payment: o backend so permite criar pagamento
      // quando a consulta esta CONCLUIDA (regra de negocio pos-atendimento), o que
      // so acontece minutos depois do horario marcado. O Dashboard mostra o botao
      // "Pagar consulta" automaticamente assim que isso acontecer.
      navigate('/dashboard', { state: { bookingConfirmed: true } });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const msg = (error.response?.data as Record<string, string> | undefined)?.message
          ?? (error.response?.data as Record<string, string> | undefined)?.erro
          ?? '';
        const msgLower = msg.toLowerCase();
        // Backend responde 400 { erro: "Horário já ocupado" } tanto para colisão de
        // timestamp idêntico quanto para sobreposição de intervalo; 409 é tratado da
        // mesma forma por segurança (compatibilidade com versões antigas da API).
        const isHorarioOcupado = status === 409
          || (status === 400 && (msgLower.includes('ocupado') || msgLower.includes('já ocupado') || msgLower.includes('sobrep')));

        if (isHorarioOcupado) {
          const maybeCreated = await findRecentlyCreatedConsulta(dataHora, getMedicoCandidateIds(selectedMedico));
          if (maybeCreated) {
            navigate('/dashboard', { state: { bookingConfirmed: true } });
            return;
          }
          await alertDialog(msg || 'Horário já ocupado. Escolha outro horário — a lista de horários disponíveis foi atualizada.');
          setSelectedTime(null);
          if (selectedMedico && selectedDate) {
            setAvailabilityLoading(true);
            try {
              const slots = await fetchDisponibilidadeMedico(getMedicoCandidateIds(selectedMedico), selectedDate);
              setAvailableSlots(slots);
            } catch {
              // Se o refresh de horários falhar, o usuário ainda pode tentar novamente manualmente.
            } finally {
              setAvailabilityLoading(false);
            }
          }
          return;
        }

        if (status === 400) {
          await alertDialog(msg || 'Não foi possível agendar. Verifique se o médico tem CRM validado.');
          return;
        }
      }
      showErrorAlert(error, 'Erro ao agendar consulta');
    }
    finally { setSubmitting(false); }
  }

  function formatDateShort(ymd: string) {
    const dias = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
    return { dia: dias[weekdayIndexOfYmd(ymd)], num: ymd.slice(8, 10), mes: ymd.slice(5, 7) };
  }

  if (loading) return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: Colors.bg }}><div className="spinner--primary spinner" /><p style={{ marginTop: 12, color: Colors.textSecondary }}>Carregando médicos...</p></div>;

  const currentStep = selectedMedico ? (selectedDate && selectedTime ? 3 : 2) : 1;
  const todosVisiveis = medicos.filter(m => !isMedicoDeTeste(m));
  // Especialidade primeiro: o paciente escolhe a especialidade e só então vê os médicos dela.
  // Médico antigo sem especialidade vale como Clínica Geral (igual ao backend).
  const especialidadesDoMedico = (m: Medico): string[] => {
    const lista = (m.especialidades?.length ? m.especialidades : m.especialidade ? [m.especialidade] : [])
      .map(e => e.trim()).filter(Boolean);
    return lista.length ? lista : ['Clínica Geral'];
  };
  const especialidadesDisponiveis = Array.from(new Set(todosVisiveis.flatMap(especialidadesDoMedico)))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // Só uma especialidade na lista: não há o que escolher, segue direto para os médicos.
  const especialidadeAtiva = especialidadeSel ?? (especialidadesDisponiveis.length === 1 ? especialidadesDisponiveis[0] : null);
  const medicosVisiveis = especialidadeAtiva
    ? todosVisiveis.filter(m => especialidadesDoMedico(m).includes(especialidadeAtiva))
    : [];

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{
        background: `linear-gradient(135deg, ${Colors.gradientStart}, ${Colors.gradientEnd})`,
        padding: '28px 16px 16px', borderRadius: `0 0 ${Radius.xl}px ${Radius.xl}px`,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800, letterSpacing: -0.3 }}>Agendar Consulta</span>
      </div>

      {/* Stepper */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: `${Space.lg}px ${Space.xl}px`, backgroundColor: Colors.card,
        margin: '0 20px', marginTop: -12, borderRadius: Radius.lg,
        boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
      }}>
        {['Médico', 'Data / Hora', 'Confirmar'].map((label, i) => {
          const step = i + 1; const active = step <= currentStep;
          return (
            <React.Fragment key={label}>
              {i > 0 && <div style={{ flex: 1, height: 2, backgroundColor: active ? Colors.primary : Colors.border, margin: '0 4px', marginBottom: 18 }} />}
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: active ? Colors.primary : Colors.inputBg, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${active ? Colors.primary : Colors.border}`, margin: '0 auto' }}>
                  <span style={{ fontSize: Font.sm, fontWeight: 700, color: active ? '#fff' : Colors.textMuted }}>{step}</span>
                </div>
                <span style={{ fontSize: 12, color: active ? Colors.primary : Colors.textMuted, fontWeight: 600, marginTop: 4, display: 'block' }}>{label}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <div style={{ padding: 20 }}>
        {cadastroFaltando.length > 0 && (
          <button
            type="button"
            data-testid="cadastro-incompleto"
            onClick={() => navigate('/profile')}
            style={{ width: '100%', textAlign: 'left', backgroundColor: '#FFF3CD', border: '1px solid #FFC107', borderRadius: Radius.md, padding: '12px 16px', cursor: 'pointer', fontFamily: 'inherit', marginTop: Space.md }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: '#856404' }}>Complete seu cadastro para agendar</div>
            <div style={{ fontSize: 12, color: '#856404', marginTop: 2 }}>
              Falta {cadastroFaltando.join(' e ')} no Perfil. O CPF é exigido para o pagamento por Pix e o celular para os avisos da consulta. Toque aqui.
            </div>
          </button>
        )}
        {!medicosLoadError && especialidadesDisponiveis.length > 1 && (
          <>
            <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.lg, marginBottom: Space.md, letterSpacing: -0.3 }}>Escolha a Especialidade</h4>
            <div role="group" aria-label="Especialidade" style={{ display: 'flex', gap: Space.sm, flexWrap: 'wrap', marginBottom: Space.md }}>
              {especialidadesDisponiveis.map(e => {
                const sel = especialidadeAtiva === e;
                return (
                  <button key={e} type="button" data-testid={`especialidade-option-${e}`} aria-pressed={sel}
                    onClick={() => { setEspecialidadeSel(e); setSelectedMedico(null); setSelectedDate(null); setSelectedTime(null); }}
                    style={{ padding: '8px 14px', borderRadius: Radius.lg, border: `2px solid ${sel ? Colors.primary : Colors.border}`, backgroundColor: sel ? Colors.primary : Colors.card, color: sel ? '#fff' : Colors.textPrimary, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}
                  >{e}</button>
                );
              })}
            </div>
          </>
        )}
        {(especialidadeAtiva || medicosLoadError || todosVisiveis.length === 0) && (
        <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.lg, marginBottom: Space.md, letterSpacing: -0.3 }}>Escolha o Médico</h4>
        )}
        {medicosLoadError ? (
          <div role="alert" data-testid="erro-medicos" style={{ fontSize: 13, color: Colors.error, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1 }}>Não foi possível carregar a lista de médicos. Volte e tente novamente em instantes.</span>
            <button type="button" onClick={() => { loadMedicos(); }} style={{ backgroundColor: Colors.error, color: '#fff', border: 'none', borderRadius: Radius.sm, padding: '6px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
              Tentar novamente
            </button>
          </div>
        ) : !especialidadeAtiva && todosVisiveis.length > 0 ? (
          <div data-testid="escolha-especialidade" role="status" style={{ fontSize: 13, color: Colors.textMuted, marginBottom: 12 }}>
            Escolha a especialidade para ver os médicos disponíveis.
          </div>
        ) : medicosVisiveis.length === 0 ? (
          <div data-testid="sem-medicos" role="status" style={{ fontSize: 13, color: Colors.textMuted, marginBottom: 12 }}>
            Nenhum médico disponível para agendamento no momento. Tente novamente mais tarde.
          </div>
        ) : null}
        <div style={{ display: 'flex', gap: Space.md, overflowX: 'auto', paddingBottom: 8 }}>
          {medicosVisiveis.map(m => {
            const sel = selectedMedico?.id === m.id;
            const nomeMedico = getMedicoNome(m);
            return (
              <button key={m.id} type="button" data-testid={`medico-option-${m.id}`} onClick={() => setSelectedMedico(m)}
                style={{ minWidth: 130, backgroundColor: sel ? Colors.accent : Colors.card, borderRadius: Radius.lg, padding: Space.lg, textAlign: 'center', border: `2px solid ${sel ? Colors.primary : Colors.border}`, cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,0.04)', flexShrink: 0, fontFamily: 'inherit' }}
              >
                <Avatar name={nomeMedico} size={52} color={sel ? Colors.primary : Colors.textMuted} style={{ margin: '0 auto' }} />
                <div style={{ fontSize: Font.xs + 1, fontWeight: 700, color: sel ? Colors.primary : Colors.textPrimary, marginTop: Space.sm, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Dr(a). {nomeMedico}</div>
                <div style={{ fontSize: 12, color: sel ? Colors.primaryDark : Colors.textSecondary, marginTop: 2 }}>{especialidadesDoMedico(m)[0]}</div>
                <div style={{ fontSize: 12, color: sel ? Colors.primaryDark : Colors.textSecondary, marginTop: 2, fontWeight: 700 }}>
                  Consulta: {formatCurrencyCentavos(m.valorConsulta)}
                </div>
              </button>
            );
          })}
        </div>

        <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.lg, marginBottom: Space.md, letterSpacing: -0.3 }}>Data</h4>
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 8 }}>
          {dates.map(iso => {
            const f = formatDateShort(iso);
            const sel = selectedDate === iso;
            return (
              <button key={iso} type="button" data-testid={`data-option-${iso}`} onClick={() => setSelectedDate(iso)}
                style={{ minWidth: 64, backgroundColor: sel ? Colors.primary : Colors.card, borderRadius: Radius.md, padding: '14px 16px', textAlign: 'center', border: `2px solid ${sel ? Colors.primary : Colors.border}`, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: sel ? '#fff' : Colors.textSecondary }}>{f.dia}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: sel ? '#fff' : Colors.textPrimary, margin: '2px 0' }}>{f.num}</div>
                <div style={{ fontSize: 12, color: sel ? '#fff' : Colors.textSecondary, fontWeight: 600 }}>{f.mes}</div>
              </button>
            );
          })}
        </div>

        <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.lg, marginBottom: Space.md, letterSpacing: -0.3 }}>Horário</h4>
        {!selectedMedico || !selectedDate ? (
          <div style={{ fontSize: 13, color: Colors.textMuted, marginBottom: 12 }}>Selecione médico e data para ver horários disponíveis.</div>
        ) : availabilityLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div className="spinner--primary spinner" style={{ width: 18, height: 18 }} />
            <span style={{ fontSize: 13, color: Colors.textSecondary }}>Carregando disponibilidade...</span>
          </div>
        ) : availabilityError ? (
          <div style={{ fontSize: 13, color: Colors.error, marginBottom: 12 }}>
            Não foi possível carregar os horários da agenda no momento. Aguarde e tente novamente.
          </div>
        ) : availableSlots.length === 0 ? (
          <div data-testid="sem-horarios" style={{ fontSize: 13, color: Colors.textMuted, marginBottom: 12 }}>
            Sem horários disponíveis para esta data. Tente outro dia ou outro médico.
          </div>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {(availabilityError ? [] : availableSlots).map(slot => {
            const slotDate = selectedDate ? parseSlotDate(selectedDate, slot) : null;
            const isFutureSlot = slotDate ? slotDate.getTime() > Date.now() : false;
            const enabled = !selectedMedico || !selectedDate ? false
              : !availabilityError && availableSlots.includes(slot) && isFutureSlot;
            const sel = selectedTime === slot;
            return (
              <button key={slot} type="button" data-testid={`slot-option-${slot}`} onClick={() => enabled && setSelectedTime(slot)}
                disabled={!enabled}
                style={{ minWidth: 72, backgroundColor: sel ? Colors.primary : Colors.card, borderRadius: Radius.md, padding: '12px 16px', textAlign: 'center', border: `2px solid ${sel ? Colors.primary : Colors.border}`, cursor: enabled ? 'pointer' : 'not-allowed', opacity: enabled ? 1 : 0.45, fontFamily: 'inherit' }}
              >
                <span style={{ fontSize: 14, fontWeight: 700, color: sel ? '#fff' : Colors.textPrimary }}>{formatSlotDisplay(slot)}</span>
              </button>
            );
          })}
        </div>

        <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.lg, marginBottom: Space.md, letterSpacing: -0.3 }}>Motivo (opcional)</h4>
        <label htmlFor="motivo-consulta" style={{ fontSize: 12, fontWeight: 700, color: Colors.textSecondary, marginBottom: 6, display: 'block' }}>Motivo da consulta</label>
        <textarea
          id="motivo-consulta"
          value={motivo} onChange={e => setMotivo(e.target.value)}
          placeholder="Descreva brevemente o motivo da consulta..."
          rows={3}
          style={{ width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: Space.lg, fontSize: Font.sm + 1, border: `1px solid ${Colors.border}`, color: Colors.textPrimary, resize: 'vertical', outline: 'none' }}
        />

        <button onClick={handleConfirm} disabled={submitting || !selectedTime || availableSlots.length === 0} data-testid="confirmar-agendamento"
          style={{
            width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: 18,
            border: 'none', cursor: (submitting || !selectedTime || availableSlots.length === 0) ? 'not-allowed' : 'pointer', marginTop: Space.xl + 4,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            opacity: (submitting || !selectedTime || availableSlots.length === 0) ? 0.6 : 1, boxShadow: `0 6px 12px ${Colors.primary}59`,
          }}
        >
          {submitting ? <div className="spinner" /> : <span style={{ color: '#fff', fontSize: 17, fontWeight: 800 }}>Confirmar Agendamento</span>}
        </button>
        <div style={{ height: 40 }} />
      </div>
    </div>
  );
}
