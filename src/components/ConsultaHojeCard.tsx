import { useEffect, useState } from 'react';
import type { Consulta } from '../services/api';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Card from './Card';
import PreConsultaDicas from './PreConsultaDicas';
import { EntrarNaConsultaLink, EstadoConsulta, LinkIndisponivelBanner } from './ConsultaConexao';
import { getConsultaEstado, linkIndisponivel, podeMostrarEntrada } from '../utils/consultaState';
import { formatConsultaTime } from '../utils/datetime';
import { EstadoContagem, estadoContagem, formatCountdown, inicioIsoDaConsulta, msAteConsulta } from '../utils/countdown';

/** Cadência da contagem regressiva (1 s). */
export const COUNTDOWN_TICK_MS = 1000;

/** Dicas de pré-consulta aparecem a partir de 60 min antes do início. */
export const JANELA_DICAS_PRE_CONSULTA_MS = 60 * 60 * 1000;

export const NOME_MEDICO_FALLBACK = 'Seu médico';

/**
 * Card "Sua consulta hoje" (FE-04). Recebe a consulta já selecionada/normalizada pelo
 * Dashboard. O CTA reaproveita a decisão de `consultaState.ts` (entrar / link ausente)
 * e o selo+orientação de `EstadoConsulta`; nenhuma regra de status é repetida aqui.
 */
export default function ConsultaHojeCard({ consulta }: { consulta: Consulta }) {
  const agora = useAgoraPorSegundo();
  const iso = inicioIsoDaConsulta(consulta);
  const ms = msAteConsulta(iso, agora);
  const estadoStatus = getConsultaEstado(consulta.status);
  let contagem: EstadoContagem | null = estadoContagem(ms);
  // Status EM_ANDAMENTO do backend prevalece sobre o relógio (início antecipado ou atraso).
  if (estadoStatus.chave === 'EM_ANDAMENTO') contagem = 'em-andamento';

  // Dicas só em ACEITA/EM_ANDAMENTO e a no máximo 60 min do início (ou já iniciada).
  const mostrarDicas =
    (estadoStatus.chave === 'ACEITA' || estadoStatus.chave === 'EM_ANDAMENTO') &&
    ms !== null &&
    ms <= JANELA_DICAS_PRE_CONSULTA_MS;

  const horario = formatConsultaTime(iso);
  const medico = consulta.medico?.usuario?.nome?.trim() || NOME_MEDICO_FALLBACK;

  let textoVisivel = '';
  let textoAcessivel = '';
  if (contagem === 'faltam' && ms !== null) {
    textoVisivel = `Começa em ${formatCountdown(ms)}`;
    textoAcessivel = `Começa às ${horario}`;
  } else if (contagem === 'agora') {
    textoVisivel = 'Começando agora';
    textoAcessivel = `Começando agora, horário marcado ${horario}`;
  } else if (contagem === 'em-andamento') {
    textoVisivel = 'Em andamento';
    textoAcessivel = `Em andamento desde ${horario}`;
  } else if (contagem === 'encerrada') {
    textoVisivel = 'Horário encerrado';
    textoAcessivel = `Horário das ${horario} encerrado`;
  }

  return (
    <Card style={{ marginBottom: Space.lg, border: `1px solid ${Colors.primary}` }}>
      <section aria-labelledby="consulta-hoje-titulo" data-testid="consulta-hoje-card">
        <h3 id="consulta-hoje-titulo" style={{ margin: 0, fontSize: Font.md, fontWeight: 800, color: Colors.textPrimary }}>
          Sua consulta hoje
        </h3>
        <div style={{ marginTop: Space.xs, fontSize: Font.sm, color: Colors.textSecondary, fontWeight: 600, overflowWrap: 'anywhere' }}>
          <span data-testid="consulta-hoje-horario">{horario}</span>
          {' · '}
          <span data-testid="consulta-hoje-medico">{medico}</span>
        </div>
        {contagem && (
          <div
            role="timer"
            aria-live="off"
            aria-label={textoAcessivel}
            data-testid="consulta-hoje-contagem"
            data-estado={contagem}
            style={{ marginTop: Space.sm, fontSize: Font.lg, fontWeight: 800, color: Colors.primaryDark, fontVariantNumeric: 'tabular-nums' }}
          >
            {textoVisivel}
          </div>
        )}
        {estadoStatus.chave !== 'DESCONHECIDO' && <EstadoConsulta estado={estadoStatus} papel="paciente" />}
        {mostrarDicas && <PreConsultaDicas />}
        {podeMostrarEntrada(consulta) && (
          <EntrarNaConsultaLink
            meetLink={consulta.meetLink}
            cor={Colors.primaryDark}
            corTexto={Colors.textOnPrimary}
            consultaId={consulta.id}
            papel="paciente"
          />
        )}
        {linkIndisponivel(consulta) && <LinkIndisponivelBanner consultaId={consulta.id} papel="paciente" meetLink={consulta.meetLink} />}
      </section>
    </Card>
  );
}

/**
 * Instante atual atualizado a cada `COUNTDOWN_TICK_MS`. Pausa com a aba oculta
 * (`visibilityState === 'hidden'`) e retoma ao voltar, atualizando na hora.
 * O intervalo e o listener são removidos no unmount.
 */
function useAgoraPorSegundo(): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null;
    const parar = () => {
      if (id !== null) clearInterval(id);
      id = null;
    };
    const iniciar = () => {
      if (id !== null) return;
      setAgora(Date.now());
      id = setInterval(() => setAgora(Date.now()), COUNTDOWN_TICK_MS);
    };
    const onVisibility = () => (document.visibilityState === 'hidden' ? parar() : iniciar());
    if (document.visibilityState !== 'hidden') iniciar();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      parar();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return agora;
}
