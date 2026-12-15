import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Profile from './Profile';

// Troca de senha em /profile aplica a mesma política do cadastro (utils/password.ts).
// API e storage mockados; nenhuma chamada real (sejaatendido-pwa).
const changePasswordMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchMedicoPerfil: vi.fn(),
  savePerfil: vi.fn(),
  updateMedicoPerfil: vi.fn(),
  changePasswordRequest: (...args: unknown[]) => changePasswordMock(...args),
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

describe('Profile — troca de senha usa a política do cadastro', () => {
  beforeEach(() => {
    changePasswordMock.mockReset();
  });

  it('senha fraca (8+ caracteres, sem maiúscula/número/especial) é rejeitada sem chamar o serviço', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /alterar senha/i }));
    await user.type(screen.getByPlaceholderText('Senha atual'), 'SenhaAntiga1!');
    await user.type(screen.getByPlaceholderText('Nova senha (mín. 8 caracteres)'), 'abcdefgh');
    await user.type(screen.getByPlaceholderText('Confirmar nova senha'), 'abcdefgh');
    await user.click(screen.getByRole('button', { name: /confirmar alteração/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A senha deve conter pelo menos uma letra maiúscula.',
    );
    expect(changePasswordMock).not.toHaveBeenCalled();
  });

  it('senha forte com confirmação igual é enviada ao serviço', async () => {
    changePasswordMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /alterar senha/i }));
    await user.type(screen.getByPlaceholderText('Senha atual'), 'SenhaAntiga1!');
    await user.type(screen.getByPlaceholderText('Nova senha (mín. 8 caracteres)'), 'NovaSenha1!');
    await user.type(screen.getByPlaceholderText('Confirmar nova senha'), 'NovaSenha1!');
    await user.click(screen.getByRole('button', { name: /confirmar alteração/i }));

    await waitFor(() => expect(changePasswordMock).toHaveBeenCalledWith('SenhaAntiga1!', 'NovaSenha1!'));
  });
});
