// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Confere as dimensões reais dos ícones do PWA lendo o cabeçalho IHDR do PNG
// (bytes 16-24: largura e altura, big-endian). Sem build e sem rede.
// Contexto: docs/plans/divergencias.md, seção SA65 (ícones 192/512 iguais ao 1080x1080).
const root = process.cwd();
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function readPngSize(relativePath: string): { width: number; height: number } {
  const bytes = readFileSync(join(root, relativePath));
  expect(bytes.length).toBeGreaterThanOrEqual(24);
  expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('ícones do PWA', () => {
  it('public/logo192.png tem 192x192 no cabeçalho', () => {
    expect(readPngSize('public/logo192.png')).toEqual({ width: 192, height: 192 });
  });

  it('public/logo512.png tem 512x512 no cabeçalho', () => {
    expect(readPngSize('public/logo512.png')).toEqual({ width: 512, height: 512 });
  });

  it('os tamanhos batem com os declarados no manifest de vite.config.ts', () => {
    const config = readFileSync(join(root, 'vite.config.ts'), 'utf8');
    expect(config).toContain("src: 'logo192.png', sizes: '192x192'");
    expect(config).toContain("src: 'logo512.png', sizes: '512x512'");
  });
});
