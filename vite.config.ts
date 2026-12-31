import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8'))

// https://vitejs.dev/config/
// `vite build --mode nativo` gera o app que vai dentro do aplicativo das lojas (Capacitor):
// caminhos relativos e sem service worker (o app já fica todo no aparelho).
export default defineConfig(({ mode }) => {
  const nativo = mode === 'nativo'
  return {
  plugins: [
    react(),
    VitePWA({
      disable: nativo,
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'politica-privacidade.html', 'termos-servico.html', 'excluir-conta.html', 'anuncie.html'],
      manifest: {
        name: 'Controle & Freela',
        short_name: 'Freelas',
        description: 'O seu controle de freelas: agenda, cobranças, invoices e MEI do freelancer de eventos, mais as oportunidades da sua área. Uma iniciativa Pulo do Gato EAD.',
        lang: 'pt-BR',
        start_url: '/app/',
        scope: '/app/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0d0d0d', // fundo da abertura, nas cores da Pulo do Gato
        theme_color: '#0d0d0d',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'],
        // Dependências opcionais do jsPDF (html(), SVG) que o app não usa: fora do cache offline
        globIgnores: ['**/html2canvas*', '**/purify.es*', '**/index.es-*'],
        navigateFallback: '/app/index.html',
        // As APIs do Google precisam de rede; nunca servir do cache.
        navigateFallbackDenylist: [/^\/app\/politica-privacidade/, /^\/app\/termos-servico/, /^\/app\/excluir-conta/, /^\/app\/suporte/, /^\/app\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(apis|accounts)\.google\.com\/.*/,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  base: nativo ? './' : '/app/',
  // Em desenvolvimento, o servidor das contas roda à parte (npm run api) e o Vite repassa os pedidos
  server: {
    proxy: {
      '/app/api': {
        target: 'http://127.0.0.1:8650',
        rewrite: (caminho) => caminho.replace(/^\/app/, ''),
      },
    },
  },
  css: {
    postcss: './postcss.config.js',
  },
  define: {
    'process.env.API_KEY': JSON.stringify('AIzaSyCUfUOKQWnFjqsOps7_vmd-TiGOs8jQz5U'),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    cssCodeSplit: true,
    sourcemap: false,
  }
}
})
