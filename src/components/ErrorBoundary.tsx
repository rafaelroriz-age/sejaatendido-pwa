import React from 'react';
import Colors from '../theme/colors';
import { trackEvent } from '../utils/telemetry';
import { isChunkLoadError, reloadOnceForChunkError } from '../utils/chunkReload';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Captura erros de renderização da árvore filha e mostra uma tela amigável em vez de tela branca.
 * Registra só o nome da classe do erro via `trackEvent` (local, sem rede; sem mensagem, pilha ou dados pessoais).
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    const tipoErro = error instanceof Error ? error.name : 'Error';
    trackEvent('erro_renderizacao', { tipoErro });
    // Chunk removido por um deploy: recarrega uma vez; se repetir, fica esta tela.
    if (isChunkLoadError(error)) reloadOnceForChunkError();
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 12,
          padding: 24,
          textAlign: 'center',
          backgroundColor: Colors.bg,
          color: Colors.textPrimary,
        }}
      >
        <h1 style={{ fontSize: 22, margin: 0 }}>Algo deu errado</h1>
        <p style={{ margin: 0, color: Colors.textSecondary, maxWidth: 360 }}>
          Ocorreu um erro inesperado ao exibir esta tela. Recarregue a página para tentar novamente.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            marginTop: 8,
            padding: '12px 24px',
            border: 'none',
            borderRadius: 12,
            backgroundColor: Colors.primaryDark,
            color: Colors.textOnPrimary,
            fontSize: 16,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Recarregar a página
        </button>
      </div>
    );
  }
}
