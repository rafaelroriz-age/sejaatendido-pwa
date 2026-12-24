import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import CrmValidation from './CrmValidation';
import DoctorSchedule from './DoctorSchedule';

const fetchCrmStatusMock = vi.fn();
const fetchMinhaDisponibilidadeMock = vi.fn();
const fetchHorariosBloqueadosMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchCrmStatus: (...a: unknown[]) => fetchCrmStatusMock(...a),
  validarCrmCarteira: vi.fn(),
  validarCrmQr: vi.fn(),
  fetchMinhaDisponibilidade: (...a: unknown[]) => fetchMinhaDisponibilidadeMock(...a),
  saveMinhaDisponibilidade: vi.fn(),
  fetchHorariosBloqueados: (...a: unknown[]) => fetchHorariosBloqueadosMock(...a),
  criarHorarioBloqueado: vi.fn(),
  deletarHorarioBloqueado: vi.fn(),
}));
vi.mock('../storage/localStorage', () => ({ getUser: vi.fn(), saveUser: vi.fn() }));
vi.mock('jsqr', () => ({ default: vi.fn(() => null) }));

describe('CrmValidation — acessibilidade e falha de carga', () => {
  beforeEach(() => {
    fetchCrmStatusMock.mockReset();
  });

  it('falha ao carregar status mostra alerta com retry e não exibe "não validado" nem o formulário', async () => {
    fetchCrmStatusMock.mockRejectedValueOnce(new Error('rede'));
    render(<MemoryRouter><CrmValidation /></MemoryRouter>);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/não foi possível carregar/i);
    expect(screen.queryByText(/CRM Pendente de Validação/i)).toBeNull();
    expect(screen.queryByLabelText(/selecionar arquivo pdf/i)).toBeNull();

    fetchCrmStatusMock.mockResolvedValueOnce({ crmCartaoValidado: false });
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText(/CRM Pendente de Validação/i)).toBeTruthy();
    expect(screen.getByLabelText(/selecionar arquivo pdf/i)).toBeTruthy();
  });

  it('input de arquivo é associado ao label e usa sr-only (não display:none)', async () => {
    fetchCrmStatusMock.mockResolvedValue({ crmCartaoValidado: false });
    render(<MemoryRouter><CrmValidation /></MemoryRouter>);
    const input = (await screen.findByLabelText(/selecionar arquivo pdf/i)) as HTMLInputElement;
    expect(input.id).toBe('crm-pdf-input');
    expect(input.className).toContain('sr-only');
  });

  it('modal da câmera: role=dialog, foco inicial, Tab cicla, Escape fecha, para a stream e devolve o foco', async () => {
    fetchCrmStatusMock.mockResolvedValue({ crmCartaoValidado: false });
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

    render(<MemoryRouter><CrmValidation /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /prefere colar o qr code/i }));
    const opener = screen.getByRole('button', { name: /escanear qr da carteirinha/i });
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBeTruthy();
    const close = screen.getByRole('button', { name: /fechar câmera/i });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close); // único focável: o trap mantém o foco

    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(stop).toHaveBeenCalled());
    expect(document.activeElement).toBe(opener);
  });
});

describe('DoctorSchedule — falha de carga', () => {
  it('mostra alerta com retry e desativa a edição (não sobrescreve com padrões)', async () => {
    fetchMinhaDisponibilidadeMock.mockRejectedValueOnce(new Error('rede'));
    fetchHorariosBloqueadosMock.mockResolvedValue([]);
    render(<MemoryRouter><DoctorSchedule /></MemoryRouter>);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/não foi possível carregar sua agenda/i);
    expect(screen.queryByText(/Salvar Disponibilidade/i)).toBeNull();

    fetchMinhaDisponibilidadeMock.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(await screen.findByText(/Salvar Disponibilidade/i)).toBeTruthy();
  });
});
