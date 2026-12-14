import { useEffect, useRef, type MouseEvent } from 'react';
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
    openExternal(href);
  }
  return (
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
