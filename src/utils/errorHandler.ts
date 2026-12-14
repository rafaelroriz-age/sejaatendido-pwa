import axios from 'axios';

function extractMessage(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const anyData = data as Record<string, unknown>;

  // Try to pull field-level detail from "detalhes" array first
  if (Array.isArray(anyData.detalhes) && anyData.detalhes.length > 0) {
    const parts = anyData.detalhes
      .map((d: unknown) => {
        if (d && typeof d === 'object') {
          const det = d as Record<string, unknown>;
          return det.mensagem ?? det.message ?? det.campo ?? undefined;
        }
        return undefined;
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join(', ');
  }

  return (
    (anyData.message as string) ??
    (anyData.erro as string) ??
    (anyData.error as string) ??
    (anyData.detail as string)
  );
}

export const handleApiError = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
      return 'O servidor demorou para responder. Se estiver enviando um arquivo, tente com um arquivo menor ou tente novamente em instantes.';
    }

    const status = error.response?.status;
    const messageFromApi = extractMessage(error.response?.data);

    if (status === 401) return 'Sessão expirada. Faça login novamente.';
    if (status === 403) return 'Você não tem permissão para realizar esta ação.';
    if (status === 404) return messageFromApi ?? 'Recurso não encontrado.';
    if (status === 413) return 'O arquivo enviado é muito grande. Use um arquivo menor.';
    if (status === 429) return 'Muitas requisições. Aguarde um momento.';
    if (status && status >= 500) return messageFromApi ?? 'Erro no servidor. Tente novamente mais tarde.';

    return messageFromApi ?? 'Erro ao conectar com o servidor';
  }
  return 'Erro inesperado. Verifique sua conexão.';
};

export type ErrorCode =
  | 'CONEXAO_INDISPONIVEL'
  | 'TEMPO_ESGOTADO'
  | 'SESSAO_EXPIRADA'
  | 'ACESSO_NEGADO'
  | 'RECURSO_NAO_ENCONTRADO'
  | 'SERVIDOR_INDISPONIVEL'
  | 'ERRO_INESPERADO';

const MAX_MESSAGE_LENGTH = 200;

/** Remove e-mail, CPF, tokens (JWT/Bearer) e limita o tamanho de mensagens vindas do backend. */
function sanitizeMessage(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, '[removido]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[removido]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[removido]')
    .replace(/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g, '[removido]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
}

function readBusinessMessage(error: unknown): string | undefined {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  const raw = extractMessage(data);
  if (typeof raw !== 'string') return undefined;
  const clean = sanitizeMessage(raw);
  return clean && clean !== '[removido]' ? clean : undefined;
}

/**
 * Classifica um erro (axios ou genérico) em um código curto de suporte e uma
 * mensagem pt-BR segura (sem stack, token, e-mail ou CPF). Função pura.
 */
export function classifyError(error: unknown): { code: ErrorCode; message: string } {
  const e = (error && typeof error === 'object' ? error : {}) as {
    name?: unknown; code?: unknown; message?: unknown; response?: { status?: unknown };
  };
  const status = typeof e.response?.status === 'number' ? e.response.status : undefined;
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';

  if (status === undefined) {
    if (e.name === 'AbortError' || code === 'ECONNABORTED' || code === 'ETIMEDOUT' || msg.includes('timeout')) {
      return { code: 'TEMPO_ESGOTADO', message: 'O servidor demorou para responder. Tente novamente em instantes.' };
    }
    if (code === 'ERR_NETWORK' || msg.includes('failed to fetch') || msg.includes('network error')
      || (typeof navigator !== 'undefined' && navigator.onLine === false && error instanceof Error)) {
      return { code: 'CONEXAO_INDISPONIVEL', message: 'Sem conexão com o servidor. Verifique sua internet e tente novamente.' };
    }
    return { code: 'ERRO_INESPERADO', message: 'Erro inesperado. Verifique sua conexão.' };
  }

  if (status === 401) return { code: 'SESSAO_EXPIRADA', message: 'Sessão expirada. Faça login novamente.' };
  if (status === 403) return { code: 'ACESSO_NEGADO', message: 'Você não tem permissão para realizar esta ação.' };
  if (status === 404) {
    return { code: 'RECURSO_NAO_ENCONTRADO', message: readBusinessMessage(error) ?? 'Recurso não encontrado.' };
  }
  if (status >= 500) {
    return { code: 'SERVIDOR_INDISPONIVEL', message: 'Erro no servidor. Tente novamente mais tarde.' };
  }
  if (status === 413) return { code: 'ERRO_INESPERADO', message: 'O arquivo enviado é muito grande. Use um arquivo menor.' };
  if (status === 429) return { code: 'ERRO_INESPERADO', message: 'Muitas requisições. Aguarde um momento.' };
  return { code: 'ERRO_INESPERADO', message: readBusinessMessage(error) ?? 'Ocorreu um erro inesperado. Tente novamente.' };
}

export const showErrorAlert = (error: unknown, title = 'Erro') => {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.error('[API_ERROR]', error);
  }
  const { code, message } = classifyError(error);
  // Toast global (src/components/Toast.tsx) escuta este evento e exibe o erro com o código de suporte.
  window.dispatchEvent(new CustomEvent('app:error', { detail: { title, message, code } }));
};

export const showToast = (message: string, title?: string, type: 'success' | 'info' = 'success') => {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { title, message, type } }));
};
