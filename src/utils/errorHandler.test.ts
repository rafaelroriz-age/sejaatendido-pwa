import { describe, expect, it, vi } from 'vitest';
import { classifyError, showErrorAlert } from './errorHandler';

const http = (status: number, data?: unknown) => ({ name: 'AxiosError', message: 'Request failed', response: { status, data } });

describe('classifyError (sejaatendido-pwa FE-03)', () => {
  it('sem rede', () => {
    expect(classifyError(new TypeError('Failed to fetch')).code).toBe('CONEXAO_INDISPONIVEL');
    expect(classifyError({ code: 'ERR_NETWORK', message: 'Network Error' }).code).toBe('CONEXAO_INDISPONIVEL');
  });
  it('timeout e AbortError', () => {
    expect(classifyError({ code: 'ECONNABORTED', message: 'timeout of 10000ms exceeded' }).code).toBe('TEMPO_ESGOTADO');
    expect(classifyError({ name: 'AbortError', message: 'aborted' }).code).toBe('TEMPO_ESGOTADO');
  });
  it('401, 403, 404, 5xx', () => {
    expect(classifyError(http(401)).code).toBe('SESSAO_EXPIRADA');
    expect(classifyError(http(403)).code).toBe('ACESSO_NEGADO');
    expect(classifyError(http(404)).code).toBe('RECURSO_NAO_ENCONTRADO');
    expect(classifyError(http(503)).code).toBe('SERVIDOR_INDISPONIVEL');
    expect(classifyError(http(500, { message: 'stack trace interno' })).message).not.toContain('stack');
  });
  it('4xx de validação mantém mensagem do backend e usa ERRO_INESPERADO', () => {
    const r = classifyError(http(422, { message: 'CRM inválido para o estado informado.' }));
    expect(r).toEqual({ code: 'ERRO_INESPERADO', message: 'CRM inválido para o estado informado.' });
  });
  it('formas sem erro: objeto vazio, string, null, undefined', () => {
    for (const v of [{}, 'boom', null, undefined, 42]) {
      const r = classifyError(v);
      expect(r.code).toBe('ERRO_INESPERADO');
      expect(r.message.length).toBeGreaterThan(0);
    }
  });
  it('não vaza e-mail, CPF ou token na mensagem', () => {
    const r = classifyError(http(400, {
      message: 'Usuário joao@exemplo.com CPF 123.456.789-09 token Bearer abc.def.ghi inválido',
    }));
    expect(r.message).not.toMatch(/joao@exemplo|123\.456|abc\.def/);
    expect(r.message).toContain('inválido');
  });
});

describe('showErrorAlert', () => {
  it('inclui code no detalhe mantendo title e message', () => {
    const fn = vi.fn();
    window.addEventListener('app:error', fn);
    showErrorAlert(new TypeError('Failed to fetch'), 'Falha');
    window.removeEventListener('app:error', fn);
    const detail = (fn.mock.calls[0][0] as CustomEvent).detail;
    expect(detail.title).toBe('Falha');
    expect(detail.code).toBe('CONEXAO_INDISPONIVEL');
    expect(typeof detail.message).toBe('string');
  });
});
