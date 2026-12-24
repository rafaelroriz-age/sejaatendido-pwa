import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmacaoConsultaCard from './ConfirmacaoConsultaCard';

const confirmarMock = vi.fn();
const dialogMock = vi.fn();
vi.mock('../services/api', () => ({ confirmarConsulta: (...a: unknown[]) => confirmarMock(...a) }));
vi.mock('../utils/dialog', () => ({ confirmDialog: (...a: unknown[]) => dialogMock(...a) }));
vi.mock('../utils/errorHandler', () => ({ handleApiError: () => 'Você já respondeu sobre esta consulta.' }));

const onRespondida = vi.fn();
const montar = () => render(<ConfirmacaoConsultaCard consultaId="c1" papel="paciente" onRespondida={onRespondida} />);
const clicar = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

describe('ConfirmacaoConsultaCard', () => {
  beforeEach(() => {
    confirmarMock.mockReset().mockResolvedValue(undefined);
    dialogMock.mockReset();
    onRespondida.mockReset();
  });

  it('"Sim" envia direto', async () => {
    montar();
    await clicar('Sim, aconteceu');
    expect(confirmarMock).toHaveBeenCalledWith('c1', true);
    expect(onRespondida).toHaveBeenCalled();
  });

  it('"Não" só envia depois de confirmar', async () => {
    montar();
    dialogMock.mockResolvedValueOnce(false);
    await clicar('Não aconteceu');
    expect(confirmarMock).not.toHaveBeenCalled();
    dialogMock.mockResolvedValueOnce(true);
    await clicar('Não aconteceu');
    expect(confirmarMock).toHaveBeenCalledWith('c1', false);
  });

  it('erro da API aparece e o card continua', async () => {
    confirmarMock.mockRejectedValue(new Error('409'));
    montar();
    await clicar('Sim, aconteceu');
    expect(screen.getByRole('alert')).toHaveTextContent('Você já respondeu');
    expect(onRespondida).not.toHaveBeenCalled();
  });
});
