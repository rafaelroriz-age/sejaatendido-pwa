import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import AdminDenylist from './AdminDenylist';
import type { DenylistEntry } from '../services/api';
import { confirmDialog } from '../utils/dialog';

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

const fetchDenylistMock = vi.fn();
const criarDenylistEntryMock = vi.fn();
const removerDenylistEntryMock = vi.fn();
const navigateMock = vi.fn();
const clearAuthSessionMock = vi.fn();

vi.mock('../storage/localStorage', async () => {
  const actual = await vi.importActual<typeof import('../storage/localStorage')>('../storage/localStorage');
  return {
    ...actual,
    clearAuthSession: (...args: unknown[]) => clearAuthSessionMock(...args),
  };
});

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    fetchDenylist: (...args: unknown[]) => fetchDenylistMock(...args),
    criarDenylistEntry: (...args: unknown[]) => criarDenylistEntryMock(...args),
    removerDenylistEntry: (...args: unknown[]) => removerDenylistEntryMock(...args),
  };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

function baseEntry(overrides: Partial<DenylistEntry> = {}): DenylistEntry {
  return {
    id: 'denylist-001',
    tipo: 'EMAIL',
    valor: 'fraude@teste.com',
    motivo: 'Chargeback confirmado',
    criadoEm: '2026-07-20T10:00:00.000Z',
    ...overrides,
  };
}

async function renderPage() {
  render(
    <MemoryRouter>
      <AdminDenylist />
    </MemoryRouter>,
  );
  await waitFor(() => expect(fetchDenylistMock).toHaveBeenCalled());
}

