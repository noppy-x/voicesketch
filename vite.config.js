import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const elevenKey = env.VITE_ELEVENLABS_API_KEY || ''
  const anthropicKey = env.VITE_ANTHROPIC_API_KEY || ''
  const falKey = env.VITE_FAL_API_KEY || ''

  const setElevenLabsKey = (proxyReq) => {
    if (elevenKey) proxyReq.setHeader('xi-api-key', elevenKey)
  }

  const setAnthropicHeaders = (proxyReq) => {
    if (anthropicKey) proxyReq.setHeader('x-api-key', anthropicKey)
    proxyReq.setHeader('anthropic-version', '2023-06-01')
  }

  const setFalAuth = (proxyReq) => {
    if (falKey) proxyReq.setHeader('Authorization', `Key ${falKey}`)
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/__proxy/elevenlabs': {
          target: 'https://api.elevenlabs.io',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/__proxy\/elevenlabs/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', setElevenLabsKey)
          },
        },
        '/__proxy/anthropic': {
          target: 'https://api.anthropic.com',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/__proxy\/anthropic/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', setAnthropicHeaders)
          },
        },
        '/__proxy/fal': {
          target: 'https://fal.run',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/__proxy\/fal/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', setFalAuth)
          },
        },
      },
    },
  }
})
