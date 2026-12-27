import axios, { AxiosHeaders } from 'axios';
import { API_URL } from '../config/api';
import {
  clearAuthSession,
  getRefreshToken,
  getToken,
  saveRefreshToken,
  saveToken,
} from '../storage/localStorage';
import { emitSessionExpired, shouldRedirectOnSessionLoss } from '../utils/sessionExpired';
import type {
  CasoRevisaoStatus,
  DenylistTipo,
  RiscoFaixa,
} from '../constants/riscoStatus';

const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

type RetriableAxiosRequestConfig = {
  _retry?: boolean;
} & Parameters<typeof api.request>[0];

async function refreshAccessToken(refreshToken: string): Promise<{ accessToken?: string; refreshToken?: string }> {
  const refreshEndpoints = ['/auth/refresh-token', '/auth/refresh'];

  for (const endpoint of refreshEndpoints) {
    try {
      const response = await axios.post(
        `${API_URL}${endpoint}`,
        { refreshToken },
        { timeout: 10000, headers: { 'Content-Type': 'application/json' } },
      );

      return {
        accessToken: response.data?.accessToken ?? response.data?.token,
        refreshToken: response.data?.refreshToken,
      };
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 404 || status === 405) continue;
      throw error;
    }
  }

  return {};
}

api.interceptors.request.use(
  async (config) => {
    const token = await getToken();
    if (token) {
      if (!config.headers) config.headers = new AxiosHeaders();
      if (config.headers instanceof AxiosHeaders) {
        config.headers.set('Authorization', `Bearer ${token}`);
      } else {
        (config.headers as Record<string, string>).Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
);

function setAuthHeader(config: RetriableAxiosRequestConfig, accessToken: string) {
  if (!config.headers) config.headers = new AxiosHeaders();
  if (config.headers instanceof AxiosHeaders) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  } else {
    (config.headers as Record<string, string>).Authorization = `Bearer ${accessToken}`;
  }
}

function getAuthHeader(config: RetriableAxiosRequestConfig): string | undefined {
  const headers = config.headers as AxiosHeaders | Record<string, unknown> | undefined;
  if (!headers) return undefined;
  const value = headers instanceof AxiosHeaders ? headers.get('Authorization') : headers.Authorization;
  return typeof value === 'string' ? value : undefined;
}

// Single-flight: várias requisições que recebem 401 ao mesmo tempo compartilham UM refresh.
// O backend faz rotação atômica do refresh token, então um segundo refresh concorrente
// com o token antigo seria rejeitado e derrubaria a sessão.
let refreshInFlight: Promise<string | null> | null = null;

export function refreshSessionOnce(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return null;
      const result = await refreshAccessToken(refreshToken);
      if (!result.accessToken) return null;
      await saveToken(result.accessToken);
      if (result.refreshToken) await saveRefreshToken(result.refreshToken);
      return result.accessToken;
    })()
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status: number | undefined = error.response?.status;
    const originalConfig = error.config as RetriableAxiosRequestConfig | undefined;

    if (status === 401 && originalConfig && !originalConfig._retry) {
      originalConfig._retry = true;

      // Se outro refresh já trocou o token depois que esta requisição saiu, só repete com o novo.
      const currentToken = await getToken();
      if (currentToken && getAuthHeader(originalConfig) !== `Bearer ${currentToken}`) {
        setAuthHeader(originalConfig, currentToken);
        return api.request(originalConfig);
      }

      const accessToken = await refreshSessionOnce();
      if (!accessToken) {
        await dropSession(Boolean(currentToken), originalConfig.url);
        return Promise.reject(error);
      }
      setAuthHeader(originalConfig, accessToken);
      return api.request(originalConfig);
    }

    if (status === 401) await dropSession(Boolean(await getToken()), originalConfig?.url);
    return Promise.reject(error);
  },
);

/**
 * Limpa a sessão após um 401 sem renovação e, se havia token e a requisição não é de
 * autenticação (login, cadastro, refresh, logout, e-mails), avisa o App para ir ao /login
 * (evento `app:session-expired`, ver src/utils/sessionExpired.ts).
 */
async function dropSession(hadToken: boolean, requestUrl: string | undefined): Promise<void> {
  await clearAuthSession();
  if (hadToken && shouldRedirectOnSessionLoss({ requestUrl: requestUrl ?? '' })) {
    emitSessionExpired();
  }
}

// AUTH
export interface LoginRequest { email: string; senha: string; }
export interface LoginCpfRequest { cpf: string; senha: string; }
export interface RegisterRequest {
  nome: string;
  email: string;
  cpf?: string;
  telefone?: string;
  crmNumero?: string;
  crmUf?: string;
  crm?: string;
  especialidade?: string;
  crmCartaoPdfNome?: string;
  crmCartaoPdfBase64?: string;
  crmCartaoPdfMimeType?: 'application/pdf' | string;
  aceitouTermos?: boolean;
  aceitouPrivacidade?: boolean;
  termosVersao?: string;
  privacidadeVersao?: string;
  senha: string;
  tipo: 'PACIENTE' | 'MEDICO';
}
export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  usuario: {
    id: string;
    nome: string;
    email: string;
    cpf?: string;
    telefone?: string;
    tipo: 'PACIENTE' | 'MEDICO' | 'ADMIN';
    crmCartaoValidado?: boolean;
    crmNumero?: string;
    crmUf?: string;
  };
}

export async function loginRequest(data: LoginRequest): Promise<AuthResponse> {
  const r = await api.post('/auth/login', data, { timeout: 15000 });
  return r.data;
}

export async function loginCpfRequest(data: LoginCpfRequest): Promise<AuthResponse> {
  try {
    const r = await api.post('/auth/login', data, { timeout: 15000 });
    return r.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      // The unified /auth/login endpoint may return 400 when receiving CPF instead of email.
      // Also fallback on 404/405 if the endpoint doesn't exist on this backend version.
      if (status === 400 || status === 404 || status === 405) {
        const fallback = await api.post('/auth/medicos/login', data, { timeout: 15000 });
        return fallback.data;
      }
    }
    throw error;
  }
}

export async function loginAppleRequest(identityToken: string, firstName?: string, lastName?: string): Promise<AuthResponse> {
  const body: Record<string, unknown> = { identityToken };
  if (firstName || lastName) body.user = { name: { firstName: firstName ?? '', lastName: lastName ?? '' } };
  const r = await api.post('/auth/apple', body);
  return r.data;
}

export async function logoutRequest(refreshToken: string): Promise<void> {
  await api.post('/auth/logout', { refreshToken });
}

export interface RegisterResponse {
  id?: string;
  accessToken: string;
  refreshToken: string;
  usuario: AuthResponse['usuario'];
  mensagem?: string;
}

export async function registerRequest(data: RegisterRequest): Promise<RegisterResponse> {
  const r = await api.post('/auth/registro', data, { timeout: 20000 });
  return r.data;
}

export async function confirmEmailRequest(token: string): Promise<void> {
  await api.post('/emails/confirmar-email', { token });
}

export async function resetPasswordRequest(token: string, novaSenha: string): Promise<void> {
  await api.post('/emails/resetar-senha', { token, novaSenha });
}

export async function forgotPasswordRequest(email: string): Promise<void> {
  await api.post('/emails/recuperar-senha', { email });
}

export async function resendConfirmEmailRequest(): Promise<void> {
  const endpoints = ['/emails/confirmar-email/enviar', '/emails/reenviar-confirmacao'];
  let lastError: unknown = null;

  for (const endpoint of endpoints) {
    try {
      await api.post(endpoint);
      return;
    } catch (error) {
      const status = (error as any)?.response?.status;
      lastError = error;
      if (status === 404 || status === 405) continue;
      throw error;
    }
  }

  throw lastError ?? new Error('Não foi possível reenviar o email de confirmação.');
}

// CRM
export type CrmCartaoOrigem = 'PDF_CARTEIRA' | 'QR_PAYLOAD' | null;

export interface CrmStatusResponse {
  crmCartaoValidado: boolean;
  status?: 'PENDENTE' | 'APROVADO' | 'REJEITADO' | string;
  statusAprovacao?: 'APROVADO' | 'PENDENTE' | 'REJEITADO' | string;
  crmNumero?: string;
  crmUf?: string;
  crmCartaoOrigem?: CrmCartaoOrigem;
  mensagem?: string;
  motivo?: string;
}

// SA121 (contrato R1): `GET /medicos/me/crm/status` do backend (main e backlog/integracao)
// devolve só os campos da carteirinha, sem `statusAprovacao`/`status`. Sem status explícito o
// PWA mostrava "Pendente" para todo médico, inclusive aprovado. Quando o status não vem, ele é
// completado com `medico.status` de `GET /usuarios/me`; se essa leitura falhar, a resposta
// original segue intacta (comportamento anterior, conservador: PENDENTE).
export async function fetchCrmStatus(): Promise<CrmStatusResponse> {
  const r = await api.get('/medicos/me/crm/status');
  const data: CrmStatusResponse = r.data ?? { crmCartaoValidado: false };
  if (data.statusAprovacao || data.status) return data;
  try {
    const medico = (await api.get('/usuarios/me')).data?.medico;
    const statusAprovacao = typeof medico?.status === 'string' ? medico.status : undefined;
    if (!statusAprovacao) return data;
    const motivo = data.motivo ?? (typeof medico?.motivoRejeicao === 'string' ? medico.motivoRejeicao : undefined);
    return { ...data, statusAprovacao, ...(motivo ? { motivo } : {}) };
  } catch {
    return data;
  }
}

