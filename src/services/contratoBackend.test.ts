import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import {
  enviarMensagem,
  fetchAdminDashboard,
  fetchCrmStatus,
  fetchMedicosPendentes,
  fetchMensagensChat,
  fetchSaldoMedico,
  solicitarRepasseImediato,
  validarCrmQr,
} from './api';

// SA121 (sejaatendido-pwa): regressão das divergências confirmadas em
// docs/plans/2026-11-30-contrato-pwa-backend.md. As respostas abaixo copiam o formato
// do sejaatendido-backend (routes/api.ts, medicos.ts, admin.ts, usuarios.ts e
// validators/schemas.ts), inclusive a recusa 400 do Zod para corpo fora do schema.

const UUID_MEDICO_USUARIO = '11111111-1111-4111-8111-111111111111';
const UUID_PACIENTE_USUARIO = '22222222-2222-4222-8222-222222222222';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let receivedBody: unknown;

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  receivedBody = undefined;
  localStorage.setItem('@token', 'mock-jwt-token');
});

const dadosInvalidos = (campo: string) =>
  HttpResponse.json({ erro: 'Dados inválidos', detalhes: [{ campo }] }, { status: 400 });

describe('chat (C1/C2)', () => {
  it('envia { destinatarioId, mensagem } e normaliza a mensagem salva', async () => {
    server.use(
      http.post(`${API_URL}/api/chats/:chatId/mensagens`, async ({ request, params }) => {
        receivedBody = await request.json();
        const body = receivedBody as { destinatarioId?: string; mensagem?: string };
        if (!body.destinatarioId || !UUID_RE.test(body.destinatarioId)) return dadosInvalidos('destinatarioId');
        if (!body.mensagem) return dadosInvalidos('mensagem');
        return HttpResponse.json({
          id: 'msg-1',
          consultaId: params.chatId,
          remetenteId: UUID_PACIENTE_USUARIO,
          destinatarioId: body.destinatarioId,
          mensagem: body.mensagem,
          lidaEm: null,
          criadoEm: '2026-11-30T12:00:00.000Z',
        }, { status: 201 });
      }),
    );

    const msg = await enviarMensagem('consulta-1', 'Olá, doutor', UUID_MEDICO_USUARIO);

    expect(receivedBody).toEqual({ destinatarioId: UUID_MEDICO_USUARIO, mensagem: 'Olá, doutor' });
    expect(msg).toEqual({
      id: 'msg-1',
      texto: 'Olá, doutor',
      remetente: { id: UUID_PACIENTE_USUARIO },
      criadoEm: '2026-11-30T12:00:00.000Z',
    });
  });

  it('desembrulha { mensagens }, mapeia mensagem/remetenteId e devolve em ordem cronológica', async () => {
    server.use(
      http.get(`${API_URL}/api/chats/:chatId/mensagens`, () =>
        HttpResponse.json({
          mensagens: [
            { id: 'm3', consultaId: 'c1', remetenteId: UUID_MEDICO_USUARIO, destinatarioId: UUID_PACIENTE_USUARIO, mensagem: 'terceira', lidaEm: null, criadoEm: '2026-11-30T12:02:00.000Z' },
            { id: 'm2', consultaId: 'c1', remetenteId: UUID_PACIENTE_USUARIO, destinatarioId: UUID_MEDICO_USUARIO, mensagem: 'segunda', lidaEm: null, criadoEm: '2026-11-30T12:01:00.000Z' },
            { id: 'm1', consultaId: 'c1', remetenteId: UUID_MEDICO_USUARIO, destinatarioId: UUID_PACIENTE_USUARIO, mensagem: 'primeira', lidaEm: null, criadoEm: '2026-11-30T12:00:00.000Z' },
          ],
        }),
      ),
    );

    const msgs = await fetchMensagensChat('c1');

    expect(Array.isArray(msgs)).toBe(true);
    expect(msgs.map(m => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(msgs[0]).toEqual({ id: 'm1', texto: 'primeira', remetente: { id: UUID_MEDICO_USUARIO }, criadoEm: '2026-11-30T12:00:00.000Z' });
  });

  it('continua aceitando uma lista já no formato antigo', async () => {
    server.use(
      http.get(`${API_URL}/api/chats/:chatId/mensagens`, () =>
        HttpResponse.json([{ id: 'x', texto: 'oi', remetente: { id: 'u1', nome: 'Ana' }, criadoEm: '2026-11-30T12:00:00.000Z' }]),
      ),
    );
    expect(await fetchMensagensChat('c1')).toEqual([
      { id: 'x', texto: 'oi', remetente: { id: 'u1', nome: 'Ana' }, criadoEm: '2026-11-30T12:00:00.000Z' },
    ]);
  });
});

describe('CRM (R1/R2)', () => {
  it('validarCrmQr envia { qr_payload }', async () => {
    server.use(
      http.post(`${API_URL}/medicos/me/crm/validar-cartao`, async ({ request }) => {
        receivedBody = await request.json();
        if (!(receivedBody as { qr_payload?: string }).qr_payload) return dadosInvalidos('qr_payload');
        return HttpResponse.json({ statusAprovacao: 'PENDENTE', crmCartaoValidado: true, mensagem: 'ok' });
      }),
    );

    const r = await validarCrmQr('https://portal.cfm.org.br/qr/abc');

    expect(receivedBody).toEqual({ qr_payload: 'https://portal.cfm.org.br/qr/abc' });
    expect(r.crmCartaoValidado).toBe(true);
  });

  it('completa o status com medico.status de /usuarios/me quando /crm/status não o traz', async () => {
    server.use(
      http.get(`${API_URL}/medicos/me/crm/status`, () =>
        HttpResponse.json({ crm: 'CRM/SP 1', crmNumero: '1', crmUf: 'SP', crmCartaoValidado: true, crmCartaoValidadoEm: null, crmCartaoOrigem: 'QR_PAYLOAD', crmValidacaoObservacao: null }),
      ),
      http.get(`${API_URL}/usuarios/me`, () =>
        HttpResponse.json({ id: UUID_MEDICO_USUARIO, tipo: 'MEDICO', medico: { id: 'm1', status: 'APROVADO', aprovado: true, motivoRejeicao: null } }),
      ),
    );

    const r = await fetchCrmStatus();

    expect(r.statusAprovacao).toBe('APROVADO');
    expect(r.crmCartaoValidado).toBe(true);
    expect(r.crmCartaoOrigem).toBe('QR_PAYLOAD');
  });

  it('traz o motivo da rejeição quando o médico foi rejeitado', async () => {
    server.use(
      http.get(`${API_URL}/medicos/me/crm/status`, () => HttpResponse.json({ crmCartaoValidado: false })),
      http.get(`${API_URL}/usuarios/me`, () =>
        HttpResponse.json({ medico: { status: 'REJEITADO', motivoRejeicao: 'CRM inativo' } }),
      ),
    );
    expect(await fetchCrmStatus()).toEqual({ crmCartaoValidado: false, statusAprovacao: 'REJEITADO', motivo: 'CRM inativo' });
  });

  it('não chama /usuarios/me quando /crm/status já traz o status', async () => {
    let chamouUsuarios = false;
    server.use(
      http.get(`${API_URL}/medicos/me/crm/status`, () => HttpResponse.json({ crmCartaoValidado: true, statusAprovacao: 'PENDENTE' })),
      http.get(`${API_URL}/usuarios/me`, () => { chamouUsuarios = true; return HttpResponse.json({}); }),
    );
    expect((await fetchCrmStatus()).statusAprovacao).toBe('PENDENTE');
    expect(chamouUsuarios).toBe(false);
  });

  it('se /usuarios/me falhar, devolve a resposta original (sem inventar status)', async () => {
    server.use(
      http.get(`${API_URL}/medicos/me/crm/status`, () => HttpResponse.json({ crmCartaoValidado: true })),
      http.get(`${API_URL}/usuarios/me`, () => HttpResponse.json({ erro: 'falha' }, { status: 500 })),
    );
    expect(await fetchCrmStatus()).toEqual({ crmCartaoValidado: true });
  });
});

describe('repasse e saldo (F1/F2)', () => {
  it('lê taxa e líquido dentro de { antecipacao }', async () => {
    server.use(
      http.post(`${API_URL}/medicos/me/repasses/imediato`, () =>
        HttpResponse.json({
          antecipacao: { id: 'ant-1', valorSolicitadoCentavos: 10000, taxaCentavos: 500, valorLiquidoCentavos: 9500 },
        }, { status: 201 }),
      ),
    );

    const r = await solicitarRepasseImediato();

    expect(r.taxa).toBe(5);
    expect(r.valor_liquido).toBe(95);
    expect(r.repasse.id).toBe('ant-1');
    expect(r.repasse.valor).toBe(95);
  });

  it('continua aceitando taxa e líquido no topo (formato antigo)', async () => {
    server.use(
      http.post(`${API_URL}/medicos/me/repasses/imediato`, () =>
        HttpResponse.json({ taxaCentavos: 250, valorLiquidoCentavos: 4750, repasse: { id: 'r1', valorRepasse: 4750, status: 'PROCESSANDO' } }),
      ),
    );
    const r = await solicitarRepasseImediato(5000);
    expect(r).toMatchObject({ taxa: 2.5, valor_liquido: 47.5, repasse: { id: 'r1', valor: 47.5 } });
  });

  it('converte ganhosSemana de centavos para reais', async () => {
    server.use(
      http.get(`${API_URL}/medicos/me/saldo`, () =>
        HttpResponse.json({
          saldoPendenteCentavos: 0,
          saldoALiberarCentavos: 8000,
          saldoTotalRecebidoCentavos: 0,
          ganhosHojeCentavos: 8000,
          ganhosSemanaCentavos: 8050,
          ganhosSemana: [0, 0, 0, 8000, 50, 0, 0],
          proximoRepasse: null,
          taxaRepasseImediatoPercentual: 5,
          saldoRetidoCentavos: 0,
          saldoDisponivelAntecipacaoCentavos: 1250,
          previsaoLiberacao: null,
        }),
      ),
    );

    const s = await fetchSaldoMedico();

    expect(s.saldo_disponivel_antecipacao).toBe(12.5);
    expect(s.ganhos_semana).toEqual([0, 0, 0, 80, 0.5, 0, 0]);
    expect(s.ganhos_hoje).toBe(80);
  });
});

describe('admin (A1/A2)', () => {
  it('achata o dashboard aninhado do backend', async () => {
    server.use(
      http.get(`${API_URL}/admin/dashboard`, () =>
        HttpResponse.json({
          usuarios: { total: 42, medicos: 8, medicosAprovados: 6, medicosPendentes: 2, pacientes: 34 },
          consultas: { total: 120, pendentes: 15, concluidas: 95 },
          financeiro: { receitaTotalCentavos: 1800000, receitaTotalReais: '18000.00' },
        }),
      ),
    );

    expect(await fetchAdminDashboard()).toEqual({
      totalUsuarios: 42,
      totalMedicos: 8,
      medicosAprovados: 6,
      medicosPendentes: 2,
      totalPacientes: 34,
      totalConsultas: 120,
      consultasPendentes: 15,
      consultasConcluidas: 95,
      receitaTotal: 1800000,
    });
  });

  it('continua aceitando o dashboard plano', async () => {
    const plano = {
      totalUsuarios: 1, totalMedicos: 2, medicosAprovados: 1, medicosPendentes: 1, totalPacientes: 3,
      totalConsultas: 4, consultasPendentes: 1, consultasConcluidas: 2, receitaTotal: 500,
    };
    server.use(http.get(`${API_URL}/admin/dashboard`, () => HttpResponse.json(plano)));
    expect(await fetchAdminDashboard()).toEqual(plano);
  });

  it('pendentes com nome/email planos ganham usuario.nome/email', async () => {
    server.use(
      http.get(`${API_URL}/admin/medicos/pendentes`, () =>
        HttpResponse.json([
          { id: 'm1', nome: 'Dra. Ana', email: 'ana@x.com', crm: 'CRM/SP 1', diplomaUrl: null, createdAt: '2026-11-30T00:00:00.000Z' },
          { id: 'm2', crm: 'CRM/RJ 2', usuario: { id: 'u2', nome: 'Dr. Bia', email: 'bia@x.com' } },
        ]),
      ),
    );

    const lista = await fetchMedicosPendentes();

    expect(lista[0].usuario).toEqual({ nome: 'Dra. Ana', email: 'ana@x.com' });
    expect(lista[0].crm).toBe('CRM/SP 1');
    expect(lista[1].usuario).toEqual({ id: 'u2', nome: 'Dr. Bia', email: 'bia@x.com' });
  });
});
