import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  publicDir: 'bnsmth.me/public',
  build: {
    outDir: 'bnsmth.me/dist',
    rollupOptions: {
      input: {
        portfolio: 'index.html',
        wedding: 'wedding/index.html',
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'wedding-directory-redirect',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const url = request.originalUrl ?? ''
          if (url === '/wedding' || url.startsWith('/wedding?')) {
            response.writeHead(308, { Location: url.replace('/wedding', '/wedding/') })
            response.end()
            return
          }
          next()
        })
      },
    },
  ],
})