// SA121 (contrato R2): `validarCartaoQrSchema` do backend exige `qr_payload` (main e
// backlog/integracao); `{ payload }` recebia sempre 400 "Dados inválidos".
export async function validarCrmQr(payload: string): Promise<CrmStatusResponse> {
  const r = await api.post('/medicos/me/crm/validar-cartao', { qr_payload: payload });
  return r.data;
}

export async function validarCrmCarteira(arquivo: File): Promise<CrmStatusResponse> {
  const formData = new FormData();
  formData.append('arquivo', arquivo);
  const r = await api.post('/medicos/me/crm/validar-carteira', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return r.data;
}

// MEDICOS
export interface Medico {
  id: string;
  usuarioId: string;
  especialidade?: string;
  especialidades?: string[];
  crmNumero?: string;
  crmUf?: string;
  crm?: string;
  fotoPerfil?: string;
  bio?: string;
  valorConsulta?: number;
  status?: string;
  aprovado?: boolean;
  usuario: { id: string; nome: string; email: string; telefone?: string };
}

export interface MedicoListResponse {
  medicos: Medico[];
  total: number;
  page: number;
}

const DEFAULT_VALOR_CONSULTA_CENTAVOS = 10000;

function normalizeValorConsultaCentavos(raw: any): number | undefined {
  const candidates = [
    raw?.valorConsulta,
    raw?.valorConsultaCentavos,
    raw?.valor_consulta,
    raw?.valor_consulta_centavos,
  ];

  for (const value of candidates) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }

  return undefined;
}

function normalizeMedico(raw: any): Medico {
  const medicoRaw = raw?.medico && typeof raw.medico === 'object' ? raw.medico : raw;
  const usuarioRaw = raw?.usuario ?? medicoRaw?.usuario ?? {};
  const nome = usuarioRaw?.nome ?? medicoRaw?.nome ?? raw?.nome ?? medicoRaw?.usuarioNome ?? raw?.usuarioNome ?? 'Médico';
  const email = usuarioRaw?.email ?? medicoRaw?.email ?? raw?.email ?? '';
  const telefone = usuarioRaw?.telefone ?? medicoRaw?.telefone ?? raw?.telefone;
  const especialidades = Array.isArray(medicoRaw?.especialidades)
    ? medicoRaw.especialidades
    : medicoRaw?.especialidade
      ? [medicoRaw.especialidade]
      : undefined;

  return {
    id: String(medicoRaw?.id ?? raw?.id ?? medicoRaw?.medicoId ?? raw?.medicoId ?? medicoRaw?.usuarioId ?? raw?.usuarioId ?? ''),
    usuarioId: String(medicoRaw?.usuarioId ?? raw?.usuarioId ?? usuarioRaw?.id ?? medicoRaw?.idUsuario ?? raw?.idUsuario ?? ''),
    especialidade: medicoRaw?.especialidade ?? raw?.especialidade ?? especialidades?.[0],
    especialidades,
    crmNumero: medicoRaw?.crmNumero ?? raw?.crmNumero,
    crmUf: medicoRaw?.crmUf ?? raw?.crmUf,
    crm: medicoRaw?.crm ?? raw?.crm,
    fotoPerfil: medicoRaw?.fotoPerfil ?? raw?.fotoPerfil,
    bio: medicoRaw?.bio ?? raw?.bio,
    valorConsulta: normalizeValorConsultaCentavos(medicoRaw) ?? normalizeValorConsultaCentavos(raw) ?? DEFAULT_VALOR_CONSULTA_CENTAVOS,
    status: medicoRaw?.status ?? raw?.status,
    aprovado: medicoRaw?.aprovado ?? raw?.aprovado,
    usuario: {
      id: String(usuarioRaw?.id ?? medicoRaw?.usuarioId ?? raw?.usuarioId ?? medicoRaw?.id ?? raw?.id ?? ''),
      nome,
      email,
      telefone,
    },
  };
}

function logMedicosTelemetry(rawPayload: unknown, normalized: Medico[], params?: { especialidade?: string; nome?: string; page?: number; limit?: number }) {
  if (!import.meta.env.DEV) return;

  const rawList = Array.isArray((rawPayload as any)?.medicos)
    ? (rawPayload as any).medicos
    : Array.isArray(rawPayload)
      ? rawPayload
      : [];

  console.groupCollapsed('[telemetry] GET /medicos payload diagnostics');
  console.log('query params:', params ?? null);
  console.log('raw payload type:', typeof rawPayload, 'raw length:', rawList.length);
  console.log('raw payload sample:', rawPayload);

  const rawShape = rawList.map((item: any, index: number) => ({
    index,
    id: item?.id,
    usuarioId: item?.usuarioId,
    hasUsuarioObject: Boolean(item?.usuario && typeof item.usuario === 'object'),
    usuarioKeys: item?.usuario && typeof item.usuario === 'object' ? Object.keys(item.usuario) : [],
    topLevelKeys: item && typeof item === 'object' ? Object.keys(item) : [],
    nomeCandidates: {
      usuarioNome: item?.usuario?.nome,
      nome: item?.nome,
      usuarioNomeFlat: item?.usuarioNome,
    },
    status: item?.status,
    aprovado: item?.aprovado,
  }));

  console.table(rawShape);
  console.log('normalized doctors:', normalized);
  console.groupEnd();
}

export async function fetchMedicos(params?: { especialidade?: string; nome?: string; page?: number; limit?: number }): Promise<Medico[]> {
  const mergedParams = {
    page: params?.page ?? 1,
    limit: params?.limit ?? 100,
    ...(params?.especialidade ? { especialidade: params.especialidade } : {}),
    ...(params?.nome ? { nome: params.nome } : {}),
  };
  const r = await api.get('/medicos', { params: mergedParams });
  const list = r.data?.medicos ?? r.data ?? [];
  if (!Array.isArray(list)) {
    logMedicosTelemetry(r.data, [], mergedParams);
    return [];
  }

  const normalized = list.map(normalizeMedico).filter((m) => Boolean(m.id));
  logMedicosTelemetry(r.data, normalized, mergedParams);
  return normalized;
}

export async function fetchMedicoById(id: string): Promise<Medico> {
  const r = await api.get(`/medicos/${id}`);
  return normalizeMedico(r.data?.medico ?? r.data);
}

export async function fetchMedicoPerfil(): Promise<Medico> {
  const r = await api.get('/medicos/me');
  return normalizeMedico(r.data?.medico ?? r.data);
}

// Perfil profissional do médico: especialidades e valor da consulta (centavos). A única
// rota de escrita do backend é PUT /medicos/me/perfil (não existe PUT /medicos/me).
export async function updateMedicoPerfil(data: { especialidades?: string[]; valorConsulta?: number }): Promise<Medico> {
  const r = await api.put('/medicos/me/perfil', {
    ...(data.especialidades ? { especialidades: data.especialidades } : {}),
    ...(typeof data.valorConsulta === 'number' ? { valorConsultaCentavos: data.valorConsulta } : {}),
  });
  return normalizeMedico(r.data?.medico ?? r.data);
}

export interface SlotsResponse {
  slots: string[];
  duracaoSlotMinutos: number;
}

export async function fetchDisponibilidadeMedico(medicoId: string | string[], data: string): Promise<string[]> {
  const ids = Array.isArray(medicoId) ? medicoId : [medicoId];
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  let lastError: unknown = null;

  for (const id of uniqueIds) {
    try {
      const response = await api.get(`/medicos/${id}/slots`, { params: { data } });
      const payload = response.data as SlotsResponse;
      return payload?.slots ?? [];
    } catch (error) {
      lastError = error;

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const msg = String((error.response?.data as Record<string, string> | undefined)?.erro
          ?? (error.response?.data as Record<string, string> | undefined)?.message
          ?? '').toLowerCase();
        const doctorIdMismatch = status === 404
          || (status === 400 && msg.includes('médico') && msg.includes('não encontrado'))
          || (status === 400 && msg.includes('medico') && msg.includes('nao encontrado'));
        if (doctorIdMismatch) {
          continue;
        }
      }

      throw error;
    }
  }

  if (lastError) throw lastError;
  return [];
}

export interface DisponibilidadeItem {
  id?: string;
  diaSemana: number;
  horaInicio: string;
  horaFim: string;
  duracaoSlot?: number;
  ativo?: boolean;
}

export interface HorarioBloqueado {
  id?: string;
  dataHora: string;
  duracao?: number;
  motivo?: string;
}

export async function fetchMinhaDisponibilidade(): Promise<DisponibilidadeItem[]> {
  const r = await api.get('/medicos/me/disponibilidade');
  return r.data?.disponibilidades ?? r.data ?? [];
}

