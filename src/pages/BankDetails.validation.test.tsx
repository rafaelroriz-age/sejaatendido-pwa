import { configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BankDetails from './BankDetails';

// Estabilidade (SA55): findBy*/waitFor com 1s default estouram sob carga (render da página +
// getUser assíncrono). 5s só cobre a espera por elementos; não mascara asserções.
configure({ asyncUtilTimeout: 5000 });

// Item 3 (Paciente: BankDetails) de docs/plans/sugestoes-interface-ui.md (SA30,
// sejaatendido-pwa): agência/conta validadas antes do envio. API mockada.
const saveDadosBancariosMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchDadosBancarios: vi.fn().mockResolvedValue(null),
  saveDadosBancarios: (...args: unknown[]) => saveDadosBancariosMock(...args),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  salvarCartao: vi.fn(),
  removerCartaoSalvo: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'medico-1', tipo: 'MEDICO', nome: 'Médico Teste' }),
}));

vi.mock('../components/CreditCardForm', () => ({ default: () => null }));

function renderPage() {
  return render(
    <MemoryRouter>
      <BankDetails />
    </MemoryRouter>,
  );
}

async function preencherBase(user: ReturnType<typeof userEvent.setup>) {
  renderPage();
  // Chave Pix CPF válida, para isolar a validação bancária.
  const chave = await screen.findByPlaceholderText('000.000.000-00');
  await user.type(chave, '12345678909');
  await user.click(screen.getByRole('button', { name: /dados bancários completos/i }));
  await user.click(screen.getByRole('combobox'));
  await user.click(screen.getByRole('option', { name: 'Nubank' }));
}

function salvar() {
  return screen.getByRole('button', { name: /salvar dados bancários/i });
}

describe('BankDetails — validação de agência e conta', () => {
  beforeEach(() => {
    saveDadosBancariosMock.mockReset().mockResolvedValue(undefined);
  });

  it('agência e conta inválidas: aria-invalid, mensagens role="alert" e nenhuma chamada à API', async () => {
    const user = userEvent.setup({ delay: null });
    await preencherBase(user);

    await user.type(screen.getByLabelText('Agência'), '12');
    await user.type(screen.getByLabelText('Número da conta'), '12a');
    await user.click(salvar());

    const agencia = screen.getByLabelText('Agência');
    const conta = screen.getByLabelText('Número da conta');
    expect(agencia).toHaveAttribute('aria-invalid', 'true');
    expect(conta).toHaveAttribute('aria-invalid', 'true');
    expect(agencia).toHaveAccessibleDescription(/de 3 a 5 dígitos/);
    expect(conta).toHaveAccessibleDescription(/apenas números/);

    const alerts = screen.getAllByRole('alert').map(a => a.textContent);
    expect(alerts).toEqual(expect.arrayContaining([
      expect.stringMatching(/Agência deve ter de 3 a 5 dígitos/),
      expect.stringMatching(/Conta deve conter apenas números/),
    ]));
    expect(saveDadosBancariosMock).not.toHaveBeenCalled();
  });

  it('conta vazia bloqueia o envio com mensagem', async () => {
    const user = userEvent.setup({ delay: null });
    await preencherBase(user);

    await user.type(screen.getByLabelText('Agência'), '1234');
    await user.click(salvar());

    expect(screen.getByLabelText('Agência')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Número da conta')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Informe o número da conta.')).toHaveAttribute('role', 'alert');
    expect(saveDadosBancariosMock).not.toHaveBeenCalled();
  });

  it('corrigir o campo limpa o erro', async () => {
    const user = userEvent.setup({ delay: null });
    await preencherBase(user);

    await user.type(screen.getByLabelText('Agência'), '12');
    await user.click(salvar());
    expect(screen.getByLabelText('Agência')).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByLabelText('Agência'), '3');
    expect(screen.getByLabelText('Agência')).not.toHaveAttribute('aria-invalid');
  });

  it('dados válidos: envia o mesmo payload de antes', async () => {
    const user = userEvent.setup({ delay: null });
    await preencherBase(user);

    await user.type(screen.getByLabelText('Agência'), '1234');
    await user.type(screen.getByLabelText('Número da conta'), '12345-6');
    await user.click(salvar());

    await waitFor(() => expect(saveDadosBancariosMock).toHaveBeenCalledTimes(1));
    expect(saveDadosBancariosMock).toHaveBeenCalledWith({
      tipoChavePix: 'CPF',
      chavePix: '123.456.789-09',
      banco: 'Nubank',
      agencia: '1234',
      conta: '12345-6',
    }, 'MEDICO');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('chave Pix tipo Telefone usa maskPhone de src/utils/phone.ts', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Telefone' }));
    const chave = screen.getByPlaceholderText('(00) 90000-0000');
    await user.type(chave, '11999998888');
    expect(chave).toHaveValue('(11) 99999-8888');
  });
});
