import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Signup from './Signup';

const apiMock = vi.hoisted(() => ({ registerRequest: vi.fn(), sendFrontendTelemetryEvent: vi.fn() }));
vi.mock('../services/api', () => apiMock);
vi.mock('../storage/localStorage', () => ({ saveAuthSession: vi.fn() }));

function renderTela() {
  return render(<MemoryRouter><Signup /></MemoryRouter>);
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

describe('Signup · acessibilidade (sugestoes-interface-ui 3)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('barra de progresso com role, valores e rótulo', () => {
    renderTela();
    const bar = screen.getByRole('progressbar', { name: 'Progresso do cadastro' });
    expect(bar.getAttribute('aria-valuemin')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
  });

  it('todo campo tem rótulo acessível em cada passo (médico)', () => {
    renderTela();
    ['Nome completo', 'E-mail', 'CPF'].forEach(l => expect(screen.getByLabelText(l)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Médico' }));
    type('Nome completo', 'Ana'); type('E-mail', 'a@b.com'); type('CPF', '52998224725');
    next();
    expect(screen.getByLabelText('Telefone ou WhatsApp')).toBeTruthy();
    type('Telefone ou WhatsApp', '11999998888');
    next();
    ['Senha', 'Confirmar senha', 'Número do CRM', 'UF do CRM', 'Especialidade', 'Carteirinha CRM (PDF)']
      .forEach(l => expect(screen.getByLabelText(l)).toBeTruthy());
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('3');
  });

  it('Enter envia o passo (form submit) e avança uma única vez', () => {
    renderTela();
    type('Nome completo', 'Ana'); type('E-mail', 'a@b.com'); type('CPF', '52998224725');
    fireEvent.submit(screen.getByLabelText('Nome completo').closest('form')!);
    expect(screen.getByLabelText('Telefone ou WhatsApp')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2');
  });

  it('falha de validação mostra "Passo N" e marca o campo com aria-invalid', () => {
    renderTela();
    next();
    expect(screen.getByRole('alert').textContent).toBe('Passo 1: preencha nome e e-mail para continuar.');
    expect(screen.getByLabelText('Nome completo').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('E-mail').getAttribute('aria-invalid')).toBeNull();
  });

  it('CPF inválido marca o CPF; telefone inválido marca o telefone no passo 2', () => {
    renderTela();
    type('Nome completo', 'Ana'); type('E-mail', 'a@b.com'); type('CPF', '11111111111');
    next();
    expect(screen.getByRole('alert').textContent).toContain('Passo 1: CPF inválido');
    expect(screen.getByLabelText('CPF').getAttribute('aria-invalid')).toBe('true');
    type('CPF', '');
    next();
    // 2026-12-18: CPF obrigatório também para o paciente (o Pix do ASAAS exige).
    expect(screen.getByRole('alert').textContent).toContain('Passo 1: informe seu CPF');
    expect(screen.getByLabelText('CPF').getAttribute('aria-invalid')).toBe('true');
    type('CPF', '52998224725');
    next();
    next();
    expect(screen.getByRole('alert').textContent).toContain('Passo 2:');
    expect(screen.getByLabelText('Telefone ou WhatsApp').getAttribute('aria-invalid')).toBe('true');
  });

  it('senhas diferentes: Passo 3 e confirmação marcada; nada é enviado', () => {
    renderTela();
    type('Nome completo', 'Ana'); type('E-mail', 'a@b.com'); type('CPF', '52998224725'); next();
    type('Telefone ou WhatsApp', '11999998888'); next();
    type('Senha', 'Abcdef1!'); type('Confirmar senha', 'outra');
    next();
    expect(screen.getByRole('alert').textContent).toBe('Passo 3: as senhas não coincidem.');
    expect(screen.getByLabelText('Confirmar senha').getAttribute('aria-invalid')).toBe('true');
    expect(apiMock.registerRequest).not.toHaveBeenCalled();
  });
});
