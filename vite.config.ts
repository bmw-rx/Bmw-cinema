import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'logo.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/?v=2',
          name: 'BMW CINEMA - Movies & Series',
          short_name: 'BMWCinema',
          description: 'The premier movie streaming and download platform featuring 4K & HD titles, live football scores, and ultra-fast direct downloads.',
          theme_color: '#0d0d0d',
          background_color: '#0d0d0d',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png?v=2',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png?v=2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/image\.tmdb\.org\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'tmdb-images-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          movies: path.resolve(__dirname, 'movies.html'),
          movie: path.resolve(__dirname, 'movie.html'),
          tvshows: path.resolve(__dirname, 'tvshows.html'),
          search: path.resolve(__dirname, 'search.html'),
          football: path.resolve(__dirname, 'football.html'),
          downloader: path.resolve(__dirname, 'downloader.html'),
          channel: path.resolve(__dirname, 'channel.html'),
          auth: path.resolve(__dirname, 'auth.html'),
          admin: path.resolve(__dirname, 'admin.html'),
          ai: path.resolve(__dirname, 'ai.html'),
          anime: path.resolve(__dirname, 'anime.html'),
          whatsappbot: path.resolve(__dirname, 'whatsapp-bot.html'),
          whatsappbotDirect: path.resolve(__dirname, 'whatsappbot.html'),
          adult: path.resolve(__dirname, 'adult.html'),
          apps: path.resolve(__dirname, 'apps.html'),
        },
      },
    },
  };
});
