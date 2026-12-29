import { defineConfig, type Plugin } from 'vite'
import path from 'path'
import http from 'node:http'
import https from 'node:https'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function hubUpstreamFromCookie(cookieHeader?: string, fallback = ''): string {
  const raw = String(cookieHeader || '')
  const m = raw.match(/(?:^|;\s*)exfin_upstream=([^;]+)/)
  if (m?.[1]) {
    try {
      const u = decodeURIComponent(m[1]).replace(/\/$/, '')
      if (/^https?:\/\//i.test(u)) return u
    } catch {
      /* ignore */
    }
  }
  return fallback
}

function isHubProxyPath(url = ''): boolean {
  const pathOnly = url.split('?')[0] || ''
  return (
    pathOnly === '/health' ||
    pathOnly === '/docs' ||
    pathOnly.startsWith('/docs/') ||
    pathOnly === '/metrics' ||
    pathOnly.startsWith('/metrics/') ||
    pathOnly === '/api' ||
    pathOnly.startsWith('/api/')
  )
}

/** Vite 6 `proxy.router` cookie hedefini yok sayıyor; Hub’ı middleware ile yönlendir. */
function exfinHubCookieProxyPlugin(): Plugin {
  const envTarget = String(process.env.EXFIN_API_PROXY_TARGET || '')
    .trim()
    .replace(/\/$/, '')
  const optionalFallback = /^https?:\/\//i.test(envTarget) ? envTarget : ''

  return {
    name: 'exfin-hub-cookie-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!isHubProxyPath(req.url || '')) return next()

        const upstream = hubUpstreamFromCookie(req.headers.cookie, optionalFallback)
        if (!upstream) {
          res.statusCode = 401
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ detail: 'Hub cookie yok. Server Code ile giriş yapın.' }))
          return
        }

        let target: URL
        try {
          target = new URL(req.url || '/', `${upstream}/`)
        } catch {
          res.statusCode = 502
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ detail: 'Hub adresi geçersiz.' }))
          return
        }

        const lib = target.protocol === 'https:' ? https : http
        const headers = { ...req.headers, host: target.host }
        const proxyReq = lib.request(
          target,
          { method: req.method, headers },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers)
            proxyRes.pipe(res)
          },
        )
        proxyReq.on('error', (err) => {
          if (!res.headersSent) {
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
          }
          res.end(JSON.stringify({ detail: `Hub proxy hatası: ${err.message}` }))
        })
        req.pipe(proxyReq)
      })
    },
  }
}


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
    exfinHubCookieProxyPlugin(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/apple-touch-icon.png',
        'icons/icon-192x192.png',
        'icons/icon-512x512.png',
      ],
      manifest: {
        name: 'EXFIN Insight',
        short_name: 'EXFIN',
        description: 'Enterprise BI and analytics platform',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#1890ff',
        lang: 'tr',
        categories: ['business', 'productivity', 'finance'],
        icons: [
          {
            src: '/icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-192x192-maskable.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-512x512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // App shell + static assets; never cache API responses as long-lived
        navigateFallback: '/index.html',
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
        ],
      },
      // Named tunnel (insight.lanly.app → :5174) needs SW in dev for installability
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html',
      },
    }),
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
    allowedHosts: ['.trycloudflare.com', '.lanly.app', '.retailex.app'],
    proxy: {
      // Hub yönlendirmesi exfinHubCookieProxyPlugin içinde (cookie → Hub).
      // Auth gateway (remote BI → loopback AUTH_URL erişilemez)
      '/__auth': {
        target: process.env.AUTH_PROXY_TARGET || 'http://127.0.0.1:3012',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/__auth/, ''),
      },
      // RetailEX merkez (tenant_registry) — CORS bypass for login server code
      '/__retailex-api': {
        target: 'https://api.retailex.app',
        changeOrigin: true,
        secure: true,
        rewrite: (p: string) => p.replace(/^\/__retailex-api/, ''),
      },
    },
  },
})
