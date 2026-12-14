import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Signup from './Signup';
import Colors from '../theme/colors';

const apiMock = vi.hoisted(() => ({ registerRequest: vi.fn(), sendFrontendTelemetryEvent: vi.fn() }));
vi.mock('../services/api', () => apiMock);
vi.mock('../storage/localStorage', () => ({ saveAuthSession: vi.fn() }));

function renderTela() {
  return render(<MemoryRouter><Signup /></MemoryRouter>);
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

/** Leva o cadastro de médico até o passo 3 (dados profissionais e upload do CRM). */
function irParaPassoCredenciaisMedico() {
  renderTela();
  fireEvent.click(screen.getByRole('button', { name: 'Médico' }));
  type('Nome completo', 'Ana'); type('E-mail', 'a@b.com'); type('CPF', '52998224725');
  next();
  type('Telefone ou WhatsApp', '11999998888');
  next();
}

function enviarArquivo(file: File) {
  fireEvent.change(screen.getByLabelText('Carteirinha CRM (PDF)'), { target: { files: [file] } });
}

describe('Signup · restante do item 3 (upload de PDF e banner)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('arquivo que não é PDF mostra "Passo 3:" no alerta', () => {
    irParaPassoCredenciaisMedico();
    enviarArquivo(new File(['texto'], 'carteira.txt', { type: 'text/plain' }));
    const alerta = screen.getByRole('alert');
    expect(alerta.textContent).toBe('Passo 3: Envie a carteirinha em formato PDF.');
    expect(apiMock.registerRequest).not.toHaveBeenCalled();
  });

  it('PDF acima de 5MB mostra "Passo 3:" no alerta', () => {
    irParaPassoCredenciaisMedico();
    const grande = new File(['%PDF'], 'grande.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 5 * 1024 * 1024 + 1 });
    enviarArquivo(grande);
    expect(screen.getByRole('alert').textContent).toBe('Passo 3: O PDF deve ter no máximo 5MB.');
  });

  it('banner de erro usa os tokens de Colors (sem literais antigos)', () => {
    irParaPassoCredenciaisMedico();
    enviarArquivo(new File(['texto'], 'carteira.txt', { type: 'text/plain' }));
    const alerta = screen.getByRole('alert');
    const banner = alerta.parentElement as HTMLElement;
    // Colors.errorLight #FDECEA e Colors.errorText #CB2D2D
    expect(banner.style.backgroundColor).toBe('rgb(253, 236, 234)');
    expect(alerta.style.color).toBe('rgb(203, 45, 45)');
    // literais antigos (#FFEBEE e #C62828) não podem voltar
    expect(banner.style.backgroundColor).not.toBe('rgb(255, 235, 238)');
    expect(alerta.style.color).not.toBe('rgb(198, 40, 40)');
    expect(Colors.errorLight).toBe('#FDECEA');
    expect(Colors.errorText).toBe('#CB2D2D');
  });
});
