import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';

/**
 * Smoke do pagamento com cartão novo (build de produção).
 * O cartão é tokenizado direto no Asaas (interceptado aqui); o backend do app
 * deve receber só o token e metadados — nunca número ou CVV (ADR 0003).
 */

const SENHA = 'Senha@E2e2026';

async function loginPaciente(page: Page, email: string) {
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('tab', { name: 'Paciente (email)' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test('pagamento com cartão novo: tokeniza no Asaas e envia só o token ao backend', async ({ page, api }) => {
  await page.goto('/login');
  await loginPaciente(page, api.paciente.email);
  await expect(page).toHaveURL(/\/dashboard$/);

  const card = page.locator('div').filter({ hasText: 'Retorno de exames' }).filter({ has: page.getByRole('button', { name: 'Pagar consulta' }) }).last();
  await card.getByRole('button', { name: 'Pagar consulta' }).click();
  await expect(page).toHaveURL(/\/payment$/);

  await page.getByRole('button', { name: 'Cartão', exact: true }).click();
  await expect(page.getByText('Novo cartão de crédito')).toBeVisible();

  await page.getByLabel('Número do cartão').fill('4242 4242 4242 4242');
  await page.getByLabel('Mês de validade').selectOption('12');
  await page.getByLabel('Ano de validade').selectOption(String(new Date().getFullYear() + 1));
  await page.getByLabel('CVV').fill('123');
  await page.getByLabel('Nome impresso no cartão').fill('ANA SOUZA');
  await page.getByLabel('Email do titular').fill(api.paciente.email);
  await page.getByLabel('CPF do titular').fill('529.982.247-25');
  await page.getByLabel('Telefone do titular').fill('(11) 98765-4321');
  await page.getByLabel('CEP do titular').fill('01001-000');
  await page.getByLabel('Número do endereço').fill('100');

  await page.getByRole('button', { name: 'Pagar com este cartão' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(card.getByRole('button', { name: 'Pagar consulta' })).toHaveCount(0);

  expect(api.asaasCalls).toHaveLength(1);
  const [tokenizacao] = api.asaasCalls;
  expect(tokenizacao.path).toBe('/v3/creditCard/tokenizeCreditCard');
  expect(tokenizacao.accessToken).toBe('e2e-asaas-tokenization-key');
  expect(tokenizacao.body).toMatchObject({
    creditCard: { number: '4242424242424242', ccv: '123', holderName: 'ANA SOUZA' },
    creditCardHolderInfo: { cpfCnpj: '52998224725', postalCode: '01001000' },
  });

  const [cobranca] = api.callsTo('POST', '/pagamentos/cartao/token');
  expect(cobranca.body).toMatchObject({ consultaId: 'cons-e2e-concluida', token: 'tok-e2e-4242' });
  const enviadoAoBackend = JSON.stringify(cobranca.body);
  expect(enviadoAoBackend).not.toContain('4242424242424242');
  expect(enviadoAoBackend).not.toContain('"ccv"');
  expect(enviadoAoBackend).not.toContain('"number"');
});