export async function saveMinhaDisponibilidade(disponibilidades: DisponibilidadeItem[]): Promise<DisponibilidadeItem[]> {
  const r = await api.put('/medicos/me/disponibilidade', { disponibilidades });
  return r.data?.disponibilidades ?? r.data ?? [];
}

export async function criarHorarioBloqueado(data: HorarioBloqueado): Promise<HorarioBloqueado> {
  const r = await api.post('/medicos/me/horario-bloqueado', data);
  return r.data?.horarioBloqueado ?? r.data;
}

export async function deletarHorarioBloqueado(id: string): Promise<void> {
  await api.delete(`/medicos/me/horario-bloqueado/${id}`);
}

export async function fetchHorariosBloqueados(from?: string): Promise<HorarioBloqueado[]> {
  const r = await api.get('/medicos/me/horarios-bloqueados', { params: from ? { from } : undefined });
  return r.data?.horariosBloqueados ?? r.data ?? [];
}

// PACIENTE PERFIL
export interface PacientePerfil {
  id: string;
  usuarioId: string;
  dataNascimento?: string;
  fotoPerfil?: string;
}

export async function fetchPacientePerfil(): Promise<PacientePerfil> {
  const r = await api.get('/pacientes/me');
  return r.data?.paciente ?? r.data;
}

export async function updatePacientePerfil(data: { dataNascimento?: string; fotoPerfil?: string }): Promise<PacientePerfil> {
  const r = await api.put('/pacientes/me', data);
  return r.data?.paciente ?? r.data;
}

// AVALIACOES
export interface Avaliacao {
  id: string;
  consultaId: string;
  nota: number;
  comentario?: string;
  criadoEm: string;
}

export interface AvaliacoesMedicoResponse {
  avaliacoes: Avaliacao[];
  media: number;
  total: number;
}

export async function criarAvaliacao(consultaId: string, nota: number, comentario?: string): Promise<Avaliacao> {
  const r = await api.post('/pacientes/avaliacoes', { consultaId, nota, ...(comentario ? { comentario } : {}) });
  return r.data?.avaliacao ?? r.data;
}

export async function fetchAvaliacoesMedico(medicoId: string): Promise<AvaliacoesMedicoResponse> {
  const r = await api.get(`/medicos/${medicoId}/avaliacoes`);
  return r.data;
}

// CONSULTAS
export interface Consulta {
  id: string;
  medicoId: string;
  pacienteId: string;
  dataHora?: string;
  data?: string;
  sintomas?: string;
  motivo?: string;
  status: string;
  valor?: number;
  meetLink?: string;
  medico?: Medico;
  paciente?: {
    id?: string;
    usuarioId?: string;
    nome?: string;
    email?: string;
    telefone?: string;
    usuario?: {
      id?: string;
      nome?: string;
      email?: string;
      telefone?: string;
    };
  };
  // Opcional: alguns contratos de backend embutem o status do pagamento vinculado
  // a consulta (evita N+1 chamadas a /v1/pagamentos/sync/:consultaId por item da lista).
  // Quando ausente, o frontend nao assume nada sobre o pagamento.
  pagamentoStatus?: string;
  /** ADR-0009: cancelada por ausência do médico e ainda pode ser remarcada (uma vez). */
  reagendamentoDisponivel?: boolean;
  /** RN-055: o backend espera a resposta deste usuário a "A consulta aconteceu?". */
  confirmacaoPendente?: boolean;
}

export interface CreateConsultaRequest {
  medicoId: string;
  dataHora: string;
  sintomas: string;
}

function normalizeConsulta(raw: any): Consulta {
  const medicoRaw = raw?.medico && typeof raw.medico === 'object' ? normalizeMedico(raw.medico) : undefined;
  const pacienteRaw = raw?.paciente && typeof raw.paciente === 'object' ? raw.paciente : undefined;
  const paciente = pacienteRaw
    ? {
        ...pacienteRaw,
        id: pacienteRaw?.id ?? pacienteRaw?.usuario?.id,
        nome: pacienteRaw?.nome ?? pacienteRaw?.usuario?.nome,
        email: pacienteRaw?.email ?? pacienteRaw?.usuario?.email,
        telefone: pacienteRaw?.telefone ?? pacienteRaw?.usuario?.telefone,
      }
    : undefined;
  return {
    id: String(raw?.id ?? raw?.consultaId ?? ''),
    medicoId: String(raw?.medicoId ?? raw?.medico?.id ?? raw?.medico?.usuarioId ?? ''),
    pacienteId: String(raw?.pacienteId ?? raw?.paciente?.id ?? raw?.paciente?.usuarioId ?? ''),
    dataHora: raw?.dataHora ?? raw?.dataConsulta ?? raw?.inicio ?? raw?.data,
    data: raw?.data ?? raw?.dataHora ?? raw?.dataConsulta,
    sintomas: raw?.sintomas ?? raw?.motivo,
    motivo: raw?.motivo ?? raw?.sintomas,
    status: String(raw?.status ?? 'PENDENTE'),
    valor: raw?.valor,
    meetLink: raw?.meetLink,
    medico: medicoRaw,
    pagamentoStatus: raw?.pagamento?.status ?? raw?.pagamentoStatus ?? raw?.statusPagamento,
    reagendamentoDisponivel: raw?.reagendamentoDisponivel === true,
    confirmacaoPendente: raw?.confirmacaoPendente === true,
    ...(paciente ? { paciente } : {}),
  } as Consulta;
}

function extractConsultas(payload: any): Consulta[] {
  const list =
    (Array.isArray(payload?.consultas) ? payload.consultas : null)
    ?? (Array.isArray(payload?.data?.consultas) ? payload.data.consultas : null)
    ?? (Array.isArray(payload?.items) ? payload.items : null)
    ?? (Array.isArray(payload) ? payload : []);
  return list.map(normalizeConsulta);
}

export async function fetchMinhasConsultas(): Promise<Consulta[]> {
  const endpoints = ['/pacientes/me/consultas', '/consultas'];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    try {
      const r = await api.get(endpoint);
      return extractConsultas(r.data);
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 403 || status === 404 || status === 405) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

export async function fetchConsultasMedico(): Promise<Consulta[]> {
  const endpoints = ['/medicos/me/consultas', '/consultas/medico'];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    try {
      const r = await api.get(endpoint);
      return extractConsultas(r.data);
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 404) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

export async function createConsulta(data: CreateConsultaRequest): Promise<Consulta> {
  const endpoints = ['/pacientes/consultas', '/consultas'];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    try {
      const r = await api.post(endpoint, data, { timeout: 30000 });
      return normalizeConsulta(r.data?.consulta ?? r.data);
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 403 || status === 404 || status === 405) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw lastError ?? new Error('Não foi possível criar consulta.');
}

/**
 * Sala da videochamada (2026-12-17): o médico cria a sala no serviço dele (Google Meet, Zoom,
 * Teams) e informa o link aqui. O backend aceita só https desses provedores e avisa o paciente.
 */
export async function informarLinkSala(consultaId: string, meetLink: string): Promise<Consulta> {
  const r = await api.post(`/api/consultas/${consultaId}/link-video`, { meetLink: meetLink.trim() });
  return normalizeConsulta(r.data);
}

/** ADR-0009: marca que o participante entrou na sala (idempotente; só em consulta aceita). */
export async function registrarPresenca(consultaId: string): Promise<void> {
  await api.post(`/api/consultas/${consultaId}/presenca`);
}

/** RN-055: resposta à pergunta "A consulta aconteceu?" (uma por pessoa). */
export async function confirmarConsulta(consultaId: string, aconteceu: boolean): Promise<void> {
  await api.post(`/api/consultas/${consultaId}/confirmacao`, { aconteceu });
}

/** ADR-0009: até 3 próximos horários para remarcar depois da ausência do médico. */
export async function fetchSlotsReagendamento(consultaId: string): Promise<string[]> {
  const r = await api.get(`/api/consultas/${consultaId}/reagendamento/slots`);
  return Array.isArray(r.data?.slots) ? r.data.slots : [];
}

/** ADR-0009: confirma a nova consulta no horário escolhido (uma única vez). */
export async function reagendarConsulta(consultaId: string, dataIso: string): Promise<Consulta> {
  const r = await api.post(`/api/consultas/${consultaId}/reagendar`, { data: dataIso });
  return normalizeConsulta(r.data);
}

export async function cancelConsulta(id: string): Promise<void> {
  try {
    await api.delete(`/consultas/${id}`);
  } catch (error) {
    const status = (error as any)?.response?.status;
    if (status !== 404) throw error;
    await api.delete(`/pacientes/me/consultas/${id}`);
  }
}

// Contrato confirmado em producao (2026-07-30): o backend espera o status de
// destino diretamente em `status`, e nao mais uma acao em `acao` (ver
// docs/plans/divergencias.md e docs/processes/agendamento-consulta.md).
export async function updateConsultaMedico(id: string, acao: 'ACEITA' | 'RECUSADA' | 'CONCLUIDA', motivoRecusa?: string): Promise<void> {
  await api.patch(`/medicos/me/consultas/${id}`, {
    status: acao,
    ...(motivoRecusa ? { motivoRecusa } : {}),
  });
}

// ADMIN
export interface AdminDashboardStats {
  totalUsuarios: number;
  totalMedicos: number;
  medicosAprovados: number;
  medicosPendentes: number;
  totalPacientes: number;
  totalConsultas: number;
  consultasPendentes: number;
  consultasConcluidas: number;
  receitaTotal: number;
}

export interface AdminMedico {
  id: string;
  cpf?: string;
  crm?: string;
  status?: string;
  aprovado?: boolean;
  especialidades?: string[];
  usuarioId?: string;
  usuario: { id?: string; nome: string; email: string };
  /** Só vem em `GET /admin/medicos`: o que o paciente enxerga deste médico. */
  disponibilidades?: Array<{ diaSemana: number; horaInicio: string; horaFim: string; duracaoSlot: number; ativo: boolean }>;
  visibilidade?: { aprovado: boolean; especialidade: boolean; agendaAtiva: boolean; visivel: boolean; motivos: string[] };
}

export interface AdminUsuario {
  id: string;
  nome: string;
  email: string;
  tipo: string;
  cpf?: string;
  criadoEm?: string;
}

function toCount(...values: unknown[]): number {
  for (const v of values) {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n)) return n;
  }
  return 0;
}

