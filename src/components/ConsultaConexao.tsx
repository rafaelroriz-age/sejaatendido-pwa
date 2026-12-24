import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { informarLinkSala, registrarPresenca } from '../services/api';
import Colors, { Font, Radius, Space } from '../theme/colors';
import { LEGAL_CONTROLLER } from '../config/legal';
import { openExternal } from '../utils/safeUrl';
import { trackEvent, type MotivoFalhaEntrada, type TelemetryPapel } from '../utils/telemetry';
import {
  CODIGO_LINK_INDISPONIVEL,
  ConsultaEstado,
  ConsultaEstadoChave,
  MENSAGEM_LINK_INDISPONIVEL,
  isMeetLinkValido,
} from '../utils/consultaState';
import { handleApiError } from '../utils/errorHandler';

/**
 * Peças de UI compartilhadas por Dashboard (paciente) e DoctorDashboard (médico)
 * para FE-01/FE-02: selo de estado + orientação, CTA único de entrada e alerta
 * operacional quando o link da sala falta.
 */

const SELO_CORES: Record<ConsultaEstadoChave, { bg: string; text: string }> = {
  PENDENTE: { bg: Colors.warningLight, text: Colors.warning },
  ACEITA: { bg: Colors.successLight, text: Colors.successText },
  EM_ANDAMENTO: { bg: Colors.infoLight, text: Colors.info },
  CONCLUIDA: { bg: Colors.successLight, text: Colors.successText },
  DESCONHECIDO: { bg: Colors.inputBg, text: Colors.textSecondary },
};

export function EstadoConsulta({ estado, papel }: { estado: ConsultaEstado; papel: 'paciente' | 'medico' }) {
  const cores = SELO_CORES[estado.chave];
  const orientacao = papel === 'paciente' ? estado.orientacaoPaciente : estado.orientacaoMedico;
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: Space.sm, marginTop: Space.md }}>
      <span
        data-testid="consulta-estado"
        data-estado={estado.chave}
        style={{ backgroundColor: cores.bg, color: cores.text, borderRadius: Radius.full, padding: '4px 10px', fontSize: Font.xs, fontWeight: 800 }}
      >
        {estado.rotulo}
      </span>
      {orientacao && (
        <span data-testid="consulta-orientacao" style={{ fontSize: Font.xs, color: Colors.textSecondary, fontWeight: 600 }}>
          {orientacao}
        </span>
      )}
    </div>
  );
}

/**
 * Dispara `trackEvent` uma vez por chave enquanto o componente estiver montado
 * (o ref evita duplicar no duplo efeito do StrictMode e em re-renders do polling).
 */
function useTrackOnce(chave: string | null, disparar: () => void) {
  const ultima = useRef<string | null>(null);
  useEffect(() => {
    if (chave === null || ultima.current === chave) return;
    ultima.current = chave;
    disparar();
    // `disparar` é recriado a cada render; a chave já resume os dados do evento.
  }, [chave]);
}

/** Registra a presença sem nunca impedir a abertura da sala (falha de rede ou de API é ignorada). */
export function registrarPresencaSemFalhar(consultaId: string): void {
  try {
    void registrarPresenca(consultaId).catch(() => {});
  } catch {
    // sem presença registrada; a sala abre do mesmo jeito
  }
}

/**
 * CTA primário único. Renderiza apenas com link `https:` válido; o clique reaproveita
 * `openExternal` (noopener,noreferrer) e o `href` mantém abrir em nova aba pelo teclado/menu.
 * Telemetria (FE-05): `consulta_cta_visualizado` ao exibir e `consulta_cta_clicado` no clique,
 * só com `consultaId` e `papel` (nunca o link).
 */
export function EntrarNaConsultaLink({
  meetLink,
  cor,
  corTexto,
  consultaId,
  papel,
}: {
  meetLink?: string | null;
  cor: string;
  corTexto: string;
  consultaId: string;
  papel: TelemetryPapel;
}) {
  const valido = isMeetLinkValido(meetLink);
  useTrackOnce(valido ? `${consultaId}|${papel}` : null, () =>
    trackEvent('consulta_cta_visualizado', { consultaId, papel }),
  );
  if (!valido) return null;
  const href = meetLink.trim();
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    trackEvent('consulta_cta_clicado', { consultaId, papel });
    // ADR-0009: a entrada pelo app registra a presença (sem esperar, para não bloquear a aba nova).
    registrarPresencaSemFalhar(consultaId);
    openExternal(href);
  }
  return (
    <>
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      style={{
        display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'center', textDecoration: 'none',
        backgroundColor: cor, color: corTexto, padding: 14, borderRadius: Radius.md, marginTop: Space.md,
        fontWeight: 700, fontSize: 14,
      }}
    >
      Entrar na consulta
    </a>
    <div data-testid="dica-presenca" style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 6, textAlign: 'center' }}>
      Entre sempre por este botão: é ele que confirma sua presença na consulta.
    </div>
    </>
  );
}

// Canal de contato já exposto pela app (LandingPage "Contato" e páginas legais).
// Não há canal de suporte dedicado; ver pendência em docs/plans/divergencias.md (SA35).
export const SUPORTE_EMAIL = LEGAL_CONTROLLER.contatoPrivacidade;

