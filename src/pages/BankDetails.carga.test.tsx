import { configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BankDetails from './BankDetails';
import { filtrarAgenciaInput } from '../utils/bankValidation';

// SA79 (sejaatendido-pwa, divergências SA77): falha de carga dos dados bancários
// mostra banner com "Tentar novamente" e bloqueia o salvar; agência aceita DV após hífen.
// API e sessão mockadas; nenhuma chamada real.
configure({ asyncUtilTimeout: 5000 });

const mocks = vi.hoisted(() => ({
  fetchDadosBancarios: vi.fn(),
  saveDadosBancarios: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('../services/api', () => ({
  fetchDadosBancarios: (...args: unknown[]) => mocks.fetchDadosBancarios(...args),
  saveDadosBancarios: (...args: unknown[]) => mocks.saveDadosBancarios(...args),
  fetchCartoesSalvos: vi.fn().mockResolvedValue([]),
  salvarCartao: vi.fn(),
  removerCartaoSalvo: vi.fn(),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: (...args: unknown[]) => mocks.getUser(...args),
}));

vi.mock('../components/CreditCardForm', () => ({ default: () => null }));

function renderPage() {
  return render(
    <MemoryRouter>
      <BankDetails />
    </MemoryRouter>,
  );
}

function salvar() {
  return screen.getByRole('button', { name: /salvar dados bancários/i });
}

const cadastroExistente = {
  tipoChavePix: 'CPF',
  chavePix: '123.456.789-09',
  banco: 'Nubank',
  agencia: '1234-5',
  conta: '12345-6',
};

describe('BankDetails — falha de carga dos dados bancários', () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ id: 'medico-1', tipo: 'MEDICO', nome: 'Médico Teste' });
    mocks.fetchDadosBancarios.mockReset();
    mocks.saveDadosBancarios.mockReset().mockResolvedValue(undefined);
  });

  it('sem erro de carga: nenhum banner e salvar habilitado', async () => {
    mocks.fetchDadosBancarios.mockResolvedValue(null);
    renderPage();

    await screen.findByRole('button', { name: /salvar dados bancários/i });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(salvar()).toBeEnabled();
  });

  it('falha ao carregar: banner role="alert" com "Tentar novamente" e salvar desabilitado', async () => {
    mocks.fetchDadosBancarios.mockRejectedValue(new Error('rede'));
    renderPage();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/não foi possível carregar seus dados bancários/i);
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
    expect(salvar()).toBeDisabled();
  });

  it('falha ao carregar: clicar em salvar não chama a API', async () => {
    mocks.fetchDadosBancarios.mockRejectedValue(new Error('rede'));
    renderPage();
    await screen.findByRole('alert');

    await userEvent.setup({ delay: null }).click(salvar());
    expect(mocks.saveDadosBancarios).not.toHaveBeenCalled();
  });

  it('"Tentar novamente" com sucesso: carrega o cadastro, some o banner e salvar fica habilitado', async () => {
    mocks.fetchDadosBancarios
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce(cadastroExistente);
    renderPage();

    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(mocks.fetchDadosBancarios).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Agência')).toHaveValue('1234-5');
    expect(screen.getByLabelText('Número da conta')).toHaveValue('12345-6');
    expect(salvar()).toBeEnabled();
  });

  it('"Tentar novamente" que falha de novo: banner continua e salvar segue bloqueado', async () => {
    mocks.fetchDadosBancarios.mockRejectedValue(new Error('rede'));
    renderPage();

    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(mocks.fetchDadosBancarios).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(salvar()).toBeDisabled();
  });
});

describe('BankDetails — campo Agência com dígito verificador', () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ id: 'medico-1', tipo: 'MEDICO', nome: 'Médico Teste' });
    mocks.fetchDadosBancarios.mockReset().mockResolvedValue(null);
    mocks.saveDadosBancarios.mockReset().mockResolvedValue(undefined);
  });

  it('aceita "1234-5" e envia a agência com DV, sem remover o hífen', async () => {
    renderPage();
    const user = userEvent.setup({ delay: null });

    await user.type(await screen.findByPlaceholderText('000.000.000-00'), '12345678909');
    await user.click(screen.getByRole('button', { name: /dados bancários completos/i }));
    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Nubank' }));
    await user.type(screen.getByLabelText('Agência'), '1234-5');
    await user.type(screen.getByLabelText('Número da conta'), '12345-6');
    expect(screen.getByLabelText('Agência')).not.toHaveAttribute('aria-invalid');
    await user.click(salvar());

    await waitFor(() => expect(mocks.saveDadosBancarios).toHaveBeenCalledTimes(1));
    expect(mocks.saveDadosBancarios.mock.calls[0][0]).toMatchObject({ banco: 'Nubank', agencia: '1234-5', conta: '12345-6' });
  });

  it('filtro: mantém dígitos, um hífen e um DV (dígito ou X); descarta o resto', () => {
    expect(filtrarAgenciaInput('1234')).toBe('1234');
    expect(filtrarAgenciaInput('12a34')).toBe('1234');
    expect(filtrarAgenciaInput('1234-5')).toBe('1234-5');
    expect(filtrarAgenciaInput('1234-x')).toBe('1234-X');
    expect(filtrarAgenciaInput('1234-56')).toBe('1234-5');
    expect(filtrarAgenciaInput('1234-5-7')).toBe('1234-5');
    expect(filtrarAgenciaInput('1234-a')).toBe('1234-');
    expect(filtrarAgenciaInput('1234567')).toBe('123456');
  });
});
