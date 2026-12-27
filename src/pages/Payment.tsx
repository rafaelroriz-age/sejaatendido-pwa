import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { formatStatusLabel } from '../utils/labels';
import {
  criarPagamento,
  syncPagamento,
  pagarComCartaoToken,
  fetchCartoesSalvos,
  removerCartaoSalvo,
  fetchMinhasConsultas,
  type CartaoSalvo,
  type PagamentoCartaoResponse,
  type PagamentoCartaoResultado,
} from '../services/api';
import { getUser } from '../storage/localStorage';
import { formatBRL } from '../utils/format';
import { formatPixValidade, installmentLabel } from '../utils/installments';
import { safeExternalUrl } from '../utils/safeUrl';
import Colors, { Radius } from '../theme/colors';
import CreditCardForm, { type CreditCardTokenResult } from '../components/CreditCardForm';
import Icon, { type IconName } from '../components/Icon';
import { useVoltar } from '../hooks/useVoltar';
import { isFeatureEnabled } from '../config/featureFlags';

type PaymentMethod = 'pix' | 'cartao';

// Metadados de exibicao da tela de selecao de forma de pagamento (icone/descricao).
// aria-label fixa o nome acessivel do botao (curto, estavel para testes), independente
// do texto visual mais descritivo mostrado dentro do card.
const PAYMENT_METHOD_OPTIONS: Array<{ id: PaymentMethod; ariaLabel: string; label: string; description: string; icon: IconName }> = [
  { id: 'pix', ariaLabel: 'PIX', label: 'Pix', description: 'Aprovação em segundos, sem taxa extra', icon: 'qr-code' },
  { id: 'cartao', ariaLabel: 'Cartão', label: 'Cartão de crédito', description: 'Cartão salvo ou novo, em até 12x', icon: 'credit-card' },
];

// Lançamento só com PIX: o cartão fica fora da escolha enquanto VITE_FF_CARTAO não
// for 'true'. Uma cobrança de cartão já pendente continua sendo acompanhada.
function opcoesDePagamento() {
  return isFeatureEnabled('pagamentoCartao')
    ? PAYMENT_METHOD_OPTIONS
    : PAYMENT_METHOD_OPTIONS.filter(opt => opt.id !== 'cartao');
}

type PixData = {
  qrCode?: string;
  qrCodeBase64?: string | null;
  ticketUrl?: string | null;
  validade?: string;
};

type PaymentStatus = 'AGUARDANDO' | 'PAGO' | 'FALHOU' | 'CANCELADO' | string;

type PaymentResponse = {
  id?: string;
  status?: PaymentStatus;
  pagamento?: {
    id?: string;
    status?: PaymentStatus;
    valor?: number;
    metodo?: string;
  };
  pix?: PixData;
  /** Campos ja normalizados por services/api.ts, independentes do gateway atual (Asaas). */
  linkPagamento?: string;
  paymentUrl?: string;
  asaas?: {
    paymentId?: string;
    invoiceUrl?: string;
    checkoutUrl?: string;
    billingType?: string;
  };
};

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

function getErrorMessage(error: unknown, fallback: string): string {
  const anyErr = error as any;
  const payload = anyErr?.response?.data;
  return (
    payload?.erro ||
    payload?.mensagem ||
    payload?.message ||
    anyErr?.message ||
    fallback
  );
}

function normalizeStatus(data: PaymentResponse | null): PaymentStatus {
  if (!data) return 'AGUARDANDO';
  // pagamento.status is the canonical field per backend contract ("PAGO", "PENDENTE", etc.)
  return data.pagamento?.status || data.status || 'AGUARDANDO';
}

function isPendingStatus(status: PaymentStatus): boolean {
  const normalized = String(status || '').toUpperCase();
  return normalized === 'AGUARDANDO' || normalized === 'PENDENTE';
}

// Backend so cria pagamento quando consulta.status === 'CONCLUIDA' (regra de
// negocio pos-atendimento). Antes disso a API responde 400/403 com mensagem
// especifica; tratamos esse caso separado de um erro generico.
function isConsultaNaoConcluidaError(error: unknown): boolean {
  const anyErr = error as any;
  const status = anyErr?.response?.status;
  if (status !== 400 && status !== 403) return false;
  const payload = anyErr?.response?.data;
  const msg = String(payload?.erro ?? payload?.mensagem ?? payload?.message ?? '').toLowerCase();
  return msg.includes('conclu') || msg.includes('finaliz');
}

// Sem CPF cadastrado o backend responde 422 antes de chamar o gateway Asaas
// (correcao aplicada no backend em 2026-07-30). Tratamos separado do erro
// generico para orientar o paciente a completar o cadastro, em vez de expor
// o texto tecnico da API.
function isCpfObrigatorioError(error: unknown): boolean {
  const anyErr = error as any;
  if (anyErr?.response?.status !== 422) return false;
  const payload = anyErr?.response?.data;
  const msg = String(payload?.erro ?? payload?.mensagem ?? payload?.message ?? '').toLowerCase();
  return msg.includes('cpf');
}

// Sem resposta do servidor (timeout, rede) ou erro de gateway (502/503/504, típico do
// Render acordando): o backend pode ter seguido e cobrado. Nesses casos a tela não
// libera outra tentativa antes de reconciliar com syncPagamento. Revisão pré-lançamento, B1.
function isSemRespostaError(error: unknown): boolean {
  const anyErr = error as any;
  if (!anyErr?.response) return true;
  // B1.3: outra tentativa para a mesma consulta já está em andamento no servidor (clique
  // duplo, duas abas) ou a cobrança anterior não pôde ser cancelada. Pode ter cobrado: reconcilia.
  if (isCobrancaEmAndamentoError(error)) return true;
  const status = anyErr.response.status;
  return status === 502 || status === 503 || status === 504;
}

function isSemPagamentoError(error: unknown): boolean {
  // Contrato: GET /v1/pagamentos/sync/:consultaId responde 404 quando não há pagamento
  // para a consulta (docs/plans/2026-11-30-contrato-pwa-backend.md).
  return (error as any)?.response?.status === 404;
}

