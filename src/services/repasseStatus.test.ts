import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { API_URL } from '../config/api';
import { fetchRepasseById, fetchRepasses } from './api';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('contrato dos repasses', () => {
  it('traduz StatusRepasse do backend', async () => {
    server.use(http.get(`${API_URL}/medicos/me/repasses`, () => HttpResponse.json({
      repasses: ['PROCESSADO', 'FALHOU', 'PENDENTE'].map((status, i) => ({ id: `r${i}`, valorRepasse: 1, status })),
    })));
    expect((await fetchRepasses()).map(r => r.status)).toEqual(['concluido', 'erro', 'pendente']);
  });

  it('expõe valor da consulta e descontos só quando a conta fecha', async () => {
    server.use(http.get(`${API_URL}/medicos/me/repasses/:id`, ({ params }) => HttpResponse.json({
      id: params.id, status: 'PENDENTE', valorBruto: 10000, taxaApp: 1298, valorRepasse: params.id === 'ok' ? 8702 : 1,
    })));
    expect(await fetchRepasseById('ok')).toMatchObject({ valor: 87.02, valor_consulta: 100, descontos: 12.98 });
    expect(await fetchRepasseById('x')).not.toHaveProperty('descontos');
  });
});
