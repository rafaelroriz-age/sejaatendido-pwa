import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerRequest, sendFrontendTelemetryEvent } from '../services/api';
import { saveAuthSession } from '../storage/localStorage';
import Colors, { Font, Space, Radius } from '../theme/colors';
import LegalConsent, { LegalConsentErrors } from '../components/LegalConsent';
import { Icon } from '../components/Icon';
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from '../config/legal';
import { maskPhone } from '../utils/phone';
import { isPdfFile, MAX_PDF_SIZE_BYTES } from '../utils/pdfFile';
import { validatePassword } from '../utils/password';
import { ESPECIALIDADES } from '../constants/especialidades';

type SignupStep = 1 | 2 | 3 | 4;

function applyCpfMask(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function normalizePhone(v: string): string {
  return v.replace(/\D/g, '');
}

/** Mensagem de erro de um passo do cadastro, sempre prefixada com "Passo N:". */
function stepErrorMessage(step: SignupStep, msg: string): string {
  return `Passo ${step}: ${msg}`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Falha ao ler arquivo PDF.'));
        return;
      }
      const base64 = result.split(',')[1] ?? '';
      if (!base64) {
        reject(new Error('Falha ao converter arquivo PDF.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo PDF.'));
    reader.readAsDataURL(file);
  });
}

