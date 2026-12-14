import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Local BI client → remote EXFIN API (avoids browser CORS on :8000)
  server: {
    // Cloudflare Tunnel / trycloudflare.com Host header
    allowedHosts: ['.trycloudflare.com', '.lanly.app'],
    proxy: {
      '/api': {
        target: process.env.EXFIN_API_PROXY_TARGET || 'http://185.87.120.228:8000',
        changeOrigin: true,
      },
      '/docs': {
        target: process.env.EXFIN_API_PROXY_TARGET || 'http://185.87.120.228:8000',
        changeOrigin: true,
      },
      '/metrics': {
        target: process.env.EXFIN_API_PROXY_TARGET || 'http://185.87.120.228:8000',
        changeOrigin: true,
      },
    },
  },
})
