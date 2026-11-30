import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tamaguiPlugin } from '@tamagui/vite-plugin'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { mockApiPlugin } from './mock-server/plugin.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('.', import.meta.url))
  // API_URL (shell or .env file) points /api at a real backend; without it,
  // `vite dev` serves the file-backed mock API from mock-server/.
  const apiUrl = loadEnv(mode, root, '').API_URL?.trim()
  const useMockApi = !apiUrl && !process.env.VITEST

  return {
    plugins: [
      react(),
      tamaguiPlugin({
        config: './src/shared/ui/tamagui/tamagui.config.ts',
        components: ['tamagui'],
        disableExtraction: true,
      }),
      tailwindcss(),
      ...(useMockApi ? [mockApiPlugin()] : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: apiUrl ? { proxy: { '/api': { target: apiUrl, changeOrigin: true } } } : {},
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/shared/lib/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  }
})
