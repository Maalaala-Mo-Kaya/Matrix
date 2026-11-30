import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tamaguiPlugin } from '@tamagui/vite-plugin'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // API_URL (shell or .env file) overrides where /api is proxied; default is the local backend.
  const root = fileURLToPath(new URL('.', import.meta.url))
  const apiUrl = loadEnv(mode, root, '').API_URL?.trim() || 'http://127.0.0.1:8002'

  return {
    plugins: [
      react(),
      tamaguiPlugin({
        config: './src/shared/ui/tamagui/tamagui.config.ts',
        components: ['tamagui'],
        disableExtraction: true,
      }),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: { proxy: { '/api': { target: apiUrl, changeOrigin: true } } },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/shared/lib/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  }
})
