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
        photography: 'photography/index.html',
        photographyCurator: 'photography/curator/index.html',
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'directory-redirect',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const url = request.originalUrl ?? ''
          const [path] = url.split('?')
          if (['/wedding', '/photography', '/photography/curator'].includes(path)) {
            response.writeHead(308, { Location: `${path}/${url.slice(path.length)}` })
            response.end()
            return
          }
          next()
        })
      },
    },
  ],
})