function hasPixFields(data: { pix?: PixData } | null | undefined): boolean {
  return Boolean(data?.pix?.qrCode || data?.pix?.qrCodeBase64 || data?.pix?.ticketUrl);
}

function isCobrancaEmAndamentoError(error: unknown): boolean {
  const anyErr = error as any;
  return anyErr?.response?.status === 409 && anyErr?.response?.data?.codigo === 'COBRANCA_EM_ANDAMENTO';
}

// Estorno, contestação ou recusa por risco: o backend não gera outra cobrança (RN-061).
function isPagamentoBloqueadoError(error: unknown): boolean {
  const anyErr = error as any;
  return anyErr?.response?.status === 409 && anyErr?.response?.data?.codigo === 'PAGAMENTO_BLOQUEADO';
}

function isConsultaJaPagaError(error: unknown): boolean {
  return (error as any)?.response?.status === 409 && !isCobrancaEmAndamentoError(error) && !isPagamentoBloqueadoError(error);
}

// 403 tambem e usado pelo backend para "consulta ainda nao concluida" (ver
// isConsultaNaoConcluidaError); aqui cobrimos o outro caso de 403: consulta
// pertence a outro paciente. Bloqueia o acesso a tela inteira.
function isAcessoNegadoError(error: unknown): boolean {
  const anyErr = error as any;
  if (anyErr?.response?.status !== 403) return false;
  return !isConsultaNaoConcluidaError(error);
}

type BlockedReason = 'consulta_nao_concluida' | 'cpf_obrigatorio' | 'consulta_ja_paga' | 'acesso_negado' | 'pagamento_bloqueado';

// Classifica os erros conhecidos do fluxo de pagamento (ver tabela de casos de
// erro do checklist de validacao) em um blockedReason + mensagem amigavel, sem
// expor o texto tecnico cru da API ao paciente.
function classifyPaymentError(error: unknown, fallback: string): { blockedReason: BlockedReason | null; message: string } {
  if (isCpfObrigatorioError(error)) {
    return {
      blockedReason: 'cpf_obrigatorio',
      message: 'Para pagar, complete seu cadastro com CPF.',
    };
  }
  if (isPagamentoBloqueadoError(error)) {
    return {
      blockedReason: 'pagamento_bloqueado',
      message: 'Não é possível gerar outra cobrança para esta consulta. Fale com o suporte pela Ajuda.',
    };
  }
  if (isConsultaJaPagaError(error)) {
    return { blockedReason: 'consulta_ja_paga', message: 'Esta consulta já foi paga.' };
  }
  if (isAcessoNegadoError(error)) {
    return {
      blockedReason: 'acesso_negado',
      message: 'Você não tem permissão para acessar o pagamento desta consulta.',
    };
  }
  if (isConsultaNaoConcluidaError(error)) {
    return {
      blockedReason: 'consulta_nao_concluida',
      message: 'O pagamento só é liberado depois que a consulta é marcada como concluída. Isso costuma levar alguns minutos após o horário marcado — volte ao painel, que o botão de pagamento aparece automaticamente.',
    };
  }
  return { blockedReason: null, message: getErrorMessage(error, fallback) };
}

