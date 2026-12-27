import { configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import BankDetails from './BankDetails';

// Trocar a chave Pix pede a senha atual (backend: SENHA_ATUAL_OBRIGATORIA).
configure({ asyncUtilTimeout: 5000 });

const save = vi.hoisted(() => vi.fn());
vi.mock('../services/api', () => ({
  fetchDadosBancarios: vi.fn().mockResolvedValue({ tipoChavePix: 'EMAIL', chavePix: 'novo@example.com' }),
  saveDadosBancarios: save,
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  salvarCartao: vi.fn(),
  removerCartaoSalvo: vi.fn(),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'medico-1', tipo: 'MEDICO', nome: 'Médico Teste' }),
}));
vi.mock('../components/CreditCardForm', () => ({ default: () => null }));

it('pede a senha quando o backend exige e reenvia com ela', async () => {
  save
    .mockRejectedValueOnce({ response: { data: { codigo: 'SENHA_ATUAL_OBRIGATORIA', erro: 'Informe a senha atual para alterar a chave Pix' } } })
    .mockResolvedValueOnce(undefined);
  const user = userEvent.setup({ delay: null });
  render(<MemoryRouter><BankDetails /></MemoryRouter>);

  const salvar = await screen.findByRole('button', { name: /salvar dados bancários/i });
  expect(screen.queryByLabelText('Senha atual')).not.toBeInTheDocument();
  await user.click(salvar);
  expect(await screen.findByRole('alert')).toHaveTextContent('Informe a senha atual');

  await user.type(await screen.findByLabelText('Senha atual'), 'minha-senha');
  await user.click(screen.getByRole('button', { name: /salvar dados bancários/i }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ senhaAtual: 'minha-senha' }), 'MEDICO'));
  await waitFor(() => expect(screen.queryByLabelText('Senha atual')).not.toBeInTheDocument());
});
