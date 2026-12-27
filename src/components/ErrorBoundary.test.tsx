import { lazy, Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary';
import { TELEMETRY_EVENT_TYPE, type TelemetryDetail } from '../utils/telemetry';

function Bomba(): JSX.Element {
  throw new TypeError('segredo@exemplo.com falhou');
}

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('ErrorBoundary', () => {
  it('renderiza filho sadio normalmente', () => {
    render(<ErrorBoundary><p>tudo certo</p></ErrorBoundary>);
    expect(screen.getByText('tudo certo')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mostra a tela de erro e registra só o tipo do erro', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const eventos: TelemetryDetail[] = [];
    const listener = (e: Event) => eventos.push((e as CustomEvent<TelemetryDetail>).detail);
    window.addEventListener(TELEMETRY_EVENT_TYPE, listener);
    render(<ErrorBoundary><Bomba /></ErrorBoundary>);
    window.removeEventListener(TELEMETRY_EVENT_TYPE, listener);

    expect(screen.getByRole('alert').textContent).toContain('Algo deu errado');
    expect(eventos).toEqual([{ nome: 'erro_renderizacao', dados: { tipoErro: 'TypeError' } }]);
    expect(JSON.stringify(eventos)).not.toContain('segredo');
  });

  it('chunk ausente: recarrega uma vez e, repetindo a falha, só mostra a tela de erro', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });
    const montar = () => {
      const Pagina = lazy(() =>
        Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/Chat-abc.js')),
      );
      return render(
        <Suspense fallback={null}>
          <ErrorBoundary><Pagina /></ErrorBoundary>
        </Suspense>,
      );
    };

    const primeira = montar();
    await screen.findByRole('alert');
    expect(reload).toHaveBeenCalledTimes(1);
    primeira.unmount();

    // Depois do reload o sessionStorage persiste e o chunk continua falhando.
    montar();
    expect((await screen.findByRole('alert')).textContent).toContain('Algo deu errado');
    expect(reload).toHaveBeenCalledTimes(1);
    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });

  it('o botão chama window.location.reload', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });
    render(<ErrorBoundary><Bomba /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Recarregar a página' }));
    expect(reload).toHaveBeenCalledTimes(1);
    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });
});
