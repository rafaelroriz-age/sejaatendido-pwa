/**
 * Volta para o link da consulta depois do login.
 *
 * Os avisos por e-mail e WhatsApp levam para `/consulta/<id>/entrar`, que registra a presença e
 * abre a sala do médico (ADR-0009). Se a sessão tiver caído, a rota protegida manda para o login;
 * sem este retorno, quem acabou de entrar caía no painel e a presença não era registrada (com o
 * controle de ausência ligado, a consulta seria cancelada como no-show).
 *
 * Só guarda caminhos de entrada em consulta, para não virar redirecionamento aberto.
 */
const CHAVE = 'sa:retorno-apos-login';
const PERMITIDO = /^\/consulta\/[A-Za-z0-9_-]{1,64}\/entrar$/;

function armazenamento(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function guardarRetornoAposLogin(caminho: string): void {
  if (!PERMITIDO.test(caminho)) return;
  try {
    armazenamento()?.setItem(CHAVE, caminho);
  } catch {
    // sem sessionStorage: o usuário volta pelo painel
  }
}

/** Lê e apaga o retorno guardado. Só devolve caminhos de entrada em consulta. */
export function consumirRetornoAposLogin(): string | null {
  const s = armazenamento();
  if (!s) return null;
  try {
    const caminho = s.getItem(CHAVE);
    s.removeItem(CHAVE);
    return caminho && PERMITIDO.test(caminho) ? caminho : null;
  } catch {
    return null;
  }
}