// SA121 (contrato A1): o backend devolve o painel aninhado
// `{ usuarios{total,medicos,medicosAprovados,medicosPendentes,pacientes}, consultas{total,pendentes,concluidas},
// financeiro{receitaTotalCentavos} }`. O formato plano antigo continua aceito.
// `receitaTotal` fica em centavos (a tela divide por 100).
export function normalizeAdminDashboard(raw: any): AdminDashboardStats {
  const u = raw?.usuarios && typeof raw.usuarios === 'object' ? raw.usuarios : {};
  const c = raw?.consultas && typeof raw.consultas === 'object' ? raw.consultas : {};
  const f = raw?.financeiro && typeof raw.financeiro === 'object' ? raw.financeiro : {};
  const totalMedicos = toCount(raw?.totalMedicos, u.medicos);
  const medicosAprovados = toCount(raw?.medicosAprovados, u.medicosAprovados);
  return {
    totalUsuarios: toCount(raw?.totalUsuarios, u.total),
    totalMedicos,
    medicosAprovados,
    medicosPendentes: toCount(raw?.medicosPendentes, u.medicosPendentes, Math.max(0, totalMedicos - medicosAprovados)),
    totalPacientes: toCount(raw?.totalPacientes, u.pacientes),
    totalConsultas: toCount(raw?.totalConsultas, c.total),
    consultasPendentes: toCount(raw?.consultasPendentes, c.pendentes),
    consultasConcluidas: toCount(raw?.consultasConcluidas, c.concluidas),
    receitaTotal: toCount(raw?.receitaTotal, raw?.receitaTotalCentavos, f.receitaTotalCentavos),
  };
}

export async function fetchAdminDashboard(): Promise<AdminDashboardStats> {
  return normalizeAdminDashboard((await api.get('/admin/dashboard')).data);
}

// SA121 (contrato A2): `GET /admin/medicos/pendentes` devolve `nome`/`email` planos
// (sem `usuario`); a tela lê `usuario.nome`. Aceita os dois formatos.
function normalizeAdminMedico(raw: any): AdminMedico {
  const usuario = raw?.usuario && typeof raw.usuario === 'object' ? raw.usuario : {};
  return {
    ...raw,
    usuario: {
      ...usuario,
      nome: usuario.nome ?? raw?.nome ?? '',
      email: usuario.email ?? raw?.email ?? '',
    },
  };
}

export async function fetchMedicosPendentes(): Promise<AdminMedico[]> {
  const r = await api.get('/admin/medicos/pendentes');
  const list = r.data?.medicos ?? r.data;
  return Array.isArray(list) ? list.map(normalizeAdminMedico) : [];
}

export async function fetchAdminMedicos(): Promise<AdminMedico[]> {
  const r = await api.get('/admin/medicos');
  return r.data?.medicos ?? r.data ?? [];
}

export async function aprovarMedico(id: string): Promise<void> {
  await api.post(`/admin/medicos/${id}/aprovar`);
}

export async function definirEspecialidadesMedico(id: string, especialidades: string[]): Promise<void> {
  await api.patch(`/admin/medicos/${id}/especialidades`, { especialidades });
}

export type DisponibilidadeAdmin = { diaSemana: number; horaInicio: string; horaFim: string; duracaoSlot: number; ativo: boolean };

export async function definirDisponibilidadeMedico(id: string, disponibilidades: DisponibilidadeAdmin[]): Promise<void> {
  await api.patch(`/admin/medicos/${id}/disponibilidade`, { disponibilidades });
}

export async function rejeitarMedico(id: string, motivo: string): Promise<void> {
  await api.post(`/admin/medicos/${id}/recusar`, { motivo });
}

export async function fetchAdminConsultas(): Promise<Consulta[]> {
  const r = await api.get('/admin/consultas');
  return r.data?.consultas ?? r.data ?? [];
}

/** Correção manual do admin: a consulta aconteceu (CONCLUIDA, avisa do Pix) ou não (CANCELADA). */
export async function definirDesfechoConsulta(id: string, status: 'CONCLUIDA' | 'CANCELADA'): Promise<void> {
  await api.put(`/api/consultas/${id}/status`, { status });
}

export async function fetchAdminUsuarios(): Promise<AdminUsuario[]> {
  const r = await api.get('/admin/usuarios');
  return r.data?.usuarios ?? r.data ?? [];
}

export async function deleteAdminUsuario(id: string): Promise<void> {
  await api.delete(`/admin/usuarios/${id}`);
}

// RISCO / ANTIFRAUDE (ver docs/arquitetura.md — subsistema de prevenção de
// fraude e inadimplência). O frontend apenas exibe e aciona decisões; toda a
// lógica de score/regras é responsabilidade do backend.
export interface RiscoAvaliacaoResumo {
  score?: number;
  faixa?: RiscoFaixa;
  sinais?: string[];
}

export interface CasoRisco {
  id: string;
  status: CasoRevisaoStatus;
  motivo?: string;
  criadoEm?: string;
  decididoEm?: string;
  pagamento?: {
    id?: string;
    consultaId?: string;
    valor?: number; // já convertido para reais
    metodo?: string;
  };
  paciente?: { id?: string; nome?: string; email?: string };
  riscoAvaliacao?: RiscoAvaliacaoResumo;
}

function mapCasoRisco(raw: any): CasoRisco {
  const pagamentoRaw = raw?.pagamento ?? raw?.riscoAvaliacao?.pagamento;
  return {
    id: String(raw?.id ?? ''),
    status: (raw?.status ?? 'PENDENTE') as CasoRevisaoStatus,
    motivo: raw?.motivo ?? undefined,
    criadoEm: raw?.criadoEm ?? undefined,
    decididoEm: raw?.decididoEm ?? undefined,
    pagamento: pagamentoRaw
      ? {
          id: pagamentoRaw.id,
          consultaId: pagamentoRaw.consultaId,
          valor: typeof pagamentoRaw.valorCentavos === 'number' ? pagamentoRaw.valorCentavos / 100 : pagamentoRaw.valor,
          metodo: pagamentoRaw.metodo ?? pagamentoRaw.metodoPagamento,
        }
      : undefined,
    paciente: raw?.paciente
      ? { id: raw.paciente.id, nome: raw.paciente.nome ?? raw.paciente.usuario?.nome, email: raw.paciente.email ?? raw.paciente.usuario?.email }
      : undefined,
    riscoAvaliacao: raw?.riscoAvaliacao
      ? { score: raw.riscoAvaliacao.score, faixa: raw.riscoAvaliacao.faixa, sinais: raw.riscoAvaliacao.sinais }
      : undefined,
  };
}

export async function fetchCasosRisco(status: CasoRevisaoStatus | 'TODOS' = 'PENDENTE'): Promise<CasoRisco[]> {
  const params = status === 'TODOS' ? undefined : { status };
  const r = await api.get('/admin/risco/casos', { params });
  const list = r.data?.casos ?? r.data ?? [];
  return Array.isArray(list) ? list.map(mapCasoRisco) : [];
}

export async function decidirCasoRisco(id: string, decisao: 'APROVAR' | 'BLOQUEAR', motivo?: string): Promise<CasoRisco> {
  const r = await api.post(`/admin/risco/casos/${id}/decisao`, { decisao, ...(motivo ? { motivo } : {}) });
  return mapCasoRisco(r.data?.caso ?? r.data);
}

export interface DenylistEntry {
  id: string;
  tipo: DenylistTipo;
  valor: string;
  motivo?: string;
  criadoEm?: string;
  expiraEm?: string;
}

function mapDenylistEntry(raw: any): DenylistEntry {
  return {
    id: String(raw?.id ?? ''),
    tipo: (raw?.tipo ?? 'CPF') as DenylistTipo,
    valor: raw?.valor ?? raw?.valorHash ?? raw?.valor_hash ?? '',
    motivo: raw?.motivo ?? undefined,
    criadoEm: raw?.criadoEm ?? undefined,
    expiraEm: raw?.expiraEm ?? undefined,
  };
}

