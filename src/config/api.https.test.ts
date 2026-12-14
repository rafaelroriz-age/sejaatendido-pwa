import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from './api';

describe('resolveApiBaseUrl (HTTPS obrigatório em produção)', () => {
	it('aceita https em produção e remove barras finais', () => {
		expect(resolveApiBaseUrl({ url: 'https://api.exemplo.com//', isProd: true })).toBe('https://api.exemplo.com');
	});
	it('bloqueia http em produção', () => {
		expect(() => resolveApiBaseUrl({ url: 'http://api.exemplo.com', isProd: true })).toThrow(/HTTPS/);
	});
	it.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000'])(
		'permite loopback %s em produção',
		(url) => {
			expect(resolveApiBaseUrl({ url, isProd: true })).toBe(url);
		},
	);
	it('não confunde host que apenas começa com localhost', () => {
		expect(() => resolveApiBaseUrl({ url: 'http://localhost.evil.com', isProd: true })).toThrow();
	});
	it('rejeita URL vazia ou inválida em produção', () => {
		expect(() => resolveApiBaseUrl({ url: '', isProd: true })).toThrow();
		expect(() => resolveApiBaseUrl({ url: undefined, isProd: true })).toThrow();
		expect(() => resolveApiBaseUrl({ url: 'nao-e-url', isProd: true })).toThrow();
		expect(() => resolveApiBaseUrl({ url: 'ftp://api.exemplo.com', isProd: true })).toThrow();
	});
	it('em dev/teste mantém o comportamento atual (http permitido)', () => {
		expect(resolveApiBaseUrl({ url: 'http://api.exemplo.com/', isProd: false })).toBe('http://api.exemplo.com');
	});
});
