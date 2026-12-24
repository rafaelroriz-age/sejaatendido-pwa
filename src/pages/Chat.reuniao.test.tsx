import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from './Chat';

const fetchChatsUsuarioMock = vi.fn();
const fetchMensagensChatMock = vi.fn();
const fetchMinhasConsultasMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchChatsUsuario: (...a: unknown[]) => fetchChatsUsuarioMock(...a),
  fetchMensagensChat: (...a: unknown[]) => fetchMensagensChatMock(...a),
  enviarMensagem: vi.fn(),
  fetchMinhasConsultas: (...a: unknown[]) => fetchMinhasConsultasMock(...a),
  fetchConsultasMedico: vi.fn().mockResolvedValue([]),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'p1', tipo: 'PACIENTE', nome: 'Paciente' }),
}));

async function abrirChat() {
  render(
    <MemoryRouter>
      <Chat />
    </MemoryRouter>,
  );
  await userEvent.click(await screen.findByText('Dr. Carlos'));
  await screen.findByRole('button', { name: /abrir conversa no whatsapp/i });
}

function cenario(status: string, meetLink: string | undefined, mensagens: unknown[] = []) {
  fetchChatsUsuarioMock.mockResolvedValue([
    { chatId: 'c1', consultaId: 'k1', outraParte: { id: 'm1', nome: 'Dr. Carlos' } },
  ]);
  fetchMensagensChatMock.mockResolvedValue(mensagens);
  fetchMinhasConsultasMock.mockResolvedValue([{ id: 'k1', status, meetLink }]);
}

describe('Chat - botão Reunião segue a regra do CTA', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  });

  it('aparece e abre com status ACEITA e link https', async () => {
    cenario('ACEITA', 'https://meet.google.com/sala');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await abrirChat();
    await userEvent.click(await screen.findByRole('button', { name: /abrir reunião/i }));
    expect(openSpy.mock.calls[0]?.[0]).toBe('https://meet.google.com/sala');
  });

  it('não aparece com link http', async () => {
    cenario('EM_ANDAMENTO', 'http://meet.jit.si/sala');
    await abrirChat();
    expect(screen.queryByRole('button', { name: /abrir reunião/i })).toBeNull();
  });

  it('não aparece com status PENDENTE', async () => {
    cenario('PENDENTE', 'https://meet.google.com/sala');
    await abrirChat();
    expect(screen.queryByRole('button', { name: /abrir reunião/i })).toBeNull();
  });

  it('não aparece com CONCLUIDA mesmo com link na mensagem', async () => {
    cenario('CONCLUIDA', undefined, [
      { id: 'a', texto: 'Entre: https://meet.google.com/abc', remetente: { id: 'm1' }, criadoEm: new Date().toISOString() },
    ]);
    await abrirChat();
    expect(screen.queryByRole('button', { name: /abrir reunião/i })).toBeNull();
  });

  it('ignora link http de mensagem e usa o https da consulta', async () => {
    cenario('ACEITA', 'https://meet.google.com/ok', [
      { id: 'a', texto: 'http://meet.example/x', remetente: { id: 'm1' }, criadoEm: new Date().toISOString() },
    ]);
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await abrirChat();
    await userEvent.click(await screen.findByRole('button', { name: /abrir reunião/i }));
    expect(openSpy.mock.calls[0]?.[0]).toBe('https://meet.google.com/ok');
  });
});
