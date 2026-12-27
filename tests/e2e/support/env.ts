/** Host fictício da API no smoke E2E (TLD `.invalid`, RFC 2606: nunca resolve em DNS). */
export const E2E_API_URL = 'https://api.e2e.invalid';

/** Porta própria (não a 4173 padrão do `vite preview`, que costuma estar em uso). Troque com E2E_PORT. */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 4391);

export const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;

/** Origens do Asaas que o fluxo de cartão pode chamar (sandbox é o padrão do build de teste). */
export const E2E_ASAAS_ORIGINS = ['https://api-sandbox.asaas.com', 'https://api.asaas.com'];
