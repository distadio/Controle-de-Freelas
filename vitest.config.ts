import { defineConfig } from 'vitest/config';

// Testes dos serviços (regras de negócio puras, sem tela)
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
