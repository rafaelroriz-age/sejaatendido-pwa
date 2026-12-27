/**
 * Telemetria local de entrada na consulta (FE-05,
 * docs/plans/2026-08-05-conexao-paciente-medico-consulta-efetiva.md).
 *
 * Só emite evento local: por padrão `window.dispatchEvent(new CustomEvent('app:telemetry', { detail }))`.
 * Não faz chamada de rede (não há endpoint de telemetria no backend externo) e nunca lança erro.
 *
 * Os dados passam por whitelist: apenas `consultaId`, `papel` e `motivo` (este só em
 * `consulta_entrada_falha`). Qualquer outro campo (nome, e-mail, telefone, link do Meet etc.)
 * é descartado antes do envio.
 */

export const TELEMETRY_EVENT_TYPE = 'app:telemetry';

export const TELEMETRY_EVENTOS = ['consulta_cta_visualizado', 'consulta_cta_clicado', 'consulta_entrada_falha', 'erro_renderizacao', 'erro_global'] as const;
export type TelemetryEventName = (typeof TELEMETRY_EVENTOS)[number];

export type TelemetryPapel = 'paciente' | 'medico';
export type MotivoFalhaEntrada = 'link_indisponivel' | 'link_invalido';

const PAPEIS: readonly TelemetryPapel[] = ['paciente', 'medico'];
const MOTIVOS: readonly MotivoFalhaEntrada[] = ['link_indisponivel', 'link_invalido'];

/** Identificador opaco: letras, dígitos, `_` e `-` (cobre UUID/cuid). Rejeita e-mail, URL e texto livre. */
const CONSULTA_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export interface TelemetryData {
  consultaId?: string;
  papel?: TelemetryPapel;
  motivo?: MotivoFalhaEntrada;
  /** Só em `erro_renderizacao`: nome da classe do erro (ex.: `TypeError`), sem mensagem nem pilha. */
  tipoErro?: string;
  /** Só em `erro_global`: de onde veio o erro (`error` ou `unhandledrejection`). */
  origem?: OrigemErroGlobal;
}

export type OrigemErroGlobal = 'error' | 'unhandledrejection';
const ORIGENS: readonly OrigemErroGlobal[] = ['error', 'unhandledrejection'];

/** Nome de classe de erro: identificador curto. Rejeita mensagens, caminhos e texto livre. */
const TIPO_ERRO_RE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

export interface TelemetryDetail {
  nome: TelemetryEventName;
  dados: TelemetryData;
}

export type TelemetrySink = (detail: TelemetryDetail) => void;

function windowSink(detail: TelemetryDetail): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent<TelemetryDetail>(TELEMETRY_EVENT_TYPE, { detail }));
}

let sink: TelemetrySink = windowSink;

/**
 * Troca o destino dos eventos (ex.: futuro envio ao backend). `null` restaura o padrão
 * (`CustomEvent` no `window`). Erros do destino continuam contidos por `trackEvent`.
 */
export function setTelemetrySink(next: TelemetrySink | null): void {
  sink = next ?? windowSink;
}

/** Monta o payload só com campos permitidos; `null` se algo obrigatório faltar ou for inválido. */
export function sanitizeTelemetryData(nome: unknown, dados: unknown): TelemetryDetail | null {
  if (typeof nome !== 'string' || !(TELEMETRY_EVENTOS as readonly string[]).includes(nome)) return null;
  if (!dados || typeof dados !== 'object') return null;
  const raw = dados as Record<string, unknown>;

  if (nome === 'erro_renderizacao') {
    const tipo = typeof raw.tipoErro === 'string' ? raw.tipoErro : '';
    return { nome, dados: { tipoErro: TIPO_ERRO_RE.test(tipo) ? tipo : 'Error' } };
  }

  if (nome === 'erro_global') {
    const tipo = typeof raw.tipoErro === 'string' ? raw.tipoErro : '';
    const origem = ORIGENS.find((o) => o === raw.origem) ?? 'error';
    return { nome, dados: { tipoErro: TIPO_ERRO_RE.test(tipo) ? tipo : 'Error', origem } };
  }

  const consultaId = typeof raw.consultaId === 'string' ? raw.consultaId.trim() : '';
  if (!CONSULTA_ID_RE.test(consultaId)) return null;

  const papel = raw.papel;
  if (typeof papel !== 'string' || !(PAPEIS as readonly string[]).includes(papel)) return null;

  const limpo: TelemetryData = { consultaId, papel: papel as TelemetryPapel };

  if (nome === 'consulta_entrada_falha') {
    const motivo = raw.motivo;
    if (typeof motivo !== 'string' || !(MOTIVOS as readonly string[]).includes(motivo)) return null;
    limpo.motivo = motivo as MotivoFalhaEntrada;
  }

  return { nome: nome as TelemetryEventName, dados: limpo };
}

/**
 * Registra um evento de telemetria. Retorna `true` se o evento foi entregue ao destino.
 * Nunca lança: dados inválidos são ignorados e falhas do destino/listeners são engolidas.
 */
export function trackEvent(nome: TelemetryEventName, dados: TelemetryData): boolean {
  try {
    const detail = sanitizeTelemetryData(nome, dados);
    if (!detail) return false;
    sink(detail);
    return true;
  } catch {
    return false;
  }
}
