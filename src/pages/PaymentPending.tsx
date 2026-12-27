import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { syncPagamento } from '../services/api';
import PaymentResultScreen, { supportCodeFromConsulta } from '../components/PaymentResultScreen';

export default function PaymentPending() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const externalReference = params.get('external_reference');
  const queryString = params.toString();
  const consultaIdFromQuery = params.get('consultaId') ?? params.get('consulta_id');
  const consultaId = useMemo(() => consultaIdFromQuery ?? externalReference, [consultaIdFromQuery, externalReference]);

  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function reconcilePaymentStatus() {
      if (!consultaId) return;
      try {
        const result = await syncPagamento(consultaId);
        if (!active) return;
        const nextStatus = (result?.status ?? '').toUpperCase();
        setSyncStatus(result?.status ?? null);

        if (nextStatus === 'PAGO') {
          navigate(`/payment/success${queryString ? `?${queryString}` : ''}`, { replace: true });
        }
      } catch {
        if (!active) return;
        setSyncError('Não foi possível sincronizar o status do pagamento agora.');
      }
    }

    reconcilePaymentStatus();

    return () => {
      active = false;
    };
  }, [consultaId, navigate, queryString]);

  return (
    <PaymentResultScreen
      variant="pending"
      syncStatus={syncStatus}
      syncError={syncError}
      supportCode={supportCodeFromConsulta(consultaId)}
      primaryAction={{ label: 'Ir para o Painel', onClick: () => navigate('/dashboard') }}
    />
  );
}
