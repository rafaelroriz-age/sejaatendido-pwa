import { configure, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BankDetails from './BankDetails';

// Estabilidade (SA55): findBy*/waitFor com 1s default estouram sob carga (render da página +
// getUser assíncrono). 5s só cobre a espera por elementos; não mascara asserções.
configure({ asyncUtilTimeout: 5000 });

// Item 1.4 de docs/plans/sugestoes-interface-ui.md: seletor de banco operável
// por teclado (listbox/option com aria-selected). Nenhuma API real é chamada.
vi.mock('../services/api', () => ({
  fetchDadosBancarios: vi.fn().mockResolvedValue(null),
  saveDadosBancarios: vi.fn(),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  salvarCartao: vi.fn(),
  removerCartaoSalvo: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'medico-1', tipo: 'MEDICO', nome: 'Médico Teste' }),
}));

vi.mock('../components/CreditCardForm', () => ({ default: () => null }));

describe('BankDetails — seletor de banco (a11y)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('expõe combobox/listbox/option e seleciona o banco com Enter', async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <MemoryRouter>
        <BankDetails />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: /dados bancários completos/i }));

    const combo = screen.getByRole('combobox');
    expect(combo).toHaveAttribute('aria-expanded', 'false');
    combo.focus();
    await user.keyboard('{Enter}');
    expect(combo).toHaveAttribute('aria-expanded', 'true');

    const listbox = screen.getByRole('listbox', { name: /bancos/i });
    const nubank = within(listbox).getByRole('option', { name: 'Nubank' });
    expect(nubank).toHaveAttribute('aria-selected', 'false');

    nubank.focus();
    await user.keyboard('{Enter}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(combo).toHaveTextContent('Nubank');
    expect(combo).toHaveAttribute('aria-expanded', 'false');

    // Reabre com Espaço: o item escolhido fica marcado como selecionado.
    combo.focus();
    await user.keyboard(' ');
    expect(screen.getByRole('option', { name: 'Nubank' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'Itaú Unibanco' })).toHaveAttribute('aria-selected', 'false');
  });
});
