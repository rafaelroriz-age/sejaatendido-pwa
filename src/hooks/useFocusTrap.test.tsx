import { render, screen, fireEvent } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusTrap } from './useFocusTrap';

function Harness({ onEscape }: { onEscape: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref, () => { onEscape(); setOpen(false); });
  return (
    <div>
      <button onClick={() => setOpen(true)}>abrir</button>
      {open && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="x">
          <button>um</button>
          <button>dois</button>
        </div>
      )}
    </div>
  );
}

describe('useFocusTrap', () => {
  it('foca o primeiro elemento, cicla com Tab/Shift+Tab, Escape fecha e devolve o foco', () => {
    const onEscape = vi.fn();
    render(<Harness onEscape={onEscape} />);
    const opener = screen.getByText('abrir');
    opener.focus();
    fireEvent.click(opener);

    const um = screen.getByText('um');
    const dois = screen.getByText('dois');
    expect(document.activeElement).toBe(um);

    dois.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(um);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(dois);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('puxa o foco de volta quando Tab sai do container', () => {
    render(<Harness onEscape={() => {}} />);
    const opener = screen.getByText('abrir');
    fireEvent.click(opener);
    opener.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByText('um'));
  });
});
