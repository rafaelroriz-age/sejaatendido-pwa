import { act, render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Toast from './Toast';
import { showErrorAlert } from '../utils/errorHandler';

describe('Toast (sejaatendido-pwa FE-03)', () => {
  it('mostra mensagem e código de suporte em role=alert', () => {
    render(<Toast />);
    act(() => { showErrorAlert(new TypeError('Failed to fetch'), 'Falha'); });
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Sem conexão com o servidor');
    expect(alert.textContent).toContain('Código de suporte: CONEXAO_INDISPONIVEL');
  });
  it('sem code no evento não mostra linha de código; fecha manualmente', () => {
    render(<Toast />);
    act(() => { window.dispatchEvent(new CustomEvent('app:error', { detail: { message: 'Algo deu errado' } })); });
    expect(screen.getByRole('alert').textContent).not.toContain('Código de suporte');
    fireEvent.click(screen.getByLabelText('Fechar aviso'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
