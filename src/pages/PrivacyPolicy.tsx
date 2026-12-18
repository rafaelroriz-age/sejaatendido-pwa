import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Colors, { Font, Radius, Space } from '../theme/colors';
import { LEGAL_CONTROLLER, LEGAL_PRIVACY_EFFECTIVE_DATE, LEGAL_PRIVACY_VERSION } from '../config/legal';
import { sendFrontendTelemetryEvent } from '../services/api';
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

export default function PrivacyPolicy() {
  const navigate = useNavigate();
  const voltar = useVoltar();

  useEffect(() => {
    void sendFrontendTelemetryEvent('legal_privacy_view', { version: LEGAL_PRIVACY_VERSION });
  }, []);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>Política de Privacidade</span>
      </div>

      <div style={{ padding: 20, maxWidth: 940, margin: '0 auto' }}>
        <div style={cardStyle}>
          <h1 style={{ marginTop: 0, marginBottom: 8, color: Colors.textPrimary, fontSize: Font.xl, fontWeight: 800 }}>Política de Privacidade - SejaAtendido</h1>
          <p style={{ ...paragraphStyle, marginBottom: 4 }}><strong>Versão:</strong> {LEGAL_PRIVACY_VERSION}</p>
          <p style={{ ...paragraphStyle, marginBottom: Space.md }}><strong>Data de vigência:</strong> {LEGAL_PRIVACY_EFFECTIVE_DATE}</p>

          <div style={{ marginTop: Space.xl }}>
            <Section title="1. Quem controla seus dados">
              <p style={paragraphStyle}><strong>Controlador:</strong> {LEGAL_CONTROLLER.razaoSocial}</p>
              <p style={paragraphStyle}><strong>CNPJ:</strong> {LEGAL_CONTROLLER.cnpj}</p>
              <p style={paragraphStyle}><strong>Endereço:</strong> {LEGAL_CONTROLLER.endereco}</p>
              <p style={paragraphStyle}><strong>Contato de privacidade:</strong> {LEGAL_CONTROLLER.contatoPrivacidade}</p>
              <p style={paragraphStyle}><strong>Encarregado/DPO:</strong> {LEGAL_CONTROLLER.dpo}</p>
            </Section>

            <Section title="2. Quais dados tratamos">
              <p style={paragraphStyle}>Dados cadastrais: nome, email, CPF, telefone e tipo de conta.</p>
              <p style={paragraphStyle}>Dados de autenticação e segurança: senha com hash, tokens, sessão e logs.</p>
              <p style={paragraphStyle}>Dados operacionais: agendamentos, status de consulta e notificações.</p>
              <p style={paragraphStyle}>Dados financeiros operacionais: identificadores de pagamento e repasse.</p>
              <p style={paragraphStyle}>Pagamento com cartão: número, validade, código de segurança, nome impresso e dados do titular (CPF, email, telefone e endereço de cobrança), enviados ao provedor de pagamento Asaas.</p>
              <p style={paragraphStyle}>Dados de profissionais: número e UF do CRM, cópia da carteirinha CRM em PDF, dados bancários e chave Pix.</p>
              <p style={paragraphStyle}>Dados técnicos: IP, dispositivo e metadados necessários para segurança e funcionamento.</p>
            </Section>

            <Section title="2.1. Dados sensíveis de saúde">
              <p style={paragraphStyle}>O motivo da consulta e os sintomas informados no agendamento, as mensagens do chat e o próprio histórico de consultas podem revelar dados sobre a sua saúde, que a LGPD classifica como sensíveis.</p>
              <p style={paragraphStyle}>Informe apenas o necessário para o atendimento. Esses dados são usados para viabilizar o atendimento, proteger a plataforma e cumprir a lei, e não são usados para publicidade.</p>
            </Section>

            <Section title="3. Finalidades do tratamento">
              <p style={paragraphStyle}>Criar e manter contas.</p>
              <p style={paragraphStyle}>Autenticar usuários e proteger acessos.</p>
              <p style={paragraphStyle}>Executar agendamentos e fluxo de atendimento.</p>
              <p style={paragraphStyle}>Processar pagamentos e repasses.</p>
              <p style={paragraphStyle}>Enviar comunicações transacionais por email, push e WhatsApp.</p>
              <p style={paragraphStyle}>Prevenir fraude, abuso e incidentes de segurança.</p>
              <p style={paragraphStyle}>Cumprir obrigações legais e regulatórias.</p>
            </Section>

            <Section title="4. Bases legais (LGPD)">
              <p style={paragraphStyle}>Execução de contrato.</p>
              <p style={paragraphStyle}>Cumprimento de obrigação legal e regulatória.</p>
              <p style={paragraphStyle}>Exercício regular de direitos.</p>
              <p style={paragraphStyle}>Legítimo interesse com salvaguardas proporcionais.</p>
              <p style={paragraphStyle}>Consentimento, quando aplicável.</p>
              <p style={paragraphStyle}>Para dados sensíveis de saúde (art. 11 da LGPD): consentimento específico e destacado ou, sem ele, quando indispensável ao cumprimento de obrigação legal ou regulatória, ao exercício regular de direitos, à tutela da saúde em procedimento realizado por profissionais de saúde ou à prevenção à fraude e à segurança na autenticação.</p>
            </Section>

            <Section title="5. Compartilhamento de dados">
              <p style={paragraphStyle}>Com o profissional escolhido (dados do paciente necessários ao atendimento) e com o paciente (identificação do profissional).</p>
              <p style={paragraphStyle}>Com provedores de infraestrutura e banco de dados: Render (servidor da plataforma) e GitHub Pages (hospedagem do site).</p>
              <p style={paragraphStyle}>Com o provedor de pagamento Asaas.</p>
              <p style={paragraphStyle}>Com provedores de autenticação e comunicação, como o serviço de videochamada escolhido pelo médico (Google Meet ou Zoom, por exemplo) e o WhatsApp (quando você usa esse canal). Esses serviços seguem também as próprias políticas de privacidade.</p>
              <p style={paragraphStyle}>Com autoridades públicas, quando houver obrigação legal.</p>
            </Section>

            <Section title="6. Retenção e descarte">
              <p style={paragraphStyle}>Os dados são mantidos pelo período necessário para cumprir finalidades legítimas, obrigações legais e defesa de direitos.</p>
              <p style={paragraphStyle}>Após o prazo aplicável, ocorre descarte seguro ou anonimização.</p>
            </Section>

            <Section title="7. Segurança da informação">
              <p style={paragraphStyle}>Adotamos medidas técnicas e organizacionais para proteger dados pessoais.</p>
              <p style={paragraphStyle}>Acesso interno é restrito por necessidade.</p>
              <p style={paragraphStyle}>Eventos críticos possuem rastreabilidade e monitoramento.</p>
            </Section>

            <Section title="8. Direitos do titular">
              <p style={paragraphStyle}>Confirmação de tratamento.</p>
              <p style={paragraphStyle}>Acesso e correção de dados.</p>
              <p style={paragraphStyle}>Anonimização, bloqueio ou eliminação quando aplicável.</p>
              <p style={paragraphStyle}>Portabilidade quando cabível.</p>
              <p style={paragraphStyle}>Informação sobre compartilhamento.</p>
              <p style={paragraphStyle}>Revogação de consentimento nos casos aplicáveis.</p>
              <p style={paragraphStyle}>Petição à Autoridade Nacional de Proteção de Dados (ANPD).</p>
              <p style={{ ...paragraphStyle, marginTop: 6 }}><strong>Canal de atendimento ao titular:</strong> {LEGAL_CONTROLLER.canalTitular}</p>
              <p style={paragraphStyle}><strong>Prazo de resposta:</strong> {LEGAL_CONTROLLER.prazoResposta}</p>
            </Section>

            <Section title="9. Transferência internacional">
              <p style={paragraphStyle}>Quando houver uso de fornecedores fora do Brasil, adotamos salvaguardas contratuais e técnicas adequadas.</p>
            </Section>

            <Section title="10. Armazenamento no seu aparelho">
              <p style={paragraphStyle}>O aplicativo guarda no navegador os dados de sessão, o seu perfil e as preferências, para manter você conectado. Ao sair da conta, esses dados são apagados.</p>
            </Section>

            <Section title="11. Atualizações desta política">
              <p style={paragraphStyle}>Podemos atualizar esta política para refletir mudanças legais, regulatórias e operacionais.</p>
              <p style={paragraphStyle}>A versão vigente estará sempre disponível na plataforma.</p>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
