import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import NotificationPreferences from './NotificationPreferences';

vi.mock('../services/api', () => ({
  fetchPreferenciasNotificacao: vi.fn().mockResolvedValue({}),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  registerPushToken: vi.fn(),
  savePreferenciasNotificacao: vi.fn(),
  testarNotificacaoWhatsapp: vi.fn(),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE' }),
}));

describe('NotificationPreferences toggles (sugestoes-interface-ui 1.4)', () => {
  it('toggles são button role=switch com aria-checked, focáveis e alternáveis', async () => {
    render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);
    const switches = await screen.findAllByRole('switch');
    expect(switches.length).toBeGreaterThan(0);
    const sw = switches[0];
    expect(sw.tagName).toBe('BUTTON');
    const before = sw.getAttribute('aria-checked');
    expect(before).toMatch(/true|false/);
    sw.focus();
    expect(document.activeElement).toBe(sw);
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).not.toBe(before);
  });
});
