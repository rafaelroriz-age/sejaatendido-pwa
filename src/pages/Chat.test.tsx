import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from './Chat';
import type { ChatSummary } from '../services/api';

const fetchChatsUsuarioMock = vi.fn<() => Promise<ChatSummary[]>>();
const fetchMensagensChatMock = vi.fn<() => Promise<unknown[]>>();
const fetchMinhasConsultasMock = vi.fn<() => Promise<unknown[]>>();
const fetchConsultasMedicoMock = vi.fn<() => Promise<unknown[]>>();
const enviarMensagemMock = vi.fn();

vi.mock('../services/api', () => ({
  fetchChatsUsuario: (...args: unknown[]) => fetchChatsUsuarioMock(...(args as [])),
  fetchMensagensChat: (...args: unknown[]) => fetchMensagensChatMock(...(args as [])),
  enviarMensagem: (...args: unknown[]) => enviarMensagemMock(...args),
  fetchMinhasConsultas: (...args: unknown[]) => fetchMinhasConsultasMock(...(args as [])),
  fetchConsultasMedico: (...args: unknown[]) => fetchConsultasMedicoMock(...(args as [])),
}));

vi.mock('../storage/localStorage', () => ({
  getUser: vi.fn().mockResolvedValue({ id: 'paciente-1', tipo: 'PACIENTE', nome: 'Paciente Teste' }),
}));

describe('Chat - atalho de WhatsApp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    fetchChatsUsuarioMock.mockReset();
    fetchMensagensChatMock.mockReset();
    fetchMinhasConsultasMock.mockReset();
    fetchConsultasMedicoMock.mockReset();

    fetchMensagensChatMock.mockResolvedValue([]);
    fetchMinhasConsultasMock.mockResolvedValue([]);
    fetchConsultasMedicoMock.mockResolvedValue([]);
  });

  it('abre wa.me com o telefone da outra parte quando disponível no chat', async () => {
    fetchChatsUsuarioMock.mockResolvedValue([
      {
        chatId: 'chat-1',
        consultaId: 'consulta-1',
        outraParte: { id: 'medico-1', nome: 'Dr. Carlos', telefone: '+55 (11) 99999-8888' },
      },
    ]);

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <MemoryRouter>
        <Chat />
      </MemoryRouter>,
    );

    const conversa = await screen.findByText('Dr. Carlos');
    await userEvent.click(conversa);

    const btnWhatsapp = await screen.findByRole('button', { name: /abrir conversa no whatsapp/i });
    expect(btnWhatsapp).toBeEnabled();

    await userEvent.click(btnWhatsapp);

    expect(openSpy).toHaveBeenCalledTimes(1);
    const calledUrl = openSpy.mock.calls[0]?.[0] as string;
    expect(calledUrl).toContain('https://wa.me/5511999998888');
    expect(calledUrl).toContain('?text=');
  });

  it('usa telefone da consulta como fallback quando o chat nao traz telefone', async () => {
    fetchChatsUsuarioMock.mockResolvedValue([
      {
        chatId: 'chat-2',
        consultaId: 'consulta-2',
        outraParte: { id: 'medico-2', nome: 'Dra. Ana' },
      },
    ]);

    fetchMinhasConsultasMock.mockResolvedValue([
      {
        id: 'consulta-2',
        medico: { usuario: { telefone: '11977776666' } },
      },
    ]);

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <MemoryRouter>
        <Chat />
      </MemoryRouter>,
    );

    const conversa = await screen.findByText('Dra. Ana');
    await userEvent.click(conversa);

    const btnWhatsapp = await screen.findByRole('button', { name: /abrir conversa no whatsapp/i });
    await waitFor(() => expect(btnWhatsapp).toBeEnabled());

    await userEvent.click(btnWhatsapp);

    const calledUrl = openSpy.mock.calls[0]?.[0] as string;
    expect(calledUrl).toContain('https://wa.me/5511977776666');
  });

  it('abre a conversa e expõe o link da reunião diretamente no chat quando a consulta já possui meetLink', async () => {
    fetchChatsUsuarioMock.mockResolvedValue([
      {
        chatId: 'chat-3',
        consultaId: 'consulta-3',
        outraParte: { id: 'medico-3', nome: 'Dr. João' },
      },
    ]);

    fetchMinhasConsultasMock.mockResolvedValue([
      {
        id: 'consulta-3',
        status: 'ACEITA',
        meetLink: 'https://meet.google.com/consulta-3',
        medico: { usuario: { telefone: '11933334444' } },
      },
    ]);

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <MemoryRouter initialEntries={['/chat?consultaId=consulta-3']}>
        <Chat />
      </MemoryRouter>,
    );

    const btnReuniao = await screen.findByRole('button', { name: /abrir reunião/i });
    expect(btnReuniao).toBeEnabled();

    await userEvent.click(btnReuniao);

    expect(openSpy).toHaveBeenCalledWith('https://meet.google.com/consulta-3', '_blank', 'noopener,noreferrer');
  });
});

