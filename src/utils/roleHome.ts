export type Role = 'PACIENTE' | 'MEDICO' | 'ADMIN';

/** Painel inicial de cada papel (usado nas guardas de rota e nos destinos de "Voltar"). */
export function roleHome(tipo?: Role | string | null): string {
  if (tipo === 'ADMIN') return '/admin';
  if (tipo === 'MEDICO') return '/doctor';
  return '/dashboard';
}
