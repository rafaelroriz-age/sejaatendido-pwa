import { useEffect, useState, useCallback } from 'react';
import Colors, { Font, Radius } from '../theme/colors';
import Icon from './Icon';

type ToastType = 'error' | 'success' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  title?: string;
  message: string;
  code?: string;
}

let nextId = 1;

const TOAST_CONFIG: Record<ToastType, { bg: string; border: string; color: string; icon: 'x-circle' | 'check-circle' | 'alert-triangle' }> = {
  error:   { bg: Colors.errorLight, border: Colors.error, color: Colors.error, icon: 'x-circle' },
  success: { bg: Colors.successLight, border: Colors.success, color: Colors.success, icon: 'check-circle' },
  info:    { bg: Colors.infoLight, border: Colors.info, color: Colors.info, icon: 'alert-triangle' },
};

/**
 * Toast global, não bloqueante, que escuta os eventos `app:error` e `app:toast`
 * disparados por `showErrorAlert` / `showToast` (ver src/utils/errorHandler.ts).
 */
export default function Toast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const add = (type: ToastType) => (event: Event) => {
      const detail = (event as CustomEvent).detail as { title?: string; message?: string; type?: ToastType; code?: string } | undefined;
      const message = detail?.message?.trim();
      if (!message) return;
      const itemType: ToastType = type === 'error' ? 'error' : detail?.type === 'info' ? 'info' : type;
      const item: ToastItem = { id: nextId++, type: itemType, title: detail?.title, message,
        code: type === 'error' && typeof detail?.code === 'string' ? detail.code.trim() || undefined : undefined };
      setToasts((prev) => [...prev, item]);
      window.setTimeout(() => dismiss(item.id), 6000);
    };

    const onError = add('error');
    const onToast = add('success');

    window.addEventListener('app:error', onError as EventListener);
    window.addEventListener('app:toast', onToast as EventListener);
    return () => {
      window.removeEventListener('app:error', onError as EventListener);
      window.removeEventListener('app:toast', onToast as EventListener);
    };
  }, [dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      role="status"
      style={{
        position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)',
        zIndex: 9999, width: 'min(440px, calc(100vw - 32px))',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}
    >
      {toasts.map((toast) => {
        const cfg = TOAST_CONFIG[toast.type];
        return (
          <div
            key={toast.id}
            role="alert"
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 10,
              backgroundColor: cfg.bg, border: `1px solid ${cfg.border}`,
              borderRadius: Radius.md, padding: '12px 14px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            }}
          >
            <Icon name={cfg.icon} size={20} color={cfg.color} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ flex: 1 }}>
              {toast.title && <div style={{ fontSize: Font.sm, fontWeight: 800, color: cfg.color, marginBottom: 2 }}>{toast.title}</div>}
              <div style={{ fontSize: Font.sm, color: Colors.textPrimary, lineHeight: '20px' }}>{toast.message}</div>
              {toast.code && (
                <div style={{ fontSize: Font.xs, color: Colors.textSecondary, marginTop: 4, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                  Código de suporte: {toast.code}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Fechar aviso"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: cfg.color, padding: 0, flexShrink: 0 }}
            >
              <Icon name="x-circle" size={18} color={cfg.color} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
