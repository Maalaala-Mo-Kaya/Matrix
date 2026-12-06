import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tamaguiPlugin } from '@tamagui/vite-plugin'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // API_URL and PORT (shell or .env file) configure the /api proxy target and dev server port.
  const root = fileURLToPath(new URL('.', import.meta.url))
  const env = loadEnv(mode, root, '')
  const apiUrl = env.API_URL?.trim()
  const port = env.PORT ? Number(env.PORT) : undefined
  if (mode === 'development' && !apiUrl) {
    throw new Error('Missing API_URL in frontend/.env (copy frontend/.env.sample to frontend/.env).')
  }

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
    server: {
      ...(port ? { port } : {}),
      ...(apiUrl ? { proxy: { '/api': { target: apiUrl, changeOrigin: true } } } : {}),
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/shared/lib/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  }
})