export default function Payment() {
  const navigate = useNavigate();
  const voltar = useVoltar();
  const location = useLocation();

  const state = (location.state as { consultaId?: string; valor?: number } | null) || null;
  const consultaIdFromQuery = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('consultaId') ?? undefined;
  }, [location.search]);

  const persistedConsultaId =
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('sejaatendido:lastConsultaId') ?? undefined
      : undefined;

  const consultaId = state?.consultaId ?? consultaIdFromQuery ?? persistedConsultaId;

  // Valor exibido (centavos inteiros). Vem do `location.state` quando a tela e
  // aberta pelo Dashboard; no "Tentar Novamente" e no reload de
  // `/payment?consultaId=` nao ha state, entao buscamos o valor na lista de
  // consultas do paciente (mesmo campo `valor` que o Dashboard repassa). E so
  // exibicao: o valor cobrado e sempre decidido pelo backend. Em falha ou valor
  // ausente, mantem o comportamento anterior (sem card "Valor", parcelas "Nx").
  const stateValor = typeof state?.valor === 'number' ? state.valor : undefined;
  const [fetchedValor, setFetchedValor] = useState<number | undefined>(undefined);
  const [loadingValor, setLoadingValor] = useState(false);
  const valorCentavos = stateValor ?? fetchedValor;

  useEffect(() => {
    if (stateValor !== undefined || !consultaIdFromQuery) return;
    let cancelled = false;
    setLoadingValor(true);
    (async () => {
      try {
        const consultas = await fetchMinhasConsultas();
        const consulta = consultas.find(c => c.id === consultaIdFromQuery);
        const valor = consulta?.valor;
        if (!cancelled && typeof valor === 'number' && Number.isInteger(valor) && valor >= 0) {
          setFetchedValor(valor);
        }
      } catch {
        // Silencioso: o valor e so exibicao e nao pode travar o pagamento.
      } finally {
        if (!cancelled) setLoadingValor(false);
      }
    })();
    return () => { cancelled = true; };
  }, [stateValor, consultaIdFromQuery]);

  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<PaymentStatus>('AGUARDANDO');
  const [paymentData, setPaymentData] = useState<PaymentResponse | null>(null);
  const [errorText, setErrorText] = useState('');
  const [copied, setCopied] = useState(false);
  // pixExpired: o QR/codigo copia-e-cola realmente venceu (campo `validade`).
  // pollTimedOut: o polling automatico desistiu (10min) mas o pagamento pode
  // ainda estar valido no gateway de pagamento — nesse caso oferecemos apenas
  // uma verificacao manual, para nao criar uma cobranca/QR duplicado.
  const [pixExpired, setPixExpired] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  // Existe um PIX em aberto, mas o servidor não devolveu o código dele.
  const [pixSemCodigo, setPixSemCodigo] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(false);
  const [manualChecking, setManualChecking] = useState(false);
  const [blockedReason, setBlockedReason] = useState<BlockedReason | null>(null);
  // Paciente sem CPF cadastrado: bloqueia o botao de pagar proativamente, antes
  // de tentar criar o pagamento e receber o 422 do backend.
  const [patientCpfMissing, setPatientCpfMissing] = useState(false);

  // Cartao (novo estilo Uber: cartao salvo reutilizavel ou cartao novo tokenizado
  // direto no Asaas — ver services/asaas.ts e services/api.ts:pagarComCartaoToken).
  const [cartoesSalvos, setCartoesSalvos] = useState<CartaoSalvo[]>([]);
  const [loadingCartoes, setLoadingCartoes] = useState(false);
  const [showNovoCartaoForm, setShowNovoCartaoForm] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [salvarCartaoChecked, setSalvarCartaoChecked] = useState(false);
  const [cardSubmitting, setCardSubmitting] = useState(false);
  const [cardResult, setCardResult] = useState<PagamentoCartaoResultado | null>(null);
  const [removingCartaoId, setRemovingCartaoId] = useState<string | null>(null);
  // Cobrança de cartão sem resultado definitivo (B1/R2): 'verificando' = conferindo no
  // servidor depois de um timeout; 'em_analise' = pagamento pendente, acompanhado pelo
  // polling; 'sem_confirmacao' = o servidor não respondeu nem ao sync. Em qualquer um
  // deles, novas tentativas (outro cartão ou PIX) ficam bloqueadas.
  const [cardPending, setCardPending] = useState<'verificando' | 'em_analise' | 'sem_confirmacao' | null>(null);
  const cardPendingRef = useRef(cardPending);
  cardPendingRef.current = cardPending;
  // R3: PIX pendente gerado e paciente escolheu "Cartão": pede confirmação antes de trocar.
  const [confirmTrocaParaCartao, setConfirmTrocaParaCartao] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollStartedAt = useRef<number | null>(null);
  // Guarda contra duplo-clique/duplo-submit alem do `disabled` do botao: o
  // `disabled` so reflete o novo estado no proximo render, e dois cliques muito
  // rapidos (ou eventos duplicados) poderiam disparar duas chamadas de criacao
  // de pagamento antes disso — o que geraria duas preferences/QR distintos.
  const submittingRef = useRef(false);

  useEffect(() => {
    if (consultaId && typeof window !== 'undefined') {
      window.sessionStorage.setItem('sejaatendido:lastConsultaId', consultaId);
    }
  }, [consultaId]);

  useEffect(() => {
    let active = true;
    async function checkPatientCpf() {
      const user = await getUser();
      if (!active) return;
      setPatientCpfMissing(user?.tipo === 'PACIENTE' && !user.cpf);
    }
    void checkPatientCpf();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Troca de método feita pelo paciente: limpa o estado do método anterior. Fica no
  // handler (e não num efeito sobre `method`) para a retomada ao abrir a tela poder
  // escolher o método sem apagar o pagamento pendente que acabou de carregar.
  function resetForMethodChange() {
    setPaymentData(null);
    setStatus('AGUARDANDO');
    setErrorText('');
    setPixExpired(false);
    setPollTimedOut(false);
    setBlockedReason(null);
    setCopied(false);
    setCardResult(null);
    setConfirmTrocaParaCartao(false);
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  function selectMethod(next: PaymentMethod, { confirmado = false } = {}) {
    if (next === method || cardPending) return;
    // R3: o QR já gerado continua pagável no banco mesmo se sumir da tela. Trocar para
    // cartão com PIX pendente pode gerar duas cobranças pagas; pede confirmação.
    const pixPendenteValido = Boolean(paymentData?.pix) && isPendingStatus(status) && !pixExpired;
    if (next === 'cartao' && pixPendenteValido && !confirmado) {
      setConfirmTrocaParaCartao(true);
      return;
    }
    resetForMethodChange();
    setMethod(next);
  }

  // Carrega os cartoes salvos do paciente ao abrir a aba "Cartao" (estilo Uber:
  // reutilizar um cartao salvo ou cadastrar um novo, nunca obrigatorio).
  useEffect(() => {
    if (method !== 'cartao') return;
    let active = true;

    async function loadCartoesSalvos() {
      setLoadingCartoes(true);
      try {
        const list = await fetchCartoesSalvos();
        if (!active) return;
        setCartoesSalvos(list);
        setShowNovoCartaoForm(list.length === 0);
      } catch {
        if (active) {
          setCartoesSalvos([]);
          setShowNovoCartaoForm(true);
        }
      } finally {
        if (active) setLoadingCartoes(false);
      }
    }

    void loadCartoesSalvos();
    return () => { active = false; };
  }, [method]);

  // Ao entrar na tela (ou trocar de consulta), verifica se ja existe um
  // pagamento em AGUARDANDO para essa consulta antes de oferecer "Gerar PIX"/
  // "Pagar com cartao". Isso evita criar uma preference/QR duplicada quando o
  // usuario recarrega a pagina ou volta para a tela de pagamento.
  useEffect(() => {
    let active = true;

    async function resumeExistingPayment() {
      if (!consultaId) return;
      setCheckingExisting(true);
      try {
        const sync = await syncPagamento(consultaId);
        if (!active) return;
        const nextStatus = normalizeStatus(sync as PaymentResponse);

        if (nextStatus === 'PAGO') {
          navigate('/dashboard', { replace: true, state: { paymentSuccess: true, consultaId } });
          return;
        }

        if (isPendingStatus(nextStatus)) {
          if (hasPixFields(sync as PaymentResponse)) {
            setMethod('pix');
            setPaymentData(sync as PaymentResponse);
            setStatus(nextStatus);
            startPolling(consultaId);
          } else if ((sync as PaymentResponse).pagamento?.metodo === 'PIX') {
            // PIX em aberto sem o código: gerar outro é seguro, o backend exclui a cobrança
            // anterior antes de criar a nova.
            setMethod('pix');
            setStatus(nextStatus);
            setPixSemCodigo(true);
            startPolling(consultaId);
          } else {
            // R2: pagamento pendente sem QR (cartão em análise). Não oferecer nova
            // cobrança; acompanhar pelo mesmo polling do PIX.
            setMethod('cartao');
            setStatus(nextStatus);
            setCardPending('em_analise');
            startPolling(consultaId);
          }
        }
      } catch (error) {
        if (isAcessoNegadoError(error)) {
          setBlockedReason('acesso_negado');
          setErrorText('Você não tem permissão para acessar o pagamento desta consulta.');
        }
        // Demais casos: sem pagamento existente ainda (ou falha transitoria na
        // verificacao) — segue o fluxo normal, deixando o usuario iniciar um
        // novo pagamento.
      } finally {
        if (active) setCheckingExisting(false);
      }
    }

    resumeExistingPayment();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultaId]);

  useEffect(() => {
    const validade = paymentData?.pix?.validade;
    if (!validade) return;

    const expirationTs = new Date(validade).getTime();
    if (Number.isNaN(expirationTs)) return;

    const updateExpiration = () => {
      if (Date.now() >= expirationTs) {
        setPixExpired(true);
        if (pollRef.current) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
      }
    };

    updateExpiration();
    const id = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      updateExpiration();
    }, 1000);
    return () => clearInterval(id);
  }, [paymentData?.pix?.validade]);

  async function handleCopyPixCode() {
    const qr = paymentData?.pix?.qrCode;
    if (!qr) return;
    try {
      await navigator.clipboard.writeText(qr);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorText('Não foi possível copiar o código PIX automaticamente.');
    }
  }

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  function startPolling(currentConsultaId: string) {
    stopPolling();
    pollStartedAt.current = Date.now();
    setPollTimedOut(false);

    pollRef.current = setInterval(async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const sync = await syncPagamento(currentConsultaId);
        const nextStatus = normalizeStatus(sync as PaymentResponse);
        setStatus(nextStatus);

        if (nextStatus === 'PAGO') {
          stopPolling();
          navigate('/dashboard', {
            replace: true,
            state: { paymentSuccess: true, consultaId: currentConsultaId },
          });
          return;
        }

        if (!isPendingStatus(nextStatus)) {
          stopPolling();
          setPixSemCodigo(false);
          releaseCardPending();
          return;
        }

        const startedAt = pollStartedAt.current ?? Date.now();
        if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
          // O polling automatico desiste, mas o pagamento pode continuar valido
          // no gateway (webhook so demorou). Nao marcamos como "expirado":
          // isso evita oferecer "gerar novo QR" e criar uma cobranca duplicada.
          stopPolling();
          setPollTimedOut(true);
        }
      } catch {
        // Silent polling errors to avoid interrupting checkout UI.
      }
    }, POLL_INTERVAL_MS);
  }

  // O cartão pendente terminou sem pagar (FALHOU, CANCELADO...): libera nova tentativa.
  function releaseCardPending() {
    if (!cardPendingRef.current) return;
    setCardPending(null);
    setErrorText('O pagamento com cartão não foi concluído. Você pode tentar novamente.');
  }

  // B1: a cobrança de cartão ficou sem resposta. Antes de liberar outra tentativa,
  // pergunta ao servidor se ela existe.
  async function reconcileCardPayment() {
    if (!consultaId) return;
    setCardPending('verificando');
    setErrorText('');
    try {
      const sync = await syncPagamento(consultaId);
      const nextStatus = normalizeStatus(sync as PaymentResponse);
      setStatus(nextStatus);
      if (nextStatus === 'PAGO') {
        navigate('/dashboard', { replace: true, state: { paymentSuccess: true, consultaId } });
        return;
      }
      if (isPendingStatus(nextStatus)) {
        setCardPending('em_analise');
        startPolling(consultaId);
        return;
      }
      setCardPending(null);
      setErrorText('O pagamento com cartão não foi concluído. Você pode tentar novamente.');
    } catch (error) {
      if (isSemPagamentoError(error)) {
        setCardPending(null);
        setErrorText('Não recebemos a resposta do pagamento e nenhuma cobrança foi registrada. Você pode tentar novamente.');
        return;
      }
      setCardPending('sem_confirmacao');
    }
  }

  // B1: o POST do PIX ficou sem resposta. Se o servidor chegou a gerar a cobrança,
  // mostra o QR dela em vez de criar outra.
  async function retomarPixSemResposta(id: string): Promise<boolean> {
    try {
      const sync = await syncPagamento(id);
      const nextStatus = normalizeStatus(sync as PaymentResponse);
      if (nextStatus === 'PAGO') {
        navigate('/dashboard', { replace: true, state: { paymentSuccess: true, consultaId: id } });
        return true;
      }
      if (isPendingStatus(nextStatus) && hasPixFields(sync as PaymentResponse)) {
        setPaymentData(sync as PaymentResponse);
        setStatus(nextStatus);
        setPixExpired(false);
        startPolling(id);
        return true;
      }
    } catch {
      // Sem pagamento registrado (404) ou servidor ainda fora: segue para a mensagem de erro.
    }
    return false;
  }

  async function handleManualCheck() {
    if (!consultaId || manualChecking) return;
    setManualChecking(true);
    setErrorText('');
    try {
      const sync = await syncPagamento(consultaId);
      const nextStatus = normalizeStatus(sync as PaymentResponse);
      setStatus(nextStatus);

      if (nextStatus === 'PAGO') {
        stopPolling();
        navigate('/dashboard', { replace: true, state: { paymentSuccess: true, consultaId } });
        return;
      }

      if (isPendingStatus(nextStatus)) {
        // Ainda pendente: retoma o polling automatico com uma nova janela de timeout.
        startPolling(consultaId);
      } else {
        stopPolling();
        releaseCardPending();
      }
    } catch (error) {
      setErrorText(getErrorMessage(error, 'Não foi possível verificar o pagamento agora. Tente novamente em instantes.'));
    } finally {
      setManualChecking(false);
    }
  }

  async function createPixPayment() {
    if (!consultaId) {
      setErrorText('ID da consulta não encontrado.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;

    setLoading(true);
    setErrorText('');
    setBlockedReason(null);

    try {
      // O valor cobrado e sempre o definido pelo medico (valorConsultaCentavos);
      // o frontend nao envia mais valorCentavos, o backend ignora se enviado.
      const data = (await criarPagamento({ consultaId, metodoPagamento: 'pix' })) as PaymentResponse;

      if (!hasPixFields(data)) {
        setErrorText('Resposta de PIX inválida: QR Code não retornado pelo backend.');
        return;
      }

      setPaymentData(data);
      setStatus(normalizeStatus(data));
      setPixExpired(false);
      setPixSemCodigo(false);
      startPolling(consultaId);
    } catch (error) {
      if (isSemRespostaError(error) && await retomarPixSemResposta(consultaId)) return;
      const { blockedReason: reason, message } = classifyPaymentError(error, 'Falha ao gerar pagamento PIX.');
      setBlockedReason(reason);
      setErrorText(message);
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  }

  // Interpreta a resposta comum aos dois fluxos de cartao (novo tokenizado ou
  // salvo): navega para o dashboard quando aprovado, ou expõe o motivo da
  // recusa para o paciente tentar de novo (outro cartao ou Pix). O motivo da
  // recusa e mostrado so no banner dedicado (cardResult), evitando duplicar a
  // mensagem no banner generico de erro.
  function handleCardPaymentResult(data: PagamentoCartaoResponse) {
    setCardResult(data?.cartao ?? null);

    const aprovado = data?.cartao?.aprovado;
    const pagamentoStatus = data?.pagamento?.status;

    if (aprovado === true || pagamentoStatus === 'PAGO') {
      navigate('/dashboard', { replace: true, state: { paymentSuccess: true, consultaId } });
      return;
    }
    if (aprovado === false) return;

    // R2: sem resultado definitivo (cartão em análise no Asaas). Bloqueia novas
    // tentativas e acompanha pelo polling até PAGO ou recusa.
    setCardPending('em_analise');
    if (consultaId) startPolling(consultaId);
  }

  async function handlePagarComCartaoSalvo(cartaoId: string) {
    if (!consultaId || submittingRef.current || cardPendingRef.current) return;
    submittingRef.current = true;

    setCardSubmitting(true);
    setErrorText('');
    setBlockedReason(null);
    setCardResult(null);

    try {
      const data = await pagarComCartaoToken({ consultaId, cartaoId });
      handleCardPaymentResult(data);
    } catch (error) {
      if (isSemRespostaError(error)) {
        await reconcileCardPayment();
        return;
      }
      const { blockedReason: reason, message } = classifyPaymentError(error, 'Falha ao pagar com o cartão salvo.');
      setBlockedReason(reason);
      setErrorText(message);
    } finally {
      setCardSubmitting(false);
      submittingRef.current = false;
    }
  }

  async function handleTokenizedNewCard(result: CreditCardTokenResult) {
    if (!consultaId) {
      setErrorText('ID da consulta não encontrado.');
      return;
    }
    if (submittingRef.current || cardPendingRef.current) return;
    submittingRef.current = true;

    setErrorText('');
    setBlockedReason(null);
    setCardResult(null);

    try {
      const data = await pagarComCartaoToken({
        consultaId,
        token: result.token,
        paymentMethodId: 'credit_card',
        installments: installments > 1 ? installments : undefined,
        salvarCartao: salvarCartaoChecked,
        ultimosDigitos: result.ultimosDigitos,
        bandeira: result.bandeira,
        titular: result.titular,
      });
      handleCardPaymentResult(data);
    } catch (error) {
      if (isSemRespostaError(error)) {
        await reconcileCardPayment();
        return;
      }
      const { blockedReason: reason, message } = classifyPaymentError(error, 'Falha ao pagar com o cartão.');
      setBlockedReason(reason);
      setErrorText(message);
    } finally {
      submittingRef.current = false;
    }
  }

  async function handleRemoveCartaoSalvo(cartaoId: string) {
    setRemovingCartaoId(cartaoId);
    setErrorText('');
    try {
      await removerCartaoSalvo(cartaoId);
      setCartoesSalvos(prev => {
        const next = prev.filter(c => c.id !== cartaoId);
        if (next.length === 0) setShowNovoCartaoForm(true);
        return next;
      });
    } catch (error) {
      setErrorText(getErrorMessage(error, 'Não foi possível remover o cartão.'));
    } finally {
      setRemovingCartaoId(null);
    }
  }

  const pix = paymentData?.pix;
  const validadeText = pix?.validade ? formatPixValidade(pix.validade) : null;

  // Consulta de outro paciente (403): bloqueia o acesso à tela inteira, sem
  // oferecer nenhuma opção de pagamento.
  if (blockedReason === 'acesso_negado') {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', flexDirection: 'column' }}>
        <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
          <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
          <span style={{ color: '#fff', fontSize: 18, fontWeight: 800 }}>Pagamento</span>
        </div>
        <div style={{ flex: 1, padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <p role="alert" style={{ fontSize: 15, color: Colors.error, fontWeight: 700, marginBottom: 16 }}>
              {errorText || 'Você não tem permissão para acessar o pagamento desta consulta.'}
            </p>
            <button type="button" onClick={() => navigate('/dashboard')} style={{ backgroundColor: Colors.primary, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '12px 20px', fontWeight: 700, cursor: 'pointer' }}>
              Voltar ao painel
            </button>
          </div>
        </div>
      </div>
    );
  }


  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg, display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800 }}>Pagamento</span>
      </div>

      <div style={{ flex: 1, padding: 20, overflowY: 'auto' }}>
        {/* Consulta info */}
        {consultaId && (
          <div style={{ backgroundColor: Colors.card, borderRadius: 16, padding: '14px 16px', marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: Colors.textMuted, fontWeight: 600 }}>Consulta</span>
            <span style={{ fontSize: 13, color: Colors.textPrimary, fontFamily: 'monospace', fontWeight: 700 }}>{consultaId.slice(0, 12)}…</span>
          </div>
        )}
        {(valorCentavos !== undefined || loadingValor) && (
          <div style={{ backgroundColor: Colors.card, borderRadius: 16, padding: '14px 16px', marginBottom: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 15, color: Colors.textSecondary, fontWeight: 600 }}>Valor</span>
            {valorCentavos !== undefined ? (
              <span style={{ fontSize: 20, fontWeight: 900, color: Colors.primary }}>{formatBRL(valorCentavos / 100)}</span>
            ) : (
              <span role="status" aria-live="polite" style={{ fontSize: 14, color: Colors.textMuted, fontWeight: 600 }}>Carregando valor…</span>
            )}
          </div>
        )}

        {/* Method selector: cards com icone + descricao, estilo checkout profissional */}
        <p style={{ fontSize: 13, fontWeight: 700, color: Colors.textSecondary, marginBottom: 10 }}>Forma de pagamento</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
          {opcoesDePagamento().map(opt => {
            const selected = method === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectMethod(opt.id)}
                disabled={loading || Boolean(cardPending)}
                aria-label={opt.ariaLabel}
                aria-pressed={selected}
                style={{
                  display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', width: '100%',
                  padding: '14px 16px', borderRadius: Radius.lg, cursor: (loading || cardPending) ? 'not-allowed' : 'pointer',
                  backgroundColor: selected ? Colors.accentSoft : Colors.card,
                  border: `2px solid ${selected ? Colors.primary : Colors.border}`,
                  boxShadow: selected ? `0 4px 12px ${Colors.primary}29` : '0 2px 6px rgba(0,0,0,0.05)',
                  transition: 'all 0.18s', opacity: (loading || cardPending) ? 0.6 : 1,
                }}
              >
                <span style={{
                  width: 42, height: 42, borderRadius: Radius.full, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  backgroundColor: selected ? Colors.primary : Colors.inputBg,
                  color: selected ? '#fff' : Colors.textSecondary,
                }}>
                  <Icon name={opt.icon} size={20} />
                </span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: Colors.textPrimary }}>{opt.label}</span>
                  <span style={{ display: 'block', fontSize: 12, color: Colors.textMuted, fontWeight: 600, marginTop: 2 }}>{opt.description}</span>
                </span>
                <Icon name={selected ? 'check-circle-filled' : 'check-circle'} size={20} color={selected ? Colors.primary : Colors.borderLight} />
              </button>
            );
          })}

          {/* Dinheiro: backend (Asaas) ainda nao tem endpoint equivalente — ver
              docs/processes/pagamentos-consulta.md. Mantido visivel e desabilitado
              (em vez de omitido) para deixar claro que a opcao esta planejada. */}
          <button type="button" disabled aria-disabled="true" aria-label="Dinheiro (indisponível)" style={{
            display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: Radius.lg,
            width: '100%', textAlign: 'left', cursor: 'not-allowed', font: 'inherit',
            backgroundColor: Colors.borderLight, border: `2px dashed ${Colors.border}`,
          }}>
            <span style={{
              width: 42, height: 42, borderRadius: Radius.full, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              backgroundColor: Colors.card, color: Colors.textMuted,
            }}>
              <Icon name="banknote" size={20} />
            </span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: Colors.textMuted }}>Dinheiro</span>
              <span style={{ display: 'block', fontSize: 12, color: Colors.textMuted, fontWeight: 600, marginTop: 2 }}>Em breve — pagamento presencial na consulta</span>
            </span>
            <span style={{ fontSize: 12, fontWeight: 800, color: Colors.warning, backgroundColor: Colors.warningLight, padding: '4px 10px', borderRadius: Radius.full, flexShrink: 0 }}>
              Indisponível
            </span>
          </button>
        </div>

        {confirmTrocaParaCartao && (
          <div role="alertdialog" aria-labelledby="troca-cartao-titulo" style={{ backgroundColor: Colors.warningLight, borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1px solid #FFB74D' }}>
            <p id="troca-cartao-titulo" style={{ fontSize: 14, color: '#E65100', fontWeight: 700, marginBottom: 10 }}>
              Você já gerou um PIX para esta consulta. Se pagar com cartão e também pagar o PIX, serão duas cobranças.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setConfirmTrocaParaCartao(false)} style={{ backgroundColor: '#E65100', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
                Continuar com o PIX
              </button>
              <button type="button" onClick={() => selectMethod('cartao', { confirmado: true })} style={{ backgroundColor: 'transparent', color: '#E65100', border: '1px solid #E65100', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
                Pagar com cartão mesmo assim
              </button>
            </div>
          </div>
        )}

        {/* Error banner */}
        {errorText && (
          <div style={{ backgroundColor: '#FFEBEE', borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1px solid #EF9A9A' }}>
            <span style={{ fontSize: 14, color: '#C62828', fontWeight: 600 }} role="alert">{errorText}</span>
          </div>
        )}

        {/* CPF obrigatorio: bloqueia o pagamento (proativamente ou apos 422 do backend) ate o paciente completar o cadastro. */}
        {(patientCpfMissing || blockedReason === 'cpf_obrigatorio') && (
          <div style={{ backgroundColor: Colors.warningLight, borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1px solid #FFB74D' }}>
            {!errorText && (
              <span style={{ fontSize: 14, color: '#E65100', fontWeight: 600, display: 'block', marginBottom: 10 }}>
                Para pagar, complete seu cadastro com CPF.
              </span>
            )}
            <button type="button" onClick={() => navigate('/profile')} style={{ backgroundColor: '#E65100', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
              Completar cadastro
            </button>
          </div>
        )}

        {/* Consulta ja paga: nada mais a fazer, so voltar ao painel. */}
        {blockedReason === 'consulta_ja_paga' && (
          <button type="button" onClick={() => navigate('/dashboard')} style={{
            width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: 16,
            border: `1px solid ${Colors.border}`, cursor: 'pointer',
            color: Colors.textSecondary, fontSize: 15, fontWeight: 700, marginBottom: 16,
          }}>
            Voltar ao painel
          </button>
        )}

        {method === 'pix' ? (
          <>
            {checkingExisting && !paymentData && (
              <div style={{ textAlign: 'center', padding: '16px 0', fontSize: 13, color: Colors.textMuted, fontWeight: 600 }}>
                Verificando se já existe um pagamento em andamento…
              </div>
            )}

            {pixSemCodigo && !paymentData && (
              <p role="status" style={{ fontSize: 14, color: Colors.textSecondary, marginBottom: 12, lineHeight: 1.5 }}>
                Você já tem um PIX em aberto para esta consulta. Se já pagou, aguarde: a confirmação aparece aqui. Se ainda não pagou, gere um novo código; o anterior deixa de valer.
              </p>
            )}

            {!paymentData && !checkingExisting && blockedReason !== 'consulta_nao_concluida' && blockedReason !== 'consulta_ja_paga' && blockedReason !== 'pagamento_bloqueado' && (
              <button type="button" onClick={createPixPayment} disabled={loading || !consultaId || patientCpfMissing} style={{
                width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: 18,
                border: 'none', cursor: (loading || !consultaId || patientCpfMissing) ? 'not-allowed' : 'pointer',
                color: '#fff', fontSize: 16, fontWeight: 700, opacity: (loading || !consultaId || patientCpfMissing) ? 0.6 : 1,
                boxShadow: `0 6px 12px ${Colors.primary}59`,
              }}>
                {loading ? 'Gerando PIX…' : pixSemCodigo ? 'Gerar novo código PIX' : 'Gerar código PIX'}
              </button>
            )}

            {blockedReason === 'consulta_nao_concluida' && !paymentData && (
              <button type="button" onClick={createPixPayment} disabled={loading} style={{
                width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: 16,
                border: `1px solid ${Colors.border}`, cursor: loading ? 'not-allowed' : 'pointer',
                color: Colors.textSecondary, fontSize: 15, fontWeight: 700,
              }}>
                {loading ? 'Verificando…' : 'Tentar novamente'}
              </button>
            )}

            {pix && (
              <div style={{ backgroundColor: Colors.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 13, color: Colors.textMuted, fontWeight: 600 }}>Status</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: status === 'PAGO' ? Colors.success : Colors.primary }}>{formatStatusLabel(status)}</span>
                </div>
                {validadeText && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <span style={{ fontSize: 13, color: Colors.textMuted, fontWeight: 600 }}>Válido até</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: pixExpired ? Colors.error : Colors.textPrimary }}>{validadeText}</span>
                  </div>
                )}

                {pix.qrCodeBase64 && (
                  <img src={`data:image/png;base64,${pix.qrCodeBase64}`} alt="QR Code PIX" style={{ width: 220, height: 220, objectFit: 'contain', borderRadius: 12 }} />
                )}

                {pix.qrCode && (
                  <div style={{ width: '100%' }}>
                    <p style={{ fontSize: 13, fontWeight: 700, color: Colors.textSecondary, marginBottom: 8 }}>Código copia e cola</p>
                    <div style={{ backgroundColor: Colors.inputBg, borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${Colors.border}` }}>
                      <span style={{ flex: 1, fontSize: 12, color: Colors.textPrimary, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pix.qrCode}</span>
                      <button type="button" onClick={handleCopyPixCode} style={{ backgroundColor: copied ? Colors.success : Colors.primary, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
                        {copied ? '✓ Copiado' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                )}

                {safeExternalUrl(pix.ticketUrl) && (
                  <a href={safeExternalUrl(pix.ticketUrl) ?? undefined} target="_blank" rel="noopener noreferrer" style={{ width: '100%', textAlign: 'center', backgroundColor: '#00B3FF22', color: '#0077AA', borderRadius: 12, padding: '14px 0', display: 'block', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>
                    Abrir link de pagamento ↗
                  </a>
                )}

                {pollTimedOut && !pixExpired && isPendingStatus(status) && (
                  <div style={{ width: '100%', textAlign: 'center' }}>
                    <p style={{ fontSize: 12, color: Colors.textMuted, marginBottom: 8 }}>
                      Ainda não recebemos a confirmação do pagamento. Isso pode levar alguns minutos — você pode continuar aguardando ou verificar manualmente.
                    </p>
                    <button type="button" onClick={handleManualCheck} disabled={manualChecking} style={{ width: '100%', backgroundColor: Colors.card, borderRadius: Radius.md, padding: 14, border: `1px solid ${Colors.border}`, cursor: manualChecking ? 'not-allowed' : 'pointer', color: Colors.textPrimary, fontWeight: 700, fontSize: 14 }}>
                      {manualChecking ? 'Verificando…' : 'Verificar pagamento agora'}
                    </button>
                  </div>
                )}

                {(pixExpired || status === 'FALHOU') && (
                  <button type="button" onClick={createPixPayment} disabled={loading} style={{ width: '100%', backgroundColor: Colors.primary, borderRadius: Radius.md, padding: 16, border: 'none', cursor: 'pointer', color: '#fff', fontWeight: 700, fontSize: 15 }}>
                    Gerar novo código PIX
                  </button>
                )}

                {!pollTimedOut && !pixExpired && isPendingStatus(status) && (
                  <button type="button" onClick={handleManualCheck} disabled={manualChecking} style={{ width: '100%', backgroundColor: 'transparent', borderRadius: Radius.md, padding: 12, border: 'none', cursor: manualChecking ? 'not-allowed' : 'pointer', color: Colors.textSecondary, fontWeight: 600, fontSize: 13, textDecoration: 'underline' }}>
                    {manualChecking ? 'Verificando…' : 'Já paguei / verificar agora'}
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
            <>
              {cardPending && (
                <div role="status" aria-live="polite" style={{ backgroundColor: Colors.warningLight, borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1px solid #FFB74D' }}>
                  <span style={{ fontSize: 14, color: '#E65100', fontWeight: 700, display: 'block' }}>
                    {cardPending === 'verificando' && 'Verificando pagamento…'}
                    {cardPending === 'em_analise' && 'Pagamento em análise. Assim que for confirmado, você volta ao painel. Não pague de novo para não gerar duas cobranças.'}
                    {cardPending === 'sem_confirmacao' && 'Não conseguimos confirmar se o pagamento foi feito. Para não cobrar duas vezes, verifique antes de tentar de novo.'}
                  </span>
                  {(cardPending === 'sem_confirmacao' || (cardPending === 'em_analise' && pollTimedOut)) && (
                    <button
                      type="button"
                      onClick={cardPending === 'sem_confirmacao' ? reconcileCardPayment : handleManualCheck}
                      disabled={manualChecking}
                      style={{ marginTop: 10, backgroundColor: '#E65100', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                    >
                      {manualChecking ? 'Verificando…' : 'Verificar pagamento agora'}
                    </button>
                  )}
                </div>
              )}

              {loadingCartoes && (
                <div style={{ textAlign: 'center', padding: '16px 0', fontSize: 13, color: Colors.textMuted, fontWeight: 600 }}>
                  Carregando cartões salvos…
                </div>
              )}

              {!loadingCartoes && cartoesSalvos.length > 0 && (
                <div style={{ backgroundColor: Colors.card, borderRadius: 16, padding: 16, marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                  <p style={{ fontSize: 13, fontWeight: 700, color: Colors.textSecondary, marginBottom: 12 }}>Escolha um cartão salvo</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {cartoesSalvos.map(c => (
                      <div key={c.id} style={{
                        display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
                        borderRadius: Radius.md, border: `1px solid ${Colors.border}`, backgroundColor: Colors.inputBg,
                      }}>
                        <span style={{
                          width: 36, height: 36, borderRadius: Radius.full, flexShrink: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          backgroundColor: Colors.card, color: Colors.textSecondary,
                        }}>
                          <Icon name="credit-card" size={18} />
                        </span>
                        <span style={{ flex: 1, fontSize: 14, color: Colors.textPrimary, fontWeight: 700 }}>
                          {(c.bandeira || 'Cartão').toUpperCase()} •••• {c.ultimosDigitos}
                        </span>
                        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => handlePagarComCartaoSalvo(c.id)}
                            disabled={cardSubmitting || !consultaId || Boolean(blockedReason) || patientCpfMissing || Boolean(cardPending)}
                            aria-label={`Pagar com cartão terminado em ${c.ultimosDigitos}`}
                            style={{
                              backgroundColor: Colors.primary, color: '#fff', border: 'none', borderRadius: 8,
                              padding: '8px 12px', fontWeight: 700, fontSize: 12,
                              cursor: cardSubmitting ? 'not-allowed' : 'pointer',
                              opacity: (cardSubmitting || !consultaId || Boolean(blockedReason) || patientCpfMissing || cardPending) ? 0.6 : 1,
                            }}
                          >
                            {cardSubmitting ? 'Pagando…' : 'Pagar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartaoSalvo(c.id)}
                            disabled={removingCartaoId === c.id}
                            aria-label={`Remover cartão terminado em ${c.ultimosDigitos}`}
                            style={{
                              backgroundColor: 'transparent', color: Colors.error, border: `1px solid ${Colors.error}`,
                              borderRadius: 8, padding: '8px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                              opacity: removingCartaoId === c.id ? 0.6 : 1,
                            }}
                          >
                            {removingCartaoId === c.id ? 'Removendo…' : 'Remover'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNovoCartaoForm(v => !v)}
                    style={{
                      marginTop: 10, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      backgroundColor: 'transparent', border: `1.5px dashed ${Colors.border}`, borderRadius: Radius.md,
                      color: Colors.primary, fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: '10px 0',
                    }}
                  >
                    <Icon name="plus-circle" size={16} />
                    {showNovoCartaoForm ? 'Cancelar' : 'Adicionar novo cartão'}
                  </button>
                </div>
              )}

              {cardResult?.aprovado === false && (
                <div style={{ backgroundColor: '#FFEBEE', borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1px solid #EF9A9A' }}>
                  <span style={{ fontSize: 14, color: '#C62828', fontWeight: 600, display: 'block', marginBottom: 8 }}>
                    Pagamento não aprovado{cardResult.statusDetail ? `: ${cardResult.statusDetail}` : '.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectMethod('pix')}
                    style={{ backgroundColor: '#C62828', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                  >
                    Tentar pagar com Pix
                  </button>
                </div>
              )}

              {!loadingCartoes && (cartoesSalvos.length === 0 || showNovoCartaoForm)
                && blockedReason !== 'consulta_ja_paga' && blockedReason !== 'pagamento_bloqueado' && !patientCpfMissing && (
                <div style={{ backgroundColor: Colors.card, borderRadius: 16, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <span style={{
                      width: 32, height: 32, borderRadius: Radius.full, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      backgroundColor: Colors.accentSoft, color: Colors.primary,
                    }}>
                      <Icon name="credit-card" size={16} />
                    </span>
                    <p style={{ fontSize: 14, fontWeight: 800, color: Colors.textPrimary, margin: 0 }}>Novo cartão de crédito</p>
                  </div>
                  <CreditCardForm
                    submitLabel="Pagar com este cartão"
                    disabled={!consultaId || Boolean(blockedReason) || Boolean(cardPending)}
                    onTokenized={handleTokenizedNewCard}
                  >
                    <div style={{ marginBottom: 12 }}>
                      <label htmlFor="parcelas" style={{ fontSize: 12, fontWeight: 700, color: Colors.textSecondary, marginBottom: 6, display: 'block' }}>
                        Parcelas
                      </label>
                      <select
                        id="parcelas"
                        value={installments}
                        onChange={e => setInstallments(Number(e.target.value))}
                        style={{ width: '100%', backgroundColor: Colors.inputBg, borderRadius: 12, padding: '12px 14px', fontSize: 14, border: `1px solid ${Colors.border}`, color: Colors.textPrimary }}
                      >
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(n => {
                          const label = valorCentavos !== undefined
                            ? installmentLabel(valorCentavos, n)
                            : (n === 1 ? 'À vista' : `${n}x`);
                          return <option key={n} value={n}>{label}</option>;
                        })}
                      </select>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 13, color: Colors.textSecondary, fontWeight: 600 }}>
                      <input type="checkbox" checked={salvarCartaoChecked} onChange={e => setSalvarCartaoChecked(e.target.checked)} />
                      Salvar este cartão para próximos pagamentos
                    </label>
                  </CreditCardForm>
                </div>
              )}
            </>
        )}
      </div>
    </div>
  );
}

