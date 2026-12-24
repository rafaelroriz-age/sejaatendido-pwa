/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly NEXT_PUBLIC_FRONTEND_URL?: string;
  readonly NEXT_PUBLIC_API_URL?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_FRONTEND_URL?: string;
  readonly VITE_MOCK?: string;
  readonly VITE_FF_CONEXAO?: string;
  readonly VITE_FF_CARTAO?: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  readonly VITE_ASAAS_ENV?: string;
  /** 'homologacao' mostra a faixa de ambiente de teste. Vazia em produção. */
  readonly VITE_AMBIENTE?: string;
  readonly VITE_TELEMETRY_EVENTS_PATH?: string;
  readonly VITE_ASAAS_TOKENIZATION_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
