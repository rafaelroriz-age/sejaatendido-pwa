import { act, render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import Payment from '../pages/Payment';
import BankDetails from '../pages/BankDetails';
import Dashboard from '../pages/Dashboard';
import DoctorDashboard from '../pages/DoctorDashboard';
import CrmValidation from '../pages/CrmValidation';

// Custo de montagem das páginas (sejaatendido-pwa, SA109): mede o render isolado de
// páginas que já tiveram testes instáveis sob carga. API e sessão mockadas; sem rede.
// O teto é generoso de propósito (mediana < 1500 ms) para não tornar o teste instável.

vi.mock('../services/api', () => ({
  criarPagamento: vi.fn(),
  syncPagamento: vi.fn().mockRejectedValue(new Error('sem pagamento')),
  pagarComCartaoToken: vi.fn(),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  salvarCartao: vi.fn(),
  removerCartaoSalvo: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
  fetchDadosBancarios: vi.fn().mockResolvedValue(null),
  saveDadosBancarios: vi.fn(),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
  fetchConsultasMedico: vi.fn().mockResolvedValue([]),
  updateConsultaMedico: vi.fn(),
  fetchCrmStatus: vi.fn().mockResolvedValue({ crmCartaoValidado: false }),
  validarCrmCarteira: vi.fn(),
  validarCrmQr: vi.fn(),
}));
vi.mock('../services/asaas', () => ({ tokenizeCreditCard: vi.fn() }));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'MEDICO', nome: 'Teste' }),
  saveUser: vi.fn(),
  clearAuthSession: vi.fn(),
}));
vi.mock('../components/CreditCardForm', () => ({ default: () => null }));
vi.mock('jsqr', () => ({ default: vi.fn(() => null) }));

const RODADAS = 3;
const TETO_MEDIANA_MS = 1500;

const paginas: Array<[string, () => ReactElement, unknown?]> = [
  ['Payment', () => <Payment />, { consultaId: 'c1', valor: 10000 }],
  ['BankDetails', () => <BankDetails />],
  ['Dashboard', () => <Dashboard />],
  ['DoctorDashboard', () => <DoctorDashboard />],
  ['DoctorCrm (CrmValidation)', () => <CrmValidation />],
];

const mediana = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

describe('custo de render das páginas (sejaatendido-pwa)', () => {
  afterEach(() => cleanup());

  it.each(paginas)('%s: render + efeitos iniciais com mediana abaixo do teto', async (nome, el, state) => {
    const tempos: number[] = [];
    for (let i = 0; i < RODADAS; i++) {
      const t0 = performance.now();
      render(<MemoryRouter initialEntries={[{ pathname: '/x', state }]}>{el()}</MemoryRouter>);
      await act(async () => {
        await Promise.resolve();
      });
      tempos.push(performance.now() - t0);
      cleanup();
    }
    console.info(
      `[render-cost] ${nome}: ${tempos.map((t) => t.toFixed(0)).join(' / ')} ms (mediana ${mediana(tempos).toFixed(0)} ms)`,
    );
    expect(mediana(tempos)).toBeLessThan(TETO_MEDIANA_MS);
  });
});
