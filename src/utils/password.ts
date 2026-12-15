// Política de senha do cliente (sejaatendido-pwa). Usada por Signup, ResetPassword e Profile.
// Mensagens sem ponto final: quem exibe decide a pontuação (ResetPassword acrescenta '.').
// O backend continua decidindo a política real; isto só evita requisições fracas.
export function validatePassword(senha: string): string | null {
  if (senha.length < 8) return 'A senha deve ter pelo menos 8 caracteres';
  // Mesmo teto do backend (senhaForteSchema, limite do bcrypt): acima disso o cadastro volta 400.
  if (senha.length > 72) return 'A senha deve ter no máximo 72 caracteres';
  if (!/[A-Z]/.test(senha)) return 'A senha deve conter pelo menos uma letra maiúscula';
  if (!/[a-z]/.test(senha)) return 'A senha deve conter pelo menos uma letra minúscula';
  if (!/[0-9]/.test(senha)) return 'A senha deve conter pelo menos um número';
  if (!/[^A-Za-z0-9]/.test(senha)) return 'A senha deve conter pelo menos um caractere especial';
  return null;
}
