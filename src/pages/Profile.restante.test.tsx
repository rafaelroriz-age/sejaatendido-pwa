import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Profile from './Profile';

// Item 3 (Paciente: Profile) de docs/plans/sugestoes-interface-ui.md (SA30,
// sejaatendido-pwa). API e storage mockados; nenhuma chamada real.
const savePerfilMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchMedicoPerfil: vi.fn(),
  savePerfil: (...args: unknown[]) => savePerfilMock(...args),
  updateMedicoPerfil: vi.fn(),
  changePasswordRequest: vi.fn(),
}));

const PACIENTE = {
  id: 'pac-1',
  nome: 'Maria Lima',
  email: 'maria@exemplo.com',
  telefone: '11999998888',
  tipo: 'PACIENTE' as const,
};

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn(() => Promise.resolve(PACIENTE)),
  saveUser: vi.fn().mockResolvedValue(undefined),
  clearAuthSession: vi.fn(),
}));

vi.mock('../utils/dialog', () => ({
  alertDialog: vi.fn(),
  confirmDialog: vi.fn(),
  promptDialog: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );
}

describe('Profile — itens inertes, telefone e avatar', () => {
  beforeEach(() => {
    savePerfilMock.mockReset();
  });

  it('"Tema do App" e "Idioma" são texto desabilitado: aria-disabled, sem botão, sem chevron, sem cursor pointer', async () => {
    renderPage();
    const tema = await screen.findByTestId('pref-tema');
    const idioma = screen.getByTestId('pref-idioma');

    for (const item of [tema, idioma]) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item.tagName).not.toBe('BUTTON');
      expect(item.querySelector('button, a, [role="button"]')).toBeNull();
      expect(item.textContent).not.toContain('›');
      expect(item.textContent).toContain('Em breve');
      expect(item.style.cursor).not.toBe('pointer');
    }
    expect(screen.queryByRole('button', { name: /tema do app/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /idioma/i })).not.toBeInTheDocument();
  });

  it('exibe o telefone salvo com a máscara de maskPhone', async () => {
    renderPage();
    expect(await screen.findByLabelText('Telefone')).toHaveValue('(11) 99999-8888');
  });

  it('ao editar, mascara a digitação e envia só dígitos à API (payload inalterado)', async () => {
    const user = userEvent.setup();
    savePerfilMock.mockResolvedValue({ ...PACIENTE, telefone: '21987654321' });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Editar' }));
    const tel = screen.getByLabelText('Telefone');
    await user.clear(tel);
    await user.type(tel, '21987654321');
    expect(tel).toHaveValue('(21) 98765-4321');

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(savePerfilMock).toHaveBeenCalledTimes(1));
    expect(savePerfilMock).toHaveBeenCalledWith({ nome: 'Maria Lima', cpf: undefined, telefone: '21987654321' });
  });

  it('avatar não mostra indicador "online" (não há dado real de presença)', async () => {
    const { container } = renderPage();
    await screen.findByLabelText('Telefone');
    // O indicador do Avatar é um círculo absoluto no canto; sem `online`, não é renderizado.
    const avatarIndicators = Array.from(container.querySelectorAll('div')).filter(
      el => el.style.position === 'absolute' && el.style.bottom === '0px' && el.style.right === '0px',
    );
    expect(avatarIndicators).toHaveLength(0);
  });
});
