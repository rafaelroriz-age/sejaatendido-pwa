import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUser, saveUser } from '../storage/localStorage';
import { fetchPreferenciasNotificacao, fetchPerfil, registerPushToken, savePerfil, savePreferenciasNotificacao, testarNotificacaoWhatsapp } from '../services/api';
import { handleApiError } from '../utils/errorHandler';
import { maskPhone, telefoneLocal } from '../utils/phone';
import Colors from '../theme/colors';
import { Icon } from '../components/Icon';
import { useVoltar } from '../hooks/useVoltar';

interface Prefs {
  pushEnabled: boolean;
  emailEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappNumber: string;
  confirmacaoAgendamento: boolean;
  lembrete24h: boolean;
  lembrete1h: boolean;
  cancelamentos: boolean;
  prescricoes: boolean;
}

const DEFAULT_PREFS: Prefs = {
  pushEnabled: true, emailEnabled: false, whatsappEnabled: false, whatsappNumber: '',
  confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
  cancelamentos: true, prescricoes: true,
};

function base64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

/** Resultado da etapa de push no salvamento; nunca bloqueia a gravação das preferências. */
type PushOutcome = 'skipped' | 'granted' | 'denied' | 'error';

function Toggle({ value, onChange, color }: { value: boolean; onChange: (v: boolean) => void; color?: string }) {
  const c = color || Colors.primary;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      style={{
        width: 48, height: 28, borderRadius: 14, cursor: 'pointer', position: 'relative',
        backgroundColor: value ? c : Colors.border, transition: 'background 0.2s',
        border: 'none', padding: 0, flexShrink: 0,
      }}
    >
      <div style={{
        width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', position: 'absolute', top: 3,
        left: value ? 23 : 3, transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
      }} />
    </button>
  );
}

