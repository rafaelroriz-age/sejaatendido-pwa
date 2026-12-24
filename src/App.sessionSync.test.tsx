import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionExpiredListener } from './App';

const clearAuthSession = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('./storage/localStorage', async (orig) => ({
  ...(await orig<typeof import('./storage/localStorage')>()),
  clearAuthSession,
}));

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SessionExpiredListener />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const fire = (init: StorageEventInit) => act(() => { window.dispatchEvent(new StorageEvent('storage', init)); });

describe('Sincronia de sessão entre abas (D4)', () => {
  beforeEach(() => {
    clearAuthSession.mockClear();
    localStorage.clear();
  });

  it('token removido em outra aba: limpa a sessão e vai ao /login', () => {
    renderAt('/dashboard');
    fire({ key: '@token', oldValue: 'abc', newValue: null });
    expect(clearAuthSession).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('path').textContent).toBe('/login');
  });

  it('token ainda presente: nada acontece', () => {
    localStorage.setItem('@token', 'novo');
    renderAt('/dashboard');
    fire({ key: '@token', oldValue: 'abc', newValue: 'novo' });
    expect(clearAuthSession).not.toHaveBeenCalled();
    expect(screen.getByTestId('path').textContent).toBe('/dashboard');
  });

  it('outra chave removida: ignora', () => {
    renderAt('/dashboard');
    fire({ key: 'outra', oldValue: 'x', newValue: null });
    expect(clearAuthSession).not.toHaveBeenCalled();
    expect(screen.getByTestId('path').textContent).toBe('/dashboard');
  });

  it('rota pública: não redireciona nem limpa', () => {
    renderAt('/signup');
    fire({ key: '@token', oldValue: 'abc', newValue: null });
    expect(clearAuthSession).not.toHaveBeenCalled();
    expect(screen.getByTestId('path').textContent).toBe('/signup');
  });
});
