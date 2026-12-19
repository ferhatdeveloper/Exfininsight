import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'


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
    proxy: (() => {
      // Hub yalnızca cookie’den (Server Code → merkez tenant_registry → exfin_api_url).
      // Cookie yoksa varsayılan tenant yok — 401.
      // İsteğe bağlı EXFIN_API_PROXY_TARGET yalnızca açıkça set edilirse (yerel dev).
      const envTarget = String(process.env.EXFIN_API_PROXY_TARGET || '')
        .trim()
        .replace(/\/$/, '');
      const optionalFallback = /^https?:\/\//i.test(envTarget) ? envTarget : '';
      const placeholder = 'http://127.0.0.1:9';
      const upstreamFromCookie = (cookieHeader?: string) => {
        const raw = String(cookieHeader || '');
        const m = raw.match(/(?:^|;\s*)exfin_upstream=([^;]+)/);
        if (m?.[1]) {
          try {
            const u = decodeURIComponent(m[1]).replace(/\/$/, '');
            if (/^https?:\/\//i.test(u)) return u;
          } catch {
            /* ignore */
          }
        }
        return optionalFallback;
      };
      const exfinProxy = {
        target: optionalFallback || placeholder,
        changeOrigin: true,
        secure: true,
        router: (req: { headers: { cookie?: string } }) =>
          upstreamFromCookie(req.headers.cookie) || placeholder,
        bypass(
          req: { headers: { cookie?: string }; url?: string },
          res?: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void },
        ) {
          if (upstreamFromCookie(req.headers.cookie)) return;
          if (res) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                detail: 'Hub cookie yok. Server Code ile giriş yapın.',
              }),
            );
          }
          return req.url;
        },
      };
      return {
        '/api': exfinProxy,
        '/docs': exfinProxy,
        '/metrics': exfinProxy,
        '/health': exfinProxy,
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
      };
    })(),
  },
})
