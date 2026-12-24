import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { confirmEmailRequest, resendConfirmEmailRequest } from '../services/api';
import { getToken } from '../storage/localStorage';
import { handleApiError } from '../utils/errorHandler';
import Colors from '../theme/colors';
import { Icon } from '../components/Icon';

type Status = 'loading' | 'success' | 'error';

export default function ConfirmEmail() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [resendError, setResendError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);

  const doConfirm = useCallback(async () => {
    setStatus('loading');
    try {
      await confirmEmailRequest(token);
      setStatus('success');
      setMessage('Seu email foi confirmado com sucesso!');
    } catch (error: unknown) {
      setStatus('error');
      setMessage(handleApiError(error));
    }
  }, [token]);

  useEffect(() => {
    if (token) { doConfirm(); }
    else { setStatus('error'); setMessage('Token de confirmação não encontrado.'); }
  }, [token, doConfirm]);

  async function handleResendConfirmEmail() {
    setResendMessage('');
    setResendError('');
    // Sem sessão o backend não identifica o usuário (401): não chama a API.
    const session = await getToken();
    if (!session) {
      setNeedsLogin(true);
      return;
    }
    setNeedsLogin(false);
    setResendLoading(true);
    try {
      await resendConfirmEmailRequest();
      setResendMessage('Email de confirmação reenviado! Verifique sua caixa de entrada.');
    } catch {
      setResendError('Não foi possível reenviar agora. Faça login e tente novamente.');
    } finally {
      setResendLoading(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <div style={{ backgroundColor: Colors.card, borderRadius: 24, padding: 36, textAlign: 'center', width: '100%', maxWidth: 380, boxShadow: '0 8px 20px rgba(0,0,0,0.08)' }}>
        {status === 'loading' && (
          <>
            <div className="spinner spinner--primary" style={{ margin: '0 auto 20px' }} />
            <h2 style={{ fontSize: 22, fontWeight: 800, color: Colors.textPrimary, marginBottom: 10, letterSpacing: -0.3 }}>Confirmando email...</h2>
            <p style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: '22px' }}>Aguarde um momento</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.successLight, display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 20px' }}><Icon name="check-circle" size={36} color={Colors.success} /></div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: Colors.textPrimary, marginBottom: 10, letterSpacing: -0.3 }}>Email Confirmado!</h2>
            <p style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: '22px', marginBottom: 24 }}>{message}</p>
            <button onClick={() => navigate('/login', { replace: true })} style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: 14, padding: 16, border: 'none', cursor: 'pointer', boxShadow: `0 4px 8px ${Colors.primary}4D` }}>
              <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>Ir para Login</span>
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.errorLight, display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 20px' }}><Icon name="x-circle" size={36} color={Colors.error} /></div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: Colors.textPrimary, marginBottom: 10, letterSpacing: -0.3 }}>Erro na Confirmação</h2>
            <p style={{ fontSize: 15, color: Colors.textSecondary, lineHeight: '22px', marginBottom: 24 }}>{message}</p>
            <button onClick={doConfirm} style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: 14, padding: 16, border: 'none', cursor: 'pointer', boxShadow: `0 4px 8px ${Colors.primary}4D` }}>
              <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>Tentar Novamente</span>
            </button>
            <button onClick={handleResendConfirmEmail} disabled={resendLoading} style={{ width: '100%', backgroundColor: 'transparent', borderRadius: 14, padding: 16, border: `2px solid ${Colors.primary}`, cursor: resendLoading ? 'not-allowed' : 'pointer', marginTop: 12, opacity: resendLoading ? 0.7 : 1 }}>
              <span style={{ color: Colors.primary, fontSize: 16, fontWeight: 700 }}>{resendLoading ? 'Reenviando...' : 'Reenviar Email'}</span>
            </button>
            {resendMessage && <p style={{ marginTop: 12, marginBottom: 0, fontSize: 14, color: Colors.success }}>{resendMessage}</p>}
            {resendError && <p style={{ marginTop: 12, marginBottom: 0, fontSize: 14, color: Colors.error }}>{resendError}</p>}
            {needsLogin && (
              <>
                <p style={{ marginTop: 12, marginBottom: 0, fontSize: 14, color: Colors.textSecondary, lineHeight: '20px' }}>Para reenviar o e-mail, entre na sua conta primeiro.</p>
                <button onClick={() => navigate('/login')} style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: 14, padding: 16, border: 'none', cursor: 'pointer', marginTop: 12, boxShadow: `0 4px 8px ${Colors.primary}4D` }}>
                  <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>Entrar</span>
                </button>
              </>
            )}
            <button onClick={() => navigate('/login', { replace: true })} style={{ background: 'none', border: 'none', marginTop: 16, padding: 8, cursor: 'pointer' }}>
              <span style={{ color: Colors.primary, fontSize: 15, fontWeight: 600 }}>Voltar para Login</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
