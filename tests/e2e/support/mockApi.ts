import type { BrowserContext, Request, Route } from '@playwright/test';
import { E2E_ASAAS_ORIGINS } from './env';

/**
 * Backend fictício do smoke E2E. Responde, via `context.route`, a toda chamada feita para
 * `apiUrl` (um host `.invalid`, que nem resolve em DNS). Nada sai da máquina:
 * - origem da API  -> resposta montada aqui (rota desconhecida = 501 e entra em `unhandled`);
 * - origem do app  -> segue para o `vite preview` local;
 * - qualquer outra -> abortada e registrada em `external`.
 *
 * Os formatos de resposta seguem src/services/api.ts e src/mocks/handlers.ts (contratos que o
 * próprio PWA já consome). O estado é mutável para o fluxo ponta a ponta fazer sentido
 * (consulta criada aparece no painel, PATCH do médico muda o status etc.).
 */

export type Tipo = 'PACIENTE' | 'MEDICO' | 'ADMIN';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  tipo: Tipo;
  cpf?: string;
  telefone?: string;
  crmCartaoValidado?: boolean;
  crmNumero?: string;
  crmUf?: string;
}

export interface ConsultaFake {
  id: string;
  medicoId: string;
  pacienteId: string;
  dataHora: string;
  sintomas: string;
  status: string;
  valor: number;
  meetLink: string | null;
  pagamentoStatus?: string;
  medico?: unknown;
  paciente?: unknown;
}

export interface ApiCall {
  method: string;
  path: string;
  body: unknown;
}

export interface AsaasCall {
  method: string;
  path: string;
  body: unknown;
  accessToken?: string;
}

interface Reply {
  status?: number;
  json?: unknown;
  /** Resposta de erro esperada pelo app (ex.: 404 de "ainda não há pagamento"). */
  expectedError?: boolean;
}

type Handler = (ctx: { url: URL; body: any; params: string[] }) => Reply;

const MINUTO = 60_000;

/** Data civil (YYYY-MM-DD) em São Paulo, `dias` depois de hoje. */
export function diaSaoPaulo(dias: number, agora = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(new Date(agora.getTime() + dias * 24 * 60 * MINUTO));
}

/** Instante ISO de `hhmm` (horário de São Paulo, UTC-3, sem horário de verão) na data `ymd`. */
function isoSaoPaulo(ymd: string, hhmm: string): string {
  return new Date(`${ymd}T${hhmm}:00.000-03:00`).toISOString();
}

// PNG 1x1 transparente: suficiente para o <img> do QR Code renderizar sem erro.
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
export const PIX_COPIA_E_COLA = '00020126580014br.gov.bcb.pix0136e2e-smoke-chave-ficticia5204000053039865802BR5913SEJA ATENDIDO6009SAO PAULO62070503***6304ABCD';

export const MEDICO_LISTADO = {
  id: 'med-e2e-001',
  crm: 'CRM/SP 123456',
  especialidades: ['Clínica Geral'],
  valorConsulta: 15000,
  aprovado: true,
  usuario: { id: 'usr-med-e2e-001', nome: 'Dra. Helena Prado', email: 'helena@e2e.invalid', telefone: '+5511999990001' },
};

export interface MockApiOptions {
  /**
   * O login de paciente devolve `usuario.cpf` (o contrato `AuthResponse` de
   * src/services/api.ts prevê o campo). Padrão: true.
   */
  pacienteLoginComCpf?: boolean;
}

export class MockApi {
  readonly calls: ApiCall[] = [];
  readonly asaasCalls: AsaasCall[] = [];
  readonly unhandled: string[] = [];
  readonly external: string[] = [];
  /** URLs de respostas de erro intencionais (o console do Chromium registra "Failed to load resource"). */
  readonly expectedErrorUrls = new Set<string>();

  readonly paciente: Usuario = {
    id: 'pac-e2e-001',
    nome: 'Ana Souza',
    email: 'ana.souza@e2e.invalid',
    cpf: '52998224725',
    telefone: '+5511987654321',
    tipo: 'PACIENTE',
  };

  readonly medico: Usuario = {
    id: 'usr-med-e2e-002',
    nome: 'Dr. Rafael Nunes',
    email: 'rafael.nunes@e2e.invalid',
    cpf: '11144477735',
    telefone: '+5511999990002',
    tipo: 'MEDICO',
    crmCartaoValidado: true,
    crmNumero: '654321',
    crmUf: 'SP',
  };

