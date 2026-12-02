import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Etapa 6.5: plazo por prueba 5 s → 15 s, por el mismo motivo que asyncUtilTimeout en src/test/setup.ts.
    testTimeout: 15_000,
  },
})
