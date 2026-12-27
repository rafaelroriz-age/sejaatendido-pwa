import { describe, expect, it, vi } from 'vitest';
import { openExternal, safeExternalUrl } from './safeUrl';

describe('safeExternalUrl', () => {
  it('aceita https e http', () => {
    expect(safeExternalUrl('https://meet.google.com/sala-123')).toBe('https://meet.google.com/sala-123');
    expect(safeExternalUrl(' http://exemplo.com/a ')).toBe('http://exemplo.com/a');
  });

  it('rejeita esquemas perigosos e valores inválidos', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('/rota-relativa')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
    expect(safeExternalUrl(123)).toBeNull();
  });
});

describe('openExternal', () => {
  it('abre só links seguros, sem opener', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    expect(openExternal('javascript:alert(1)')).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(openExternal('https://wa.me/5562999999999')).toBe(true);
    expect(open).toHaveBeenCalledWith('https://wa.me/5562999999999', '_blank', 'noopener,noreferrer');
    open.mockRestore();
  });
});
