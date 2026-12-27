import jsQR from 'jsqr';

/** Intervalo mínimo entre varreduras (~5 por segundo): attemptBoth roda 2 passadas por frame. */
export const QR_SCAN_INTERVAL_MS = 200;

/** Decodifica um QR (normal ou claro sobre fundo escuro). Retorna o texto ou null. */
export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  return code?.data ? code.data : null;
}

/** Decide se já passou tempo suficiente desde a última varredura. */
export function shouldScan(
  now: number,
  lastScanAt: number,
  intervalMs: number = QR_SCAN_INTERVAL_MS,
): boolean {
  return now - lastScanAt >= intervalMs;
}
