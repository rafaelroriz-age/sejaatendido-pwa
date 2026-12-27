import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Payment from './Payment';

const syncPagamentoMock = vi.fn();

vi.mock('../services/api', () => ({
  criarPagamento: vi.fn(),
  syncPagamento: (...args: unknown[]) => syncPagamentoMock(...args),
  pagarComCartaoToken: vi.fn(),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  removerCartaoSalvo: vi.fn(),
  fetchMinhasConsultas: vi.fn().mockResolvedValue([]),
}));

vi.mock('../services/asaas', () => ({ tokenizeCreditCard: vi.fn() }));
vi.mock('../storage/localStorage', () => ({ getUser: vi.fn().mockResolvedValue(null) }));

function renderPayment() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/payment', state: { consultaId: 'consulta-1', valor: 10000 } }]}>
      <Payment />
    </MemoryRouter>,
  );
}

describe('Payment — lançamento só com PIX (VITE_FF_CARTAO)', () => {
  beforeEach(() => {
    syncPagamentoMock.mockReset().mockRejectedValue({ response: { status: 404, data: {} } });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('flag desligada: oferece PIX e não mostra a opção de cartão', async () => {
    vi.stubEnv('VITE_FF_CARTAO', 'false');
    renderPayment();
    expect(await screen.findByRole('button', { name: 'PIX' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /gerar código pix/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cartão' })).not.toBeInTheDocument();
  });

  it('flag ausente: cartão fica fora (padrão de produção)', async () => {
    vi.stubEnv('VITE_FF_CARTAO', undefined as unknown as string);
    renderPayment();
    expect(await screen.findByRole('button', { name: 'PIX' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cartão' })).not.toBeInTheDocument();
  });

  it("flag 'true': cartão volta a aparecer", async () => {
    vi.stubEnv('VITE_FF_CARTAO', 'true');
    renderPayment();
    expect(await screen.findByRole('button', { name: 'Cartão' })).toBeInTheDocument();
  });
});
