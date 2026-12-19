/**
 * The one local address for using the app: serves the production build at
 * http://localhost:4173 and rebuilds it whenever a source file changes, so it always runs
 * the latest code, with the service worker (offline use, installing) working as it will
 * for testers. Open pages offer a reload through the update bar after each rebuild.
 *
 *   npm run serve
 *
 * Storage is per address, so the profile, games and AI keys saved here stay here;
 * keeping to this one port keeps them in one place.
 */
import { build, loadEnv, preview, type Rollup } from 'vite'
import { securityHeaders } from '../vite.headers.ts'

const PORT = 4173
/** Where `npm run api` serves the community server (Pages Functions) locally. */
const API_PORT = 8788

const time = () => new Date().toLocaleTimeString()

const watcher = (await build({
  logLevel: 'warn',
  build: {
    watch: {},
    // Emptying the folder on every rebuild would leave the server with nothing to serve
    // for a moment; old hashed files are harmless and `npm run build` clears them.
    emptyOutDir: false,
  },
})) as Rollup.RollupWatcher

let served = false
watcher.on('event', (event) => {
  if (event.code === 'ERROR') console.error(`[${time()}] Build failed; still serving the last good build.`)
  if (event.code === 'BUNDLE_END') void event.result.close()
  if (event.code !== 'END') return
  if (served) {
    console.log(`[${time()}] Rebuilt. Open pages will offer to reload.`)
    return
  }
  served = true
  void preview({
    preview: {
      port: PORT,
      strictPort: true,
      // The headers the hosted app sends, so anything they would block breaks here first.
      headers: securityHeaders(loadEnv('production', process.cwd(), 'VITE_')),
      // The community server (`npm run api`), reached through this address so storage stays in one place.
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${API_PORT}`,
          configure: (proxy) => {
            // Without `npm run api` running, the app sees the community as unavailable, quietly.
            proxy.on('error', (_error, _request, response) => {
              if (!('writeHead' in response) || response.headersSent) return
              response.writeHead(503, { 'content-type': 'application/json' })
              response.end(JSON.stringify({ error: 'The community server is not running (npm run api).' }))
            })
          },
        },
      },
    },
  }).then((server) => {
    console.log(`[${time()}] Castle Vision is running. It rebuilds itself when the code changes.`)
    server.printUrls()
  })
})
