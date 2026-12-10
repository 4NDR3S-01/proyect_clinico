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
    // Etapa 7.1 · barrera de red de Vitest: .env.local apunta a la API remota y Vite lo carga también en modo test.
    // Las pruebas usan una dirección local de descarte (puerto 9, conexión rechazada) y src/test/setup.ts bloquea
    // cualquier destino que no sea de bucle local. Ninguna prueba debe salir a la red.
    env: { VITE_API_BASE_URL: 'http://127.0.0.1:9/api' },
  },
})
