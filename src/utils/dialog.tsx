import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Colors, { Font, Radius } from '../theme/colors';
import Button from '../components/Button';

type Kind = 'alert' | 'confirm' | 'prompt';

interface DialogState {
  kind: Kind;
  title: string;
  message: string;
  initialValue?: string;
  onResolve: (result: string | boolean | null) => void;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  backgroundColor: Colors.inputBg,
  border: `1.5px solid ${Colors.border}`,
  borderRadius: Radius.md,
  padding: '12px 14px',
  fontSize: Font.md,
  color: Colors.textPrimary,
  outline: 'none',
  marginTop: 12,
};

function DialogModal({ kind, title, message, initialValue, onResolve }: DialogState) {
  const [value, setValue] = useState(initialValue ?? '');
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onResolve(kind === 'confirm' ? false : null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed', inset: 0, zIndex: 10000,
        backgroundColor: Colors.overlayDark,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          backgroundColor: Colors.card, borderRadius: Radius.lg, padding: 24,
          width: 'min(420px, 100%)', boxShadow: '0 16px 48px rgba(0,0,0,0.25)',
        }}
      >
        <div style={{ fontSize: Font.lg, fontWeight: 800, color: Colors.textPrimary, marginBottom: 8 }}>{title}</div>
        <div style={{ fontSize: Font.sm, color: Colors.textSecondary, lineHeight: '22px', marginBottom: 20 }}>{message}</div>

        {kind === 'prompt' && (
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onResolve(value);
              if (e.key === 'Escape') onResolve(null);
            }}
            placeholder="Digite aqui"
            style={inputStyle}
          />
        )}

        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          {kind === 'confirm' && (
            <Button title="Cancelar" variant="secondary" onClick={() => onResolve(false)} style={{ flex: 1 }} />
          )}
          {kind === 'alert' && (
            <Button title="OK" onClick={() => onResolve(null)} style={{ flex: 1 }} />
          )}
          {kind === 'confirm' && (
            <Button title="Confirmar" onClick={() => onResolve(true)} style={{ flex: 1 }} />
          )}
          {kind === 'prompt' && (
            <>
              <Button title="Cancelar" variant="secondary" onClick={() => onResolve(null)} style={{ flex: 1 }} />
              <Button title="Confirmar" onClick={() => onResolve(value)} style={{ flex: 1 }} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

let container: HTMLDivElement | null = null;
let root: ReturnType<typeof createRoot> | null = null;

function openDialog(state: Omit<DialogState, 'onResolve'>): Promise<string | boolean | null> {
  if (!container) {
    container = document.createElement('div');
    document.body.appendChild(container);
  }
  root = createRoot(container);

  return new Promise((resolve) => {
    const onResolve = (result: string | boolean | null) => {
      root?.unmount();
      root = null;
      container?.remove();
      container = null;
      resolve(result);
    };
    root?.render(<DialogModal {...state} onResolve={onResolve} />);
  });
}

export function alertDialog(message: string, title = 'Aviso'): Promise<void> {
  return openDialog({ kind: 'alert', title, message }).then(() => undefined);
}

export function confirmDialog(message: string, title = 'Confirmação'): Promise<boolean> {
  return openDialog({ kind: 'confirm', title, message }).then((r) => r === true);
}

export function promptDialog(message: string, title = 'Informe', initialValue = ''): Promise<string | null> {
  return openDialog({ kind: 'prompt', title, message, initialValue }).then((r) =>
    typeof r === 'string' ? r : null,
  );
}
