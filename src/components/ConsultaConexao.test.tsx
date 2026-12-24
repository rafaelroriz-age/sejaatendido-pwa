import { StrictMode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntrarNaConsultaLink, LinkIndisponivelBanner, motivoFalhaEntrada } from './ConsultaConexao';
import { TELEMETRY_EVENT_TYPE, type TelemetryDetail } from '../utils/telemetry';
import { CODIGO_LINK_INDISPONIVEL, MENSAGEM_LINK_INDISPONIVEL } from '../utils/consultaState';

// FE-05 (sejaatendido-pwa, SA64): telemetria de visualização/clique do CTA e de falha de entrada.

const openExternal = vi.fn();
vi.mock('../utils/safeUrl', () => ({ openExternal: (url: string) => openExternal(url) }));

const LINK = 'https://meet.google.com/SejaAtendido-abc123';

let eventos: TelemetryDetail[];
const listener = (e: Event) => eventos.push((e as CustomEvent<TelemetryDetail>).detail);

beforeEach(() => {
  eventos = [];
  openExternal.mockReset();
  window.addEventListener(TELEMETRY_EVENT_TYPE, listener);
});
afterEach(() => {
  window.removeEventListener(TELEMETRY_EVENT_TYPE, listener);
});

describe('EntrarNaConsultaLink (telemetria)', () => {
  it('link válido: renderiza o mesmo CTA e emite consulta_cta_visualizado uma vez', () => {
    const { rerender } = render(<EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-1" papel="paciente" />);
    const cta = screen.getByRole('link', { name: 'Entrar na consulta' });
    expect(cta).toHaveAttribute('href', LINK);
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', 'noopener noreferrer');
    // Re-render (ex.: polling de 30 s) não duplica a visualização.
    rerender(<EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-1" papel="paciente" />);
    expect(eventos).toEqual([{ nome: 'consulta_cta_visualizado', dados: { consultaId: 'c-1', papel: 'paciente' } }]);
  });

  it('StrictMode não duplica a visualização', () => {
    render(
      <StrictMode>
        <EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-1" papel="medico" />
      </StrictMode>,
    );
    expect(eventos.filter((e) => e.nome === 'consulta_cta_visualizado')).toHaveLength(1);
  });

  it('clique emite consulta_cta_clicado (sem o link) e continua abrindo a sala via openExternal', () => {
    render(<EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-2" papel="medico" />);
    fireEvent.click(screen.getByRole('link', { name: 'Entrar na consulta' }));
    expect(openExternal).toHaveBeenCalledWith(LINK);
    expect(eventos.map((e) => e.nome)).toEqual(['consulta_cta_visualizado', 'consulta_cta_clicado']);
    expect(eventos[1].dados).toEqual({ consultaId: 'c-2', papel: 'medico' });
    expect(JSON.stringify(eventos)).not.toContain('meet.jit.si');
  });

  it.each([undefined, null, '', 'http://meet.jit.si/x', 'javascript:alert(1)'])(
    'link %s: nada renderiza e nenhum evento de CTA é emitido',
    (meetLink) => {
      const { container } = render(
        <EntrarNaConsultaLink meetLink={meetLink as any} cor="#000" corTexto="#fff" consultaId="c-3" papel="paciente" />,
      );
      expect(container).toBeEmptyDOMElement();
      expect(eventos).toEqual([]);
    },
  );

  it('link que passa a ser válido emite a visualização nesse momento', () => {
    const { rerender } = render(<EntrarNaConsultaLink meetLink={null} cor="#000" corTexto="#fff" consultaId="c-4" papel="paciente" />);
    expect(eventos).toEqual([]);
    rerender(<EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-4" papel="paciente" />);
    expect(eventos).toEqual([{ nome: 'consulta_cta_visualizado', dados: { consultaId: 'c-4', papel: 'paciente' } }]);
  });

  it('listener de telemetria que lança não impede abrir a sala', () => {
    const quebrado = () => {
      throw new Error('listener quebrado');
    };
    const onError = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener('error', onError);
    window.addEventListener(TELEMETRY_EVENT_TYPE, quebrado);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<EntrarNaConsultaLink meetLink={LINK} cor="#000" corTexto="#fff" consultaId="c-5" papel="paciente" />);
      fireEvent.click(screen.getByRole('link', { name: 'Entrar na consulta' }));
      expect(openExternal).toHaveBeenCalledWith(LINK);
    } finally {
      window.removeEventListener(TELEMETRY_EVENT_TYPE, quebrado);
      window.removeEventListener('error', onError);
      consoleSpy.mockRestore();
    }
  });
});

describe('LinkIndisponivelBanner (telemetria)', () => {
  it('link ausente: mesmo texto/código e consulta_entrada_falha com motivo link_indisponivel', () => {
    render(<LinkIndisponivelBanner consultaId="c-6" papel="paciente" meetLink={null} />);
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(MENSAGEM_LINK_INDISPONIVEL);
    expect(alerta).toHaveTextContent(CODIGO_LINK_INDISPONIVEL);
    expect(screen.getByRole('link', { name: 'Falar com o suporte' })).toBeInTheDocument();
    expect(eventos).toEqual([
      { nome: 'consulta_entrada_falha', dados: { consultaId: 'c-6', papel: 'paciente', motivo: 'link_indisponivel' } },
    ]);
  });

  it('link inválido (http): motivo link_invalido e o link não vai no evento', () => {
    render(<LinkIndisponivelBanner consultaId="c-7" papel="medico" meetLink="http://meet.jit.si/sala" />);
    expect(eventos).toEqual([
      { nome: 'consulta_entrada_falha', dados: { consultaId: 'c-7', papel: 'medico', motivo: 'link_invalido' } },
    ]);
    expect(JSON.stringify(eventos)).not.toContain('meet.jit.si');
  });

  it('re-render com os mesmos dados não duplica a falha', () => {
    const { rerender } = render(<LinkIndisponivelBanner consultaId="c-8" papel="paciente" />);
    rerender(<LinkIndisponivelBanner consultaId="c-8" papel="paciente" />);
    expect(eventos).toHaveLength(1);
  });

  it('motivoFalhaEntrada: vazio/espaços/ausente → indisponível; texto não https → inválido', () => {
    expect(motivoFalhaEntrada(undefined)).toBe('link_indisponivel');
    expect(motivoFalhaEntrada(null)).toBe('link_indisponivel');
    expect(motivoFalhaEntrada('   ')).toBe('link_indisponivel');
    expect(motivoFalhaEntrada('meet.jit.si/sala')).toBe('link_invalido');
    expect(motivoFalhaEntrada('javascript:alert(1)')).toBe('link_invalido');
  });
});