describe('Chat - consulta encerrada', () => {
  beforeEach(() => {
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    enviarMensagemMock.mockReset();
    fetchMensagensChatMock.mockResolvedValue([]);
    fetchMinhasConsultasMock.mockResolvedValue([]);
    fetchConsultasMedicoMock.mockResolvedValue([]);
    fetchChatsUsuarioMock.mockResolvedValue([
      { chatId: 'chat-1', consultaId: 'consulta-1', outraParte: { id: 'medico-1', nome: 'Dr. Carlos' } },
    ]);
  });

  it('409 ao enviar troca o campo de mensagem por um aviso de consulta encerrada', async () => {
    enviarMensagemMock.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { erro: 'Esta consulta foi encerrada; não é possível enviar mensagens' } },
    });

    render(
      <MemoryRouter>
        <Chat />
      </MemoryRouter>,
    );

    await userEvent.click(await screen.findByText('Dr. Carlos'));
    await userEvent.type(await screen.findByRole('textbox', { name: /mensagem/i }), 'Oi');
    await userEvent.click(screen.getByRole('button', { name: /enviar mensagem/i }));

    expect(await screen.findByText(/esta consulta foi encerrada; não é possível enviar novas mensagens/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /mensagem/i })).not.toBeInTheDocument();
  });

  it('botão "Enviar mensagem" é acessível por nome e aciona o envio com Enter (item 1.4)', async () => {
    enviarMensagemMock.mockResolvedValue({ id: 'm-1', texto: 'Olá', remetente: { id: 'paciente-1' }, criadoEm: '2026-11-18T12:00:00Z' });
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <Chat />
      </MemoryRouter>,
    );

    await user.click(await screen.findByText('Dr. Carlos'));
    await user.type(await screen.findByRole('textbox', { name: 'Mensagem' }), 'Olá');

    const enviar = screen.getByRole('button', { name: 'Enviar mensagem' });
    enviar.focus();
    await user.keyboard('{Enter}');

    expect(enviarMensagemMock).toHaveBeenCalledTimes(1);
  });
});

// SA121 (sejaatendido-pwa, contrato C1): o backend exige `destinatarioId` (id de USUÁRIO da
// outra parte) no envio, e a lista de chats real não traz `outraParte`. O id sai da consulta.
describe('Chat - destinatário do envio', () => {
  // Formato que normalizeChatSummary produz para a resposta real (sem outraParte).
  const chatSemOutraParte: ChatSummary = { chatId: 'consulta-1', consultaId: 'consulta-1', outraParte: { id: '', nome: 'Conversa' } };

  beforeEach(() => {
    Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    enviarMensagemMock.mockReset();
    fetchMensagensChatMock.mockResolvedValue([]);
    fetchConsultasMedicoMock.mockResolvedValue([]);
    fetchChatsUsuarioMock.mockResolvedValue([chatSemOutraParte]);
    enviarMensagemMock.mockResolvedValue({ id: 'm-1', texto: 'Olá', remetente: { id: 'paciente-1' }, criadoEm: '2026-11-30T12:00:00Z' });
  });

  it('paciente envia para o usuário do médico da consulta', async () => {
    fetchMinhasConsultasMock.mockResolvedValue([
      { id: 'consulta-1', status: 'ACEITA', medico: { id: 'med-1', usuarioId: 'usuario-medico-1', usuario: { id: 'usuario-medico-1', nome: 'Dr. X' } } },
    ]);
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/chat?consultaId=consulta-1']}>
        <Chat />
      </MemoryRouter>,
    );

    const caixa = await screen.findByRole('textbox', { name: 'Mensagem' });
    await waitFor(() => expect(fetchMinhasConsultasMock).toHaveBeenCalled());
    await user.type(caixa, 'Olá');
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    await waitFor(() => expect(enviarMensagemMock).toHaveBeenCalledWith('consulta-1', 'Olá', 'usuario-medico-1'));
  });

  it('sem destinatário conhecido não envia (evita o 400 do backend) e mantém o texto', async () => {
    fetchMinhasConsultasMock.mockResolvedValue([]);
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/chat?consultaId=consulta-1']}>
        <Chat />
      </MemoryRouter>,
    );

    const caixa = await screen.findByRole('textbox', { name: 'Mensagem' });
    await waitFor(() => expect(fetchMinhasConsultasMock).toHaveBeenCalled());
    await user.type(caixa, 'Olá');
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(enviarMensagemMock).not.toHaveBeenCalled();
    expect(caixa).toHaveValue('Olá');
  });
});
