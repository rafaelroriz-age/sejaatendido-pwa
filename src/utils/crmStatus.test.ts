import { describe, expect, it } from 'vitest';
import { normalizeCrmStatus } from './crmStatus';

describe('normalizeCrmStatus', () => {
  it('lê statusAprovacao explícito', () => {
    expect(normalizeCrmStatus({ statusAprovacao: 'APROVADO' })).toBe('APROVADO');
    expect(normalizeCrmStatus({ statusAprovacao: 'REJEITADO' })).toBe('REJEITADO');
    expect(normalizeCrmStatus({ statusAprovacao: 'PENDENTE' })).toBe('PENDENTE');
  });
  it('lê o campo status quando statusAprovacao ausente', () => {
    expect(normalizeCrmStatus({ status: 'APROVADO' })).toBe('APROVADO');
    expect(normalizeCrmStatus({ status: 'REJEITADO' })).toBe('REJEITADO');
    expect(normalizeCrmStatus({ status: 'PENDENTE' })).toBe('PENDENTE');
    expect(normalizeCrmStatus({ status: 'ATIVO' })).toBe('APROVADO');
  });
  it('statusAprovacao tem precedência sobre status', () => {
    expect(normalizeCrmStatus({ statusAprovacao: 'PENDENTE', status: 'APROVADO' })).toBe('PENDENTE');
  });
  it('aceita caixa mista e espaços', () => {
    expect(normalizeCrmStatus({ statusAprovacao: ' Aprovado ' })).toBe('APROVADO');
    expect(normalizeCrmStatus({ status: 'rejeitado' })).toBe('REJEITADO');
  });
  it('sem status explícito = PENDENTE, mesmo com carteira validada', () => {
    expect(normalizeCrmStatus({ crmCartaoValidado: true })).toBe('PENDENTE');
    expect(normalizeCrmStatus({ crmCartaoValidado: false })).toBe('PENDENTE');
    expect(normalizeCrmStatus({})).toBe('PENDENTE');
    expect(normalizeCrmStatus({ status: 'xyz' })).toBe('PENDENTE');
  });
  it('objeto nulo ou indefinido = PENDENTE', () => {
    expect(normalizeCrmStatus(null)).toBe('PENDENTE');
    expect(normalizeCrmStatus(undefined)).toBe('PENDENTE');
  });
});