export default function NotificationPreferences() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [isPaciente, setIsPaciente] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [testingWhatsapp, setTestingWhatsapp] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveLocalOnly, setSaveLocalOnly] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [whatsappTestMsg, setWhatsappTestMsg] = useState('');
  const [whatsappTestError, setWhatsappTestError] = useState('');
  const [pushWebNote, setPushWebNote] = useState('');
  const [loadError, setLoadError] = useState('');
  // Telefone do cadastro (dígitos): é para ele que o servidor envia as mensagens.
  const [telefonePerfil, setTelefonePerfil] = useState('');
  // true = o servidor respondeu e o cadastro está sem telefone.
  const [cadastroSemTelefone, setCadastroSemTelefone] = useState(false);

  useEffect(() => { loadData(); }, []);

  function retryLoad() {
    setLoading(true);
    setLoadError('');
    void loadData();
  }

  async function loadData() {
    try {
      const user = await getUser();
      if (user) setIsPaciente(user.tipo === 'PACIENTE');
      const [savedPrefs, perfil] = await Promise.all([
        fetchPreferenciasNotificacao(),
        fetchPerfil().catch(() => null),
      ]);
      const phoneFromProfile = telefoneLocal(perfil?.telefone);
      setTelefonePerfil(phoneFromProfile);
      const semTelefone = !!perfil && !phoneFromProfile;
      setCadastroSemTelefone(semTelefone);
      // Número guardado só neste aparelho aparece preenchido, mas o servidor não o tem:
      // o botão precisa ficar ativo para gravá-lo, sem o usuário ter de redigitar.
      if (semTelefone && savedPrefs?.whatsappEnabled && telefoneLocal(savedPrefs.whatsappNumber).length >= 10) {
        setHasChanges(true);
      }
      if (savedPrefs) {
        // o telefone do cadastro vale mais que um número antigo guardado só neste aparelho
        setPrefs({
          ...DEFAULT_PREFS,
          ...savedPrefs,
          whatsappNumber: maskPhone(phoneFromProfile || telefoneLocal(savedPrefs.whatsappNumber)),
        });
      } else if (phoneFromProfile) {
        setPrefs(prev => ({ ...prev, whatsappNumber: maskPhone(phoneFromProfile) }));
      }
    } catch (error) {
      setLoadError(handleApiError(error));
    } finally { setLoading(false); }
  }

  function updatePref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    setPrefs(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  }

  async function handleSave() {
    if (prefs.whatsappEnabled && prefs.whatsappNumber.replace(/\D/g, '').length < 10) {
      setSaveError('Informe um número de WhatsApp válido.');
      return;
    }
    setSaving(true);
    setSaveMsg('');
    setSaveLocalOnly(false);
    setSaveError('');
    try {
      // O número só vale se for para o cadastro: preferências não mudam para onde o servidor envia.
      const numero = prefs.whatsappNumber.replace(/\D/g, '');
      const trocouNumero = prefs.whatsappEnabled && numero !== telefonePerfil;
      if (trocouNumero) {
        const user = await getUser();
        const perfil = await fetchPerfil().catch(() => null);
        const nome = perfil?.nome ?? user?.nome;
        let atualizado;
        try {
          atualizado = await savePerfil({ nome: nome as string, telefone: numero });
        } catch (error) {
          setSaveError(`Não foi possível salvar o número. ${handleApiError(error)}`);
          return;
        }
        if (user) await saveUser({ ...user, telefone: atualizado?.telefone ?? numero });
        setTelefonePerfil(numero);
        setCadastroSemTelefone(false);
      }

      // Push é um passo à parte: negar a permissão (ou falhar o service worker)
      // não pode impedir a gravação das demais preferências.
      let pushOutcome: PushOutcome = 'skipped';
      if (prefs.pushEnabled) {
        try {
          pushOutcome = await ensurePushSubscription();
        } catch {
          pushOutcome = 'error';
          setPushWebNote('Não foi possível ativar o push neste navegador. As demais preferências foram salvas.');
        }
      }
      const resultado = await savePreferenciasNotificacao(prefs);
      // undefined (mocks/legado) conta como persistido; só `false` explícito avisa.
      const soLocal = resultado?.persistidoNoServidor === false;
      setHasChanges(false);
      if (pushOutcome === 'denied') {
        setSaveMsg('Preferências salvas, mas a permissão de notificação do navegador foi negada.');
      } else if (soLocal && trocouNumero) {
        setSaveMsg('Número salvo no seu cadastro. As demais preferências ficaram apenas neste dispositivo.');
        setSaveLocalOnly(true);
      } else if (soLocal) {
        setSaveMsg('Preferências salvas apenas neste dispositivo: o servidor ainda não está disponível para guardá-las.');
        setSaveLocalOnly(true);
      } else {
        setSaveMsg('Preferências de notificação salvas!');
      }
      setTimeout(() => { setSaveMsg(''); setSaveLocalOnly(false); }, soLocal ? 6000 : 3000);
    } catch (err: unknown) {
      const msg = (err as Error)?.message ?? '';
      setSaveError(msg || 'Não foi possível salvar as preferências.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestWhatsapp() {
    setTestingWhatsapp(true);
    setWhatsappTestMsg('');
    setWhatsappTestError('');
    try {
      const perfil = await fetchPerfil().catch(() => null);
      const profilePhone = perfil?.telefone?.replace(/\D/g, '') ?? '';

      if (profilePhone.length < 10) {
        setWhatsappTestError('Não foi possível testar: o telefone do seu perfil está ausente ou inválido. Atualize seu perfil e tente novamente.');
        return;
      }

      const result = await testarNotificacaoWhatsapp(profilePhone);
      setWhatsappTestMsg(result.mensagem ?? `Mensagem de teste enviada para o telefone do perfil ${maskPhone(profilePhone)}.`);
      setTimeout(() => setWhatsappTestMsg(''), 4000);
    } catch (error) {
      setWhatsappTestError(`Não foi possível enviar a mensagem de teste. ${handleApiError(error)}. Verifique se a sessão está ativa e se o número está no formato correto; se persistir, tente novamente mais tarde ou fale com o suporte (contato@sejaatendido.api.br).`);
    } finally {
      setTestingWhatsapp(false);
    }
  }

  async function ensurePushSubscription(): Promise<PushOutcome> {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      // Browser doesn't support push — silently skip, don't block save
      setPushWebNote('Notificações push não são suportadas neste navegador. Instale o app no celular para recebê-las.');
      return 'skipped';
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setPushWebNote('Permissão de notificação negada. Habilite nas configurações do navegador para receber alertas.');
      return 'denied';
    }

    const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
    if (!vapidKey) {
      // VAPID key not configured — push won't be delivered, but don't fail the save
      setPushWebNote('Chave VAPID não configurada. Push web requer configuração de servidor.');
      return 'skipped';
    }

    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    const registration = await navigator.serviceWorker.register(swUrl);
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64ToUint8Array(vapidKey) as BufferSource,
      });
    }

    const json = subscription.toJSON();
    try {
      await registerPushToken({
        endpoint: json.endpoint || subscription.endpoint,
        keys: json.keys,
        expirationTime: json.expirationTime,
        userAgent: navigator.userAgent,
        platform: 'web-pwa',
      });
      setPushWebNote('Push web registrado. A entrega depende da configuração do backend e do navegador.');
    } catch {
      // Keep preference save non-blocking when backend push contract differs.
      setPushWebNote('Push web assinado no navegador, mas o backend não confirmou o registro do token.');
    }
    return 'granted';
  }

  const inputStyle: React.CSSProperties = { width: '100%', backgroundColor: Colors.inputBg, borderRadius: 14, padding: 16, fontSize: 16, border: `1px solid ${Colors.border}`, color: Colors.textPrimary, outline: 'none', boxSizing: 'border-box' };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <div role="status" aria-label="Carregando" className="spinner spinner--primary" />
      </div>
    );
  }

  const toggleRow: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', borderBottom: `1px solid ${Colors.borderLight}` };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>Notificações</span>
      </div>

      <div style={{ padding: 20, overflowY: 'auto' }}>
        {/* Falha na carga: não mostramos o formulário com valores padrão (salvar sobrescreveria
            as preferências reais). Exibimos o erro e permitimos tentar de novo. */}
        {loadError && (
          <div style={{ backgroundColor: Colors.errorLight, border: `1px solid ${Colors.error}`, borderRadius: 12, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13, color: Colors.error, fontWeight: 600 }} role="alert">
              Não foi possível carregar suas preferências. {loadError}
            </span>
            <button
              type="button"
              onClick={retryLoad}
              style={{ color: Colors.primary, fontSize: 13, fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {!loadError && (<>
        {/* Como receber */}
        <div style={{ backgroundColor: Colors.card, borderRadius: 20, padding: 20, marginBottom: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: Colors.textPrimary, letterSpacing: -0.3, display: 'block' }}>Como receber</span>
          <span style={{ fontSize: 13, color: Colors.textMuted, marginTop: 4, marginBottom: 16, display: 'block' }}>Escolha por quais canais deseja receber notificações</span>

          <div style={toggleRow}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: Colors.textPrimary, display: 'block' }}>Notificações Push</span>
              <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 2, display: 'block' }}>Alertas no celular em tempo real</span>
            </div>
            <Toggle value={prefs.pushEnabled} onChange={v => updatePref('pushEnabled', v)} />
          </div>

          <div style={toggleRow}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: Colors.textPrimary, display: 'block' }}>Email</span>
              <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 2, display: 'block' }}>Receba confirmações por email</span>
            </div>
            <Toggle value={prefs.emailEnabled} onChange={v => updatePref('emailEnabled', v)} />
          </div>

          <div style={{ ...toggleRow, borderBottom: 'none' }}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: Colors.textPrimary, display: 'block' }}>WhatsApp</span>
              <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 2, display: 'block' }}>Mensagens diretas no WhatsApp</span>
            </div>
            <Toggle value={prefs.whatsappEnabled} onChange={v => updatePref('whatsappEnabled', v)} color="#25D366" />
          </div>

              {prefs.whatsappEnabled && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${Colors.borderLight}` }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', marginBottom: 8 }}>Número do WhatsApp</label>
              <input value={prefs.whatsappNumber} onChange={e => updatePref('whatsappNumber', maskPhone(e.target.value))} placeholder="(00) 90000-0000" style={inputStyle} />
              {cadastroSemTelefone && prefs.whatsappNumber.replace(/\D/g, '').length >= 10 && (
                <p data-testid="numero-nao-salvo" style={{ fontSize: 13, fontWeight: 700, color: Colors.errorText, marginTop: 8, lineHeight: '18px' }}>
                  Este número ainda não está no seu cadastro e você não recebe mensagens. Toque em Salvar Preferências.
                </p>
              )}
              <p style={{ fontSize: 12, color: Colors.textMuted, marginTop: 8, lineHeight: '18px' }}>
                Este é o telefone do seu cadastro, o mesmo do Perfil. Ao salvar, as mensagens passam a ir para este número.
              </p>
              <p style={{ fontSize: 12, color: Colors.textMuted, marginTop: 4, lineHeight: '18px' }}>
                O botão de teste usa o número já salvo.
              </p>
              <button
                onClick={handleTestWhatsapp}
                disabled={testingWhatsapp}
                style={{
                  width: '100%', backgroundColor: '#25D366', borderRadius: 12, padding: '12px 16px',
                  border: 'none', cursor: testingWhatsapp ? 'not-allowed' : 'pointer',
                  opacity: testingWhatsapp ? 0.6 : 1, marginTop: 8,
                  display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8,
                }}
              >
                {testingWhatsapp
                  ? <div className="spinner" />
                  : <span style={{ color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="send" size={16} color="#fff" /> Enviar mensagem de teste</span>
                }
              </button>
              {whatsappTestMsg && (
                <p style={{ fontSize: 13, color: Colors.success, fontWeight: 600, marginTop: 8 }}>{whatsappTestMsg}</p>
              )}
              {whatsappTestError && (
                <p style={{ fontSize: 13, color: Colors.error, marginTop: 8 }} role="alert">{whatsappTestError}</p>
              )}
            </div>
          )}
        </div>

        {/* Quando receber */}
        <div style={{ backgroundColor: Colors.card, borderRadius: 20, padding: 20, marginBottom: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: Colors.textPrimary, letterSpacing: -0.3, display: 'block' }}>Quando receber</span>
          <span style={{ fontSize: 13, color: Colors.textMuted, marginTop: 4, marginBottom: 16, display: 'block' }}>Selecione os eventos sobre os quais deseja ser notificado</span>

          {[
            { key: 'confirmacaoAgendamento' as const, label: 'Confirmação de agendamento', hint: 'Quando uma consulta for confirmada' },
            { key: 'lembrete24h' as const, label: 'Lembrete 24h antes', hint: 'Um dia antes da consulta' },
            { key: 'lembrete1h' as const, label: 'Lembrete 1h antes', hint: 'Uma hora antes da consulta' },
            { key: 'cancelamentos' as const, label: 'Cancelamentos', hint: 'Quando uma consulta for cancelada' },
          ].map((item, idx, arr) => (
            <div key={item.key} style={{ ...toggleRow, borderBottom: (!isPaciente && idx === arr.length - 1) ? 'none' : toggleRow.borderBottom }}>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 15, fontWeight: 600, color: Colors.textPrimary, display: 'block' }}>{item.label}</span>
                <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 2, display: 'block' }}>{item.hint}</span>
              </div>
              <Toggle value={prefs[item.key]} onChange={v => updatePref(item.key, v)} />
            </div>
          ))}

          {isPaciente && (
            <div style={{ ...toggleRow, borderBottom: 'none' }}>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 15, fontWeight: 600, color: Colors.textPrimary, display: 'block' }}>Prescrições</span>
                <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 2, display: 'block' }}>Quando o médico enviar uma prescrição</span>
              </div>
              <Toggle value={prefs.prescricoes} onChange={v => updatePref('prescricoes', v)} />
            </div>
          )}
        </div>

        {/* Save */}
        <button type="button" onClick={handleSave} disabled={saving || !hasChanges} style={{
          width: '100%', backgroundColor: Colors.primary, borderRadius: 14, padding: 16, border: 'none',
          cursor: (saving || !hasChanges) ? 'not-allowed' : 'pointer',
          opacity: (saving || !hasChanges) ? 0.5 : 1,
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          boxShadow: `0 6px 12px ${Colors.primary}59`,
        }}>
          {saving ? <div className="spinner" /> : <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>{hasChanges ? 'Salvar Preferências' : 'Sem alterações'}</span>}
        </button>

        </>)}

        {saveMsg && (
          <p role="status" data-testid="save-status" style={{ fontSize: 14, color: saveLocalOnly ? Colors.warning : Colors.success, fontWeight: 700, textAlign: 'center', marginTop: 12 }}>{saveMsg}</p>
        )}
        {saveError && (
          <p style={{ fontSize: 14, color: Colors.error, textAlign: 'center', marginTop: 12 }} role="alert">{saveError}</p>
        )}
        {pushWebNote && (
          <p style={{ fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 8, lineHeight: '18px' }}>{pushWebNote}</p>
        )}

        <div style={{ height: 40 }} />
      </div>
    </div>
  );
}
