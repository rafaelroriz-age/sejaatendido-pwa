import { describe, expect, it } from 'vitest';
import { formatPaymentMethodLabel, formatRoleLabel, formatStatusLabel, humanizeFallback } from './labels';

describe('labels', () => {
  it.each([
    ['PENDENTE', 'Pendente'], ['ACEITA', 'Aceita'], ['CONCLUIDA', 'Concluída'], ['CANCELADA', 'Cancelada'],
    ['RECUSADA', 'Recusada'], ['APROVADO', 'Aprovado'], ['REJEITADO', 'Rejeitado'], ['BLOQUEADO', 'Bloqueado'],
    ['ATIVO', 'Ativo'], ['PAGO', 'Pago'], ['CONFIRMADO', 'Confirmado'], ['AGUARDANDO', 'Aguardando pagamento'],
    ['AGUARDANDO_PAGAMENTO', 'Aguardando pagamento'], ['RECUSADO', 'Recusado'], ['CANCELADO', 'Cancelado'],
    ['EXPIRADO', 'Expirado'], [' pago ', 'Pago'],
  ])('status %s', (v, l) => expect(formatStatusLabel(v)).toBe(l));

  it.each([['PACIENTE', 'Paciente'], ['MEDICO', 'Médico'], ['ADMIN', 'Administrador']])('role %s', (v, l) =>
    expect(formatRoleLabel(v)).toBe(l));

  it.each([
    ['PIX', 'Pix'], ['CREDIT_CARD', 'Cartão de crédito'], ['CARTAO_CREDITO', 'Cartão de crédito'],
    ['DEBIT_CARD', 'Cartão de débito'], ['CARTAO_DEBITO', 'Cartão de débito'], ['BOLETO', 'Boleto'],
  ])('method %s', (v, l) => expect(formatPaymentMethodLabel(v)).toBe(l));

  it('fallback legível para desconhecidos', () => {
    expect(formatStatusLabel('EM_ANALISE')).toBe('Em analise');
    expect(formatRoleLabel('SUPER_USER')).toBe('Super user');
    expect(formatPaymentMethodLabel('WALLET')).toBe('Wallet');
    expect(humanizeFallback('a__b')).toBe('A b');
  });

  it('vazio/nulo retorna string vazia', () => {
    expect(formatStatusLabel(null)).toBe('');
    expect(formatRoleLabel(undefined)).toBe('');
    expect(formatPaymentMethodLabel('')).toBe('');
  });
});
