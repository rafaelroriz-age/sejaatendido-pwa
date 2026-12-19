import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatRoleLabel } from '../utils/labels';
import { maskPhone, telefoneLocal } from '../utils/phone';
import { getUser, saveUser, User } from '../storage/localStorage';
import { performLogout } from '../utils/logout';
import { fetchMedicoPerfil, fetchPerfil, savePerfil, updateMedicoPerfil, changePasswordRequest } from '../services/api';
import { handleApiError } from '../utils/errorHandler';
import { validatePassword } from '../utils/password';
import { confirmDialog } from '../utils/dialog';
import Colors, { Font, Space, Radius } from '../theme/colors';
import Avatar from '../components/Avatar';
import Card from '../components/Card';
import { Icon } from '../components/Icon';
import BalanceCard from '../components/BalanceCard';
import { useVoltar } from '../hooks/useVoltar';
import { ESPECIALIDADES } from '../constants/especialidades';

const MIN_VALOR_CONSULTA_CENTAVOS = 3000; // R$ 30,00
const MAX_VALOR_CONSULTA_CENTAVOS = 150000; // R$ 1.500,00


function formatCentavosToBrlInput(value?: number): string {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) return '';
  return (value / 100).toFixed(2).replace('.', ',');
}

function parseBrlInputToCentavos(value: string): number | null {
  const normalized = value.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100);
}

