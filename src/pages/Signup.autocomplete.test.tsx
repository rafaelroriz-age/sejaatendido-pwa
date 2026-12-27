import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Signup from './Signup';

vi.mock('../services/api', () => ({ registerRequest: vi.fn(), sendFrontendTelemetryEvent: vi.fn() }));
vi.mock('../storage/localStorage', () => ({ saveAuthSession: vi.fn() }));

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
const ac = (label: string) => screen.getByLabelText(label).getAttribute('autocomplete');

describe('Signup · autoComplete (D5)', () => {
  it('declara autoComplete em nome, e-mail, telefone e senhas', () => {
    render(<MemoryRouter><Signup /></MemoryRouter>);
    expect(ac('Nome completo')).toBe('name');
    expect(ac('E-mail')).toBe('email');
    type('Nome completo', 'Ana Souza'); type('E-mail', 'a@b.com'); type('CPF', '52998224725');
    next();
    expect(ac('Telefone ou WhatsApp')).toBe('tel');
    type('Telefone ou WhatsApp', '11999998888');
    next();
    expect(ac('Senha')).toBe('new-password');
    expect(ac('Confirmar senha')).toBe('new-password');
  });
});
