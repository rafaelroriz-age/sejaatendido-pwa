import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationPreferences from './NotificationPreferences';

const testarNotificacaoWhatsappMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchPreferenciasNotificacao: vi.fn().mockResolvedValue({
    pushEnabled: false, emailEnabled: false, whatsappEnabled: true, whatsappNumber: '11999999999',
    confirmacaoAgendamento: true, lembrete24h: true, lembrete1h: true,
    cancelamentos: true, prescricoes: true,
  }),
  fetchPerfil: vi.fn().mockResolvedValue({ telefone: '11999999999' }),
  registerPushToken: vi.fn(),
  savePreferenciasNotificacao: vi.fn(),
  testarNotificacaoWhatsapp: (...args: unknown[]) => testarNotificacaoWhatsappMock(...args),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'u1', tipo: 'PACIENTE' }),
}));

describe('NotificationPreferences — falha do teste de WhatsApp (sem citar SALVY)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    testarNotificacaoWhatsappMock.mockReset();
  });

  it('exibe orientação genérica e não cita SALVY nem o backend quando o teste falha', async () => {
    testarNotificacaoWhatsappMock.mockRejectedValue(new Error('falha de rede'));

    render(<MemoryRouter><NotificationPreferences /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /enviar mensagem de teste/i }));

    const alerta = await screen.findByRole('alert');
    const texto = alerta.textContent ?? '';

    await waitFor(() => expect(testarNotificacaoWhatsappMock).toHaveBeenCalledTimes(1));
    expect(texto).toMatch(/^Não foi possível enviar a mensagem de teste\. /);
    expect(texto).toContain('Erro inesperado. Verifique sua conexão.');
    expect(texto).toContain('Verifique se a sessão está ativa e se o número está no formato correto');
    expect(texto).toContain('tente novamente mais tarde ou fale com o suporte (contato@sejaatendido.api.br)');
    expect(texto).not.toMatch(/salvy/i);
    expect(texto).not.toMatch(/backend/i);
  });
});
