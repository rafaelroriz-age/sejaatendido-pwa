import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Os testes do fluxo de cartão exercitam o checkout completo; o padrão de produção
    // (só PIX, flag desligada) é coberto em Payment.somentePix.test.tsx via vi.stubEnv.
    env: { VITE_FF_CARTAO: 'true' },
    // Worktrees do backlog-auto ficam em .claude/worktrees e contêm cópias do projeto.
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'scripts/**/*.test.ts'],
    // tests/e2e é do Playwright (npm run test:e2e); o vitest nunca deve coletá-lo.
    exclude: [...configDefaults.exclude, '.claude/**', 'backlog-auto/**', 'tests/e2e/**'],
  },
});
