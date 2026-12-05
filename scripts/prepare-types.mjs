// The same Vite plugins own the runtime imports and their TypeScript declarations.
import { createServer } from 'vite'

const server = await createServer({
  mode: 'development',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }
})
try {
  await server.transformRequest('/src/main.ts')
} finally {
  await server.close()
}