export default function Profile() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState('');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cpf, setCpf] = useState('');
  const [valorConsultaInput, setValorConsultaInput] = useState('');
  const [valorConsultaSalvo, setValorConsultaSalvo] = useState('');
  // null = perfil do médico não carregou: não exige nem sobrescreve a especialidade.
  const [especialidadesSalvas, setEspecialidadesSalvas] = useState<string[] | null>(null);
  const [especialidade, setEspecialidade] = useState('');

  const [changingPassword, setChangingPassword] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmaNovaSenha, setConfirmaNovaSenha] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');

  function applyCpfMask(value: string): string {
    const d = value.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  useEffect(() => {
    async function loadProfile() {
      try {
        const u = await getUser();
        setUser(u);
        if (u) {
          setNome(u.nome);
          setEmail(u.email);
          setTelefone(maskPhone(telefoneLocal(u.telefone)));
          if (u.cpf) setCpf(applyCpfMask(u.cpf));

          // O telefone pode ter mudado fora deste aparelho (admin, outro celular): vale o do servidor.
          let telefoneAtual = telefoneLocal(u.telefone);
          try {
            const perfil = await fetchPerfil();
            if (perfil?.telefone) {
              telefoneAtual = telefoneLocal(perfil.telefone);
              setTelefone(maskPhone(telefoneAtual));
            }
          } catch { /* sem rede: fica o telefone salvo no aparelho */ }
          // Médico sem WhatsApp não consegue aceitar consultas: já abre o formulário para preencher.
          if (u.tipo === 'MEDICO' && telefoneAtual.length < 10) setEditing(true);

          if (u.tipo === 'MEDICO') {
            try {
              const medico = await fetchMedicoPerfil();
              setValorConsultaInput(formatCentavosToBrlInput(medico.valorConsulta));
              setValorConsultaSalvo(formatCentavosToBrlInput(medico.valorConsulta));
              setEspecialidadesSalvas(medico.especialidades ?? []);
              setEspecialidade(medico.especialidades?.[0] ?? '');
            } catch {
              setValorConsultaInput('');
            }
          }
        }
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  async function handleSave() {
    setSaveMsg('');
    setSaveError('');
    if (!nome.trim()) {
      setSaveError('Informe seu nome.');
      return;
    }

    let valorConsultaCentavos: number | undefined;
    if (user?.tipo === 'MEDICO') {
      if (especialidadesSalvas !== null && !especialidade) {
        setSaveError('Escolha sua especialidade. Sem ela você não aparece para os pacientes.');
        return;
      }
      const parsed = parseBrlInputToCentavos(valorConsultaInput);
      const foraDaFaixa = parsed === null || parsed < MIN_VALOR_CONSULTA_CENTAVOS || parsed > MAX_VALOR_CONSULTA_CENTAVOS;
      // Só cobra o valor de quem mexeu nele: um valor antigo fora da faixa (ou que não carregou)
      // não pode impedir a troca do telefone.
      if (foraDaFaixa && valorConsultaInput !== valorConsultaSalvo) {
        setSaveError(parsed === null
          ? 'Informe um valor de consulta válido. Exemplo: 150,00'
          : 'Informe um valor entre R$ 30,00 e R$ 1.500,00.');
        return;
      }
      if (!foraDaFaixa) valorConsultaCentavos = parsed;
    }

    setSaving(true);
    try {
      const updated = await savePerfil({ nome: nome.trim(), cpf: user?.tipo === 'PACIENTE' ? cpf.replace(/\D/g, '') || undefined : undefined, telefone: telefone.replace(/\D/g, '') || undefined });
      const updatedUser: User = {
        id: updated.id,
        nome: updated.nome,
        email: updated.email,
        cpf: updated.cpf ?? user?.cpf,
        telefone: updated.telefone ?? user?.telefone,
        tipo: updated.tipo,
        crmCartaoValidado: user?.crmCartaoValidado,
        crmNumero: user?.crmNumero,
        crmUf: user?.crmUf,
      };
      await saveUser(updatedUser);
      if (user?.tipo === 'MEDICO') {
        // Só envia a especialidade quando muda; as demais já cadastradas são mantidas.
        const especialidades = especialidadesSalvas !== null && especialidade !== (especialidadesSalvas[0] ?? '')
          ? [especialidade, ...especialidadesSalvas.slice(1).filter(e => e !== especialidade)]
          : undefined;
        if (valorConsultaCentavos !== undefined || especialidades) {
          await updateMedicoPerfil({
            ...(valorConsultaCentavos !== undefined ? { valorConsulta: valorConsultaCentavos } : {}),
            ...(especialidades ? { especialidades } : {}),
          });
          if (especialidades) setEspecialidadesSalvas(especialidades);
          setValorConsultaSalvo(valorConsultaInput);
        }
      }
      setUser(updatedUser);
      setNome(updated.nome);
      setEmail(updated.email);
      setTelefone(maskPhone(telefoneLocal(updatedUser.telefone)));
      setCpf(updatedUser.cpf ? applyCpfMask(updatedUser.cpf) : '');
      setEditing(false);
      setSaveMsg(user?.tipo === 'MEDICO' ? 'Perfil e valor da consulta atualizados com sucesso!' : 'Perfil atualizado com sucesso!');
      setTimeout(() => setSaveMsg(''), 3000);
    } catch (error) {
      setSaveError(handleApiError(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword() {
    setPasswordMsg('');
    setPasswordError('');
    if (!senhaAtual) { setPasswordError('Informe a senha atual.'); return; }
    if (!novaSenha) { setPasswordError('Informe a nova senha.'); return; }
    const pwdError = validatePassword(novaSenha);
    if (pwdError) { setPasswordError(`${pwdError}.`); return; }
    if (novaSenha !== confirmaNovaSenha) { setPasswordError('As senhas não coincidem.'); return; }
    setSavingPassword(true);
    try {
      await changePasswordRequest(senhaAtual, novaSenha);
      setPasswordMsg('Senha alterada com sucesso!');
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmaNovaSenha('');
      setChangingPassword(false);
      setTimeout(() => setPasswordMsg(''), 4000);
    } catch (error) {
      setPasswordError(handleApiError(error));
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLogout() {
    const confirmed = await confirmDialog('Tem certeza que deseja sair?', 'Sair da conta');
    if (!confirmed) return;
    await performLogout();
    navigate('/login', { replace: true });
  }

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: Colors.bg }}><div className="spinner--primary spinner" /></div>;

  const inputStyle: React.CSSProperties = { width: '100%', backgroundColor: Colors.inputBg, borderRadius: Radius.md, padding: Space.lg, fontSize: Font.md, border: `1px solid ${Colors.border}`, color: Colors.textPrimary, outline: 'none' };
  const labelStyle: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: Colors.textSecondary, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block' };
  const inertRowStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', cursor: 'default' };
  const soonBadgeStyle: React.CSSProperties = { fontSize: Font.xs, backgroundColor: Colors.borderLight, color: Colors.textMuted, padding: '3px 8px', borderRadius: Radius.full, fontWeight: 600 };
  const rowButtonStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{
        background: `linear-gradient(135deg, ${Colors.gradientStart}, ${Colors.gradientEnd})`,
        padding: '28px 16px 16px', borderRadius: `0 0 ${Radius.xl}px ${Radius.xl}px`,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <button onClick={voltar} style={{ color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: Font.lg - 2, fontWeight: 800 }}>Meu Perfil</span>
        <button onClick={() => setEditing(!editing)} style={{ color: '#fff', fontSize: Font.sm, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>{editing ? 'Cancelar' : 'Editar'}</button>
      </div>

      <div style={{ padding: 20 }}>
        <div style={{ textAlign: 'center', marginBottom: Space.xl, marginTop: Space.sm }}>
          <Avatar name={nome || 'U'} size={96} color={Colors.primary} style={{ margin: '0 auto' }} />
          <div style={{ fontSize: Font.xl, fontWeight: 800, color: Colors.textPrimary, marginTop: Space.md, marginBottom: Space.sm }}>{nome}</div>
          <span style={{ backgroundColor: Colors.accent, padding: '6px 18px', borderRadius: Radius.full, color: Colors.primary, fontWeight: 700, fontSize: Font.xs + 1 }}>{formatRoleLabel(user?.tipo) || 'Usuário'}</span>
        </div>

        {user?.tipo === 'MEDICO' && <BalanceCard onClick={() => navigate('/earnings')} />}

        <Card style={{ marginBottom: Space.lg }}>
          <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Informações Pessoais</h4>
          <div style={{ marginBottom: 16 }}>
            <label htmlFor="perfil-nome" style={labelStyle}>Nome completo</label>
            <input id="perfil-nome" value={nome} onChange={e => setNome(e.target.value)} disabled={!editing} style={{ ...inputStyle, color: editing ? Colors.textPrimary : Colors.textSecondary }} />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label htmlFor="perfil-email" style={labelStyle}>E-mail</label>
            <input id="perfil-email" value={email} disabled style={{ ...inputStyle, color: Colors.textSecondary }} />
            <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 6, display: 'block' }}>O e-mail não pode ser alterado</span>
          </div>
          <div style={{ marginBottom: 16 }}>
            <label htmlFor="perfil-telefone" style={labelStyle}>Telefone</label>
            <input id="perfil-telefone" value={telefone} onChange={e => setTelefone(maskPhone(e.target.value))} disabled={!editing} placeholder="(00) 00000-0000" inputMode="tel" style={{ ...inputStyle, color: editing ? Colors.textPrimary : Colors.textSecondary }} />
            {user?.tipo === 'MEDICO' && editing && telefone.replace(/\D/g, '').length < 10 && (
              <span style={{ fontSize: 12, color: Colors.errorText, marginTop: 6, display: 'block', fontWeight: 600 }}>
                Informe seu WhatsApp com DDD e toque em Salvar Alterações. Sem ele você não consegue aceitar consultas.
              </span>
            )}
          </div>
          {user?.tipo === 'PACIENTE' && (
            <div style={{ marginBottom: 16 }}>
              <label htmlFor="perfil-cpf" style={labelStyle}>CPF</label>
              <input
                id="perfil-cpf"
                value={cpf}
                onChange={e => setCpf(applyCpfMask(e.target.value))}
                disabled={!editing}
                placeholder="000.000.000-00"
                style={{ ...inputStyle, color: editing ? Colors.textPrimary : Colors.textSecondary }}
              />
              {!editing && !cpf && (
                <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 6, display: 'block' }}>CPF não cadastrado</span>
              )}
            </div>
          )}
          {user?.tipo === 'MEDICO' && especialidadesSalvas !== null && (
            <div style={{ marginBottom: 16 }}>
              <label htmlFor="perfil-especialidade" style={labelStyle}>Especialidade</label>
              <select
                id="perfil-especialidade"
                value={especialidade}
                onChange={e => setEspecialidade(e.target.value)}
                disabled={!editing}
                style={{ ...inputStyle, color: editing ? Colors.textPrimary : Colors.textSecondary }}
              >
                <option value="" disabled>Escolha sua especialidade</option>
                {especialidade && !ESPECIALIDADES.includes(especialidade) && <option value={especialidade}>{especialidade}</option>}
                {ESPECIALIDADES.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
              {especialidadesSalvas.length === 0 && (
                <span style={{ fontSize: 12, color: Colors.errorText, marginTop: 6, display: 'block', fontWeight: 600 }}>
                  Sem especialidade você não aparece para os pacientes. Toque em Editar, escolha e salve.
                </span>
              )}
            </div>
          )}
          {user?.tipo === 'MEDICO' && (
            <div style={{ marginBottom: 16 }}>
              <label htmlFor="perfil-valor-consulta" style={labelStyle}>Valor da consulta (R$)</label>
              <input
                id="perfil-valor-consulta"
                value={valorConsultaInput}
                onChange={e => setValorConsultaInput(e.target.value)}
                disabled={!editing}
                placeholder="Ex: 150,00"
                inputMode="decimal"
                style={{ ...inputStyle, color: editing ? Colors.textPrimary : Colors.textSecondary }}
              />
              <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 6, display: 'block' }}>
                Esse valor será usado no agendamento e no pagamento das consultas.
              </span>
              <span style={{ fontSize: 12, color: Colors.textMuted, marginTop: 4, display: 'block' }}>
                Faixa permitida: R$ 30,00 a R$ 1.500,00.
              </span>
            </div>
          )}
          {!editing && (
            <button type="button" onClick={() => setEditing(true)} style={{ width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: Space.lg, border: `2px solid ${Colors.primary}`, color: Colors.primary, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>Editar dados</button>
          )}
          {editing && (
            <button onClick={handleSave} disabled={saving} style={{ width: '100%', backgroundColor: Colors.success, borderRadius: Radius.md, padding: Space.lg, border: 'none', color: '#fff', fontSize: 16, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.6 : 1, boxShadow: `0 6px 12px ${Colors.success}59` }}>{saving ? 'Salvando...' : 'Salvar Alterações'}</button>
          )}
          {saveMsg && <p style={{ fontSize: 14, color: Colors.success, fontWeight: 700, marginTop: 12 }}>{saveMsg}</p>}
          {saveError && <p style={{ fontSize: 14, color: Colors.error, marginTop: 12 }} role="alert">{saveError}</p>}
        </Card>

        <Card style={{ marginBottom: Space.lg }}>
          <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Segurança</h4>

          {/* Alterar Senha */}
          <button
            type="button"
            onClick={() => {
              setChangingPassword(p => !p);
              setPasswordMsg('');
              setPasswordError('');
              setSenhaAtual('');
              setNovaSenha('');
              setConfirmaNovaSenha('');
            }}
            style={{ ...rowButtonStyle, borderBottom: changingPassword ? 'none' : `1px solid ${Colors.borderLight}` }}
          >
            <span style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 500 }}>Alterar Senha</span>
            <span style={{ fontSize: 18, color: Colors.textMuted, transition: 'transform 0.2s', display: 'inline-block', transform: changingPassword ? 'rotate(90deg)' : 'none' }}>›</span>
          </button>

          {changingPassword && (
            <div style={{ paddingBottom: 16, borderBottom: `1px solid ${Colors.borderLight}` }}>
              <div style={{ marginTop: 12, marginBottom: 10 }}>
                <input
                  type="password"
                  placeholder="Senha atual"
                  value={senhaAtual}
                  onChange={e => setSenhaAtual(e.target.value)}
                  disabled={savingPassword}
                  autoComplete="current-password"
                  style={inputStyle}
                />
              </div>
              <div style={{ marginBottom: 10 }}>
                <input
                  type="password"
                  placeholder="Nova senha (mín. 8 caracteres)"
                  value={novaSenha}
                  onChange={e => setNovaSenha(e.target.value)}
                  disabled={savingPassword}
                  autoComplete="new-password"
                  style={inputStyle}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <input
                  type="password"
                  placeholder="Confirmar nova senha"
                  value={confirmaNovaSenha}
                  onChange={e => setConfirmaNovaSenha(e.target.value)}
                  disabled={savingPassword}
                  autoComplete="new-password"
                  style={inputStyle}
                />
              </div>
              {passwordError && (
                <div style={{ backgroundColor: '#FFEBEE', borderRadius: 8, padding: '8px 12px', marginBottom: 10, border: '1px solid #EF9A9A' }}>
                  <span style={{ fontSize: 13, color: '#C62828', fontWeight: 600 }} role="alert">{passwordError}</span>
                </div>
              )}
              {passwordMsg && (
                <p style={{ fontSize: 14, color: Colors.success, fontWeight: 700, marginBottom: 10 }}>{passwordMsg}</p>
              )}
              <button
                onClick={handleChangePassword}
                disabled={savingPassword}
                style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: Space.lg, border: 'none', color: '#fff', fontSize: 15, fontWeight: 700, cursor: savingPassword ? 'not-allowed' : 'pointer', opacity: savingPassword ? 0.6 : 1 }}
              >
                {savingPassword ? 'Salvando...' : 'Confirmar Alteração'}
              </button>
            </div>
          )}

          {/* 2FA - placeholder */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0' }}>
            <span style={{ fontSize: 15, color: Colors.textSecondary, fontWeight: 500 }}>Autenticação em 2 Fatores</span>
            <span style={{ fontSize: Font.xs, backgroundColor: Colors.borderLight, color: Colors.textMuted, padding: '3px 8px', borderRadius: Radius.full, fontWeight: 600 }}>Em breve</span>
          </div>
        </Card>

        {user?.tipo === 'MEDICO' && (
          <Card style={{ marginBottom: Space.lg }}>
            <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Carteirinha CRM</h4>
            <button
              type="button"
              onClick={() => navigate('/crm-validation')}
              style={rowButtonStyle}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 18, fontSize: 16,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  backgroundColor: user?.crmCartaoValidado ? Colors.successLight : Colors.warningLight,
                }}>
                  {user?.crmCartaoValidado
                    ? <Icon name="check-circle" size={16} color={Colors.success} />
                    : <Icon name="clock" size={16} color={Colors.warning} />}
                </div>
                <div>
                  <div style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 600 }}>
                    {user?.crmCartaoValidado ? 'CRM Validado' : 'Validar Carteirinha CRM'}
                  </div>
                  {(user?.crmNumero || user?.crmUf) && (
                    <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 2 }}>
                      {[user?.crmNumero, user?.crmUf].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
              </div>
              <span style={{ fontSize: 22, color: Colors.textMuted }}>›</span>
            </button>
          </Card>
        )}

        {user?.tipo === 'MEDICO' && (
          <Card style={{ marginBottom: Space.lg }}>
            <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Financeiro</h4>
            <button type="button" onClick={() => navigate('/earnings')} style={{ ...rowButtonStyle, borderBottom: `1px solid ${Colors.borderLight}` }}>
              <span style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 500 }}>Meus Ganhos</span>
              <span style={{ fontSize: 22, color: Colors.textMuted }}>›</span>
            </button>
            <button type="button" onClick={() => navigate('/bank-details')} style={rowButtonStyle}>
              <span style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 500 }}>Dados para Recebimento</span>
              <span style={{ fontSize: 22, color: Colors.textMuted }}>›</span>
            </button>
          </Card>
        )}

        {user?.tipo === 'PACIENTE' && (
          <Card style={{ marginBottom: Space.lg }}>
            <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Pagamentos</h4>
            <button type="button" onClick={() => navigate('/bank-details')} style={rowButtonStyle}>
              <span style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 500 }}>Métodos de pagamento</span>
              <span style={{ fontSize: 22, color: Colors.textMuted }}>›</span>
            </button>
          </Card>
        )}

        <Card style={{ marginBottom: Space.lg }}>
          <h4 style={{ fontSize: Font.md + 1, fontWeight: 800, color: Colors.textPrimary, marginBottom: Space.lg }}>Preferências</h4>
          <button type="button" onClick={() => navigate('/notifications')} style={{ ...rowButtonStyle, borderBottom: `1px solid ${Colors.borderLight}` }}>
            <span style={{ fontSize: 15, color: Colors.textPrimary, fontWeight: 500 }}>Notificações</span>
            <span style={{ fontSize: 22, color: Colors.textMuted }}>›</span>
          </button>
          {/* Itens ainda não implementados: texto desabilitado, sem chevron, sem cursor de clique. */}
          <div data-testid="pref-tema" aria-disabled="true" style={{ ...inertRowStyle, borderBottom: `1px solid ${Colors.borderLight}` }}>
            <span style={{ fontSize: 15, color: Colors.textSecondary, fontWeight: 500 }}>Tema do App</span>
            <span style={soonBadgeStyle}>Em breve</span>
          </div>
          <div data-testid="pref-idioma" aria-disabled="true" style={inertRowStyle}>
            <span style={{ fontSize: 15, color: Colors.textSecondary, fontWeight: 500 }}>Idioma</span>
            <span style={soonBadgeStyle}>Em breve</span>
          </div>
        </Card>

        <button onClick={handleLogout} style={{
          width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: Space.lg,
          border: `2px solid ${Colors.error}`, color: Colors.error, fontSize: 16, fontWeight: 700,
          cursor: 'pointer', marginBottom: Space.md, boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
        }}>Sair da Conta</button>
        <p style={{ textAlign: 'center', color: Colors.textMuted, fontSize: 12, marginBottom: 32 }}>Seja Atendido v2.0.0</p>
      </div>
    </div>
  );
}
