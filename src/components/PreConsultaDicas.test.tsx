import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PreConsultaDicas from './PreConsultaDicas';

// Fase 2 FE-3 (sejaatendido-pwa): mensagens padronizadas de pré-consulta.
describe('PreConsultaDicas', () => {
  it('título e três itens em lista', () => {
    render(<PreConsultaDicas />);
    expect(screen.getByText('Antes de entrar')).toBeInTheDocument();
    const itens = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(itens.map(i => i.textContent)).toEqual([
      'Confirme que sua internet está estável.',
      'Escolha um local silencioso e bem iluminado.',
      'Deixe um documento com foto em mãos.',
    ]);
  });
});
