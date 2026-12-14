import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import Earnings from './Earnings';
import RepasseDetail from './RepasseDetail';
import type { Consulta, Repasse, SaldoMedico } from '../services/api';

const m = {
  saldo: vi.fn(),
  repasses: vi.fn(),
  consultas: vi.fn(),
  bancarios: vi.fn(),
  byId: vi.fn(),
};

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    fetchSaldoMedico: (...a: unknown[]) => m.saldo(...a),
    fetchRepasses: (...a: unknown[]) => m.repasses(...a),
    fetchConsultasMedico: (...a: unknown[]) => m.consultas(...a),
    fetchDadosBancarios: (...a: unknown[]) => m.bancarios(...a),
    fetchRepasseById: (...a: unknown[]) => m.byId(...a),
    solicitarRepasseImediato: vi.fn(),
  };
});

const CPF = '12345678901';

function repasseComChave(overrides: Partial<Repasse> = {}): Repasse {
  return {
    id: 'repasse-001',
    periodo: '01/06/2026 - 07/06/2026',
    valor: 150,
    status: 'pendente',
    data_repasse: '2026-06-08T12:00:00.000Z',
    chave_pix_destino: CPF,
    ...overrides,
  } as Repasse;
}

describe('RepasseDetail: revelar/ocultar chave Pix', () => {
  beforeEach(() => {
    m.byId.mockReset();
    m.byId.mockImplementation(async () => repasseComChave());
  });

  it('começa mascarada e alterna entre máscara e valor completo com aria-pressed', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/repasse/repasse-001', state: { repasse: repasseComChave() } }]}>
        <Routes>
          <Route path="/repasse/:id" element={<RepasseDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('123***901')).toBeTruthy();
    expect(screen.queryByText(CPF)).toBeNull();

    const botao = screen.getByRole('button', { name: 'Mostrar chave' });
    expect(botao.getAttribute('type')).toBe('button');
    expect(botao.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(botao);
    expect(screen.getByText(CPF)).toBeTruthy();
    expect(screen.queryByText('123***901')).toBeNull();

    const ocultar = screen.getByRole('button', { name: 'Ocultar chave' });
    expect(ocultar.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(ocultar);
    expect(screen.getByText('123***901')).toBeTruthy();
    expect(screen.queryByText(CPF)).toBeNull();
  });

  it('volta a mascarar após desmontar a tela e retornar ao mesmo repasse', () => {
    function Sair() {
      const navigate = useNavigate();
      return <button type="button" onClick={() => navigate('/outra')}>sair</button>;
    }
    function Voltar() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate('/repasse/repasse-001', { state: { repasse: repasseComChave() } })}>
          voltar
        </button>
      );
    }

    render(
      <MemoryRouter initialEntries={[{ pathname: '/repasse/repasse-001', state: { repasse: repasseComChave() } }]}>
        <Routes>
          <Route path="/repasse/:id" element={<><RepasseDetail /><Sair /></>} />
          <Route path="/outra" element={<Voltar />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar chave' }));
    expect(screen.getByText(CPF)).toBeTruthy();

    // Desmonta a tela (rota diferente) e volta ao mesmo repasse: nova montagem.
    fireEvent.click(screen.getByRole('button', { name: 'sair' }));
    fireEvent.click(screen.getByRole('button', { name: 'voltar' }));

    expect(screen.getByText('123***901')).toBeTruthy();
    expect(screen.queryByText(CPF)).toBeNull();
    expect(screen.getByRole('button', { name: 'Mostrar chave' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('não mostra o botão quando o repasse não tem chave Pix', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/repasse/repasse-001', state: { repasse: repasseComChave({ chave_pix_destino: undefined }) } }]}>
        <Routes>
          <Route path="/repasse/:id" element={<RepasseDetail />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('---')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mostrar chave' })).toBeNull();
  });
});

describe('Earnings: semana no fuso de São Paulo com relógio falso', () => {
  const saldo: SaldoMedico = {
    saldo_a_liberar: 0,
    saldo_pendente: 0,
    ganhos_hoje: 0,
    proximo_repasse: '2026-06-15',
    ganhos_semana: [0, 0, 0, 0, 0, 0, 80],
  } as SaldoMedico;

  function consulta(id: string, dataHora: string, pacienteNome: string): Consulta {
    return { id, medicoId: 'm1', pacienteId: 'p1', dataHora, status: 'CONCLUIDA', pacienteNome, valor: 10000 } as Consulta;
  }

  beforeEach(() => {
    // 02:30Z de 15/06 = 23:30 de domingo 14/06 em São Paulo.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T02:30:00.000Z'));
    m.saldo.mockReset().mockResolvedValue(saldo);
    m.repasses.mockReset().mockResolvedValue([]);
    m.bancarios.mockReset().mockResolvedValue({ chavePix: '12345678901' });
    m.consultas.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function renderEarnings() {
    return render(
      <MemoryRouter>
        <Earnings />
      </MemoryRouter>,
    );
  }

  it('o dia destacado no gráfico é domingo (horário de SP), não segunda (UTC)', async () => {
    m.consultas.mockResolvedValue([]);
    renderEarnings();

    const grafico = await screen.findByRole('img', { name: /Ganhos por dia da semana/ });
    const dom = within(grafico).getByText('Dom');
    const seg = within(grafico).getByText('Seg');
    expect(dom.style.fontWeight).toBe('700');
    expect(seg.style.fontWeight).toBe('600');
  });

  it('atribui consultas à semana seg–dom de SP: domingo 22:00 entra, segunda 01:00 (próxima semana) fica de fora', async () => {
    m.consultas.mockResolvedValue([
      consulta('c-dom', '2026-06-15T01:00:00.000Z', 'Consulta Domingo Noite'), // dom 14/06 22:00 SP
      consulta('c-seg', '2026-06-15T04:00:00.000Z', 'Consulta Segunda Seguinte'), // seg 15/06 01:00 SP
      consulta('c-ant', '2026-06-08T02:30:00.000Z', 'Consulta Semana Anterior'), // dom 07/06 23:30 SP
      consulta('c-seg-ini', '2026-06-08T03:00:00.000Z', 'Consulta Segunda Inicio'), // seg 08/06 00:00 SP
    ]);
    renderEarnings();

    await screen.findByText('Consulta Domingo Noite');
    expect(screen.getByText('Consulta Segunda Inicio')).toBeTruthy();
    expect(screen.queryByText('Consulta Segunda Seguinte')).toBeNull();
    expect(screen.queryByText('Consulta Semana Anterior')).toBeNull();
  });
});
