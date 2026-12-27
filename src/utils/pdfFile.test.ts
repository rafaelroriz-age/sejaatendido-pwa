import { describe, it, expect } from 'vitest';
import { isPdfFile, MAX_PDF_SIZE_BYTES } from './pdfFile';

const f = (name: string, type: string) => new File(['x'], name, { type });

describe('isPdfFile', () => {
  it('aceita MIME application/pdf', () => {
    expect(isPdfFile(f('carteira', 'application/pdf'))).toBe(true);
  });
  it('aceita extensão .pdf sem MIME', () => {
    expect(isPdfFile(f('carteira.pdf', ''))).toBe(true);
  });
  it('extensão é case-insensitive', () => {
    expect(isPdfFile(f('CARTEIRA.PDF', 'application/octet-stream'))).toBe(true);
  });
  it('rejeita imagem e nome com pdf no meio', () => {
    expect(isPdfFile(f('foto.png', 'image/png'))).toBe(false);
    expect(isPdfFile(f('pdf.txt', 'text/plain'))).toBe(false);
  });
});

describe('MAX_PDF_SIZE_BYTES', () => {
  it('vale 5 MB', () => {
    expect(MAX_PDF_SIZE_BYTES).toBe(5242880);
  });
});
