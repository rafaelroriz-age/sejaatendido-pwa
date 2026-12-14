import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('jsqr', () => ({ default: vi.fn() }));

import jsQR from 'jsqr';
import { decodeQrFromImageData, shouldScan, QR_SCAN_INTERVAL_MS } from './qrScan';

const mockJsQR = vi.mocked(jsQR);
const data = new Uint8ClampedArray(4 * 4 * 4);

describe('decodeQrFromImageData', () => {
  beforeEach(() => mockJsQR.mockReset());

  it('repassa inversionAttempts: attemptBoth', () => {
    mockJsQR.mockReturnValue(null);
    decodeQrFromImageData(data, 4, 4);
    expect(mockJsQR).toHaveBeenCalledWith(data, 4, 4, { inversionAttempts: 'attemptBoth' });
  });

  it('retorna o texto quando há código', () => {
    mockJsQR.mockReturnValue({ data: 'payload-crm' } as never);
    expect(decodeQrFromImageData(data, 4, 4)).toBe('payload-crm');
  });

  it('retorna null quando jsQR devolve null', () => {
    mockJsQR.mockReturnValue(null);
    expect(decodeQrFromImageData(data, 4, 4)).toBeNull();
  });

  it('retorna null quando o texto é vazio', () => {
    mockJsQR.mockReturnValue({ data: '' } as never);
    expect(decodeQrFromImageData(data, 4, 4)).toBeNull();
  });
});

describe('shouldScan', () => {
  it('limita a ~5 varreduras por segundo', () => {
    expect(QR_SCAN_INTERVAL_MS).toBe(200);
    expect(shouldScan(100, 0)).toBe(false);
    expect(shouldScan(200, 0)).toBe(true);
    expect(shouldScan(250, 100, 100)).toBe(true);
  });
});
