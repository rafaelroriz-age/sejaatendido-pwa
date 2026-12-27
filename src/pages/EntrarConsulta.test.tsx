import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EntrarConsulta from './EntrarConsulta';

const minhasMock = vi.fn();
const medicoMock = vi.fn();
const presencaMock = vi.fn();
const sessaoMock = vi.fn();
vi.mock('../services/api', () => ({
  fetchMinhasConsultas: (...a: unknown[]) => minhasMock(...a),
  fetchConsultasMedico: (...a: unknown[]) => medicoMock(...a),
  registrarPresenca: (...a: unknown[]) => presencaMock(...a),
}));
vi.mock('../storage/localStorage', () => ({ getAuthSession: () => sessaoMock() }));

const LINK = 'https://meet.google.com/abc-defg-hij';

function abrir(id = 'c1') {
  render(
    <MemoryRouter initialEntries={[`/consulta/${id}/entrar`]}>
      <Routes><Route path="/consulta/:id/entrar" element={<EntrarConsulta />} /></Routes>
    </MemoryRouter>,
  );
}

// Link das mensagens com o controle de ausência ligado: registra a presença e abre a sala.
describe('EntrarConsulta', () => {
  const assign = vi.fn();
  beforeEach(() => {
    [minhasMock, medicoMock, presencaMock, sessaoMock, assign].forEach((m) => m.mockReset());
    presencaMock.mockResolvedValue(undefined);
    vi.stubGlobal('location', { ...window.location, assign });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('paciente: registra a presença e abre a sala do médico', async () => {
    sessaoMock.mockResolvedValue({ token: 't', user: { tipo: 'PACIENTE' } });
    minhasMock.mockResolvedValue([{ id: 'c1', status: 'ACEITA', meetLink: LINK }]);
    abrir();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(LINK));
    expect(presencaMock).toHaveBeenCalledWith('c1');
    expect(medicoMock).not.toHaveBeenCalled();
  });

  it('médico: usa a lista do médico', async () => {
    sessaoMock.mockResolvedValue({ token: 't', user: { tipo: 'MEDICO' } });
    medicoMock.mockResolvedValue([{ id: 'c1', status: 'ACEITA', meetLink: LINK }]);
    abrir();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(LINK));
  });

  it('sem link do médico: explica e não abre nada', async () => {
    sessaoMock.mockResolvedValue({ token: 't', user: { tipo: 'PACIENTE' } });
    minhasMock.mockResolvedValue([{ id: 'c1', status: 'ACEITA', meetLink: undefined }]);
    abrir();
    expect(await screen.findByText(/ainda não informou o link/)).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
    expect(presencaMock).not.toHaveBeenCalled();
  });

  it('consulta de outra conta: não encontrada', async () => {
    sessaoMock.mockResolvedValue({ token: 't', user: { tipo: 'PACIENTE' } });
    minhasMock.mockResolvedValue([]);
    abrir('outra');
    expect(await screen.findByText(/Não encontramos esta consulta/)).toBeInTheDocument();
  });
});
