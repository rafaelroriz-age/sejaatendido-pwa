import { describe, expect, it } from 'vitest';
import {
  CONSULTA_STATUS,
  isConsultaAceita,
  isConsultaCancelada,
  isConsultaConcluida,
  isConsultaEncerrada,
  isConsultaPendente,
  isConsultaRecusada,
  aguardandoConclusaoAutomatica,
  pacientePodeCancelar,
  podeEntrarNaConsulta,
  podeFinalizarConsulta,
} from './consultaStatus';

describe('consultaStatus helpers', () => {
  it('reconhece cada status oficial do backend, case-insensitive', () => {
    expect(isConsultaPendente('pendente')).toBe(true);
    expect(isConsultaAceita('ACEITA')).toBe(true);
    expect(isConsultaConcluida(' Concluida ')).toBe(true);
    expect(isConsultaCancelada(CONSULTA_STATUS.CANCELADA)).toBe(true);
    expect(isConsultaRecusada('recusada')).toBe(true);
  });

  it('não confunde status parecidos', () => {
    expect(isConsultaAceita('PENDENTE')).toBe(false);
    expect(isConsultaConcluida('ACEITA')).toBe(false);
  });

  it('isConsultaEncerrada cobre apenas os estados terminais', () => {
    expect(isConsultaEncerrada('CONCLUIDA')).toBe(true);
    expect(isConsultaEncerrada('CANCELADA')).toBe(true);
    expect(isConsultaEncerrada('RECUSADA')).toBe(true);
    expect(isConsultaEncerrada('PENDENTE')).toBe(false);
    expect(isConsultaEncerrada('ACEITA')).toBe(false);
  });

  describe('podeEntrarNaConsulta', () => {
    it('permite entrar quando status é ACEITA e o meetLink já foi gerado', () => {
      expect(podeEntrarNaConsulta({ status: 'ACEITA', meetLink: 'https://meet.google.com/SejaAtendido-abc123' })).toBe(true);
    });

    it('permite entrar quando status é CONCLUIDA e o meetLink existe', () => {
      expect(podeEntrarNaConsulta({ status: 'CONCLUIDA', meetLink: 'https://meet.google.com/SejaAtendido-abc123' })).toBe(true);
    });

    it('bloqueia quando a consulta ainda está PENDENTE, mesmo que meetLink exista', () => {
      expect(podeEntrarNaConsulta({ status: 'PENDENTE', meetLink: 'https://meet.google.com/SejaAtendido-abc123' })).toBe(false);
    });

    it('bloqueia quando o meetLink ainda não foi gerado', () => {
      expect(podeEntrarNaConsulta({ status: 'ACEITA', meetLink: undefined })).toBe(false);
      expect(podeEntrarNaConsulta({ status: 'ACEITA', meetLink: '' })).toBe(false);
    });

    it('bloqueia para status cancelados/recusados', () => {
      expect(podeEntrarNaConsulta({ status: 'CANCELADA', meetLink: 'https://meet.google.com/SejaAtendido-abc123' })).toBe(false);
      expect(podeEntrarNaConsulta({ status: 'RECUSADA', meetLink: 'https://meet.google.com/SejaAtendido-abc123' })).toBe(false);
    });
  });
});

describe('regras de horário (backend 2026-11-15)', () => {
  const now = Date.parse('2026-11-20T15:00:00Z');
  const em = (horas: number) => new Date(now + horas * 3600_000).toISOString();

  it('médico só finaliza ACEITA cujo horário já passou', () => {
    expect(podeFinalizarConsulta({ status: 'ACEITA', dataHora: em(-0.5) }, now)).toBe(true);
    expect(podeFinalizarConsulta({ status: 'ACEITA', dataHora: em(1) }, now)).toBe(false);
    expect(podeFinalizarConsulta({ status: 'PENDENTE', dataHora: em(-1) }, now)).toBe(false);
    expect(podeFinalizarConsulta({ status: 'ACEITA' }, now)).toBe(false);
  });

  it('só ACEITA vencida aguarda conclusão automática (PENDENTE vencida é cancelada)', () => {
    expect(aguardandoConclusaoAutomatica({ status: 'ACEITA', dataHora: em(-1) }, now)).toBe(true);
    expect(aguardandoConclusaoAutomatica({ status: 'PENDENTE', dataHora: em(-1) }, now)).toBe(false);
  });

  it('paciente não cancela ACEITA com menos de 24h, nem consulta encerrada', () => {
    expect(pacientePodeCancelar({ status: 'ACEITA', dataHora: em(23) }, now)).toBe(false);
    expect(pacientePodeCancelar({ status: 'ACEITA', dataHora: em(25) }, now)).toBe(true);
    expect(pacientePodeCancelar({ status: 'PENDENTE', dataHora: em(1) }, now)).toBe(true);
    expect(pacientePodeCancelar({ status: 'CANCELADA', dataHora: em(48) }, now)).toBe(false);
    expect(pacientePodeCancelar({ status: 'CONCLUIDA', dataHora: em(-2) }, now)).toBe(false);
  });
});
