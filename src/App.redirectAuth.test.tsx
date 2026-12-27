// Revisão pré-lançamento, R8 (sejaatendido-pwa): quem já tem sessão não cai na landing nem no login.
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { RedirectIfAuthenticated } from './App';

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/" element={<RedirectIfAuthenticated><p>Landing</p></RedirectIfAuthenticated>} />
        <Route path="/login" element={<RedirectIfAuthenticated><p>Formulário de login</p></RedirectIfAuthenticated>} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
}

function salvarSessao(tipo: string) {
  localStorage.setItem('@token', 't');
  localStorage.setItem('@user', JSON.stringify({ id: 'u', nome: 'N', email: 'n@x', tipo }));
}

beforeEach(() => localStorage.clear());

describe('RedirectIfAuthenticated', () => {
  it('sem sessão mostra a landing em /', async () => {
    renderAt('/');
    expect(await screen.findByText('Landing')).toBeInTheDocument();
  });

  it('sem sessão mostra o formulário em /login', async () => {
    renderAt('/login');
    expect(await screen.findByText('Formulário de login')).toBeInTheDocument();
  });

  it('paciente com sessão que abre o app instalado (/) vai ao /dashboard', async () => {
    salvarSessao('PACIENTE');
    renderAt('/');
    expect(await screen.findByText('/dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Landing')).not.toBeInTheDocument();
  });

  it('médico com sessão em /login vai ao /doctor; admin vai ao /admin', async () => {
    salvarSessao('MEDICO');
    const { unmount } = renderAt('/login');
    await screen.findByText('/doctor');
    unmount();
    salvarSessao('ADMIN');
    renderAt('/login');
    expect(await screen.findByText('/admin')).toBeInTheDocument();
  });

  it('só o usuário salvo, sem token, não redireciona', async () => {
    localStorage.setItem('@user', JSON.stringify({ id: 'u', nome: 'N', email: 'n@x', tipo: 'PACIENTE' }));
    renderAt('/login');
    expect(await screen.findByText('Formulário de login')).toBeInTheDocument();
  });
});
