import React from 'react';
import { useNavigate } from 'react-router-dom';
import Colors, { Font, Radius, Space } from '../theme/colors';
import { useVoltar } from '../hooks/useVoltar';

const cardStyle: React.CSSProperties = {
  backgroundColor: Colors.card,
  borderRadius: Radius.xl,
  padding: Space.xl,
  boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
};

const paragraphStyle: React.CSSProperties = {
  color: Colors.textSecondary,
  fontSize: Font.sm,
  lineHeight: '24px',
  margin: 0,
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: Space.lg }}>
      <h2 style={{ marginTop: 0, marginBottom: Space.sm, color: Colors.textPrimary, fontSize: Font.lg, fontWeight: 800 }}>{title}</h2>
      <div style={{ display: 'grid', gap: 10 }}>{children}</div>
    </section>
  );
}

export default function Lgpd() {
  const navigate = useNavigate();
  const voltar = useVoltar();

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>LGPD</span>
      </div>

      <div style={{ padding: 20, maxWidth: 940, margin: '0 auto' }}>
        <div style={cardStyle}>
          <h1 style={{ marginTop: 0, marginBottom: 8, color: Colors.textPrimary, fontSize: Font.xl, fontWeight: 800 }}>LGPD - Base Legal e Registro de Operações (RoPA)</h1>
          <p style={{ ...paragraphStyle, marginBottom: Space.lg }}>
            Esta página resume as bases legais e o mapa de operações de dados pessoais usados no SejaAtendido.
          </p>

          <Section title="Bases legais aplicadas">
            <p style={paragraphStyle}><strong>Execução de contrato:</strong> cadastro, autenticação, agendamento, atendimento, pagamento e repasse.</p>
            <p style={paragraphStyle}><strong>Obrigação legal/regulatória:</strong> registros exigidos por lei e cooperação com autoridades.</p>
            <p style={paragraphStyle}><strong>Exercício regular de direitos:</strong> prevenção e resposta a disputas, auditorias e defesa judicial/administrativa.</p>
            <p style={paragraphStyle}><strong>Legítimo interesse:</strong> segurança, prevenção de fraude e melhoria operacional com salvaguardas.</p>
            <p style={paragraphStyle}><strong>Consentimento:</strong> quando requerido para finalidades específicas e destacadas.</p>
            <p style={paragraphStyle}><strong>Dados sensíveis de saúde (art. 11):</strong> consentimento específico e destacado, obrigação legal, exercício regular de direitos, tutela da saúde por profissionais de saúde e prevenção à fraude na autenticação.</p>
          </Section>

          <Section title="RoPA resumido (operações de tratamento)">
            <p style={paragraphStyle}><strong>Cadastro:</strong> coleta de identificação e contato para criação da conta.</p>
            <p style={paragraphStyle}><strong>Autenticação e segurança:</strong> tokens, logs técnicos e rastros de sessão para proteção da plataforma.</p>
            <p style={paragraphStyle}><strong>Agenda e consultas:</strong> dados necessários para operacionalizar agendamentos e atendimento.</p>
            <p style={paragraphStyle}><strong>Atendimento (dado sensível):</strong> motivo da consulta, sintomas e mensagens do chat entre paciente e profissional.</p>
            <p style={paragraphStyle}><strong>Pagamentos e repasses:</strong> IDs financeiros, dados do titular do cartão enviados ao Asaas, dados bancários do profissional e conciliação.</p>
            <p style={paragraphStyle}><strong>Validação profissional:</strong> CRM, UF e carteirinha em PDF.</p>
            <p style={paragraphStyle}><strong>Comunicações transacionais:</strong> envio de notificações de operação, sem finalidade publicitária indevida.</p>
          </Section>

          <Section title="Direitos do titular e governança">
            <p style={paragraphStyle}>Atendimento a solicitações de acesso, correção e demais direitos previstos na LGPD.</p>
            <p style={paragraphStyle}>Controles de acesso interno por necessidade, trilha de auditoria e monitoramento de eventos críticos.</p>
            <p style={paragraphStyle}>Revisão periódica de riscos de privacidade e atualização de salvaguardas técnicas/organizacionais.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}
