export const LEGAL_TERMS_VERSION = 'v3';
export const LEGAL_PRIVACY_VERSION = 'v2';

// Termos v3 (2026-12-17): a sala de videochamada é criada e informada pelo profissional, que
// responde por ela. A Política de Privacidade segue na v2. Atualizar se a publicação for em outra data.
export const LEGAL_EFFECTIVE_DATE = '17/12/2026';
export const LEGAL_PRIVACY_EFFECTIVE_DATE = '09/12/2026';

export const LEGAL_CONTROLLER = {
  // Razão social confirmada via Cartão CNPJ (raiz 65.773.915) em 2026-07-24.
  razaoSocial: 'RAFAEL MENEZES BENTO RORIZ',
  cnpj: '65.773.915/0001-85',
  endereco: 'Avenida Doutor José Hermano, nº 303, Jardim Vitória, CEP 74865-090, Goiânia/GO',
  // Caixa do Zoho no domínio sejaatendido.api.br (MX e SPF do Zoho conferidos em 2026-12-12).
  contatoPrivacidade: 'contato@sejaatendido.api.br',
  // Provisório: mesmo canal do controlador, até indicação formal de um encarregado dedicado.
  dpo: 'contato@sejaatendido.api.br (mesmo canal do controlador, até indicação formal de responsável)',
  // Provisório: comarca da sede da empresa (mesma cidade do endereço acima).
  foro: 'Goiânia/GO',
  canalTitular: 'contato@sejaatendido.api.br',
  prazoResposta: '48 horas',
};