function isValidCpf(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(d[i]) * (10 - i);
  let r = (sum * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  if (r !== parseInt(d[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(d[i]) * (11 - i);
  r = (sum * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  return r === parseInt(d[10]);
}

export default function SignupScreen() {
  const navigate = useNavigate();

  const [step, setStep] = useState<SignupStep>(1);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [tipo, setTipo] = useState<'PACIENTE' | 'MEDICO'>('PACIENTE');

  const [telefone, setTelefone] = useState('');

  const [senha, setSenha] = useState('');
  const [confirmaSenha, setConfirmaSenha] = useState('');
  const [crm, setCrm] = useState('');
  const [crmUf, setCrmUf] = useState('');
  const [especialidade, setEspecialidade] = useState('');
  const [crmPdfNome, setCrmPdfNome] = useState('');
  const [crmPdfBase64, setCrmPdfBase64] = useState('');

  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [aceitouPrivacidade, setAceitouPrivacidade] = useState(false);
  const [legalErrors, setLegalErrors] = useState<LegalConsentErrors>({});

  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [stepError, setStepError] = useState('');
  const [invalidField, setInvalidField] = useState<string | null>(null);
  const [signupError, setSignupError] = useState('');

  const progress = useMemo(() => (step / 4) * 100, [step]);

  function validateStep(current: SignupStep): boolean {
    setStepError('');
    setInvalidField(null);
    const fail = (field: string | null, msg: string) => {
      setStepError(stepErrorMessage(current, msg));
      setInvalidField(field);
      return false;
    };
    if (current === 1) {
      if (!nome.trim() || !email.trim()) {
        return fail(!nome.trim() ? 'nome' : 'email', 'preencha nome e e-mail para continuar.');
      }
      const rawCpf = cpf.replace(/\D/g, '');
      if (rawCpf && !isValidCpf(rawCpf)) {
        return fail('cpf', 'CPF inválido. Verifique os dígitos.');
      }
      // CPF obrigatório para todos: o médico por exigência do cadastro e o paciente porque o
      // pagamento por Pix (ASAAS) não é criado sem CPF.
      if (!rawCpf) {
        return fail('cpf', tipo === 'MEDICO'
          ? 'informe um CPF válido (11 dígitos).'
          : 'informe seu CPF (11 dígitos). Ele é exigido para o pagamento por Pix.');
      }
      return true;
    }

    if (current === 2) {
      const normalized = normalizePhone(telefone);
      if (normalized.length < 10 || normalized.length > 11) {
        return fail('telefone', 'informe um telefone/WhatsApp válido com DDD.');
      }
      return true;
    }

    if (current === 3) {
      const pwdError = validatePassword(senha);
      if (pwdError) return fail('senha', pwdError);
      if (senha !== confirmaSenha) {
        return fail('confirmaSenha', 'as senhas não coincidem.');
      }
      if (tipo === 'MEDICO') {
        if (!crm.trim()) {
          return fail('crm', 'informe o número do CRM para continuar.');
        }
        if (crmUf.trim().length !== 2) {
          return fail('crmUf', 'informe a UF do CRM com 2 letras.');
        }
        if (!especialidade) {
          return fail('especialidade', 'escolha sua especialidade para continuar.');
        }
        if (!crmPdfBase64 || !crmPdfNome) {
          return fail('crmPdf', 'anexe a carteirinha CRM em PDF para continuar.');
        }
      }
      return true;
    }

    if (current === 4) {
      const nextErrors: LegalConsentErrors = {
        termos: aceitouTermos ? undefined : 'Você precisa aceitar os Termos e Condições de Uso.',
        privacidade: aceitouPrivacidade ? undefined : 'Você precisa aceitar a Política de Privacidade.',
      };
      setLegalErrors(nextErrors);
      if (nextErrors.termos || nextErrors.privacidade) {
        setStepError(stepErrorMessage(4, 'aceite os Termos e a Política de Privacidade para finalizar.'));
        return false;
      }
      return true;
    }

    return true;
  }

  function handleNext() {
    if (!validateStep(step)) return;
    setSignupError('');
    if (step < 4) setStep((step + 1) as SignupStep);
  }

  function handleBack() {
    setStepError('');
    setInvalidField(null);
    setSignupError('');
    if (step > 1) setStep((step - 1) as SignupStep);
  }

  function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (step < 4) handleNext();
    else handleSignup();
  }

  async function handleCrmPdfChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setCrmPdfNome('');
      setCrmPdfBase64('');
      return;
    }

    if (!isPdfFile(file)) {
      setCrmPdfNome('');
      setCrmPdfBase64('');
      event.target.value = '';
      setStepError(stepErrorMessage(3, 'Envie a carteirinha em formato PDF.'));
      return;
    }

    if (file.size > MAX_PDF_SIZE_BYTES) {
      setCrmPdfNome('');
      setCrmPdfBase64('');
      event.target.value = '';
      setStepError(stepErrorMessage(3, 'O PDF deve ter no máximo 5MB.'));
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      setCrmPdfNome(file.name);
      setCrmPdfBase64(base64);
      setStepError('');
    } catch {
      setCrmPdfNome('');
      setCrmPdfBase64('');
      setStepError(stepErrorMessage(3, 'Não foi possível processar o PDF da carteirinha. Tente novamente.'));
    }
  }

  async function handleSignup() {
    setSignupError('');
    if (!validateStep(1)) { setStep(1); return; }
    if (!validateStep(2)) { setStep(2); return; }
    if (!validateStep(3)) { setStep(3); return; }
    if (!validateStep(4)) return;

    setLoading(true);
    try {
      const rawCpf = cpf.replace(/\D/g, '');
      const rawTelefone = normalizePhone(telefone);
      void sendFrontendTelemetryEvent('signup_legal_accepted', {
        termosVersao: LEGAL_TERMS_VERSION,
        privacidadeVersao: LEGAL_PRIVACY_VERSION,
        tipoConta: tipo,
      });
      const payload: Parameters<typeof registerRequest>[0] = {
        nome: nome.trim(),
        email: email.trim(),
        cpf: rawCpf || undefined,
        telefone: rawTelefone,
        crmNumero: tipo === 'MEDICO' ? crm.trim() || undefined : undefined,
        crmUf: tipo === 'MEDICO' ? crmUf.trim().toUpperCase() || undefined : undefined,
        crm: tipo === 'MEDICO' && crm.trim() && crmUf.trim()
          ? `CRM/${crmUf.trim().toUpperCase()} ${crm.trim()}`
          : undefined,
        especialidade: tipo === 'MEDICO' ? especialidade || undefined : undefined,
        crmCartaoPdfNome: tipo === 'MEDICO' ? crmPdfNome || undefined : undefined,
        crmCartaoPdfBase64: tipo === 'MEDICO' ? crmPdfBase64 || undefined : undefined,
        crmCartaoPdfMimeType: tipo === 'MEDICO' ? 'application/pdf' : undefined,
        senha,
        tipo,
        aceitouTermos,
        aceitouPrivacidade,
        termosVersao: LEGAL_TERMS_VERSION,
        privacidadeVersao: LEGAL_PRIVACY_VERSION,
      };

      const response = await registerRequest(payload);
      await saveAuthSession(response.accessToken, response.usuario, response.refreshToken);
      setRegistered(true);
    } catch (error) {
      if (import.meta.env.DEV) console.error('[Signup]', error);
      const { handleApiError } = await import('../utils/errorHandler');
      setSignupError(handleApiError(error));
    } finally {
      setLoading(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: Space.lg,
    fontSize: Font.md,
    color: Colors.textPrimary,
    backgroundColor: 'transparent',
    border: 'none',
  };

  const inv = (f: string) => (invalidField === f ? true : undefined);

  const wrapperStyle: React.CSSProperties = {
    backgroundColor: Colors.inputBg,
    borderRadius: Radius.md,
    marginBottom: Space.md + 2,
    border: `1px solid ${Colors.border}`,
  };

  if (registered) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <div style={{ backgroundColor: Colors.card, borderRadius: 24, padding: 36, textAlign: 'center', width: '100%', maxWidth: 380, boxShadow: '0 8px 20px rgba(0,0,0,0.08)' }}>
          <div style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.successLight, display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 20px' }}><Icon name="mail" size={32} color={Colors.success} /></div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: Colors.textPrimary, marginBottom: 8 }}>Conta Criada!</h2>
          <p style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: '22px', marginBottom: 24 }}>
            Enviamos um e-mail de confirmação para <strong>{email}</strong>. Verifique sua caixa de entrada e spam para ativar sua conta.
            {tipo === 'MEDICO' && ' Seu CRM foi enviado para validação automática no cadastro.'}
          </p>
          <button onClick={() => navigate('/login', { replace: true })} style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: Space.lg, border: 'none', cursor: 'pointer', boxShadow: `0 4px 8px ${Colors.primary}4D` }}>
            <span style={{ color: '#fff', fontSize: Font.md, fontWeight: 700 }}>Ir para Login</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 460 }}>
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <img src={`${import.meta.env.BASE_URL}logo-oficial.png`} alt="Seja Atendido" style={{ width: '100%', maxHeight: 120, objectFit: 'contain', marginBottom: 8 }} />
          <h1 style={{ fontSize: Font.xl - 4, fontWeight: 800, color: Colors.textPrimary }}>Criar Conta</h1>
          <p style={{ fontSize: Font.sm, color: Colors.textSecondary, marginBottom: 8 }}>Etapa {step} de 4</p>
          <div role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label="Progresso do cadastro" style={{ width: '100%', height: 8, backgroundColor: Colors.borderLight, borderRadius: Radius.full, overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', backgroundColor: Colors.primary, transition: 'width 0.25s ease' }} />
          </div>
        </div>

        <form onSubmit={handleFormSubmit} noValidate style={{ backgroundColor: Colors.card, borderRadius: Radius.xl, padding: Space.xl, boxShadow: '0 8px 24px rgba(0,0,0,0.08)' }}>
          {step === 1 && (
            <>
              <h3 style={{ marginTop: 0, marginBottom: Space.md, color: Colors.textPrimary }}>Dados pessoais</h3>
              <div className="focus-ring-wrap" style={wrapperStyle}><input autoComplete="name" placeholder="Nome completo" aria-label="Nome completo" aria-invalid={inv('nome')} value={nome} onChange={e => setNome(e.target.value)} disabled={loading} style={inputStyle} /></div>
              <div className="focus-ring-wrap" style={wrapperStyle}><input type="email" autoComplete="email" placeholder="E-mail" aria-label="E-mail" aria-invalid={inv('email')} value={email} onChange={e => setEmail(e.target.value)} disabled={loading} style={inputStyle} /></div>
              <div className="focus-ring-wrap" style={wrapperStyle}><input type="tel" inputMode="numeric" placeholder="CPF" aria-label="CPF" aria-invalid={inv('cpf')} value={cpf} onChange={e => setCpf(applyCpfMask(e.target.value))} disabled={loading} style={inputStyle} /></div>

              <div style={{ marginBottom: Space.lg }}>
                <label style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, display: 'block', marginBottom: Space.sm }}>Tipo de conta</label>
                <div style={{ display: 'flex', gap: 10 }}>
                  {(['PACIENTE', 'MEDICO'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTipo(t)}
                      disabled={loading}
                      style={{
                        flex: 1,
                        padding: '12px 16px',
                        borderRadius: Radius.md,
                        border: `2px solid ${tipo === t ? Colors.primary : Colors.border}`,
                        backgroundColor: tipo === t ? Colors.accent : Colors.inputBg,
                        color: tipo === t ? Colors.primary : Colors.textSecondary,
                        fontWeight: 700,
                        fontSize: Font.sm,
                        cursor: 'pointer',
                      }}
                    >
                      {t === 'PACIENTE' ? 'Paciente' : 'Médico'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3 style={{ marginTop: 0, marginBottom: Space.md, color: Colors.textPrimary }}>Telefone</h3>
              <div className="focus-ring-wrap" style={wrapperStyle}>
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="WhatsApp / Telefone (ex: (11) 99999-9999)"
                  aria-label="Telefone ou WhatsApp" aria-invalid={inv('telefone')}
                  value={telefone}
                  onChange={e => setTelefone(maskPhone(e.target.value))}
                  disabled={loading}
                  style={inputStyle}
                />
              </div>
              <span style={{ fontSize: 12, color: Colors.textMuted, display: 'block' }}>
                Vamos usar este número para confirmação, lembrete e cancelamento de consultas.
              </span>
            </>
          )}

          {step === 3 && (
            <>
              <h3 style={{ marginTop: 0, marginBottom: Space.md, color: Colors.textPrimary }}>Credenciais</h3>
              <div className="focus-ring-wrap" style={wrapperStyle}><input type="password" autoComplete="new-password" placeholder="Senha (min. 8, maiúsc., minúsc., número, especial)" aria-label="Senha" aria-invalid={inv('senha')} value={senha} onChange={e => setSenha(e.target.value)} disabled={loading} style={inputStyle} /></div>
              <div className="focus-ring-wrap" style={wrapperStyle}><input type="password" autoComplete="new-password" placeholder="Confirmar senha" aria-label="Confirmar senha" aria-invalid={inv('confirmaSenha')} value={confirmaSenha} onChange={e => setConfirmaSenha(e.target.value)} disabled={loading} style={inputStyle} /></div>

              {tipo === 'MEDICO' && (
                <>
                  <label style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, display: 'block', marginBottom: Space.sm }}>Dados Profissionais</label>
                  <div style={{ display: 'flex', gap: 8, marginBottom: Space.md + 2 }}>
                    <div className="focus-ring-wrap" style={{ ...wrapperStyle, flex: 2, marginBottom: 0 }}>
                      <input placeholder="Número CRM" aria-label="Número do CRM" aria-invalid={inv('crm')} value={crm} onChange={e => setCrm(e.target.value.replace(/\D/g, ''))} disabled={loading} inputMode="numeric" style={inputStyle} />
                    </div>
                    <div className="focus-ring-wrap" style={{ ...wrapperStyle, flex: 1, marginBottom: 0 }}>
                      <input placeholder="UF" aria-label="UF do CRM" aria-invalid={inv('crmUf')} value={crmUf} onChange={e => setCrmUf(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))} disabled={loading} maxLength={2} style={inputStyle} />
                    </div>
                  </div>
                  <label htmlFor="cadastro-especialidade" style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, display: 'block', marginBottom: Space.sm }}>Especialidade</label>
                  <div className="focus-ring-wrap" style={wrapperStyle}>
                    <select id="cadastro-especialidade" aria-label="Especialidade" aria-invalid={inv('especialidade')} value={especialidade} onChange={e => setEspecialidade(e.target.value)} disabled={loading} style={inputStyle}>
                      <option value="" disabled>Escolha sua especialidade</option>
                      {ESPECIALIDADES.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>
                  <label style={{ fontSize: Font.sm, fontWeight: 700, color: Colors.textSecondary, display: 'block', marginBottom: Space.sm }}>Carteirinha CRM (PDF)</label>
                  <div className="focus-ring-wrap" style={{ ...wrapperStyle, padding: `${Space.md}px ${Space.lg}px` }}>
                    <input
                      type="file"
                      aria-label="Carteirinha CRM (PDF)"
                      aria-invalid={inv('crmPdf')}
                      accept="application/pdf"
                      onChange={handleCrmPdfChange}
                      disabled={loading}
                      style={{ width: '100%', fontSize: Font.sm, color: Colors.textPrimary }}
                    />
                  </div>
                  <span style={{ fontSize: 12, color: Colors.textMuted, display: 'block', marginTop: -8, marginBottom: 12 }}>
                    Envie um PDF de até 5MB. A validação do CRM será automática.
                    {crmPdfNome ? ` Arquivo selecionado: ${crmPdfNome}` : ''}
                  </span>
                </>
              )}
            </>
          )}

          {step === 4 && (
            <>
              <h3 style={{ marginTop: 0, marginBottom: Space.md, color: Colors.textPrimary }}>Termos e privacidade</h3>
              <LegalConsent
                aceitouTermos={aceitouTermos}
                aceitouPrivacidade={aceitouPrivacidade}
                loading={loading}
                termosVersao={LEGAL_TERMS_VERSION}
                privacidadeVersao={LEGAL_PRIVACY_VERSION}
                errors={legalErrors}
                onChangeTermos={(value) => {
                  setAceitouTermos(value);
                  setLegalErrors(prev => ({ ...prev, termos: undefined }));
                }}
                onChangePrivacidade={(value) => {
                  setAceitouPrivacidade(value);
                  setLegalErrors(prev => ({ ...prev, privacidade: undefined }));
                }}
              />
            </>
          )}

          {(stepError || signupError) && (
            <div style={{ backgroundColor: Colors.errorLight, borderRadius: 12, padding: '10px 14px', marginTop: 12, marginBottom: 4, border: `1px solid ${Colors.error}` }}>
              <span style={{ fontSize: 14, color: Colors.errorText, fontWeight: 600 }} role="alert">{stepError || signupError}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: Space.sm, position: 'sticky', bottom: 0, backgroundColor: Colors.card, paddingTop: 10, paddingBottom: 4 }}>
            <button
              type="button"
              onClick={handleBack}
              disabled={loading || step === 1}
              style={{
                flex: 1,
                backgroundColor: Colors.inputBg,
                borderRadius: Radius.md,
                padding: Space.lg,
                border: `1px solid ${Colors.border}`,
                cursor: loading || step === 1 ? 'not-allowed' : 'pointer',
                color: Colors.textSecondary,
                fontWeight: 700,
                opacity: step === 1 ? 0.5 : 1,
              }}
            >
              Voltar
            </button>

            {step < 4 ? (
              <button
                type="submit"
                disabled={loading}
                style={{
                  flex: 2,
                  backgroundColor: Colors.primary,
                  borderRadius: Radius.md,
                  padding: Space.lg,
                  border: 'none',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  color: '#fff',
                  fontWeight: 700,
                }}
              >
                Continuar
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                style={{
                  flex: 2,
                  backgroundColor: Colors.primary,
                  borderRadius: Radius.md,
                  padding: Space.lg,
                  border: 'none',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  color: '#fff',
                  fontWeight: 700,
                  opacity: loading ? 0.6 : 1,
                }}
              >
                {loading ? 'Cadastrando...' : 'Finalizar cadastro'}
              </button>
            )}
          </div>

        </form>

        <div style={{ textAlign: 'center', marginTop: Space.xl }}>
          <span style={{ fontSize: Font.sm - 1, color: Colors.textSecondary }}>
            Já tem conta?{' '}
            <button type="button" onClick={() => navigate('/login')} style={{ color: Colors.primary, fontWeight: 700, cursor: 'pointer', background: 'none', border: 'none', fontSize: Font.sm - 1 }}>Fazer login</button>
          </span>
        </div>
      </div>
    </div>
  );
}