  readonly admin: Usuario = {
    id: 'adm-e2e-001',
    nome: 'Admin Operação',
    email: 'admin@e2e.invalid',
    tipo: 'ADMIN',
  };

  /** Consultas do paciente: uma CONCLUIDA (pronta para pagar) + as criadas no teste. */
  readonly consultasPaciente: ConsultaFake[];
  /** Consultas do médico logado: uma PENDENTE (amanhã) e uma ACEITA que já começou. */
  readonly consultasMedico: ConsultaFake[];
  readonly pagamentos = new Map<string, { id: string; status: string }>();
  readonly medicosPendentes = [
    {
      id: 'med-pend-e2e-001',
      crm: 'CRM/RJ 778899',
      crmNumero: '778899',
      crmUf: 'RJ',
      crmCartaoValidado: false,
      especialidades: ['Pediatria'],
      aprovado: false,
      usuario: { id: 'usr-pend-e2e-001', nome: 'Dr. Lucas Fernandes', email: 'lucas@e2e.invalid', telefone: '+5521999990003' },
    },
  ];

  private readonly routes: Array<[string, RegExp, Handler]>;

  constructor(readonly apiUrl: string, private readonly options: MockApiOptions = {}) {
    const agora = Date.now();
    const amanha = diaSaoPaulo(1);

    this.consultasPaciente = [
      {
        id: 'cons-e2e-concluida',
        medicoId: MEDICO_LISTADO.id,
        pacienteId: this.paciente.id,
        dataHora: new Date(agora - 3 * 60 * MINUTO).toISOString(),
        sintomas: 'Retorno de exames',
        status: 'CONCLUIDA',
        valor: 15000,
        meetLink: 'https://meet.jit.si/sejaatendido-e2e-concluida',
        medico: MEDICO_LISTADO,
      },
    ];

    this.consultasMedico = [
      {
        id: 'cons-e2e-pendente',
        medicoId: 'med-e2e-002',
        pacienteId: 'pac-e2e-101',
        dataHora: isoSaoPaulo(amanha, '15:00'),
        sintomas: 'Dor nas costas',
        status: 'PENDENTE',
        valor: 15000,
        meetLink: null,
        paciente: { nome: 'Bruna Lima', usuario: { nome: 'Bruna Lima' } },
      },
      {
        id: 'cons-e2e-aceita',
        medicoId: 'med-e2e-002',
        pacienteId: 'pac-e2e-102',
        dataHora: new Date(agora - 10 * MINUTO).toISOString(),
        sintomas: 'Acompanhamento de pressão',
        status: 'ACEITA',
        valor: 15000,
        meetLink: 'https://meet.jit.si/sejaatendido-e2e-aceita',
        paciente: { nome: 'Diego Rocha', usuario: { nome: 'Diego Rocha' } },
      },
    ];

    const ok = (json: unknown = { ok: true }, status = 200): Reply => ({ status, json });
    const tokens = (usuario: Usuario) => ({
      accessToken: `e2e-access-${usuario.tipo.toLowerCase()}`,
      refreshToken: `e2e-refresh-${usuario.tipo.toLowerCase()}`,
      usuario,
    });

    this.routes = [
      // ── Auth ─────────────────────────────────────────────────────────────
      ['POST', /^\/auth\/registro$/, ({ body }) => {
        Object.assign(this.paciente, {
          nome: body?.nome ?? this.paciente.nome,
          email: body?.email ?? this.paciente.email,
          cpf: body?.cpf ?? this.paciente.cpf,
        });
        return ok({ ...tokens(this.paciente), id: this.paciente.id, mensagem: 'Cadastro realizado. Verifique seu email.' }, 201);
      }],
      ['POST', /^\/auth\/login$/, ({ body }) => {
        if (body?.cpf) return ok(tokens(this.medico));
        const email = String(body?.email ?? '');
        if (email === this.admin.email) return ok(tokens(this.admin));
        const { cpf, ...semCpf } = this.paciente;
        void cpf;
        return ok(tokens(this.options.pacienteLoginComCpf === false ? semCpf as Usuario : this.paciente));
      }],
      ['POST', /^\/auth\/logout$/, () => ok()],
      ['POST', /^\/auth\/refresh(-token)?$/, () => ok({ accessToken: 'e2e-access-refreshed', refreshToken: 'e2e-refresh-refreshed' })],

      // ── Telemetria (best-effort no app) ──────────────────────────────────
      ['POST', /^\/telemetria\/(eventos-frontend|frontend-404)$/, () => ({ status: 204 })],

      // ── Paciente ─────────────────────────────────────────────────────────
      ['GET', /^\/pacientes\/me\/consultas$/, () => ok({ consultas: this.consultasPaciente, total: this.consultasPaciente.length })],
      ['GET', /^\/medicos$/, () => ok({ medicos: [MEDICO_LISTADO], total: 1, page: 1 })],
      ['GET', /^\/medicos\/([^/]+)\/slots$/, ({ url, params }) => {
        if (params[0] !== MEDICO_LISTADO.id) return { status: 404, json: { erro: 'Médico não encontrado' }, expectedError: true };
        const data = url.searchParams.get('data') ?? diaSaoPaulo(1);
        return ok({ slots: [isoSaoPaulo(data, '10:00'), isoSaoPaulo(data, '11:00')], duracaoSlotMinutos: 60 });
      }],
      ['POST', /^\/pacientes\/consultas$/, ({ body }) => {
        const consulta: ConsultaFake = {
          id: `cons-e2e-nova-${this.consultasPaciente.length}`,
          medicoId: body?.medicoId,
          pacienteId: this.paciente.id,
          dataHora: body?.dataHora,
          sintomas: body?.sintomas ?? 'Consulta geral',
          status: 'PENDENTE',
          valor: MEDICO_LISTADO.valorConsulta,
          meetLink: null,
          medico: MEDICO_LISTADO,
        };
        this.consultasPaciente.push(consulta);
        return ok({ consulta }, 201);
      }],

      // ── Pagamento com cartão ─────────────────────────────────────────────
      ['GET', /^\/pacientes\/me\/cartoes$/, () => ok({ cartoes: [] })],
      ['POST', /^\/pagamentos\/cartao\/token$/, ({ body }) => {
        const consultaId = String(body?.consultaId ?? '');
        const pagamento = { id: `pag-cartao-e2e-${consultaId}`, status: 'PAGO' };
        this.pagamentos.set(consultaId, pagamento);
        const consulta = this.consultasPaciente.find(c => c.id === consultaId);
        if (consulta) consulta.pagamentoStatus = 'PAGO';
        return ok({ pagamento, cartao: { aprovado: true, status: 'APPROVED' } }, 201);
      }],

      // ── Pagamento PIX ────────────────────────────────────────────────────
      ['GET', /^\/v1\/pagamentos\/sync\/([^/]+)$/, ({ params }) => {
        const pagamento = this.pagamentos.get(params[0]);
        if (!pagamento) return { status: 404, json: { erro: 'Pagamento não encontrado' }, expectedError: true };
        return ok({ pagamento, ...(pagamento.status === 'PAGO' ? {} : { pix: this.pix() }) });
      }],
      ['POST', /^\/v1\/pagamentos\/pix$/, ({ body }) => {
        const consultaId = String(body?.consultaId ?? '');
        const pagamento = { id: `pag-e2e-${consultaId}`, status: 'PENDENTE' };
        this.pagamentos.set(consultaId, pagamento);
        return ok({ pagamento, pix: this.pix() }, 201);
      }],

      // ── Médico ───────────────────────────────────────────────────────────
      ['GET', /^\/medicos\/me\/consultas$/, () => ok({ consultas: this.consultasMedico, total: this.consultasMedico.length })],
      ['PATCH', /^\/medicos\/me\/consultas\/([^/]+)$/, ({ params, body }) => {
        const consulta = this.consultasMedico.find(c => c.id === params[0]);
        if (!consulta) return { status: 404, json: { erro: 'Consulta não encontrada' } };
        consulta.status = String(body?.status);
        // O backend gera a sala ao aceitar quando o médico não informa um link.
        if (consulta.status === 'ACEITA' && !consulta.meetLink) consulta.meetLink = `https://meet.jit.si/sejaatendido-${consulta.id}`;
        return ok({ consulta });
      }],
      ['GET', /^\/medicos\/me$/, () => ok({ ...this.medico, status: 'APROVADO', aprovado: true, especialidades: ['Clínica Geral'] })],
      ['GET', /^\/medicos\/me\/disponibilidade$/, () => ok([{ diaSemana: 1, horaInicio: '08:00', horaFim: '18:00', duracaoSlot: 60, ativo: true }])],
      ['GET', /^\/medicos\/me\/crm\/status$/, () => ok({ crmCartaoValidado: true, status: 'APROVADO', crmNumero: this.medico.crmNumero, crmUf: this.medico.crmUf })],

      // ── Admin ────────────────────────────────────────────────────────────
      ['GET', /^\/admin\/dashboard$/, () => ok({
        totalUsuarios: 42,
        totalMedicos: 8,
        medicosAprovados: 7,
        medicosPendentes: this.medicosPendentes.length,
        totalConsultas: 120,
      })],
      ['GET', /^\/admin\/medicos\/pendentes$/, () => ok(this.medicosPendentes)],
      ['POST', /^\/admin\/medicos\/([^/]+)\/aprovar$/, ({ params }) => {
        const i = this.medicosPendentes.findIndex(m => m.id === params[0]);
        if (i >= 0) this.medicosPendentes.splice(i, 1);
        return ok();
      }],
    ];
  }

