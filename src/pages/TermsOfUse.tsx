import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Colors, { Font, Radius, Space } from '../theme/colors';
import { LEGAL_CONTROLLER, LEGAL_EFFECTIVE_DATE, LEGAL_TERMS_VERSION } from '../config/legal';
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

export default function TermsOfUse() {
  const navigate = useNavigate();
  const voltar = useVoltar();

  useEffect(() => {
    void sendFrontendTelemetryEvent('legal_terms_view', { version: LEGAL_TERMS_VERSION });
  }, []);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: Colors.bg }}>
      <div style={{ backgroundColor: Colors.primary, padding: '28px 16px 16px', borderRadius: '0 0 20px 20px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
        <button onClick={voltar} style={{ justifySelf: 'start', color: '#fff', fontSize: 15, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>← Voltar</button>
        <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>Termos e Condições</span>
      </div>

      <div style={{ padding: 20, maxWidth: 940, margin: '0 auto' }}>
        <div style={cardStyle}>
          <h1 style={{ marginTop: 0, marginBottom: 8, color: Colors.textPrimary, fontSize: Font.xl, fontWeight: 800 }}>Termos e Condições de Uso - SejaAtendido</h1>
          <p style={{ ...paragraphStyle, marginBottom: 4 }}><strong>Versão:</strong> {LEGAL_TERMS_VERSION}</p>
          <p style={{ ...paragraphStyle, marginBottom: Space.md }}><strong>Data de vigência:</strong> {LEGAL_EFFECTIVE_DATE}</p>
          <p style={paragraphStyle}>
            Ao criar conta e utilizar a plataforma SejaAtendido, você declara que leu e concorda com estes Termos e Condições de Uso e com a Política de Privacidade.
          </p>

          <div style={{ marginTop: Space.xl }}>
            <Section title="1. Partes">
              <p style={paragraphStyle}>Este termo regula a relação entre {LEGAL_CONTROLLER.razaoSocial}, inscrita no CNPJ {LEGAL_CONTROLLER.cnpj}, com sede em {LEGAL_CONTROLLER.endereco}, e os usuários da plataforma SejaAtendido, incluindo pacientes e profissionais de saúde.</p>
            </Section>

            <Section title="2. Objeto">
              <p style={paragraphStyle}>A plataforma intermedeia o agendamento de consultas, a comunicação entre usuários, o processamento de pagamentos e os repasses financeiros ao profissional, conforme regras vigentes.</p>
            </Section>

            <Section title="Atenção: não é um serviço de emergência">
              <p style={paragraphStyle}>A plataforma não atende urgências nem emergências. Em caso de risco à vida ou sintomas graves, ligue para o SAMU (192) ou procure o pronto-socorro mais próximo.</p>
            </Section>

            <Section title="3. Cadastro e segurança de acesso">
              <p style={paragraphStyle}>O usuário deve fornecer dados verdadeiros, atualizados e completos.</p>
              <p style={paragraphStyle}>O usuário é responsável pela guarda de senha, sessão e dispositivos.</p>
              <p style={paragraphStyle}>A plataforma poderá suspender ou encerrar contas em caso de fraude, uso indevido, violação legal ou risco à segurança.</p>
            </Section>

            <Section title="4. Regras específicas para profissionais">
              <p style={paragraphStyle}>O profissional é responsável pela veracidade dos dados cadastrais, profissionais e bancários.</p>
              <p style={paragraphStyle}>A liberação de funcionalidades pode depender de validações cadastrais e documentais.</p>
              <p style={paragraphStyle}>O profissional deve observar integralmente as normas éticas e regulatórias aplicáveis à sua atividade.</p>
              <p style={paragraphStyle}>A plataforma não fornece a sala de videochamada. O profissional cria a sala no serviço de sua escolha (por exemplo, Google Meet, Zoom ou Microsoft Teams) e informa o link na plataforma antes do horário da consulta.</p>
              <p style={paragraphStyle}>O profissional é o responsável pela sala: pela criação, pelo funcionamento, pelo acesso do paciente e pelo sigilo do atendimento, observadas as normas do Conselho Federal de Medicina para a telemedicina. As condições de uso e de privacidade do serviço escolhido são as do respectivo fornecedor.</p>
              <p style={paragraphStyle}>Se o link da sala não for informado ou a sala não funcionar no horário marcado, a consulta poderá ser tratada como ausência do profissional, sem cobrança do paciente, que poderá remarcar pela plataforma.</p>
            </Section>

            <Section title="5. Regras específicas para pacientes">
              <p style={paragraphStyle}>O paciente deve informar dados corretos para agendamento e atendimento.</p>
              <p style={paragraphStyle}>O paciente pode cancelar pela plataforma uma consulta ainda não aceita pelo profissional. Depois do aceite, o cancelamento pela plataforma exige antecedência mínima de 24 horas.</p>
              <p style={paragraphStyle}>Consulta não respondida pelo profissional até o horário marcado é cancelada sem cobrança.</p>
              <p style={paragraphStyle}>O paciente acessa a consulta pelo botão "Entrar na consulta" do app ou pelo link enviado por e-mail e WhatsApp, que levam à sala criada pelo profissional.</p>
            </Section>

            <Section title="6. Pagamentos, taxas e repasses">
              <p style={paragraphStyle}>Os pagamentos são processados pelo provedor Asaas, por PIX ou cartão.</p>
              <p style={paragraphStyle}>A cobrança é liberada somente depois que a consulta é concluída.</p>
              <p style={paragraphStyle}>Em caso de cobrança indevida ou duplicada, ou para pedir reembolso, contate {LEGAL_CONTROLLER.canalTitular}. Ficam preservados os direitos previstos no Código de Defesa do Consumidor, inclusive o de arrependimento (art. 49), quando aplicável.</p>
              <p style={paragraphStyle}>Taxas da plataforma e regras de repasse seguem a política comercial vigente no momento da contratação.</p>
              <p style={paragraphStyle}>Prazos, fluxo e disponibilidade de repasse dependem de cadastro bancário válido e das regras dos provedores de pagamento.</p>
            </Section>

            <Section title="7. Limitação de responsabilidade">
              <p style={paragraphStyle}>A plataforma atua como intermediadora tecnológica.</p>
              <p style={paragraphStyle}>A conduta clínica e as decisões médicas são de responsabilidade exclusiva do profissional.</p>
              <p style={paragraphStyle}>A plataforma adota boas práticas de disponibilidade e segurança, sem garantia de operação ininterrupta.</p>
            </Section>

            <Section title="8. Propriedade intelectual">
              <p style={paragraphStyle}>Marca, software, layout, conteúdo e tecnologia da plataforma são protegidos por lei.</p>
              <p style={paragraphStyle}>É vedado copiar, explorar, reproduzir, modificar ou realizar engenharia reversa sem autorização.</p>
            </Section>

            <Section title="9. Privacidade e dados pessoais">
              <p style={paragraphStyle}>O tratamento de dados pessoais, inclusive dados sensíveis de saúde, segue a Política de Privacidade e a legislação aplicável, incluindo a LGPD.</p>
              <p style={paragraphStyle}>Ao utilizar a plataforma, o usuário declara ciência sobre as finalidades e bases legais de tratamento.</p>
            </Section>

            <Section title="10. Suspensão, encerramento e alterações">
              <p style={paragraphStyle}>A conta pode ser suspensa ou encerrada por violação destes termos, suspeita de fraude, obrigação legal ou risco operacional.</p>
              <p style={paragraphStyle}>A plataforma poderá atualizar estes termos, informando alterações relevantes em canal apropriado.</p>
            </Section>

            <Section title="11. Lei aplicável e foro">
              <p style={paragraphStyle}>Aplica-se a legislação brasileira.</p>
              <p style={paragraphStyle}>Fica eleito o foro de {LEGAL_CONTROLLER.foro}, salvo disposição legal diversa.</p>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
