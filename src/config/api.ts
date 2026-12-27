const DEFAULT_API_URL = 'https://sejaatendido-backend.onrender.com';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Valida e normaliza a URL base da API.
 * Em producao exige https://, exceto hosts de loopback (preview local).
 * Falha fechada: lanca erro em vez de enviar trafego em http.
 * Fora de producao mantem o comportamento anterior (so remove barras finais).
 */
export function resolveApiBaseUrl({ url, isProd }: { url: string | undefined; isProd: boolean }): string {
	const normalized = (url ?? '').trim().replace(/\/+$/, '');
	if (!isProd) return normalized;
	if (!normalized) {
		throw new Error('[config] VITE_API_URL vazia em producao.');
	}
	let parsed: URL;
	try {
		parsed = new URL(normalized);
	} catch {
		throw new Error(`[config] VITE_API_URL invalida em producao: ${normalized}`);
	}
	if (parsed.protocol === 'https:') return normalized;
	if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname)) return normalized;
	throw new Error(`[config] A URL da API deve usar HTTPS em producao. Valor atual: ${normalized}`);
}

// Atencao: por padrao o Vite so expoe ao navegador variaveis com prefixo VITE_.
// Portanto VITE_API_URL e o valor que de fato funciona em runtime no browser.
// NEXT_PUBLIC_* e mantido apenas por compatibilidade de build/CI.
const apiUrlFromEnv = import.meta.env.VITE_API_URL || import.meta.env.NEXT_PUBLIC_API_URL || '';
const frontendUrlFromEnv = import.meta.env.VITE_FRONTEND_URL || import.meta.env.NEXT_PUBLIC_FRONTEND_URL || '';

// Em desenvolvimento, permite fallback local.
// Em producao, usa default ou variavel de ambiente se configurada.
const devFallbackApiUrl = 'http://localhost:3000';
const prodFallbackApiUrl = DEFAULT_API_URL; // Fallback seguro para produção
const fallbackApiUrl = import.meta.env.PROD ? prodFallbackApiUrl : devFallbackApiUrl;

const configuredApiUrl = resolveApiBaseUrl({ url: apiUrlFromEnv || fallbackApiUrl, isProd: import.meta.env.PROD });
const configuredFrontendUrl = frontendUrlFromEnv.replace(/\/+$/, '');

// Log de debug para verificar qual URL está sendo usada
if (import.meta.env.PROD && !apiUrlFromEnv) {
	console.warn(`[config] VITE_API_URL não configurada em produção. Usando fallback: ${prodFallbackApiUrl}`);
}

export const API_URL = configuredApiUrl;
export const FRONTEND_URL = configuredFrontendUrl;
