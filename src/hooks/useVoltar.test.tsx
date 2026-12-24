// Revisão pré-lançamento, R7 (sejaatendido-pwa): "← Voltar" sem histórico não deixa a pessoa presa.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { useVoltar } from './useVoltar';

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>;
}

function Tela() {
  const voltar = useVoltar();
  return <button type="button" onClick={voltar}>← Voltar</button>;
}

function Origem() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate('/chat')}>Abrir chat</button>;
}

function renderAt(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Where />
      <Routes>
        <Route path="/chat" element={<Tela />} />
        <Route path="/termos-de-uso" element={<Tela />} />
        <Route path="/origem" element={<Origem />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
}

async function clicarVoltar() {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /voltar/i })); });
}

beforeEach(() => localStorage.clear());

describe('useVoltar', () => {
  it('com histórico dentro do app, volta uma entrada', async () => {
    renderAt(['/origem']);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /abrir chat/i })); });
    expect(screen.getByTestId('path')).toHaveTextContent('/chat');
    await clicarVoltar();
    expect(screen.getByTestId('path')).toHaveTextContent('/origem');
  });

  it('link direto sem sessão (termos abertos em nova aba): vai para /', async () => {
    renderAt(['/termos-de-uso']);
    await clicarVoltar();
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);
  });

  it('link direto com sessão de paciente: vai para o painel do paciente', async () => {
    localStorage.setItem('@token', 't');
    localStorage.setItem('@user', JSON.stringify({ id: 'u1', nome: 'P', email: 'p@x', tipo: 'PACIENTE' }));
    renderAt(['/chat?consultaId=c1']);
    await clicarVoltar();
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard');
  });

  it('link direto com sessão de médico: vai para /doctor', async () => {
    localStorage.setItem('@token', 't');
    localStorage.setItem('@user', JSON.stringify({ id: 'u2', nome: 'M', email: 'm@x', tipo: 'MEDICO' }));
    renderAt(['/chat?consultaId=c1']);
    await clicarVoltar();
    expect(screen.getByTestId('path')).toHaveTextContent('/doctor');
  });
});
