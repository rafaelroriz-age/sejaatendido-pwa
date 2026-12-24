// Revisão pré-lançamento, B1 (sejaatendido-pwa): cobranças com timeout próprio, maior que os 10 s gerais.
import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { criarPagamento, pagarComCartaoToken, PAGAMENTO_TIMEOUT_MS } from './api';

afterEach(() => vi.restoreAllMocks());

describe('timeout das cobranças', () => {
  it('é de 60 s', () => {
    expect(PAGAMENTO_TIMEOUT_MS).toBe(60000);
    expect(api.defaults.timeout).toBe(10000);
  });

  it('pagarComCartaoToken usa o timeout de pagamento', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { pagamento: { status: 'PAGO' } } });
    await pagarComCartaoToken({ consultaId: 'c1', cartaoId: 'card-1' });
    expect(post).toHaveBeenCalledWith('/pagamentos/cartao/token', expect.any(Object), expect.objectContaining({ timeout: 60000 }));
  });

  it('criarPagamento (PIX) usa o timeout de pagamento', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
    await criarPagamento({ consultaId: 'c1', metodoPagamento: 'pix' });
    expect(post).toHaveBeenCalledWith('/v1/pagamentos/pix', { consultaId: 'c1' }, expect.objectContaining({ timeout: 60000 }));
  });
});
