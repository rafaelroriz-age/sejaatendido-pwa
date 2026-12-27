/**
 * Contagem regressiva do card "Sua consulta hoje" (FE-04,
 * docs/plans/2026-08-05-conexao-paciente-medico-consulta-efetiva.md).
 * Funções puras: recebem o instante atual (`agora`, ms UTC) e nunca leem o relógio.
 *
 * Janelas (relativas ao início `dataHora` da consulta; extremos explícitos):
 *
 *   'faltam'        agora <  início
 *   'agora'         início <= agora < início + JANELA_INICIO_AGORA_MS   (primeiros 5 min)
 *   'em-andamento'  início + JANELA_INICIO_AGORA_MS <= agora < início + DURACAO_PADRAO_CONSULTA_MS
 *   'encerrada'     agora >= início + DURACAO_PADRAO_CONSULTA_MS
 *
 * Premissas (registradas no plano, seção "Resultado FE-04"): o backend não expõe a
 * duração da consulta nem uma janela de entrada; não havia constante no código para
 * isso, então ambas são definidas aqui. São só de exibição: quem decide se o CTA
 * de entrada aparece continua sendo `src/utils/consultaState.ts` (status + link).
 *
 * "Hoje" é sempre a data civil em America/Sao_Paulo (`toSaoPauloYmd`/`todayIsoInSaoPaulo`),
 * independente do fuso do dispositivo.
 */
import type { Consulta } from '../services/api';
import { todayIsoInSaoPaulo, toSaoPauloYmd } from './datetime';
import { getConsultaEstado } from './consultaState';

/** Os primeiros 5 min após o horário marcado são exibidos como "Começando agora". */
export const JANELA_INICIO_AGORA_MS = 5 * 60 * 1000;

/** Duração presumida da consulta (60 min) para deixar de exibir "em andamento". */
export const DURACAO_PADRAO_CONSULTA_MS = 60 * 60 * 1000;

export type EstadoContagem = 'faltam' | 'agora' | 'em-andamento' | 'encerrada';

function instanteMs(iso?: string | null): number | null {
  if (typeof iso !== 'string' || !iso.trim()) return null;
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/** Milissegundos até o início (negativo depois do início). null para data ausente/inválida. */
export function msAteConsulta(dataHoraIso: string | null | undefined, agora: number): number | null {
  const inicio = instanteMs(dataHoraIso);
  if (inicio === null || !Number.isFinite(agora)) return null;
  return inicio - agora;
}

/** Estado da contagem para `ms` devolvido por `msAteConsulta`. null quando `ms` é null/inválido. */
export function estadoContagem(ms: number | null): EstadoContagem | null {
  if (ms === null || !Number.isFinite(ms)) return null;
  if (ms > 0) return 'faltam';
  const decorrido = -ms;
  if (decorrido < JANELA_INICIO_AGORA_MS) return 'agora';
  if (decorrido < DURACAO_PADRAO_CONSULTA_MS) return 'em-andamento';
  return 'encerrada';
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * 'hh:mm:ss' a partir de 1 h; 'mm:ss' abaixo disso. Arredonda o segundo para cima
 * (999 ms → '00:01'), então '00:00' aparece exatamente no início. Negativo vira '00:00'.
 */
export function formatCountdown(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

/** Início exibido pela consulta (mesma precedência do Dashboard: `dataHora ?? data`). */
export function inicioIsoDaConsulta(c: Pick<Consulta, 'dataHora' | 'data'>): string | null {
  return c.dataHora ?? c.data ?? null;
}

/**
 * Consulta do card "Sua consulta hoje": status ACEITA ou EM_ANDAMENTO, data civil de
 * hoje em São Paulo e ainda não encerrada pela janela acima (EM_ANDAMENTO informado
 * pelo backend nunca é descartado pelo relógio). Entre as candidatas, a de início
 * mais cedo: uma em andamento vem antes da próxima futura. null se não houver.
 */
export function selecionarConsultaHoje<T extends Pick<Consulta, 'status' | 'dataHora' | 'data'>>(
  consultas: readonly T[],
  agora: number,
): T | null {
  const hoje = todayIsoInSaoPaulo(new Date(agora));
  let escolhida: T | null = null;
  let inicioEscolhida = Infinity;
  for (const c of consultas) {
    const chave = getConsultaEstado(c.status).chave;
    if (chave !== 'ACEITA' && chave !== 'EM_ANDAMENTO') continue;
    const iso = inicioIsoDaConsulta(c);
    if (toSaoPauloYmd(iso) !== hoje) continue;
    const inicio = instanteMs(iso);
    if (inicio === null) continue;
    if (chave === 'ACEITA' && estadoContagem(inicio - agora) === 'encerrada') continue;
    if (inicio < inicioEscolhida) {
      escolhida = c;
      inicioEscolhida = inicio;
    }
  }
  return escolhida;
}
