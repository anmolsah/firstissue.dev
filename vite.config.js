import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { issuePageMeta } from './scripts/seo/languages.mjs'

// https://vite.dev/config/
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        // Keep the shared auth/database SDK cacheable across app-only edits.
        manualChunks(id) {
          if (id.includes('/node_modules/@supabase/')) return 'supabase'
        },
      },
    },
  },
  plugins: [react(), tailwindcss(), {
    name: 'preview-language-pages',
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url.split('?')[0]
        if (issuePageMeta(path)) req.url = req.url.replace(path, path + '/index.html')
        next()
      })
    },
  }],
})
