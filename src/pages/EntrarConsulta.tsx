import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fetchConsultasMedico, fetchMinhasConsultas, registrarPresenca } from '../services/api';
import { getAuthSession } from '../storage/localStorage';
import { isMeetLinkValido } from '../utils/consultaState';
import Colors, { Font, Radius, Space } from '../theme/colors';

/**
 * `/consulta/:id/entrar` — destino do link enviado por e-mail e WhatsApp quando o controle de
 * ausência (ADR-0009) está ligado. Registra a presença de quem entrou e abre a sala do médico.
 */
export default function EntrarConsulta() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [mensagem, setMensagem] = useState('Abrindo a sala da consulta...');
  const [voltarPara, setVoltarPara] = useState('/home');

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const { user } = await getAuthSession();
        const medico = user?.tipo === 'MEDICO';
        setVoltarPara(medico ? '/doctor' : '/dashboard');
        const consultas = medico ? await fetchConsultasMedico() : await fetchMinhasConsultas();
        const consulta = consultas.find((c) => c.id === id);
        if (!ativo) return;
        if (!consulta) {
          setMensagem('Não encontramos esta consulta na sua conta.');
          return;
        }
        if (!isMeetLinkValido(consulta.meetLink)) {
          setMensagem('O médico ainda não informou o link da videochamada. Você recebe um aviso por e-mail e WhatsApp quando ele chegar.');
          return;
        }
        await registrarPresenca(id).catch(() => {});
        if (ativo) window.location.assign(consulta.meetLink.trim());
      } catch {
        if (ativo) setMensagem('Não foi possível abrir a consulta agora. Tente pelo botão "Entrar na consulta" no app.');
      }
    })();
    return () => {
      ativo = false;
    };
  }, [id]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg, padding: Space.lg }}>
      <div style={{ backgroundColor: Colors.card, borderRadius: Radius.lg, padding: Space.xl, maxWidth: 420, textAlign: 'center' }}>
        <p data-testid="entrar-consulta-mensagem" style={{ fontSize: Font.sm, color: Colors.textPrimary, margin: 0 }}>{mensagem}</p>
        <button
          type="button"
          onClick={() => navigate(voltarPara, { replace: true })}
          style={{ marginTop: Space.lg, backgroundColor: Colors.primary, color: '#fff', border: 'none', borderRadius: Radius.md, padding: '10px 16px', fontWeight: 700, cursor: 'pointer' }}
        >
          Ir para minhas consultas
        </button>
      </div>
    </div>
  );
}