export async function fetchDenylist(): Promise<DenylistEntry[]> {
  const r = await api.get('/admin/denylist');
  const list = r.data?.entradas ?? r.data ?? [];
  return Array.isArray(list) ? list.map(mapDenylistEntry) : [];
}

export interface CriarDenylistEntryRequest {
  tipo: DenylistTipo;
  valor: string;
  motivo: string;
  expiraEm?: string;
}

export async function criarDenylistEntry(data: CriarDenylistEntryRequest): Promise<DenylistEntry> {
  const r = await api.post('/admin/denylist', data);
  return mapDenylistEntry(r.data?.entrada ?? r.data);
}

export async function removerDenylistEntry(id: string): Promise<void> {
  await api.delete(`/admin/denylist/${id}`);
}

// PAGAMENTOS
export type MetodoPagamento = 'pix' | 'cartao' | 'card';
export interface CriarPagamentoRequest {
  consultaId: string;
  metodoPagamento?: MetodoPagamento;
  valorCentavos?: number;
}

export interface PagamentoCriado {
  id: string;
  consultaId: string;
  valor: number;
  status: string;
  metodo: string;
  criadoEm: string;
}

export interface PagamentoResponse {
  id: string;
  status?: string;
  qrCode?: string;
  qrCodeBase64?: string;
  copiaCola?: string;
  copiaECola?: string;
  linkPagamento?: string;
  paymentUrl?: string;
  preferenceId?: string;
  pagamento?: PagamentoCriado;
  pix?: {
    qrCode?: string;
    qrCodeBase64?: string;
    ticketUrl?: string;
    validade?: string;
  };
  /** Dados especificos do gateway Asaas (checkout de cartao). */
  asaas?: {
    paymentId?: string;
    invoiceUrl?: string;
    checkoutUrl?: string;
    billingType?: string;
  };
}

function normalizePagamentoResponse(res: any): PagamentoResponse {
  const asaasCheckoutUrl = res?.asaas?.invoiceUrl ?? res?.asaas?.checkoutUrl;
  return {
    ...res,
    id: res?.pagamento?.id ?? res?.id ?? '',
    status: res?.pagamento?.status ?? res?.status,
    qrCode: res?.pix?.qrCode ?? res?.qrCode,
    qrCodeBase64: res?.pix?.qrCodeBase64 ?? res?.qrCodeBase64,
    copiaCola: res?.pix?.qrCode ?? res?.copiaCola ?? res?.copiaECola,
    preferenceId: res?.asaas?.paymentId ?? res?.preferenceId,
    linkPagamento: asaasCheckoutUrl ?? res?.linkPagamento ?? res?.paymentUrl ?? res?.checkoutUrl ?? res?.invoiceUrl,
    paymentUrl: asaasCheckoutUrl ?? res?.paymentUrl ?? res?.linkPagamento ?? res?.checkoutUrl ?? res?.invoiceUrl,
  };
}

// Criar cobrança passa pelo backend (Render, que pode estar acordando) e pelo Asaas.
// Com o timeout geral de 10 s o cliente desistia enquanto o servidor seguia cobrando.
// Revisão pré-lançamento, B1. Se ainda assim não houver resposta, Payment.tsx reconcilia
// com syncPagamento antes de liberar outra tentativa.
export const PAGAMENTO_TIMEOUT_MS = 60000;

export async function criarPagamento(data: CriarPagamentoRequest): Promise<PagamentoResponse> {
  const metodo = data.metodoPagamento === 'card' ? 'cartao' : (data.metodoPagamento || 'pix');
  const endpoint = metodo === 'pix' ? '/v1/pagamentos/pix' : '/v1/pagamentos/cartao';
  const body: Record<string, unknown> = { consultaId: data.consultaId };
  if (typeof data.valorCentavos === 'number') body.valorCentavos = data.valorCentavos;
  const r = await api.post(endpoint, body, { timeout: PAGAMENTO_TIMEOUT_MS });
  return normalizePagamentoResponse(r.data);
}

export async function fetchPagamentoById(id: string): Promise<PagamentoResponse> {
  return (await api.get(`/v1/pagamentos/${id}`)).data;
}

export async function syncPagamento(consultaId: string): Promise<PagamentoResponse> {
  const r = await api.get(`/v1/pagamentos/sync/${consultaId}`);
  return normalizePagamentoResponse(r.data);
}

// PAGAMENTO COM CARTAO (tokenizacao client-side no Asaas, ver services/asaas.ts)
// O frontend nunca envia numero/CVV ao backend: apenas o creditCardToken retornado
// pela tokenizacao, mais os metadados de exibicao (ultimos digitos/bandeira/titular).
export interface PagarComCartaoTokenRequest {
  consultaId: string;
  /** Cartao novo: token retornado pela tokenizacao client-side do Asaas. */
  token?: string;
  /** Cartao salvo: id retornado por fetchCartoesSalvos(). */
  cartaoId?: string;
  paymentMethodId?: string;
  /** 2+ = parcelado; omitir ou 1 = a vista. */
  installments?: number;
  /** Salva o cartao no perfil apos o pagamento ser aprovado (so aplica a cartao novo). */
  salvarCartao?: boolean;
  ultimosDigitos?: string;
  bandeira?: string;
  titular?: string;
}

export interface PagamentoCartaoResultado {
  status?: string;
  statusDetail?: string;
  aprovado?: boolean;
}

export interface PagamentoCartaoResponse {
  pagamento?: PagamentoCriado;
  cartao?: PagamentoCartaoResultado;
}

export async function pagarComCartaoToken(data: PagarComCartaoTokenRequest): Promise<PagamentoCartaoResponse> {
  if (Boolean(data.token) === Boolean(data.cartaoId)) {
    throw new Error('Informe exatamente um entre token (cartão novo) e cartaoId (cartão salvo).');
  }

  const body: Record<string, unknown> = { consultaId: data.consultaId };
  if (data.token) body.token = data.token;
  if (data.cartaoId) body.cartaoId = data.cartaoId;
  if (data.paymentMethodId) body.paymentMethodId = data.paymentMethodId;
  if (typeof data.installments === 'number') body.installments = data.installments;
  if (typeof data.salvarCartao === 'boolean') body.salvarCartao = data.salvarCartao;
  if (data.ultimosDigitos) body.ultimosDigitos = data.ultimosDigitos;
  if (data.bandeira) body.bandeira = data.bandeira;
  if (data.titular) body.titular = data.titular;

  const r = await api.post('/pagamentos/cartao/token', body, { timeout: PAGAMENTO_TIMEOUT_MS });
  return r.data;
}

// CARTOES SALVOS (perfil do paciente) — token do Asaas persistido pelo backend
// (criptografado em repouso), reutilizavel para cobrar o mesmo cartao de novo.
export interface CartaoSalvo {
  id: string;
  ultimosDigitos?: string;
  bandeira?: string;
  titular?: string;
  validadeMes?: number;
  validadeAno?: number;
}

export async function fetchCartoesSalvos(): Promise<CartaoSalvo[]> {
  const r = await api.get('/pacientes/me/cartoes');
  const list = r.data?.cartoes ?? r.data ?? [];
  return Array.isArray(list) ? list : [];
}

export interface SalvarCartaoRequest {
  token: string;
  ultimosDigitos?: string;
  bandeira?: string;
  titular?: string;
}

export async function salvarCartao(data: SalvarCartaoRequest): Promise<CartaoSalvo> {
  const r = await api.post('/pacientes/me/cartoes', data);
  return r.data?.cartao ?? r.data;
}

export async function removerCartaoSalvo(cartaoId: string): Promise<void> {
  await api.delete(`/pacientes/me/cartoes/${cartaoId}`);
}

// DADOS BANCARIOS
export interface DadosBancarios {
  tipoChavePix?: string;
  chavePix?: string;
  banco?: string;
  agencia?: string;
  conta?: string;
  /** O backend exige só para trocar uma chave Pix já cadastrada. */
  senhaAtual?: string;
}

export type DadosBancariosPerfil = 'MEDICO' | 'PACIENTE';

function dadosBancariosPath(perfil: DadosBancariosPerfil): string {
  return perfil === 'PACIENTE' ? '/pacientes/me/dados-bancarios' : '/medicos/me/dados-bancarios';
}

export async function fetchDadosBancarios(perfil: DadosBancariosPerfil = 'MEDICO'): Promise<DadosBancarios | null> {
  const raw = (await api.get(dadosBancariosPath(perfil))).data;
  return raw
    ? {
        tipoChavePix: raw.tipoChavePix,
        chavePix: raw.valorChavePix,
        banco: raw.banco,
        agencia: raw.agencia,
        conta: raw.conta,
      }
    : null;
}

export async function saveDadosBancarios(data: DadosBancarios, perfil: DadosBancariosPerfil = 'MEDICO'): Promise<void> {
  await api.put(dadosBancariosPath(perfil), {
    tipoChavePix: data.tipoChavePix,
    valorChavePix: data.chavePix,
    banco: data.banco,
    agencia: data.agencia,
    conta: data.conta,
    ...(data.senhaAtual ? { senhaAtual: data.senhaAtual } : {}),
  });
}

