import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // Usaremos o nosso service-worker.js dedicado para Web Push
      manifest: false, // O manifest é o public/manifest.json, ligado no index.html
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
})