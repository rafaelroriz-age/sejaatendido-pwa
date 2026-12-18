import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DoctorDashboard from './DoctorDashboard';

// FE-02 (sejaatendido-pwa, SA35): estados unificados e meetLink no Dashboard do médico.

const fetchConsultasMock = vi.fn();
const updateConsultaMock = vi.fn();
const informarLinkSalaMock = vi.fn();
const navigateMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchConsultasMedico: (...a: unknown[]) => fetchConsultasMock(...a),
  fetchCrmStatus: vi.fn().mockResolvedValue({ crmCartaoValidado: true, status: 'APROVADO' }),
  updateConsultaMedico: (...a: unknown[]) => updateConsultaMock(...a),
  informarLinkSala: (...a: unknown[]) => informarLinkSalaMock(...a),
  registrarPresenca: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'm1', nome: 'Dra. Teste' }),
  clearAuthSession: vi.fn(),
}));
vi.mock('../utils/errorHandler', () => ({ showErrorAlert: vi.fn(), handleApiError: () => 'erro da API' }));
vi.mock('../utils/dialog', () => ({ confirmDialog: vi.fn().mockResolvedValue(true), alertDialog: vi.fn() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

const LINK = 'https://meet.google.com/SejaAtendido-xyz';

function consulta(overrides: Record<string, unknown>) {
  return { id: 'c1', status: 'PENDENTE', dataHora: '2099-01-01T15:00:00.000Z', pacienteNome: 'Ana', ...overrides };
}

async function renderCom(c: Record<string, unknown>) {
  fetchConsultasMock.mockResolvedValue([c]);
  render(<MemoryRouter><DoctorDashboard /></MemoryRouter>);
  await screen.findAllByText('Ana');
}

describe('DoctorDashboard: estados e CTA de entrada (FE-02)', () => {
  beforeEach(() => {
    fetchConsultasMock.mockReset();
    updateConsultaMock.mockReset().mockResolvedValue({});
    informarLinkSalaMock.mockReset().mockResolvedValue({});
    navigateMock.mockReset();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it.each([
    ['PENDENTE', 'Aguardando aceite', /aguardando o seu aceite/i],
    ['ACEITA', 'Pronto para entrar', /pronto para entrar/i],
    ['EM_ANDAMENTO', 'Em andamento', /atender o paciente/i],
    ['CONCLUIDA', 'Concluída', /consulta finalizada/i],
  ])('%s exibe selo e orientação do médico', async (status, rotulo, orientacao) => {
    await renderCom(consulta({ status, meetLink: LINK }));
    expect(screen.getByTestId('consulta-estado')).toHaveTextContent(rotulo);
    expect(screen.getByTestId('consulta-orientacao')).toHaveTextContent(orientacao);
  });

  it.each(['ACEITA', 'EM_ANDAMENTO'])('%s com link https: CTA único, sem "Ver Consulta" e sem alerta', async status => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderCom(consulta({ status, meetLink: LINK }));
    expect(screen.getAllByText('Entrar na consulta')).toHaveLength(1);
    const link = screen.getByRole('link', { name: 'Entrar na consulta' });
    expect(link).toHaveAttribute('href', LINK);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('button', { name: 'Ver Consulta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(link);
    expect(open).toHaveBeenCalledWith(LINK, '_blank', 'noopener,noreferrer');
  });

  it.each([
    ['http:', 'http://meet.jit.si/x'],
    ['vazio', ''],
    ['ausente', undefined],
  ])('ACEITA com link %s: sem CTA, campo para o médico informar a sala, chat como alternativa', async (_n, meetLink) => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderCom(consulta({ id: 'c-9', status: 'ACEITA', meetLink }));
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Link da videochamada')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver Consulta' }));
    expect(navigateMock).toHaveBeenCalledWith('/chat?consultaId=c-9');
    expect(open).not.toHaveBeenCalled();
  });

  it('médico cola o link do Meet e salva: chama a API e o CTA aparece', async () => {
    await renderCom(consulta({ id: 'c-5', status: 'ACEITA', meetLink: undefined }));
    fireEvent.change(screen.getByLabelText('Link da videochamada'), { target: { value: LINK } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); });
    expect(informarLinkSalaMock).toHaveBeenCalledWith('c-5', LINK);
    expect(await screen.findByRole('link', { name: 'Entrar na consulta' })).toHaveAttribute('href', LINK);
    expect(screen.getByRole('button', { name: 'Trocar link' })).toBeInTheDocument();
  });

  it('link de serviço não aceito (Jitsi): não chama a API e explica', async () => {
    await renderCom(consulta({ id: 'c-6', status: 'ACEITA', meetLink: undefined }));
    fireEvent.change(screen.getByLabelText('Link da videochamada'), { target: { value: 'https://meet.jit.si/sala' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); });
    expect(informarLinkSalaMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Google Meet, Zoom/);
  });

  it('CONCLUIDA com link: sem CTA e sem banner', async () => {
    await renderCom(consulta({ status: 'CONCLUIDA', meetLink: LINK }));
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('PENDENTE mantém Confirmar/Recusar e não mostra CTA nem banner', async () => {
    await renderCom(consulta({ status: 'PENDENTE', meetLink: LINK }));
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recusar' })).toBeInTheDocument();
    expect(screen.queryByText('Entrar na consulta')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('polling silencioso troca o banner pelo CTA quando o link chega e pula aba oculta', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await renderCom(consulta({ status: 'ACEITA', meetLink: undefined }));
    expect(screen.getByLabelText('Link da videochamada')).toBeInTheDocument();
    expect(fetchConsultasMock).toHaveBeenCalledTimes(1);

    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(fetchConsultasMock).toHaveBeenCalledTimes(1);

    vis.mockReturnValue('visible');
    fetchConsultasMock.mockResolvedValue([consulta({ status: 'ACEITA', meetLink: LINK })]);
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(fetchConsultasMock).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('link', { name: 'Entrar na consulta' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