  private pix() {
    return {
      qrCode: PIX_COPIA_E_COLA,
      qrCodeBase64: PNG_1X1,
      validade: new Date(Date.now() + 30 * MINUTO).toISOString(),
    };
  }

  /** Simula o webhook do gateway: o próximo sync devolve PAGO. */
  confirmarPagamento(consultaId: string): void {
    const pagamento = this.pagamentos.get(consultaId);
    if (!pagamento) throw new Error(`Nenhum pagamento criado para ${consultaId}`);
    pagamento.status = 'PAGO';
    const consulta = this.consultasPaciente.find(c => c.id === consultaId);
    if (consulta) consulta.pagamentoStatus = 'PAGO';
  }

  callsTo(method: string, path: string | RegExp): ApiCall[] {
    return this.calls.filter(c => c.method === method && (typeof path === 'string' ? c.path === path : path.test(c.path)));
  }

  async install(context: BrowserContext, appOrigin: string): Promise<void> {
    const apiOrigin = new URL(this.apiUrl).origin;
    await context.route('**/*', async (route: Route, request: Request) => {
      const url = new URL(request.url());
      if (url.origin === appOrigin) return route.fallback();
      if (url.origin !== apiOrigin) {
        // O cartão é tokenizado direto no Asaas; o teste intercepta esse host.
        if (E2E_ASAAS_ORIGINS.includes(url.origin)) return this.handleAsaas(route, request, url);
        this.external.push(`${request.method()} ${request.url()}`);
        return route.abort('blockedbyclient');
      }
      return this.handle(route, request, url);
    });
  }