describe('AdminDenylist: sessão expirada (401/403) e erros comuns', () => {
  beforeEach(() => {
    fetchDenylistMock.mockReset().mockResolvedValue([]);
    criarDenylistEntryMock.mockReset();
    removerDenylistEntryMock.mockReset();
    navigateMock.mockReset();
    clearAuthSessionMock.mockReset();
    (confirmDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue(true);
  });

  it.each([401, 403])('carga com %i limpa a sessão e vai a /login', async (status) => {
    fetchDenylistMock.mockRejectedValue({ response: { status } });
    await renderPage();

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('carga com 500 mostra o erro atual, sem sair da tela', async () => {
    fetchDenylistMock.mockRejectedValue({ response: { status: 500 } });
    await renderPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each([401, 403])('criar bloqueio com %i limpa a sessão e vai a /login', async (status) => {
    criarDenylistEntryMock.mockRejectedValue({ response: { status } });
    await renderPage();

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '111.444.777-35' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('criar bloqueio com 500 mostra o erro atual, sem sair da tela', async () => {
    criarDenylistEntryMock.mockRejectedValue({ response: { status: 500 } });
    await renderPage();

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '111.444.777-35' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each([401, 403])('remover com %i limpa a sessão e vai a /login', async (status) => {
    fetchDenylistMock.mockResolvedValue([baseEntry()]);
    removerDenylistEntryMock.mockRejectedValue({ response: { status } });
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /^Remover / }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true }));
    expect(clearAuthSessionMock).toHaveBeenCalledTimes(1);
  });

  it('remover com 500 mostra o erro atual, sem sair da tela', async () => {
    fetchDenylistMock.mockResolvedValue([baseEntry()]);
    removerDenylistEntryMock.mockRejectedValue({ response: { status: 500 } });
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /^Remover / }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(clearAuthSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe('AdminDenylist', () => {
  beforeEach(() => {
    fetchDenylistMock.mockReset().mockResolvedValue([]);
    criarDenylistEntryMock.mockReset();
    removerDenylistEntryMock.mockReset();
    navigateMock.mockReset();
    (confirmDialog as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue(true);
  });

  it('exibe estado vazio quando não há bloqueios', async () => {
    await renderPage();
    expect(await screen.findByText('Nenhum bloqueio')).toBeInTheDocument();
  });

  it('lista bloqueios existentes', async () => {
    fetchDenylistMock.mockResolvedValue([baseEntry()]);
    await renderPage();

    expect(await screen.findByText('fraude@teste.com')).toBeInTheDocument();
    expect(screen.getByText('Chargeback confirmado')).toBeInTheDocument();
  });

  it('valida campos obrigatórios antes de enviar', async () => {
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o valor a bloquear.');
    expect(criarDenylistEntryMock).not.toHaveBeenCalled();
  });

  it('valida formato de CPF quando o tipo selecionado é CPF', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('CPF deve ter 11 dígitos.');
    expect(criarDenylistEntryMock).not.toHaveBeenCalled();
  });

  it('cria um novo bloqueio e exibe na lista', async () => {
    criarDenylistEntryMock.mockResolvedValue(baseEntry({ id: 'denylist-002', tipo: 'CPF', valor: '11144477735', motivo: 'Cartão roubado' }));
    await renderPage();

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '111.444.777-35' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Cartão roubado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    await waitFor(() => expect(criarDenylistEntryMock).toHaveBeenCalledWith({ tipo: 'CPF', valor: '111.444.777-35', motivo: 'Cartão roubado' }));
    expect(await screen.findByText('11144477735')).toBeInTheDocument();
  });

  it('remove um bloqueio existente após confirmação', async () => {
    fetchDenylistMock.mockResolvedValue([baseEntry()]);
    removerDenylistEntryMock.mockResolvedValue(undefined);
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Remover E-mail fraude@teste.com' }));

    await waitFor(() => expect(removerDenylistEntryMock).toHaveBeenCalledWith('denylist-001'));
    await waitFor(() => expect(screen.queryByText('fraude@teste.com')).not.toBeInTheDocument());
  });
  it('exibe mensagem de sucesso após adicionar', async () => {
    criarDenylistEntryMock.mockResolvedValue(baseEntry({ id: 'denylist-003', valor: 'novo@teste.com' }));
    await renderPage();

    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'EMAIL' } });
    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: 'novo@teste.com' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('status')).toHaveTextContent('adicionado com sucesso');
  });

  it('aplica máscara 000.000.000-00 no CPF e usa teclado numérico', async () => {
    await renderPage();

    const input = screen.getByLabelText('Valor a bloquear');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    fireEvent.change(input, { target: { value: '11144477735' } });
    expect(input).toHaveValue('111.444.777-35');
  });

  it('rejeita CPF com dígitos verificadores inválidos sem chamar a API', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '123.456.789-00' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('CPF inválido.');
    expect(criarDenylistEntryMock).not.toHaveBeenCalled();
  });

  it('rejeita CARTAO_HASH vazio (só espaços) sem chamar a API', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'CARTAO_HASH' } });
    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '     ' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o valor a bloquear.');
    expect(criarDenylistEntryMock).not.toHaveBeenCalled();
  });

  it('rejeita DEVICE_ID com espaços ou muito curto sem chamar a API', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'DEVICE_ID' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste' } });

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: 'dev 12345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não pode conter espaços');

    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: 'dev1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('mínimo de 8 caracteres');

    expect(criarDenylistEntryMock).not.toHaveBeenCalled();
  });

  it('envia DEVICE_ID válido com o payload original (valor apenas sem espaços externos)', async () => {
    criarDenylistEntryMock.mockResolvedValue(baseEntry({ id: 'denylist-004', tipo: 'DEVICE_ID', valor: 'dev_1234567890' }));
    await renderPage();

    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'DEVICE_ID' } });
    fireEvent.change(screen.getByLabelText('Valor a bloquear'), { target: { value: '  dev_1234567890  ' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Gateway suspeito' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar bloqueio' }));

    await waitFor(() => expect(criarDenylistEntryMock).toHaveBeenCalledWith({ tipo: 'DEVICE_ID', valor: 'dev_1234567890', motivo: 'Gateway suspeito' }));
  });

  it('botão remover tem aria-label descritivo com valor mascarado e área de toque de 44px', async () => {
    fetchDenylistMock.mockResolvedValue([baseEntry({ id: 'denylist-cpf', tipo: 'CPF', valor: '11144477735' })]);
    await renderPage();

    const botao = await screen.findByRole('button', { name: 'Remover CPF ***.444.777-35' });
    expect(botao).toHaveStyle({ minWidth: '44px', minHeight: '44px' });
    expect(screen.queryByText('11144477735')).toBeInTheDocument();
  });

  it('tipo desconhecido não quebra a renderização e exibe o valor cru', async () => {
    fetchDenylistMock.mockResolvedValue([baseEntry({ tipo: 'IP_ADDRESS' as DenylistEntry['tipo'] })]);
    await renderPage();

    expect(await screen.findByText('IP_ADDRESS')).toBeInTheDocument();
    expect(screen.getByText('fraude@teste.com')).toBeInTheDocument();
  });
});
