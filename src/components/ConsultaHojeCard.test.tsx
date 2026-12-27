import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConsultaHojeCard, { NOME_MEDICO_FALLBACK } from './ConsultaHojeCard';
import type { Consulta } from '../services/api';
import { CODIGO_LINK_INDISPONIVEL } from '../utils/consultaState';

// FE-04 (sejaatendido-pwa, SA46): card "Sua consulta hoje".

const LINK = 'https://meet.google.com/SejaAtendido-abc123';
// 14:30 em São Paulo.
const INICIO = '2026-11-18T17:30:00.000Z';
const INICIO_MS = Date.parse(INICIO);
const MIN = 60_000;

function consulta(overrides: Partial<Consulta> = {}): Consulta {
  return {
    id: 'consulta-1',
    medicoId: 'medico-1',
    pacienteId: 'paciente-1',
    dataHora: INICIO,
    status: 'ACEITA',
    meetLink: LINK,
    medico: { usuario: { nome: 'Dra. Ana' } } as any,
    ...overrides,
  } as Consulta;
}

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(v: DocumentVisibilityState) {
  visibility = v;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

const contagem = () => screen.getByRole('timer');

describe('ConsultaHojeCard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  });
  afterEach(() => {
    vi.useRealTimers();
    visibility = 'visible';
  });

  it('título, horário em SP e médico', () => {
    vi.setSystemTime(INICIO_MS - 2 * 60 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    expect(screen.getByRole('heading', { name: 'Sua consulta hoje' })).toBeInTheDocument();
    expect(screen.getByTestId('consulta-hoje-horario')).toHaveTextContent('14:30');
    expect(screen.getByTestId('consulta-hoje-medico')).toHaveTextContent('Dra. Ana');
  });

  it.each([undefined, { usuario: { nome: '   ' } }])('sem nome do médico usa fallback neutro (%#)', medico => {
    vi.setSystemTime(INICIO_MS - 60 * MIN);
    render(<ConsultaHojeCard consulta={consulta({ medico: medico as any })} />);
    expect(screen.getByTestId('consulta-hoje-medico')).toHaveTextContent(NOME_MEDICO_FALLBACK);
  });

  it('daqui a 2 h: contagem hh:mm:ss atualizada a cada segundo; texto acessível estático', () => {
    vi.setSystemTime(INICIO_MS - 2 * 60 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    const timer = contagem();
    expect(timer).toHaveTextContent('Começa em 02:00:00');
    expect(timer).toHaveAttribute('aria-live', 'off');
    expect(timer).toHaveAttribute('aria-label', 'Começa às 14:30');
    expect(timer).toHaveAttribute('data-estado', 'faltam');

    act(() => { vi.advanceTimersByTime(1000); });
    expect(contagem()).toHaveTextContent('Começa em 01:59:59');
    expect(contagem()).toHaveAttribute('aria-label', 'Começa às 14:30');

    act(() => { vi.advanceTimersByTime(60 * MIN); });
    expect(contagem()).toHaveTextContent('Começa em 59:59');
  });

  it('chega ao horário: "Começando agora", depois "Em andamento"', () => {
    vi.setSystemTime(INICIO_MS - 2000);
    render(<ConsultaHojeCard consulta={consulta()} />);
    expect(contagem()).toHaveTextContent('Começa em 00:02');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(contagem()).toHaveTextContent('Começando agora');
    expect(contagem()).toHaveAttribute('data-estado', 'agora');
    act(() => { vi.advanceTimersByTime(5 * MIN); });
    expect(contagem()).toHaveTextContent('Em andamento');
    expect(contagem()).toHaveAttribute('aria-label', 'Em andamento desde 14:30');
  });

  it('consulta já iniciada → "Em andamento"', () => {
    vi.setSystemTime(INICIO_MS + 20 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    expect(contagem()).toHaveTextContent('Em andamento');
    expect(contagem()).toHaveAttribute('data-estado', 'em-andamento');
  });

  it('status EM_ANDAMENTO do backend prevalece sobre o relógio', () => {
    vi.setSystemTime(INICIO_MS - 10 * MIN);
    render(<ConsultaHojeCard consulta={consulta({ status: 'EM_ANDAMENTO' })} />);
    expect(contagem()).toHaveTextContent('Em andamento');
  });

  it('CTA vem de consultaState: link válido → "Entrar na consulta"', () => {
    vi.setSystemTime(INICIO_MS - 60 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    const cta = screen.getByRole('link', { name: 'Entrar na consulta' });
    expect(cta).toHaveAttribute('href', LINK);
    expect(cta).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('consulta-estado')).toHaveTextContent('Pronto para entrar');
  });

  it.each([undefined, '', 'http://meet.jit.si/x', 'javascript:alert(1)'])('link ausente/inválido (%s) → banner, sem CTA', meetLink => {
    vi.setSystemTime(INICIO_MS - 60 * MIN);
    render(<ConsultaHojeCard consulta={consulta({ meetLink: meetLink as string | undefined })} />);
    expect(screen.queryByRole('link', { name: 'Entrar na consulta' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(CODIGO_LINK_INDISPONIVEL);
  });

  it('aba oculta pausa o intervalo; ao voltar, retoma com o horário atualizado', () => {
    vi.setSystemTime(INICIO_MS - 10 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    expect(vi.getTimerCount()).toBe(1);
    expect(contagem()).toHaveTextContent('Começa em 10:00');

    setVisibility('hidden');
    expect(vi.getTimerCount()).toBe(0);
    act(() => { vi.advanceTimersByTime(3 * MIN); });
    expect(contagem()).toHaveTextContent('Começa em 10:00');

    setVisibility('visible');
    expect(vi.getTimerCount()).toBe(1);
    expect(contagem()).toHaveTextContent('Começa em 07:00');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(contagem()).toHaveTextContent('Começa em 06:59');
  });

  it('montado com a aba oculta não cria intervalo até ficar visível', () => {
    visibility = 'hidden';
    vi.setSystemTime(INICIO_MS - 10 * MIN);
    render(<ConsultaHojeCard consulta={consulta()} />);
    expect(vi.getTimerCount()).toBe(0);
    setVisibility('visible');
    expect(vi.getTimerCount()).toBe(1);
  });

  it('unmount limpa o intervalo e o listener', () => {
    vi.setSystemTime(INICIO_MS - 10 * MIN);
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const { unmount } = render(<ConsultaHojeCard consulta={consulta()} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(removeSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    // Voltar a ficar visível depois do unmount não recria o intervalo.
    setVisibility('visible');
    expect(vi.getTimerCount()).toBe(0);
    removeSpy.mockRestore();
  });

  it('data inválida: sem contagem, card ainda renderiza', () => {
    vi.setSystemTime(INICIO_MS);
    render(<ConsultaHojeCard consulta={consulta({ dataHora: 'invalida', data: undefined })} />);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sua consulta hoje' })).toBeInTheDocument();
  });

  describe('dicas de pré-consulta (Fase 2 FE-3)', () => {
    const dicas = () => screen.queryByText('Antes de entrar');

    it.each([59, 60, 0])('ACEITA a %i min do início exibe as dicas', min => {
      vi.setSystemTime(INICIO_MS - min * MIN);
      render(<ConsultaHojeCard consulta={consulta()} />);
      expect(dicas()).toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(3);
    });

    it('já iniciada (EM_ANDAMENTO) exibe', () => {
      vi.setSystemTime(INICIO_MS + 10 * MIN);
      render(<ConsultaHojeCard consulta={consulta({ status: 'EM_ANDAMENTO' })} />);
      expect(dicas()).toBeInTheDocument();
    });

    it('61 min antes não exibe', () => {
      vi.setSystemTime(INICIO_MS - 61 * MIN);
      render(<ConsultaHojeCard consulta={consulta()} />);
      expect(dicas()).not.toBeInTheDocument();
    });

    it.each(['PENDENTE', 'CONCLUIDA', 'CANCELADA'])('%s não exibe', status => {
      vi.setSystemTime(INICIO_MS - 30 * MIN);
      render(<ConsultaHojeCard consulta={consulta({ status } as any)} />);
      expect(dicas()).not.toBeInTheDocument();
    });

    it('aparece quando a contagem cruza 60 min', () => {
      vi.setSystemTime(INICIO_MS - 60 * MIN - 2000);
      render(<ConsultaHojeCard consulta={consulta()} />);
      expect(dicas()).not.toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(dicas()).toBeInTheDocument();
    });
  });
});