  /** Tokenização no Asaas: nada aqui pode confundir com a API do app. */
  private async handleAsaas(route: Route, request: Request, url: URL): Promise<void> {
    const cors = {
      'access-control-allow-origin': request.headers()['origin'] ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'access_token,content-type',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    let body: unknown = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = request.postData();
    }
    this.asaasCalls.push({
      method: request.method(),
      path: url.pathname,
      body,
      accessToken: request.headers()['access_token'],
    });

    if (request.method() === 'POST' && url.pathname === '/v3/creditCard/tokenizeCreditCard') {
      return route.fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          creditCardNumber: '4242',
          creditCardBrand: 'VISA',
          creditCardToken: 'tok-e2e-4242',
        }),
      });
    }

    this.unhandled.push(`ASAAS ${request.method()} ${url.pathname}${url.search}`);
    this.expectedErrorUrls.add(request.url());
    return route.fulfill({
      status: 501,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ errors: [{ description: `Rota Asaas não mockada: ${request.method()} ${url.pathname}` }] }),
    });
  }

  private async handle(route: Route, request: Request, url: URL): Promise<void> {
    const method = request.method();
    const cors = {
      'access-control-allow-origin': request.headers()['origin'] ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,content-type',
    };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    let body: unknown = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = request.postData();
    }
    this.calls.push({ method, path: url.pathname, body });

    for (const [m, re, handler] of this.routes) {
      if (m !== method) continue;
      const match = re.exec(url.pathname);
      if (!match) continue;
      const reply = handler({ url, body, params: match.slice(1) });
      const status = reply.status ?? 200;
      if (reply.expectedError) this.expectedErrorUrls.add(request.url());
      return route.fulfill({
        status,
        headers: { ...cors, 'content-type': 'application/json' },
        body: reply.json === undefined ? '' : JSON.stringify(reply.json),
      });
    }

    this.unhandled.push(`${method} ${url.pathname}${url.search}`);
    return route.fulfill({
      status: 501,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ erro: `Rota não mockada no smoke E2E: ${method} ${url.pathname}` }),
    });
  }
}
