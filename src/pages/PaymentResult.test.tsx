import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PaymentSuccess from './PaymentSuccess';
import PaymentPending from './PaymentPending';
import PaymentFailure from './PaymentFailure';
import { supportCodeFromConsulta } from '../components/PaymentResultScreen';

const syncPagamento = vi.fn();
vi.mock('../services/api', () => ({ syncPagamento: (...a: unknown[]) => syncPagamento(...a) }));

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/payment/success" element={<PaymentSuccess />} />
        <Route path="/payment/pending" element={<PaymentPending />} />
        <Route path="/payment/failure" element={<PaymentFailure />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('telas de resultado de pagamento', () => {
  beforeEach(() => syncPagamento.mockReset());

  it('sucesso', async () => {
    syncPagamento.mockResolvedValue({ status: 'PAGO' });
    renderAt('/payment/success?consultaId=abc-123');
    expect(screen.getByText('Pagamento Aprovado!')).toBeTruthy();
    await waitFor(() => expect(syncPagamento).toHaveBeenCalledWith('abc-123'));
    fireEvent.click(screen.getByText('Ir para o Painel'));
    expect(screen.getByTestId('where').textContent).toBe('/dashboard');
  });

  it('pendência: status legível, sem ID técnico nem boleto', async () => {
    syncPagamento.mockResolvedValue({ status: 'AGUARDANDO_PAGAMENTO' });
    const { container } = renderAt('/payment/pending?consultaId=abc-123');
    expect(screen.getByText('Pagamento Pendente')).toBeTruthy();
    await screen.findByText('Aguardando pagamento');
    const text = container.textContent ?? '';
    expect(text).not.toContain('AGUARDANDO_PAGAMENTO');
    expect(text).not.toContain('abc-123');
    expect(text.toLowerCase()).not.toContain('boleto');
  });

  it('falha: texto neutro e retentar vai para a rota de pagamento da consulta', async () => {
    syncPagamento.mockResolvedValue({ status: 'RECUSADO' });
    const { container } = renderAt('/payment/failure?consultaId=abc-123');
    await screen.findByText('Recusado');
    const text = (container.textContent ?? '').toLowerCase();
    expect(text).not.toContain('pix');
    expect(text).not.toContain('cartão');
    expect(container.textContent).not.toContain('RECUSADO');
    expect(container.textContent).not.toContain('abc-123');
    fireEvent.click(screen.getByText('Tentar Novamente'));
    expect(screen.getByTestId('where').textContent).toBe('/payment?consultaId=abc-123');
  });

  it('falha sem consulta: retentar cai no dashboard', () => {
    renderAt('/payment/failure');
    fireEvent.click(screen.getByText('Tentar Novamente'));
    expect(screen.getByTestId('where').textContent).toBe('/dashboard');
  });

  describe('código de suporte derivado do consultaId', () => {
    it('supportCodeFromConsulta: últimos 8 caracteres em maiúsculas; vazio não gera código', () => {
      expect(supportCodeFromConsulta('c1234567-abcd-ef90')).toBe('BCD-EF90');
      expect(supportCodeFromConsulta('abc-123')).toBe('ABC-123');
      expect(supportCodeFromConsulta('')).toBeUndefined();
      expect(supportCodeFromConsulta(null)).toBeUndefined();
      expect(supportCodeFromConsulta(undefined)).toBeUndefined();
      expect(supportCodeFromConsulta('   ')).toBeUndefined();
    });

    it('sucesso, pendência e falha exibem "Código de suporte" quando há consultaId', async () => {
      syncPagamento.mockResolvedValue({ status: 'PAGO' });
      const { container } = renderAt('/payment/success?consultaId=abc-123');
      expect(container.textContent).toContain('Código de suporte: ABC-123');
      await waitFor(() => expect(syncPagamento).toHaveBeenCalledWith('abc-123'));
    });

    it('pendência com consultaId mostra o código curto (sem o ID completo)', async () => {
      syncPagamento.mockResolvedValue({ status: 'AGUARDANDO_PAGAMENTO' });
      const { container } = renderAt('/payment/pending?consultaId=abc-123');
      await screen.findByText('Aguardando pagamento');
      expect(container.textContent).toContain('Código de suporte: ABC-123');
      expect(container.textContent).not.toContain('abc-123');
    });

    it('falha com consultaId mostra o código curto', async () => {
      syncPagamento.mockResolvedValue({ status: 'RECUSADO' });
      const { container } = renderAt('/payment/failure?consultaId=abc-123');
      await screen.findByText('Recusado');
      expect(container.textContent).toContain('Código de suporte: ABC-123');
    });

    it('sem consultaId não exibe código de suporte (sucesso, pendência e falha)', async () => {
      syncPagamento.mockResolvedValue({ status: 'PAGO' });
      const { unmount } = renderAt('/payment/success');
      expect(screen.queryByText(/Código de suporte/)).toBeNull();
      unmount();

      const pend = renderAt('/payment/pending');
      expect(screen.queryByText(/Código de suporte/)).toBeNull();
      pend.unmount();

      const fail = renderAt('/payment/failure');
      expect(screen.queryByText(/Código de suporte/)).toBeNull();
      fail.unmount();
    });
  });
});
