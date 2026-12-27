import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import type { Consulta } from '../services/api';

// FE-01 (sejaatendido-pwa, SA35): estados unificados e meetLink no Dashboard do paciente.

const fetchMinhasConsultasMock = vi.fn<() => Promise<Consulta[]>>();

vi.mock('../services/api', () => ({
  fetchMinhasConsultas: () => fetchMinhasConsultasMock(),
  cancelConsulta: vi.fn(),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  sendFrontendTelemetryEvent: vi.fn().mockResolvedValue(undefined),
  testarNotificacaoWhatsapp: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', nome: 'Paciente Teste' }),
  clearAuthSession: vi.fn(),
}));

const LINK = 'https://meet.google.com/SejaAtendido-abc123';

function consulta(overrides: Partial<Consulta>): Consulta {
  return {
    id: 'consulta-1',
    medicoId: 'medico-1',
    pacienteId: 'paciente-1',
    dataHora: '2099-07-20T18:00:00.000Z',
    status: 'PENDENTE',
    medico: { usuario: { nome: 'Dr. Teste' } } as any,
    ...overrides,
  } as Consulta;
}

async function renderCom(c: Consulta) {
  fetchMinhasConsultasMock.mockResolvedValue([c]);
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  await screen.findByText('Dr. Teste');
}

describe('Dashboard paciente: estados e CTA de entrada (FE-01)', () => {
  beforeEach(() => fetchMinhasConsultasMock.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['PENDENTE', 'Aguardando aceite', /aguardando aceite do médico/i],
    ['ACEITA', 'Pronto para entrar', /pronto para entrar/i],
    ['EM_ANDAMENTO', 'Em andamento', /consulta iniciada/i],
    ['CONCLUIDA', 'Concluída', /consulta finalizada/i],
  ])('%s exibe selo e orientação', async (status, rotulo, orientacao) => {
    await renderCom(consulta({ status, meetLink: LINK }));
    expect(screen.getByTestId('consulta-estado')).toHaveTextContent(rotulo);
    expect(screen.getByTestId('consulta-orientacao')).toHaveTextContent(orientacao);
  });

  it.each(['ACEITA', 'EM_ANDAMENTO'])('%s com link https: um único CTA, nova aba, sem alerta', async status => {
    await renderCom(consulta({ status, meetLink: LINK }));
    const ctas = screen.getAllByText('Entrar na consulta');
    expect(ctas).toHaveLength(1);
    const link = screen.getByRole('link', { name: 'Entrar na consulta' });
    expect(link).toHaveAttribute('href', LINK);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/abrir chat da consulta/i)).not.toBeInTheDocument();
  });

  it('clique abre a sala via openExternal (noopener,noreferrer)', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderCom(consulta({ status: 'ACEITA', meetLink: LINK }));
    fireEvent.click(screen.getByRole('link', { name: 'Entrar na consulta' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(LINK, '_blank', 'noopener,noreferrer');
  });

  it.each([
    ['http:', 'http://meet.jit.si/x'],
    ['vazio', ''],
    ['ausente', undefined],
    ['javascript:', 'javascript:alert(1)'],
    ['texto solto', 'sala 12'],
  ])('ACEITA com link %s: sem CTA, banner com código e suporte', async (_n, meetLink) => {
    await renderCom(consulta({ id: 'c-77', status: 'ACEITA', meetLink: meetLink as string | undefined }));
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('O médico ainda não informou o link da videochamada. Você recebe um aviso por e-mail e WhatsApp quando ele chegar.');
    expect(alerta).toHaveTextContent('CONSULTA_LINK_INDISPONIVEL');
    const suporte = within(alerta).getByRole('link', { name: /falar com o suporte/i });
    expect(suporte.getAttribute('href')).toMatch(/^mailto:contato@sejaatendido\.api\.br\?subject=/);
    expect(decodeURIComponent(suporte.getAttribute('href') ?? '')).toContain('CONSULTA_LINK_INDISPONIVEL - consulta c-77');
    // O chat continua como alternativa ao link.
    expect(screen.getByRole('button', { name: /abrir chat da consulta/i })).toBeInTheDocument();
  });

  it('EM_ANDAMENTO sem link também mostra o banner', async () => {
    await renderCom(consulta({ status: 'EM_ANDAMENTO', meetLink: undefined }));
    expect(screen.getByRole('alert')).toHaveTextContent('CONSULTA_LINK_INDISPONIVEL');
  });

  it.each([
    ['CONCLUIDA com link', 'CONCLUIDA', LINK],
    ['CONCLUIDA sem link', 'CONCLUIDA', undefined],
    ['PENDENTE com link', 'PENDENTE', LINK],
    ['PENDENTE sem link', 'PENDENTE', undefined],
  ])('%s: sem CTA e sem banner', async (_n, status, meetLink) => {
    await renderCom(consulta({ status, meetLink }));
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    expect(screen.queryByText(/CONSULTA_LINK_INDISPONIVEL/)).not.toBeInTheDocument();
  });

  it('status desconhecido (CANCELADA) mantém o Badge e não mostra CTA nem banner', async () => {
    await renderCom(consulta({ status: 'CANCELADA', meetLink: LINK }));
    expect(screen.getByText('Cancelada')).toBeInTheDocument();
    expect(screen.queryByTestId('consulta-estado')).not.toBeInTheDocument();
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
