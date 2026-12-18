import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  abrirChamado, fetchConsultasMedico, fetchMinhasConsultas, suporteIndisponivel,
  Consulta, TicketCategoria,
} from '../services/api';
import { getUser } from '../storage/localStorage';
import { handleApiError, showToast } from '../utils/errorHandler';
import { CATEGORIA_LABEL, categoriaExigeConsulta, categoriasDoPapel, categoriaValida } from '../constants/tickets';
import Colors, { Font, Radius, Space } from '../theme/colors';
import Button from '../components/Button';
import { AjudaLayout, AvisoEmergencia, SuporteIndisponivel, campoStyle, rotuloStyle, formatarDataHora } from '../components/AjudaLayout';

/** FormulÃ¡rio "Abrir chamado". Aceita `?consultaId=` e `?categoria=` (vindos do botÃ£o "Preciso de ajuda"). */
export default function AjudaNovo() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [papel, setPapel] = useState<'PACIENTE' | 'MEDICO' | null>(null);
  const [consultas, setConsultas] = useState<Consulta[]>([]);
  const [categoria, setCategoria] = useState<TicketCategoria | ''>('');
  const [consultaId, setConsultaId] = useState(params.get('consultaId') ?? '');
  const [assunto, setAssunto] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [indisponivel, setIndisponivel] = useState(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const u = await getUser();
      const p = u?.tipo === 'MEDICO' ? 'MEDICO' : 'PACIENTE';
      if (!vivo) return;
      setPapel(p);
      const sugerida = categoriaValida(params.get('categoria'), p);
      if (sugerida) setCategoria(sugerida);
      try {
        const lista = p === 'MEDICO' ? await fetchConsultasMedico() : await fetchMinhasConsultas();
        if (vivo) setConsultas(lista);
      } catch {
        // sem a lista o usuÃ¡rio ainda abre chamados que nÃ£o exigem consulta
      }
    })();
    return () => { vivo = false; };
  }, [params]);

  const exigeConsulta = categoria !== '' && categoriaExigeConsulta(categoria);
  const categorias = useMemo(() => (papel ? categoriasDoPapel(papel) : []), [papel]);

  async function enviar() {
    setErro('');
    if (!categoria) return setErro('Escolha o assunto do chamado.');
    if (exigeConsulta && !consultaId) return setErro('Escolha a consulta a que o chamado se refere.');
    if (assunto.trim().length < 3) return setErro('DÃª um tÃ­tulo ao chamado (mÃ­nimo 3 letras).');
    if (mensagem.trim().length < 5) return setErro('Descreva o que aconteceu (mÃ­nimo 5 letras).');
    setEnviando(true);
    try {
      const r = await abrirChamado({ categoria, assunto: assunto.trim(), mensagem: mensagem.trim(), consultaId: consultaId || null });
      showToast(
        r.existente ? 'JÃ¡ existe um chamado aberto sobre isso; sua mensagem foi adicionada a ele.' : `Chamado ${r.ticket.protocolo} aberto. Avisaremos por e-mail.`,
      );
      navigate(`/ajuda/chamados/${r.ticket.id}`, { replace: true });
    } catch (e) {
      if (suporteIndisponivel(e)) setIndisponivel(true);
      else setErro(handleApiError(e));
    } finally {
      setEnviando(false);
    }
  }

  if (indisponivel) {
    return <AjudaLayout titulo="Abrir chamado"><SuporteIndisponivel /></AjudaLayout>;
  }

  return (
    <AjudaLayout titulo="Abrir chamado">
      <AvisoEmergencia />
      <label htmlFor="aj-categoria" style={{ ...rotuloStyle, marginTop: 0 }}>Assunto</label>
      <select id="aj-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value as TicketCategoria | '')} style={campoStyle}>
        <option value="">Selecioneâ€¦</option>
        {categorias.map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
      </select>

      <label htmlFor="aj-consulta" style={rotuloStyle}>Consulta {exigeConsulta ? '(obrigatÃ³ria)' : '(opcional)'}</label>
      <select id="aj-consulta" value={consultaId} onChange={(e) => setConsultaId(e.target.value)} style={campoStyle}>
        <option value="">Nenhuma</option>
        {consultaId && !consultas.some((c) => c.id === consultaId) && <option value={consultaId}>Consulta selecionada</option>}
        {consultas.slice(0, 50).map((c) => {
          const outro = papel === 'MEDICO' ? c.paciente?.nome : c.medico?.usuario?.nome;
          return <option key={c.id} value={c.id}>{formatarDataHora(c.dataHora ?? c.data)}{outro ? ` â€” ${outro}` : ''} ({c.status})</option>;
        })}
      </select>

      <label htmlFor="aj-assunto" style={rotuloStyle}>TÃ­tulo</label>
      <input id="aj-assunto" value={assunto} maxLength={120} onChange={(e) => setAssunto(e.target.value)} placeholder="Ex.: o mÃ©dico nÃ£o entrou na sala" style={campoStyle} />

      <label htmlFor="aj-msg" style={rotuloStyle}>O que aconteceu?</label>
      <textarea id="aj-msg" value={mensagem} maxLength={4000} rows={6} onChange={(e) => setMensagem(e.target.value)} style={{ ...campoStyle, resize: 'vertical' }} />
      <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 6 }}>
        NÃ£o envie senhas nem dados de cartÃ£o. Detalhes clÃ­nicos sÃ³ se forem necessÃ¡rios para resolver o problema.
      </div>

      {erro && (
        <div role="alert" style={{ backgroundColor: Colors.errorLight, color: Colors.errorText, borderRadius: Radius.md, padding: Space.md, fontSize: Font.sm, marginTop: Space.md }}>{erro}</div>
      )}
      <div style={{ marginTop: Space.lg }}>
        <Button title="Enviar chamado" onClick={() => void enviar()} loading={enviando} />
      </div>
    </AjudaLayout>
  );
}
