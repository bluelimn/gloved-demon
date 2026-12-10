import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { inkPlugin } from './ink-plugin.ts';

// 그림(img/)과 대본(story/)은 code/ 바깥 game/ 폴더에 있으므로 개발 서버가 읽을 수 있게 허용한다.
const projectRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  base: './',
  server: {
    fs: { allow: [projectRoot] },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
  plugins: [
    inkPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.png', 'icons/apple-touch-icon.png', 'licenses/*'],
      manifest: {
        name: '장갑을 낀 마족 — 누구의 손으로',
        short_name: '장갑을 낀 마족',
        description: '누구의 눈으로, 누구의 손으로. 분기형 서사 RPG 시험판.',
        lang: 'ko',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#0b0a09',
        theme_color: '#0b0a09',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,woff2,json,txt}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
});
