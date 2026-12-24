import { describe, expect, it } from 'vitest';
import { isConsultaAgendada } from './consultaStatus';

describe('isConsultaAgendada (filtro "Agendadas" do paciente)', () => {
  it('conta PENDENTE e ACEITA como agendadas', () => {
    expect(isConsultaAgendada('PENDENTE')).toBe(true);
    expect(isConsultaAgendada('ACEITA')).toBe(true);
    expect(isConsultaAgendada('aceita')).toBe(true);
  });

  it('NÃO conta RECUSADA como agendada', () => {
    expect(isConsultaAgendada('RECUSADA')).toBe(false);
  });

  it('NÃO conta CANCELADA nem CONCLUIDA como agendadas', () => {
    expect(isConsultaAgendada('CANCELADA')).toBe(false);
    expect(isConsultaAgendada('CONCLUIDA')).toBe(false);
  });

  it('status ausente ou desconhecido não é agendado', () => {
    expect(isConsultaAgendada(undefined)).toBe(false);
    expect(isConsultaAgendada(null)).toBe(false);
    expect(isConsultaAgendada('')).toBe(false);
  });
});
