import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { clearAuthSession, getAuthSession } from './storage/localStorage';
import { showToast } from './utils/errorHandler';
import {
  SESSION_EXPIRED_EVENT,
  SESSION_EXPIRED_MESSAGE,
  shouldRedirectOnSessionLoss,
} from './utils/sessionExpired';
import Colors from './theme/colors';
import Toast from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { roleHome, type Role } from './utils/roleHome';
import { guardarRetornoAposLogin } from './utils/retornoAposLogin';

// Critical path — load eagerly
import LoginScreen from './pages/LoginScreen';
import LandingPage from './pages/LandingPage';
import NotFound from './pages/NotFound';

// Secondary pages — lazy loaded to reduce initial bundle
const Signup = lazy(() => import('./pages/Signup'));
const HomeScreen = lazy(() => import('./pages/HomeScreen'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DoctorDashboard = lazy(() => import('./pages/DoctorDashboard'));
const EntrarConsulta = lazy(() => import('./pages/EntrarConsulta'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminFraudReview = lazy(() => import('./pages/AdminFraudReview'));
const AdminDenylist = lazy(() => import('./pages/AdminDenylist'));
const BookAppointment = lazy(() => import('./pages/BookAppointment'));
const Payment = lazy(() => import('./pages/Payment'));
const Profile = lazy(() => import('./pages/Profile'));
const Chat = lazy(() => import('./pages/Chat'));
const ConfirmEmail = lazy(() => import('./pages/ConfirmEmail'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const BankDetails = lazy(() => import('./pages/BankDetails'));
const NotificationPreferences = lazy(() => import('./pages/NotificationPreferences'));
const Earnings = lazy(() => import('./pages/Earnings'));
const RepasseDetail = lazy(() => import('./pages/RepasseDetail'));
const CrmValidation = lazy(() => import('./pages/CrmValidation'));
const PaymentSuccess = lazy(() => import('./pages/PaymentSuccess'));
const PaymentPending = lazy(() => import('./pages/PaymentPending'));
const PaymentFailure = lazy(() => import('./pages/PaymentFailure'));
const DoctorSchedule = lazy(() => import('./pages/DoctorSchedule'));
const TermsConditions = lazy(() => import('./pages/TermsConditions'));
const TermsOfUse = lazy(() => import('./pages/TermsOfUse'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const Lgpd = lazy(() => import('./pages/Lgpd'));
const Ajuda = lazy(() => import('./pages/Ajuda'));
const AjudaNovo = lazy(() => import('./pages/AjudaNovo'));
const AjudaChamado = lazy(() => import('./pages/AjudaChamado'));
const AdminChamados = lazy(() => import('./pages/AdminChamados'));
const AdminChamadoDetalhe = lazy(() => import('./pages/AdminChamadoDetalhe'));

function PageLoader() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg }}>
      <div className="spinner spinner--primary" />
    </div>
  );
}

/**
 * Em `/` e `/login`, quem já tem sessão no aparelho vai direto ao painel do papel.
 * O app instalado abre em `start_url: '/'` (vite.config.ts); sem isso o paciente logado
 * caía na landing e, em "Acessar App", via o formulário de login. Revisão pré-lançamento, R8.
 * Sessão vencida no servidor: o interceptor (services/api.ts) limpa a sessão e volta ao /login.
 */
export function RedirectIfAuthenticated({ children }: { children: React.ReactElement }) {
  const [checking, setChecking] = useState(true);
  const [home, setHome] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(({ token, user }) => {
        if (active && token && user) setHome(roleHome(user.tipo));
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (checking) return <PageLoader />;
  if (home) return <Navigate to={home} replace />;
  return children;
}

function ProtectedRoute({
  allow,
  children,
}: {
  allow?: Role[];
  children: React.ReactElement;
}) {
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(({ token, user }) => {
        if (!active) return;
        if (!token || !user) setRole(null);
        else setRole(user.tipo);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg }}>
        <div className="spinner spinner--primary" />
      </div>
    );
  }

  if (!role) {
    // Link de consulta vindo do e-mail/WhatsApp: volta para ele depois do login (registra a presença).
    guardarRetornoAposLogin(location.pathname);
    return <Navigate to="/login" replace />;
  }
  if (allow && !allow.includes(role)) return <Navigate to={roleHome(role)} replace />;
  return children;
}

/**
 * Escuta `app:session-expired` (emitido pelo interceptor de src/services/api.ts quando a
 * sessão cai) e leva ao /login pelo roteador, sem recarregar a página. Em rota pública
 * (login, cadastro, recuperação etc.) não faz nada. O aviso usa o Toast global.
 */
export function SessionExpiredListener() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  useEffect(() => {
    const onSessionExpired = () => {
      if (!shouldRedirectOnSessionLoss({ pathname: pathnameRef.current })) return;
      pathnameRef.current = '/login';
      showToast(SESSION_EXPIRED_MESSAGE, 'Sessão expirada', 'info');
      navigate('/login', { replace: true, state: { sessionExpired: true } });
    };
    // D4 (revisão pré-lançamento): logout em outra aba remove '@token' do localStorage e o
    // navegador dispara `storage` nesta aba. `key === null` é localStorage.clear().
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== '@token') return;
      if (localStorage.getItem('@token')) return;
      if (!shouldRedirectOnSessionLoss({ pathname: pathnameRef.current })) return;
      pathnameRef.current = '/login';
      void clearAuthSession().catch(() => undefined);
      navigate('/login', { replace: true });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
      window.removeEventListener('storage', onStorage);
    };
  }, [navigate]);

  return null;
}

export default function App() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    try {
      await getAuthSession();
    } catch (error) {
      console.error('Error checking auth:', error);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg }}>
        <div className="spinner spinner--primary" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <SessionExpiredListener />
      <Suspense fallback={<PageLoader />}>
        <ErrorBoundary>
        <Routes>
        {/* Landing page */}
        <Route path="/" element={<RedirectIfAuthenticated><LandingPage /></RedirectIfAuthenticated>} />

        {/* Public routes */}
        <Route path="/login" element={<RedirectIfAuthenticated><LoginScreen /></RedirectIfAuthenticated>} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/confirmar-email" element={<ConfirmEmail />} />
        <Route path="/termos-e-condicoes" element={<TermsConditions />} />
        <Route path="/termos-de-uso" element={<TermsOfUse />} />
        <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
        <Route path="/lgpd" element={<Lgpd />} />
        <Route path="/resetar-senha" element={<ResetPassword />} />
        <Route path="/esqueci-senha" element={<ForgotPassword />} />
        <Route path="/payment/success" element={<PaymentSuccess />} />
        <Route path="/payment/pending" element={<PaymentPending />} />
        <Route path="/payment/failure" element={<PaymentFailure />} />

        {/* Authenticated routes */}
        <Route path="/home" element={<ProtectedRoute><HomeScreen /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute allow={['PACIENTE']}><Dashboard /></ProtectedRoute>} />
        <Route path="/doctor" element={<ProtectedRoute allow={['MEDICO']}><DoctorDashboard /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute allow={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/risco" element={<ProtectedRoute allow={['ADMIN']}><AdminFraudReview /></ProtectedRoute>} />
        <Route path="/admin/denylist" element={<ProtectedRoute allow={['ADMIN']}><AdminDenylist /></ProtectedRoute>} />
        <Route path="/book" element={<ProtectedRoute allow={['PACIENTE']}><BookAppointment /></ProtectedRoute>} />
        <Route path="/payment" element={<ProtectedRoute allow={['PACIENTE']}><Payment /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
        <Route path="/consulta/:id/entrar" element={<ProtectedRoute allow={['PACIENTE', 'MEDICO']}><EntrarConsulta /></ProtectedRoute>} />
        <Route path="/bank-details" element={<ProtectedRoute allow={['MEDICO', 'PACIENTE']}><BankDetails /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationPreferences /></ProtectedRoute>} />
        <Route path="/earnings" element={<ProtectedRoute allow={['MEDICO']}><Earnings /></ProtectedRoute>} />
        <Route path="/repasse/:id" element={<ProtectedRoute allow={['MEDICO']}><RepasseDetail /></ProtectedRoute>} />
        <Route path="/crm-validation" element={<ProtectedRoute allow={['MEDICO']}><CrmValidation /></ProtectedRoute>} />
        <Route path="/doctor/schedule" element={<ProtectedRoute allow={['MEDICO']}><DoctorSchedule /></ProtectedRoute>} />
        <Route path="/ajuda" element={<ProtectedRoute allow={['PACIENTE', 'MEDICO']}><Ajuda /></ProtectedRoute>} />
        <Route path="/ajuda/novo" element={<ProtectedRoute allow={['PACIENTE', 'MEDICO']}><AjudaNovo /></ProtectedRoute>} />
        <Route path="/ajuda/chamados/:id" element={<ProtectedRoute allow={['PACIENTE', 'MEDICO']}><AjudaChamado /></ProtectedRoute>} />
        <Route path="/admin/chamados" element={<ProtectedRoute allow={['ADMIN']}><AdminChamados /></ProtectedRoute>} />
        <Route path="/admin/chamados/:id" element={<ProtectedRoute allow={['ADMIN']}><AdminChamadoDetalhe /></ProtectedRoute>} />

        {/* 404 fallback with telemetry */}
        <Route path="*" element={<NotFound />} />
      </Routes>
        </ErrorBoundary>
      <Toast />
      </Suspense>
    </BrowserRouter>
  );
}