export function suporteMailto(consultaId: string): string {
  const assunto = `${CODIGO_LINK_INDISPONIVEL} - consulta ${consultaId}`;
  return `mailto:${SUPORTE_EMAIL}?subject=${encodeURIComponent(assunto)}`;
}

/** Ausente/vazio → `link_indisponivel`; presente mas não `https:` válido → `link_invalido`. */
export function motivoFalhaEntrada(meetLink: unknown): MotivoFalhaEntrada {
  return typeof meetLink === 'string' && meetLink.trim() !== '' ? 'link_invalido' : 'link_indisponivel';
}

/**
 * Banner exibido quando o estado exige link e ele falta ou é inválido.
 * Telemetria (FE-05): `consulta_entrada_falha` ao exibir, com `motivo` derivado de `meetLink`
 * (o link em si nunca é enviado).
 */
export function LinkIndisponivelBanner({
  consultaId,
  papel,
  meetLink,
}: {
  consultaId: string;
  papel: TelemetryPapel;
  meetLink?: string | null;
}) {
  const motivo = motivoFalhaEntrada(meetLink);
  useTrackOnce(`${consultaId}|${papel}|${motivo}`, () =>
    trackEvent('consulta_entrada_falha', { consultaId, papel, motivo }),
  );
  return (
    <div
      role="alert"
      style={{
        backgroundColor: Colors.errorLight, border: `1px solid ${Colors.error}`, borderRadius: Radius.md,
        padding: '10px 12px', marginTop: Space.md, fontSize: Font.xs, color: Colors.errorText, fontWeight: 600,
      }}
    >
      <div>{MENSAGEM_LINK_INDISPONIVEL}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Space.sm, marginTop: 6 }}>
        <span style={{ fontWeight: 400, overflowWrap: 'anywhere' }}>
          Código: <code>{CODIGO_LINK_INDISPONIVEL}</code>
        </span>
        <a href={suporteMailto(consultaId)} style={{ color: Colors.errorText, fontWeight: 800 }}>
          Falar com o suporte
        </a>
      </div>
    </div>
  );
}

/**
 * Sala da videochamada do médico (2026-12-17). A plataforma não cria sala: o médico cria no
 * Google Meet, Zoom ou Teams, cola o link aqui e é o responsável por ela (Termos de Uso, item 4).
 * Ao salvar com a consulta aceita, o paciente recebe o link por e-mail e WhatsApp.
 */
export function LinkDaSalaMedico({
  consultaId,
  meetLink,
  onSalvo,
}: {
  consultaId: string;
  meetLink?: string | null;
  onSalvo?: (meetLink: string) => void;
}) {
  const atual = isMeetLinkValido(meetLink) ? meetLink.trim() : '';
  const [editando, setEditando] = useState(!atual);
  const [valor, setValor] = useState(atual);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const link = valor.trim();
    if (!isMeetLinkValido(link)) {
      setErro('Cole um link https do Google Meet, Zoom, Microsoft Teams ou Whereby.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await informarLinkSala(consultaId, link);
      setEditando(false);
      onSalvo?.(link);
    } catch (error) {
      setErro(handleApiError(error));
    } finally {
      setSalvando(false);
    }
  }

  if (!editando && atual) {
    return (
      <div data-testid="link-sala-medico" style={{ marginTop: Space.sm, fontSize: Font.xs, color: Colors.textSecondary }}>
        Sala informada por você.{' '}
        <button
          type="button"
          onClick={() => setEditando(true)}
          style={{ background: 'none', border: 'none', padding: 0, color: Colors.doctor, fontWeight: 700, cursor: 'pointer', fontSize: Font.xs }}
        >
          Trocar link
        </button>
      </div>
    );
  }

  return (
    <form
      data-testid="link-sala-medico"
      onSubmit={salvar}
      style={{ marginTop: Space.md, backgroundColor: Colors.warningLight, borderRadius: Radius.md, padding: '10px 12px' }}
    >
      <label htmlFor={`link-sala-${consultaId}`} style={{ display: 'block', fontSize: Font.xs, fontWeight: 800, color: Colors.textPrimary }}>
        Link da videochamada
      </label>
      <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 4 }}>
        Crie a sala no{' '}
        <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" style={{ color: Colors.doctor, fontWeight: 700 }}>
          Google Meet
        </a>{' '}
        (ou Zoom/Teams) e cole o link aqui. O paciente recebe o link por e-mail e WhatsApp. A sala é de sua responsabilidade.
      </div>
      <div style={{ display: 'flex', gap: Space.sm, marginTop: Space.sm }}>
        <input
          id={`link-sala-${consultaId}`}
          type="url"
          inputMode="url"
          placeholder="https://meet.google.com/abc-defg-hij"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          style={{ flex: 1, minWidth: 0, padding: '10px 12px', borderRadius: Radius.sm, border: `1px solid ${Colors.border}`, fontSize: 14 }}
        />
        <button
          type="submit"
          disabled={salvando}
          style={{ backgroundColor: Colors.doctor, color: '#fff', border: 'none', borderRadius: Radius.sm, padding: '10px 14px', fontWeight: 700, cursor: 'pointer' }}
        >
          {salvando ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
      {erro && (
        <div role="alert" style={{ marginTop: 6, fontSize: Font.xs, color: Colors.errorText, fontWeight: 600 }}>
          {erro}
        </div>
      )}
    </form>
  );
}
