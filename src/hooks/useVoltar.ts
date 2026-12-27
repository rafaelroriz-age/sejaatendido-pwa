import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getAuthSession } from '../storage/localStorage';
import { roleHome } from '../utils/roleHome';

/**
 * "← Voltar" que nunca deixa a pessoa presa. Com histórico dentro do app, volta uma
 * entrada (`navigate(-1)`). Sem histórico (link direto de e-mail ou WhatsApp, termos
 * abertos em nova aba, app instalado no iOS sem botão voltar do sistema), o
 * react-router marca a primeira entrada com `location.key === 'default'`, e
 * `navigate(-1)` não faria nada. Nesse caso vai para o painel do papel, se houver
 * sessão, ou para `/`. Revisão pré-lançamento, R7.
 */
export function useVoltar(): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (location.key !== 'default') {
      navigate(-1);
      return;
    }
    void getAuthSession().then(({ token, user }) => {
      navigate(token && user ? roleHome(user.tipo) : '/', { replace: true });
    });
  }, [location.key, navigate]);
}
