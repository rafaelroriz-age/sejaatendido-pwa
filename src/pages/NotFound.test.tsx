import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fallback 404: mostra a rota pedida, envia telemetria (mock) e os botões de volta funcionam.
// O envio real da telemetria fica para outra tarefa; aqui só garantimos que o mock não quebra a tela.

const apiMock = vi.hoisted(() => ({
  sendFrontend404Telemetry: vi.fn(),
}));
vi.mock('../services/api', () => apiMock);

import NotFound from './NotFound';

function renderTela(rota = '/rota-inexistente?x=1#ancora') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="*" element={<NotFound />} />
        <Route path="/" element={<div>Tela inicial</div>} />
        <Route path="/login" element={<div>Tela de login</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NotFound', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.sendFrontend404Telemetry.mockResolvedValue(undefined);
    window.localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('renderiza o título de página não encontrada e a rota solicitada', () => {
    renderTela();
    expect(screen.getByRole('heading', { name: '404 - Página não encontrada' })).toBeTruthy();
    expect(screen.getByText('A rota solicitada não existe neste ambiente.')).toBeTruthy();
    expect(screen.getByText('/rota-inexistente?x=1#ancora')).toBeTruthy();
  });

  it('envia telemetria 404 com a rota e grava o último evento no localStorage', async () => {
    renderTela();
    await waitFor(() => expect(apiMock.sendFrontend404Telemetry).toHaveBeenCalledTimes(1));
    const payload = apiMock.sendFrontend404Telemetry.mock.calls[0][0];
    expect(payload.route).toBe('/rota-inexistente');
    expect(typeof payload.occurredAt).toBe('string');

    const salvo = JSON.parse(window.localStorage.getItem('@last404Telemetry') ?? 'null');
    expect(salvo.route).toBe('/rota-inexistente');
  });

  it('não envia nem grava query (?token=) ou hash (#) da rota 404', async () => {
    renderTela('/caminho-antigo?token=segredo-do-email&email=a@b.com#acesso=abc123');
    await waitFor(() => expect(apiMock.sendFrontend404Telemetry).toHaveBeenCalledTimes(1));

    const payload = apiMock.sendFrontend404Telemetry.mock.calls[0][0];
    const salvo = window.localStorage.getItem('@last404Telemetry') ?? '';
    for (const conteudo of [JSON.stringify(payload), salvo]) {
      expect(conteudo).not.toContain('segredo-do-email');
      expect(conteudo).not.toContain('abc123');
      expect(conteudo).not.toContain('a@b.com');
      expect(conteudo).not.toContain('?');
      expect(conteudo).not.toContain('#');
    }
    expect(payload.route).toBe('/caminho-antigo');
  });

  it('não registra console.error com a rota quando não está em DEV', async () => {
    renderTela('/caminho-antigo?token=segredo-do-email');
    await waitFor(() => expect(apiMock.sendFrontend404Telemetry).toHaveBeenCalled());
    const chamadas = vi.mocked(console.error).mock.calls.map((c) => JSON.stringify(c));
    expect(chamadas.some((c) => c.includes('segredo-do-email'))).toBe(false);
  });

  it('não quebra a tela quando a telemetria falha', async () => {
    apiMock.sendFrontend404Telemetry.mockRejectedValue(new Error('offline'));
    renderTela();
    await waitFor(() => expect(apiMock.sendFrontend404Telemetry).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: '404 - Página não encontrada' })).toBeTruthy();
  });

  it('"Ir para início" leva para /', () => {
    renderTela();
    fireEvent.click(screen.getByRole('button', { name: 'Ir para início' }));
    expect(screen.getByText('Tela inicial')).toBeTruthy();
  });

  it('"Ir para login" leva para /login', () => {
    renderTela();
    fireEvent.click(screen.getByRole('button', { name: 'Ir para login' }));
    expect(screen.getByText('Tela de login')).toBeTruthy();
  });
});
