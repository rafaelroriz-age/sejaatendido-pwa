import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import Earnings from './Earnings';
import RepasseDetail from './RepasseDetail';
import RepasseStatusBadge from '../components/RepasseStatusBadge';
import { toSaoPauloYmd } from '../utils/datetime';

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

const saldo = { saldo_a_liberar: 0, saldo_pendente: 0, ganhos_hoje: 0, proximo_repasse: '2026-05-15', ganhos_semana: [0, 1234.5, 0, 0, 0, 0, 0] };

function renderEarnings() {
  return render(<MemoryRouter><Earnings /></MemoryRouter>);
}

describe('Earnings — erros distintos de "sem dados" (sejaatendido-pwa)', () => {
  beforeEach(() => {
    Object.values(m).forEach(f => f.mockReset());
    m.saldo.mockResolvedValue(saldo);
    m.repasses.mockResolvedValue([]);
    m.consultas.mockResolvedValue([]);
    m.bancarios.mockResolvedValue({ chavePix: 'abc' });
  });

  it('gráfico tem role=img com aria-label descritivo e valores em formatBRL', async () => {
    renderEarnings();
    const chart = await screen.findByRole('img');
    expect(chart.getAttribute('aria-label')).toContain('Ter R$ 1.234,50');
    expect(screen.getAllByText('R$ 1.234,50').length).toBeGreaterThan(0);
  });

  it('falha em fetchDadosBancarios mostra alerta de erro, não "sem dados bancários"', async () => {
    m.bancarios.mockRejectedValue(new Error('x'));
    renderEarnings();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('dados bancários');
    expect(screen.queryByText('Dados bancários não cadastrados')).toBeNull();
  });

  it('falha em fetchRepasses e fetchConsultasMedico mostra alerta de erro', async () => {
    m.repasses.mockRejectedValue(new Error('x'));
    m.consultas.mockRejectedValue(new Error('y'));
    renderEarnings();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('histórico de repasses');
    expect(alert.textContent).toContain('consultas da semana');
  });

  it('sem erros e sem chave Pix: mostra "não cadastrados", sem alerta', async () => {
    m.bancarios.mockResolvedValue({});
    renderEarnings();
    expect(await screen.findByText('Dados bancários não cadastrados')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('chevron do histórico é ícone aria-hidden, não caractere', async () => {
    m.repasses.mockResolvedValue([{ id: 'r1', periodo: 'P', valor: 10, status: 'concluido', data_repasse: '2026-05-10T00:00:00Z' }]);
    const { container } = renderEarnings();
    fireEventHistorico();
    await waitFor(() => expect(screen.getByText('Concluído')).toBeInTheDocument());
    expect(container.textContent).not.toContain('›');
    expect(container.querySelector('button svg[aria-hidden="true"]')).not.toBeNull();
  });
});

function fireEventHistorico() {
  const tab = screen.getByRole('button', { name: 'Histórico' });
  tab.click();
}

describe('RepasseDetail (sejaatendido-pwa)', () => {
  function renderDetail() {
    return render(
      <MemoryRouter initialEntries={['/repasse/r1']}>
        <Routes><Route path="/repasse/:id" element={<RepasseDetail />} /></Routes>
      </MemoryRouter>,
    );
  }

  it('valor ausente mostra "—", nunca R$ 0,00', async () => {
    m.byId.mockResolvedValue({ id: 'r1', periodo: 'P', status: 'pendente' });
    renderDetail();
    expect(await screen.findByText('—')).toBeInTheDocument();
    expect(screen.queryByText('R$ 0,00')).toBeNull();
  });

  it('mostra o valor da consulta e o que foi descontado; sem comprovante não há botão', async () => {
    m.byId.mockResolvedValue({ id: 'r1', periodo: 'P', valor: 87.02, valor_consulta: 100, descontos: 12.98, status: 'concluido' });
    renderDetail();
    expect(await screen.findByText('Valor da consulta')).toBeInTheDocument();
    expect(screen.getByText(/^-\s*R\$\s*12,98$/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver comprovante' })).toBeNull();
  });

  it('comprovante abre com noopener,noreferrer', async () => {
    m.byId.mockResolvedValue({ id: 'r1', periodo: 'P', valor: 5, status: 'concluido', comprovante_url: 'https://x.example/c.pdf' });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderDetail();
    (await screen.findByRole('button', { name: 'Ver comprovante' })).click();
    expect(open).toHaveBeenCalledWith('https://x.example/c.pdf', '_blank', 'noopener,noreferrer');
  });
});

describe('RepasseStatusBadge compartilhado', () => {
  it('renderiza o mesmo rótulo nos dois tamanhos', () => {
    const { rerender } = render(<RepasseStatusBadge status="processando" size="sm" />);
    expect(screen.getByText('Processando')).toBeInTheDocument();
    rerender(<RepasseStatusBadge status="processando" size="lg" />);
    expect(screen.getByText('Processando')).toBeInTheDocument();
    rerender(<RepasseStatusBadge status="desconhecido" />);
    expect(screen.getByText('Pendente')).toBeInTheDocument();
  });
});

describe('toSaoPauloYmd', () => {
  it('usa o dia civil de São Paulo', () => {
    expect(toSaoPauloYmd('2026-06-10T02:30:00.000Z')).toBe('2026-06-09');
    expect(toSaoPauloYmd('2026-06-10T03:00:00.000Z')).toBe('2026-06-10');
    expect(toSaoPauloYmd(undefined)).toBeNull();
    expect(toSaoPauloYmd('lixo')).toBeNull();
  });
});