// PREFERENCIAS NOTIFICACAO
export interface PreferenciasNotificacao {
  pushEnabled?: boolean;
  emailEnabled?: boolean;
  whatsappEnabled?: boolean;
  whatsappNumber?: string;
  confirmacaoAgendamento?: boolean;
  lembrete24h?: boolean;
  lembrete1h?: boolean;
  cancelamentos?: boolean;
  prescricoes?: boolean;
}

const NOTIFICATION_PREFS_STORAGE_KEY = '@notificationPreferences';

function normalizePhoneDigits(value?: string): string | undefined {
  if (!value) return undefined;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 ? digits : undefined;
}

function normalizePhoneE164Br(value?: string): string | undefined {
  const digits = normalizePhoneDigits(value);
  if (!digits) return undefined;
  if (digits.length === 11) return `+55${digits}`;
  if (digits.length === 12 && digits.startsWith('55')) return `+${digits}`;
  if (digits.length === 13 && digits.startsWith('55')) return `+${digits}`;
  return undefined;
}

function normalizePreferenciasNotificacaoPayload(raw: any): PreferenciasNotificacao | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    pushEnabled: raw.pushEnabled ?? raw.push_enabled,
    emailEnabled: raw.emailEnabled ?? raw.email_enabled,
    whatsappEnabled: raw.whatsappEnabled ?? raw.whatsapp_enabled,
    whatsappNumber: raw.whatsappNumber ?? raw.whatsapp_number ?? raw.whatsapp ?? raw.telefone,
    confirmacaoAgendamento: raw.confirmacaoAgendamento ?? raw.confirmacao_agendamento,
    lembrete24h: raw.lembrete24h ?? raw.lembrete_24h,
    lembrete1h: raw.lembrete1h ?? raw.lembrete_1h,
    cancelamentos: raw.cancelamentos,
    prescricoes: raw.prescricoes,
  };
}

export async function fetchPreferenciasNotificacao(): Promise<PreferenciasNotificacao | null> {
  const endpoints = [
    '/usuarios/me/preferencias-notificacao',
    '/usuarios/me/notificacoes/preferencias',
    '/notificacoes/preferencias',
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await api.get(endpoint, { timeout: 15000 });
      const parsed = normalizePreferenciasNotificacaoPayload(res.data?.preferencias ?? res.data);
      if (parsed && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore local persistence failures
        }
      }
      if (parsed) return parsed;
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 404 || status === 405) continue;
      // Falha real de carga (5xx, 401, rede, timeout): não cair no cache/padrões, senão a
      // tela abriria o formulário padrão e salvar sobrescreveria as preferências do servidor.
      throw error;
    }
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_PREFS_STORAGE_KEY);
    return raw ? JSON.parse(raw) as PreferenciasNotificacao : null;
  } catch {
    return null;
  }
}

export interface SavePreferenciasResult {
  /** true = algum endpoint aceitou o PUT; false = nenhum endpoint existe (404/405) e só a cópia local foi gravada. */
  persistidoNoServidor: boolean;
}

export async function savePreferenciasNotificacao(data: PreferenciasNotificacao): Promise<SavePreferenciasResult> {
  const payload = {
    pushEnabled: data.pushEnabled,
    emailEnabled: data.emailEnabled,
    whatsappEnabled: data.whatsappEnabled,
    whatsappNumber: normalizePhoneDigits(data.whatsappNumber),
    confirmacaoAgendamento: data.confirmacaoAgendamento,
    lembrete24h: data.lembrete24h,
    lembrete1h: data.lembrete1h,
    cancelamentos: data.cancelamentos,
    prescricoes: data.prescricoes,
  };

  const endpoints = [
    '/usuarios/me/preferencias-notificacao',
    '/usuarios/me/notificacoes/preferencias',
    '/notificacoes/preferencias',
  ];

  let shouldThrow = false;
  let persistidoNoServidor = false;
  for (const endpoint of endpoints) {
    try {
      await api.put(endpoint, payload, { timeout: 15000 });
      shouldThrow = false;
      persistidoNoServidor = true;
      break;
    } catch (error) {
      const status = (error as any)?.response?.status;
      if (status === 404 || status === 405) continue;
      shouldThrow = true;
      break;
    }
  }

  if (shouldThrow) {
    throw new Error('Não foi possível salvar preferências de notificação no backend.');
  }

  if (typeof window === 'undefined') return { persistidoNoServidor };
  try {
    window.localStorage.setItem(NOTIFICATION_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore local persistence failures
  }
  return { persistidoNoServidor };
}

export interface WhatsappTestResponse {
  ok: boolean;
  mensagem?: string;
}

export async function testarNotificacaoWhatsapp(whatsappNumber?: string): Promise<WhatsappTestResponse> {
  const endpoints = [
    '/notificacoes/whatsapp-test',
    '/notificacoes/whatsapp/teste',
    '/usuarios/me/notificacoes/whatsapp/teste',
  ];

  const normalizedPhone = normalizePhoneDigits(whatsappNumber);
  const normalizedPhoneE164 = normalizePhoneE164Br(whatsappNumber);
  const payloadCandidates: Array<Record<string, string>> = [];

  if (normalizedPhone) {
    payloadCandidates.push({
      whatsappNumber: normalizedPhone,
      telefone: normalizedPhone,
      numero: normalizedPhone,
    });
  }

  if (normalizedPhoneE164) {
    payloadCandidates.push({
      whatsappNumber: normalizedPhoneE164,
      telefone: normalizedPhoneE164,
      numero: normalizedPhoneE164,
    });
    payloadCandidates.push({
      whatsappNumber: normalizedPhoneE164.replace('+', ''),
      telefone: normalizedPhoneE164.replace('+', ''),
      numero: normalizedPhoneE164.replace('+', ''),
    });
  }

  if (payloadCandidates.length === 0) payloadCandidates.push({});

  let lastError: unknown;
  for (const endpoint of endpoints) {
    for (const payload of payloadCandidates) {
      try {
        const res = await api.post(endpoint, payload, { timeout: 30000 });
        return {
          ok: Boolean(res.data?.ok ?? true),
          mensagem: res.data?.mensagem ?? res.data?.message,
        };
      } catch (error) {
        const status = (error as any)?.response?.status;
        lastError = error;
        if (status === 404 || status === 405) {
          break;
        }
        if ((status === 400 || status === 422) && payloadCandidates.length > 1) {
          continue;
        }
        throw error;
      }
    }
  }

  throw lastError ?? new Error('Endpoint de teste de WhatsApp não encontrado.');
}

export interface Frontend404Telemetry {
  route: string;
  host: string;
  expectedHost?: string;
  userAgent: string;
  occurredAt: string;
}

export async function sendFrontend404Telemetry(data: Frontend404Telemetry): Promise<void> {
  try {
    await api.post('/telemetria/frontend-404', data);
  } catch {
    // telemetry endpoint is optional; don't break UX
  }
}

export type FrontendTelemetryEventName =
  | 'legal_terms_view'
  | 'legal_privacy_view'
  | 'signup_legal_accepted'
  | 'consulta_cancel_attempt'
  | 'consulta_cancel_success'
  | 'consulta_cancel_failure';

export interface FrontendTelemetryEvent {
  event: FrontendTelemetryEventName;
  context?: Record<string, unknown>;
  occurredAt: string;
  route: string;
  userAgent: string;
}

export async function sendFrontendTelemetryEvent(
  event: FrontendTelemetryEventName,
  context?: Record<string, unknown>,
): Promise<void> {
  const payload: FrontendTelemetryEvent = {
    event,
    context,
    occurredAt: new Date().toISOString(),
    route: typeof window !== 'undefined' ? window.location.pathname : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  };

  // Keep last telemetry events locally for QA/debug even when backend endpoint is unavailable.
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('@frontendTelemetryEvents');
      const current = raw ? (JSON.parse(raw) as FrontendTelemetryEvent[]) : [];
      const next = [...current.slice(-19), payload];
      window.localStorage.setItem('@frontendTelemetryEvents', JSON.stringify(next));
    } catch {
      // ignore local storage failures
    }
  }

  // Envio ao backend desligado por padrão: as rotas antigas não existem e cada evento
  // gerava 3 POSTs com 404. Para ligar, defina VITE_TELEMETRY_EVENTS_PATH com UMA rota.
  const endpoint = getTelemetryEventsPath();
  if (!endpoint) return;
  try {
    await api.post(endpoint, payload, { timeout: 5000 });
  } catch {
    // telemetria é opcional; não quebra a UX
  }
}

