import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BalanceCard from './BalanceCard';

vi.mock('../services/api', () => ({
  fetchSaldoMedico: vi.fn().mockResolvedValue({
    saldo_a_liberar: 1000, saldo_pendente: 0, ganhos_hoje: 0, proximo_repasse: '', ganhos_semana: [0, 0, 0, 0, 0, 0, 0],
  }),
}));

describe('BalanceCard acessibilidade (sugestoes-interface-ui 1.4)', () => {
  it('é focável e aciona onClick por Enter e Espaço quando clicável', async () => {
    const onClick = vi.fn();
    render(<BalanceCard onClick={onClick} />);
    const el = await screen.findByRole('button');
    expect(el.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(el, { key: 'Enter' });
    fireEvent.keyDown(el, { key: ' ' });
    fireEvent.keyDown(el, { key: 'a' });
    expect(onClick).toHaveBeenCalledTimes(2);
    fireEvent.click(el);
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it('não vira botão sem onClick', async () => {
    render(<BalanceCard />);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });
});
