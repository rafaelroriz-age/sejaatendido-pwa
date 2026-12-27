import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { E2E_API_URL } from './support/env';
import { MEDICO_LISTADO, PIX_COPIA_E_COLA, diaSaoPaulo } from './support/mockApi';

/**
 * Smoke E2E do build de produção em viewport de celular (SA122).
 * Jornada de um mesmo aparelho: landing -> cadastro -> login paciente -> agendamento -> PIX
 * -> rota direta recarregada -> logout -> login médico (aceitar e finalizar) -> admin -> logout.
 * As travas (CSP, pageerror, console.error, API sem mock, rede externa) ficam em
 * support/fixtures.ts e valem para todos os testes.
 */

const SENHA = 'Senha@E2e2026';

async function confirmarDialogo(page: Page, titulo: string, botao: 'Confirmar' | 'OK') {
  // Pelo título: um diálogo pode ser trocado por outro na hora (confirmação -> "Sucesso").
  const dialog = page.getByRole('dialog', { name: titulo, exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: botao, exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function loginPaciente(page: Page, email: string) {
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('tab', { name: 'Paciente (email)' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

async function tokenSalvo(page: Page) {
  return page.evaluate(() => window.localStorage.getItem('@token'));
}

async function cardDe(page: Page, texto: string, botao: string) {
  // Menor <div> que contém o texto e o botão: o Card da consulta.
  return page.locator('div').filter({ hasText: texto }).filter({ has: page.getByRole('button', { name: botao, exact: true }) }).last();
}

test('jornada principal no build de produção (celular)', async ({ page, api }) => {
  await test.step('landing', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 2, name: 'Simples em 3 passos' })).toBeVisible();
    // Garante que a CSP do build está ativa (sem ela o listener de violação seria inócuo).
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain(`connect-src 'self' ${E2E_API_URL}`);
    expect(csp).toMatch(/script-src 'self' 'sha256-/);
    await page.getByRole('button', { name: 'Criar conta grátis' }).first().click();
    await expect(page).toHaveURL(/\/signup$/);
  });

  await test.step('cadastro de paciente', async () => {
    await expect(page.getByRole('heading', { name: 'Criar Conta' })).toBeVisible();
    await page.getByLabel('Nome completo').fill(api.paciente.nome);
    await page.getByLabel('E-mail').fill(api.paciente.email);
    await page.getByRole('textbox', { name: 'CPF', exact: true }).fill('529.982.247-25');
    await page.getByRole('button', { name: 'Paciente', exact: true }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.getByLabel('Telefone ou WhatsApp').fill('11987654321');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByLabel('Confirmar senha').fill(SENHA);
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.locator('#aceitou-termos').check();
    await page.locator('#aceitou-privacidade').check();
    await page.getByRole('button', { name: 'Finalizar cadastro' }).click();

    await expect(page.getByRole('heading', { name: 'Conta Criada!' })).toBeVisible();
    const [registro] = api.callsTo('POST', '/auth/registro');
    expect(registro.body).toMatchObject({
      nome: api.paciente.nome,
      email: api.paciente.email,
      cpf: '52998224725',
      telefone: expect.stringContaining('11987654321'),
      tipo: 'PACIENTE',
      aceitouTermos: true,
      aceitouPrivacidade: true,
    });
    // O cadastro já grava sessão e o /login redireciona quem tem sessão (R8): limpa
    // para exercitar o login por e-mail de verdade.
    await page.evaluate(() => localStorage.clear());
    await page.getByRole('button', { name: 'Ir para Login' }).click();
  });

  await test.step('login paciente', async () => {
    await loginPaciente(page, api.paciente.email);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Próximas Consultas' })).toBeVisible();
    await expect(page.getByText('Retorno de exames')).toBeVisible();
  });

  await test.step('agendamento', async () => {
    await page.getByRole('button', { name: /Agendar\s*Consulta/ }).click();
    await expect(page).toHaveURL(/\/book$/);

    await page.getByTestId(`medico-option-${MEDICO_LISTADO.id}`).click();
    await page.getByTestId(`data-option-${diaSaoPaulo(1)}`).click();
    const slot = page.locator('[data-testid^="slot-option-"]').first();
    await expect(slot).toBeEnabled();
    await slot.click();
    await page.getByLabel('Motivo da consulta').fill('Dor de garganta há 3 dias');
    await page.getByTestId('confirmar-agendamento').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Consulta agendada com sucesso!/)).toBeVisible();
    await expect(page.getByText('Dor de garganta há 3 dias')).toBeVisible();
    const [criacao] = api.callsTo('POST', '/pacientes/consultas');
    expect(criacao.body).toMatchObject({ medicoId: MEDICO_LISTADO.id, sintomas: 'Dor de garganta há 3 dias' });
    expect(new Date((criacao.body as { dataHora: string }).dataHora).getTime()).toBeGreaterThan(Date.now());
  });

  await test.step('pagamento PIX', async () => {
    const card = await cardDe(page, 'Retorno de exames', 'Pagar consulta');
    await card.getByRole('button', { name: 'Pagar consulta' }).click();
    await expect(page).toHaveURL(/\/payment$/);
    await expect(page.getByText('R$ 150,00').first()).toBeVisible();

    const gerar = page.getByRole('button', { name: 'Gerar código PIX' });
    await expect(gerar).toBeEnabled();
    await gerar.click();
    await expect(page.getByRole('img', { name: 'QR Code PIX' })).toBeVisible();
    await expect(page.getByText(PIX_COPIA_E_COLA)).toBeVisible();
    expect(api.callsTo('POST', '/v1/pagamentos/pix')[0].body).toEqual({ consultaId: 'cons-e2e-concluida' });

    // Webhook do gateway confirma; o polling (5 s) leva de volta ao painel.
    api.confirmarPagamento('cons-e2e-concluida');
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 });
    await expect(page.getByText('Retorno de exames')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pagar consulta' })).toHaveCount(0);
  });

  await test.step('rota direta recarregada', async () => {
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Próximas Consultas' })).toBeVisible();

    // Forma que o public/404.html do GitHub Pages produz: /?/<rota>. O script inline do
    // index.html (liberado por hash na CSP) restaura a rota antes do React montar.
    await page.goto('/?/book');
    await expect(page).toHaveURL(/\/book$/);
    await expect(page.getByText('Escolha o Médico')).toBeVisible();

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Próximas Consultas' })).toBeVisible();
  });

  await test.step('logout paciente', async () => {
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await confirmarDialogo(page, 'Sair', 'Confirmar');
    await expect(page).toHaveURL(/\/login$/);
    expect(await tokenSalvo(page)).toBeNull();
    expect(api.callsTo('POST', '/auth/logout')).toHaveLength(1);

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
  });

  await test.step('login médico: aceitar e finalizar', async () => {
    await page.getByRole('tab', { name: 'Médico (CPF)' }).click();
    await page.getByRole('textbox', { name: 'CPF', exact: true }).fill('111.444.777-35');
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL(/\/doctor$/);
    expect(api.callsTo('POST', '/auth/login')[1].body).toEqual({ cpf: '11144477735', senha: SENHA });

    const pendente = await cardDe(page, 'Bruna Lima', 'Confirmar');
    await pendente.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Recusar' })).toHaveCount(0);
    expect(api.callsTo('PATCH', '/medicos/me/consultas/cons-e2e-pendente')[0].body).toEqual({ status: 'ACEITA' });

    const aceita = await cardDe(page, 'Diego Rocha', 'Finalizar');
    await aceita.getByRole('button', { name: 'Finalizar', exact: true }).click();
    await confirmarDialogo(page, 'Finalizar consulta', 'Confirmar');
    await expect(page.getByTestId('consulta-estado').filter({ hasText: 'Concluída' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Finalizar', exact: true })).toHaveCount(0);
    expect(api.callsTo('PATCH', '/medicos/me/consultas/cons-e2e-aceita')[0].body).toEqual({ status: 'CONCLUIDA' });

    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await tokenSalvo(page)).toBeNull();
  });

  await test.step('admin: aprovar médico pendente e sair', async () => {
    await loginPaciente(page, api.admin.email);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText('Painel Admin')).toBeVisible();

    await page.getByRole('button', { name: 'Aprovar médico Dr. Lucas Fernandes' }).click();
    await confirmarDialogo(page, 'Aprovar médico', 'Confirmar');
    await expect(page.getByText('Médico aprovado! Email enviado ao médico.')).toBeVisible();
    await confirmarDialogo(page, 'Sucesso', 'OK');
    expect(api.callsTo('POST', '/admin/medicos/med-pend-e2e-001/aprovar')).toHaveLength(1);

    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await tokenSalvo(page)).toBeNull();
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('regressão E2E-01 (CPF preservado no login por e-mail)', () => {
  test('E2E-01: paciente com CPF que entra por login (sessão nova) consegue gerar PIX', async ({ page, api }) => {
    await expect(api.paciente.cpf).toBeTruthy();

    await page.goto('/login');
    await loginPaciente(page, api.paciente.email);
    await expect(page).toHaveURL(/\/dashboard$/);
    const card = await cardDe(page, 'Retorno de exames', 'Pagar consulta');
    await card.getByRole('button', { name: 'Pagar consulta' }).click();
    await expect(page).toHaveURL(/\/payment$/);

    await expect(page.getByText('Para pagar, complete seu cadastro com CPF.')).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByRole('button', { name: 'Gerar código PIX' })).toBeEnabled({ timeout: 5_000 });
  });
});