/** Rota única de eventos de telemetria (vazia = envio desligado). */
export function getTelemetryEventsPath(): string {
  const raw = String(import.meta.env.VITE_TELEMETRY_EVENTS_PATH ?? '').trim();
  if (!raw) return '';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export interface PushTokenPayload {
  endpoint: string;
  keys?: { p256dh?: string; auth?: string };
  expirationTime?: number | null;
  userAgent?: string;
  platform?: string;
}

export async function registerPushToken(data: PushTokenPayload): Promise<void> {
  const normalizedPlatform = String(data.platform ?? '').toUpperCase();
  const plataforma =
    normalizedPlatform === 'IOS' || normalizedPlatform === 'ANDROID'
      ? normalizedPlatform
      : normalizedPlatform === 'WEB_PWA' || normalizedPlatform === 'WEB-PWA' || normalizedPlatform === 'WEB' || normalizedPlatform === 'PWA' || normalizedPlatform === 'BROWSER'
        ? 'WEB_PWA'
        : null;

  if (!plataforma || !data.endpoint) return;

  const endpoints = [
    '/usuarios/me/push-token',
    '/usuarios/me/notificacoes/push-token',
    '/notificacoes/push-token',
  ];

  const payloads: Array<Record<string, unknown>> = [
    { token: data.endpoint, plataforma },
    {
      endpoint: data.endpoint,
      keys: data.keys,
      expirationTime: data.expirationTime ?? null,
      userAgent: data.userAgent,
      platform: plataforma,
    },
    { pushToken: data.endpoint, platform: plataforma },
  ];

  let lastError: unknown;
  for (const endpoint of endpoints) {
    for (const payload of payloads) {
      try {
        await api.post(endpoint, payload, { timeout: 15000 });
        return;
      } catch (error) {
        lastError = error;
        const status = (error as any)?.response?.status;
        if (status === 404 || status === 405) break;
        if (status === 400 || status === 422) continue;
        throw error;
      }
    }
  }

  if (lastError) throw lastError;
}

export async function unregisterPushToken(): Promise<void> {
  await api.delete('/usuarios/me/push-token');
}

// PERFIL
export interface SavePerfilRequest {
  nome?: string;
  cpf?: string;
  telefone?: string;
  senhaAtual?: string;
  novaSenha?: string;
}

export interface PerfilResponse {
  id: string;
  nome: string;
  email: string;
  cpf?: string;
  tipo: 'PACIENTE' | 'MEDICO' | 'ADMIN';
  telefone?: string;
}

export async function fetchPerfil(): Promise<PerfilResponse> {
  const res = await api.get('/usuarios/me');
  return res.data;
}

export async function savePerfil(data: SavePerfilRequest): Promise<PerfilResponse> {
  if (data.senhaAtual && data.novaSenha) {
    await api.put('/usuarios/me/senha', { senhaAtual: data.senhaAtual, novaSenha: data.novaSenha });
  }
  const body: Record<string, unknown> = { nome: data.nome };
  if (data.cpf !== undefined) body.cpf = data.cpf;
  if (data.telefone !== undefined) body.telefone = data.telefone;
  const res = await api.put('/usuarios/me', body);
  return res.data;
}

export async function changePasswordRequest(senhaAtual: string, novaSenha: string): Promise<void> {
  await api.put('/usuarios/me/senha', { senhaAtual, novaSenha });
}

// SALDO / GANHOS
export interface SaldoMedico {
  saldo_a_liberar: number;
  saldo_pendente: number;
  ganhos_hoje: number;
  proximo_repasse: string;
  ganhos_semana: number[];
  // Percentual de taxa cobrado quando o medico solicita repasse imediato (antecipacao).
  // Ver docs/decisions/adr-0002-estrategia-repasse-medico.md. Enquanto o backend nao
  // retorna esse valor ele fica `null` e a UI NAO estima taxa/liquido (nao ha percentual
  // padrao assumido no cliente). Recomenda-se tornar o campo obrigatorio no contrato.
  taxa_repasse_imediato_percentual?: number | null;
  // Valor retido temporariamente por janela de seguranca antifraude antes de poder
  // ser liberado para repasse imediato (ver docs/arquitetura.md, ADR-02). Undefined
  // quando o backend ainda nao suporta o campo.
  saldo_retido?: number;
  previsao_liberacao?: string;
  // O que o repasse imediato paga agora: consultas fora do ciclo semanal e sem retenção. O saldo a
  // liberar ja esta no ciclo de segunda-feira e nao pode ser antecipado. Undefined em backend antigo.
  saldo_disponivel_antecipacao?: number;
}

export interface ConsultaRepasse {
  id: string;
  paciente: string;
  horario: string;
  valor: number;
  status: 'pendente' | 'confirmado';
}

export interface Repasse {
  id: string;
  periodo: string;
  valor: number;
  status: 'concluido' | 'erro' | 'pendente' | 'processando';
  data_repasse: string;
  chave_pix_destino?: string;
  consultas?: ConsultaRepasse[];
  comprovante_url?: string;
  /** Valor pago pelo paciente e total descontado (taxa da plataforma + custo do ASAAS), em reais. */
  valor_consulta?: number;
  descontos?: number;
}

// Backend: StatusRepasse (PENDENTE | PROCESSADO | FALHOU) e, na antecipação, PROCESSANDO.
function mapStatusRepasse(status: unknown): Repasse['status'] {
  switch (String(status ?? '').toUpperCase()) {
    case 'PROCESSADO':
    case 'CONCLUIDO':
      return 'concluido';
    case 'FALHOU':
    case 'ERRO':
      return 'erro';
    case 'PROCESSANDO':
      return 'processando';
    default:
      return 'pendente';
  }
}

function mapRepasse(r: any): Repasse {
  return {
    id: r.id,
    periodo: r.cicloRepasse?.semanaInicio
      ? `${new Date(r.cicloRepasse.semanaInicio).toLocaleDateString('pt-BR')} - ${new Date(r.cicloRepasse.semanaFim).toLocaleDateString('pt-BR')}`
      : '',
    valor: (r.valorRepasse ?? 0) / 100,
    status: mapStatusRepasse(r.status),
    // Só mostra a conta quando ela fecha com o valor repassado.
    ...(typeof r.valorBruto === 'number' && typeof r.taxaApp === 'number' && r.valorBruto - r.taxaApp === r.valorRepasse
      ? { valor_consulta: r.valorBruto / 100, descontos: r.taxaApp / 100 }
      : {}),
    data_repasse: r.dataRepasse ?? r.criadoEm ?? '',
    chave_pix_destino: undefined,
    consultas: r.consulta
      ? [
          {
            id: r.consulta.id,
            paciente: r.consulta.paciente?.usuario?.nome ?? 'Paciente',
            horario: new Date(r.consulta.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
            valor: (r.valorRepasse ?? 0) / 100,
            status: r.status === 'PROCESSADO' ? 'confirmado' : 'pendente',
          },
        ]
      : [],
  };
}

export async function fetchSaldoMedico(): Promise<SaldoMedico> {
  const raw = (await api.get('/medicos/me/saldo')).data;
  return {
    saldo_a_liberar: (raw.saldoALiberarCentavos ?? 0) / 100,
    saldo_pendente: (raw.saldoPendenteCentavos ?? 0) / 100,
    ganhos_hoje: (raw.ganhosHojeCentavos ?? 0) / 100,
    proximo_repasse: raw.proximoRepasse ?? '',
    // SA121 (contrato F2): o backend soma `valorRepasse` (centavos) por dia da semana.
    ganhos_semana: Array.isArray(raw.ganhosSemana)
      ? raw.ganhosSemana.map((v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v / 100 : 0))
      : [0, 0, 0, 0, 0, 0, 0],
    taxa_repasse_imediato_percentual: typeof raw.taxaRepasseImediatoPercentual === 'number' ? raw.taxaRepasseImediatoPercentual : null,
    saldo_retido: typeof raw.saldoRetidoCentavos === 'number' ? raw.saldoRetidoCentavos / 100 : undefined,
    saldo_disponivel_antecipacao:
      typeof raw.saldoDisponivelAntecipacaoCentavos === 'number' ? raw.saldoDisponivelAntecipacaoCentavos / 100 : undefined,
    previsao_liberacao: raw.previsaoLiberacao ?? undefined,
  };
}

export async function fetchRepasses(): Promise<Repasse[]> {
  const raw = (await api.get('/medicos/me/repasses')).data;
  const list = raw.repasses ?? raw ?? [];
  return list.map(mapRepasse);
}

export async function fetchRepasseById(id: string): Promise<Repasse> {
  // Usa sempre o id do repasse individual (nao o id do ciclo de repasse):
  // GET /medicos/me/repasses/:id e o endpoint correto para o detalhe.
  const raw = (await api.get(`/medicos/me/repasses/${id}`)).data;
  return mapRepasse(raw.repasse ?? raw);
}

// Resultado da solicitacao de repasse imediato (antecipacao mediante taxa).
export interface RepasseImediatoResult {
  taxa: number;
  valor_liquido: number;
  repasse: Repasse;
}

// Repasse automatico (ciclo semanal) e o padrao e nao requer nenhuma chamada explicita
// do medico. Esta funcao cobre a solicitacao opcional de repasse imediato (antecipacao),
// que desconta uma taxa retida pela plataforma (ver ADR 0002). Se valorCentavos nao for
// informado, o backend deve antecipar o saldo disponivel integral.
export async function solicitarRepasseImediato(valorCentavos?: number): Promise<RepasseImediatoResult> {
  const body = valorCentavos !== undefined ? { valorCentavos } : {};
  const data = (await api.post('/medicos/me/repasses/imediato', body)).data ?? {};
  // SA121 (contrato F1): o backend responde 201 `{ antecipacao: { id, valorSolicitadoCentavos,
  // taxaCentavos, valorLiquidoCentavos } }`; o formato plano antigo continua aceito.
  const raw = data.antecipacao && typeof data.antecipacao === 'object' ? data.antecipacao : data;
  return {
    taxa: (raw.taxaCentavos ?? 0) / 100,
    valor_liquido: (raw.valorLiquidoCentavos ?? 0) / 100,
    repasse: mapRepasse(data.repasse ?? { ...raw, valorRepasse: raw.valorRepasse ?? raw.valorLiquidoCentavos }),
  };
}

// CHAT
export interface ChatSummary {
  chatId: string;
  consultaId: string;
  outraParte?: { id: string; nome: string; telefone?: string };
  ultimaMensagem?: string;
  naoLidas?: number;
  atualizadoEm?: string;
}

function normalizeChatSummary(raw: any): ChatSummary {
  const other = raw?.outraParte ?? raw?.outra_parte ?? raw?.otherUser ?? raw?.other_user ?? {};
  return {
    chatId: String(raw?.chatId ?? raw?.chat_id ?? raw?.id ?? ''),
    consultaId: String(raw?.consultaId ?? raw?.consulta_id ?? ''),
    outraParte: {
      id: String(other?.id ?? other?.usuarioId ?? other?.usuario_id ?? ''),
      nome: String(other?.nome ?? other?.name ?? 'Conversa'),
      telefone: typeof other?.telefone === 'string'
        ? other.telefone
        : (typeof other?.phone === 'string' ? other.phone : undefined),
    },
    ultimaMensagem: raw?.ultimaMensagem ?? raw?.ultima_mensagem ?? raw?.lastMessage,
    naoLidas: raw?.naoLidas ?? raw?.nao_lidas ?? raw?.unreadCount,
    atualizadoEm: raw?.atualizadoEm ?? raw?.atualizado_em ?? raw?.updatedAt,
  };
}

export interface ChatMessage {
  id: string;
  texto: string;
  remetente: { id: string; nome?: string };
  criadoEm: string;
}

export async function fetchChatsUsuario(userId: string): Promise<ChatSummary[]> {
  const r = await api.get(`/api/chats/usuario/${userId}`);
  const list = Array.isArray(r.data?.chats) ? r.data.chats : (Array.isArray(r.data) ? r.data : []);
  return list.map(normalizeChatSummary);
}

// SA121 (contrato C1/C2): o backend guarda `{ id, consultaId, remetenteId, destinatarioId,
// mensagem, lidaEm, criadoEm }` e lista em `{ mensagens: [...] }` do mais novo para o mais
// antigo. A tela usa `{ id, texto, remetente{id}, criadoEm }` em ordem cronológica.
export function normalizeChatMessage(raw: any): ChatMessage {
  const remetente = raw?.remetente && typeof raw.remetente === 'object' ? raw.remetente : undefined;
  return {
    id: String(raw?.id ?? ''),
    texto: String(raw?.texto ?? raw?.mensagem ?? ''),
    remetente: {
      id: String(remetente?.id ?? raw?.remetenteId ?? ''),
      ...(typeof remetente?.nome === 'string' ? { nome: remetente.nome } : {}),
    },
    criadoEm: String(raw?.criadoEm ?? raw?.createdAt ?? ''),
  };
}

function chatMessageTime(m: ChatMessage): number {
  const t = Date.parse(m.criadoEm);
  return Number.isNaN(t) ? 0 : t;
}

export async function fetchMensagensChat(chatId: string, limit = 50, cursor?: string): Promise<ChatMessage[]> {
  const r = await api.get(`/api/chats/${chatId}/mensagens`, { params: { limit, ...(cursor ? { cursor } : {}) } });
  // O backend lista do mais novo para o mais antigo: inverte antes do sort estável para que
  // mensagens com o mesmo `criadoEm` também fiquem em ordem crescente.
  const list: unknown[] = Array.isArray(r.data?.mensagens)
    ? [...r.data.mensagens].reverse()
    : (Array.isArray(r.data) ? r.data : []);
  return list.map(normalizeChatMessage).sort((a, b) => chatMessageTime(a) - chatMessageTime(b));
}

// `destinatarioId` é o id de USUÁRIO da outra parte da consulta (o backend responde 400
// "Destinatário inválido" para qualquer outro valor).
export async function enviarMensagem(chatId: string, texto: string, destinatarioId: string): Promise<ChatMessage> {
  const r = await api.post(`/api/chats/${chatId}/mensagens`, { destinatarioId, mensagem: texto });
  return normalizeChatMessage(r.data);
}

export async function iniciarChat(consultaId: string): Promise<{ chatId: string }> {
  const r = await api.post('/api/chats/iniciar', { consultaId });
  return r.data;
}

// ── Suporte por chamados (backend: /api/tickets e /admin/tickets, atrás de ENABLE_TICKETS) ──
export type TicketCategoria =
  | 'PAGAMENTO_REEMBOLSO' | 'MEDICO_NAO_COMPARECEU' | 'PACIENTE_NAO_COMPARECEU' | 'LINK_VIDEO'
  | 'PROBLEMA_TECNICO' | 'CADASTRO_CRM' | 'REPASSE' | 'CONDUTA' | 'LGPD_TITULAR' | 'OUTRO';
export type TicketStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_USUARIO' | 'RESOLVIDO' | 'FECHADO';
export type TicketPrioridade = 'BAIXA' | 'NORMAL' | 'ALTA' | 'URGENTE';

export interface TicketResumo {
  id: string;
  protocolo: string;
  consultaId?: string | null;
  categoria: TicketCategoria;
  prioridade: TicketPrioridade;
  status: TicketStatus;
  assunto: string;
  prazoPrimeiraResposta: string;
  prazoResolucao: string;
  primeiraRespostaEm?: string | null;
  resolvidoEm?: string | null;
  notaAtendimento?: number | null;
  criadoEm: string;
  atualizadoEm: string;
  vencido?: boolean;
  usuario?: { id: string; nome: string; tipo: string; email?: string };
}

export interface TicketMensagemItem {
  id: string;
  autorTipo: 'USUARIO' | 'ADMIN' | 'SISTEMA';
  mensagem: string;
  interna?: boolean;
  criadoEm: string;
}

export interface TicketDetalhe extends TicketResumo {
  mensagens: TicketMensagemItem[];
}

/**
 * Com ENABLE_TICKETS desligada o backend responde 404 "Rota não encontrada" em /api/tickets*.
 * Um 404 "Chamado não encontrado" (id inexistente) NÃO conta: é erro normal da tela.
 */
export function suporteIndisponivel(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 404) return false;
  const msg = (error.response?.data as { erro?: string } | undefined)?.erro;
  return !msg || msg === 'Rota não encontrada';
}

export async function fetchMeusChamados(): Promise<TicketResumo[]> {
  const r = await api.get('/api/tickets');
  return Array.isArray(r.data?.tickets) ? r.data.tickets : [];
}

export async function fetchChamado(id: string): Promise<TicketDetalhe> {
  const r = await api.get(`/api/tickets/${id}`);
  return r.data.ticket;
}

export async function abrirChamado(data: {
  categoria: TicketCategoria;
  assunto: string;
  mensagem: string;
  consultaId?: string | null;
}): Promise<{ ticket: { id: string; protocolo: string }; existente: boolean }> {
  const body = { ...data, consultaId: data.consultaId || undefined };
  const r = await api.post('/api/tickets', body);
  return r.data;
}

export async function responderChamado(id: string, mensagem: string): Promise<void> {
  await api.post(`/api/tickets/${id}/mensagens`, { mensagem });
}

export async function avaliarChamado(id: string, nota: number): Promise<void> {
  await api.post(`/api/tickets/${id}/avaliacao`, { nota });
}

export async function fetchChamadosAdmin(filtros: {
  status?: TicketStatus;
  vencidos?: boolean;
} = {}): Promise<{ total: number; itens: TicketResumo[] }> {
  const params: Record<string, string> = {};
  if (filtros.status) params.status = filtros.status;
  if (filtros.vencidos) params.vencidos = 'true';
  const r = await api.get('/admin/tickets', { params });
  return { total: r.data?.total ?? 0, itens: Array.isArray(r.data?.itens) ? r.data.itens : [] };
}

export async function fetchChamadoAdmin(id: string): Promise<TicketDetalhe> {
  const r = await api.get(`/admin/tickets/${id}`);
  return r.data.ticket;
}

export async function responderChamadoAdmin(
  id: string,
  data: { mensagem: string; interna?: boolean; status?: TicketStatus },
): Promise<void> {
  await api.post(`/admin/tickets/${id}/mensagens`, data);
}

export async function atualizarChamadoAdmin(
  id: string,
  data: { status?: TicketStatus; prioridade?: TicketPrioridade },
): Promise<void> {
  await api.patch(`/admin/tickets/${id}`, data);
}

export default api;
