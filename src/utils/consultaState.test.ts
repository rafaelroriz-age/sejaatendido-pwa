import { describe, expect, it } from 'vitest';
import {
  CODIGO_LINK_INDISPONIVEL,
  getConsultaEstado,
  isMeetLinkValido,
  linkIndisponivel,
  podeMostrarEntrada,
} from './consultaState';

describe('getConsultaEstado (sejaatendido-pwa, FE-01/FE-02)', () => {
  it.each([
    ['PENDENTE', 'Aguardando aceite', false, /aguardando aceite do médico/i],
    ['ACEITA', 'Pronto para entrar', true, /pronto para entrar/i],
    ['EM_ANDAMENTO', 'Em andamento', true, /consulta iniciada/i],
    ['CONCLUIDA', 'Concluída', false, /consulta finalizada/i],
  ])('%s → rótulo, orientação e exigeLink', (status, rotulo, exigeLink, orientacao) => {
    const estado = getConsultaEstado(status);
    expect(estado.chave).toBe(status);
    expect(estado.rotulo).toBe(rotulo);
    expect(estado.exigeLink).toBe(exigeLink);
    expect(estado.orientacaoPaciente).toMatch(orientacao);
    expect(estado.orientacaoMedico).toBeTruthy();
  });

  it('normaliza caixa, espaços e hífen', () => {
    expect(getConsultaEstado(' aceita ').chave).toBe('ACEITA');
    expect(getConsultaEstado('em andamento').chave).toBe('EM_ANDAMENTO');
    expect(getConsultaEstado('em-andamento').chave).toBe('EM_ANDAMENTO');
  });

  it('status desconhecido, CANCELADA ou vazio → fallback neutro sem link', () => {
    for (const s of ['CANCELADA', 'RECUSADA', 'ALGO_NOVO', '', null, undefined]) {
      const estado = getConsultaEstado(s);
      expect(estado.chave).toBe('DESCONHECIDO');
      expect(estado.exigeLink).toBe(false);
      expect(estado.orientacaoPaciente).toBe('');
      expect(estado.orientacaoMedico).toBe('');
      expect(estado.rotulo).toBeTruthy();
    }
    expect(getConsultaEstado('CANCELADA').rotulo).toBe('Cancelada');
    expect(getConsultaEstado('').rotulo).toBe('Status indisponível');
  });
});

describe('isMeetLinkValido', () => {
  it.each([
    '  https://meet.google.com/abc-defg-hij  ',
    'https://us02web.zoom.us/j/123',
    'https://teams.microsoft.com/l/meetup-join/x',
  ])('aceita %s', url => {
    expect(isMeetLinkValido(url)).toBe(true);
  });

  it.each([
    '',
    '   ',
    'http://meet.jit.si/x',
    'https://meet.jit.si/SejaAtendido-abc123',
    'https://exemplo.com/sala',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<b>x</b>',
    'meet.jit.si/sala',
    'sala da consulta',
    'https://',
    '/consulta/1',
    null,
    undefined,
    42,
  ])('rejeita %s', url => {
    expect(isMeetLinkValido(url)).toBe(false);
  });
});

describe('podeMostrarEntrada / linkIndisponivel', () => {
  const https = 'https://meet.google.com/x';
  it('CTA apenas em ACEITA/EM_ANDAMENTO com link https', () => {
    expect(podeMostrarEntrada({ status: 'ACEITA', meetLink: https })).toBe(true);
    expect(podeMostrarEntrada({ status: 'EM_ANDAMENTO', meetLink: https })).toBe(true);
    expect(podeMostrarEntrada({ status: 'PENDENTE', meetLink: https })).toBe(false);
    expect(podeMostrarEntrada({ status: 'CONCLUIDA', meetLink: https })).toBe(false);
    expect(podeMostrarEntrada({ status: 'ACEITA', meetLink: 'http://meet.jit.si/x' })).toBe(false);
  });

  it('alerta apenas quando o estado exige link e ele falta/é inválido', () => {
    expect(linkIndisponivel({ status: 'ACEITA', meetLink: undefined })).toBe(true);
    expect(linkIndisponivel({ status: 'EM_ANDAMENTO', meetLink: 'http://x.com' })).toBe(true);
    expect(linkIndisponivel({ status: 'ACEITA', meetLink: https })).toBe(false);
    expect(linkIndisponivel({ status: 'PENDENTE', meetLink: undefined })).toBe(false);
    expect(linkIndisponivel({ status: 'CONCLUIDA', meetLink: undefined })).toBe(false);
  });

  it('código de suporte estável', () => {
    expect(CODIGO_LINK_INDISPONIVEL).toBe('CONSULTA_LINK_INDISPONIVEL');
  });
});
