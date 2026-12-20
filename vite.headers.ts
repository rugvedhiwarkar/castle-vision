import { loadEnv, type Plugin } from 'vite'

/**
 * The security headers every response of the app carries: written to `_headers` for Cloudflare
 * Pages by the build, and sent by `npm run serve` too, so a feature the policy would block breaks
 * on the local address first rather than for players.
 */

/** Everyone the browser talks to besides the app's own address, by what for. */
const CONNECT = [
  // Game import, the explorer, the tablebase, ratings and the Lichess connection.
  'https://lichess.org',
  'https://explorer.lichess.org',
  'https://tablebase.lichess.ovh',
  'https://api.chess.com',
  // The coach's writing, with the player's own key.
  'https://generativelanguage.googleapis.com',
  'https://api.anthropic.com',
  // Cloudflare Web Analytics' beacon reports here.
  'https://cloudflareinsights.com',
]

/** Where the Maia model comes from, when not from the app's own address. */
const originOf = (url: string | undefined): string[] => {
  if (!url?.trim()) return []
  return [new URL(url.trim()).origin]
}

export function contentSecurityPolicy(env: Readonly<Record<string, string | undefined>>): string {
  const directives: Record<string, readonly string[]> = {
    'default-src': ["'self'"],
    // Stockfish and Maia are WebAssembly; the analytics beacon is Cloudflare's script.
    'script-src': ["'self'", "'wasm-unsafe-eval'", 'https://static.cloudflareinsights.com'],
    'style-src': ["'self'"],
    // Any https image: a background picture is any link the player gives, avatars come from Discord.
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'blob:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...CONNECT, ...originOf(env['VITE_MAIA_URL'])],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}

export function securityHeaders(env: Readonly<Record<string, string | undefined>>): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy(env),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  }
}

/** Cloudflare Pages' `_headers` file: the headers for every path. */
export function headersFile(headers: Readonly<Record<string, string>>): string {
  const lines = Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)
  return ['/*', ...lines, ''].join('\n')
}

/**
 * A web worker runs under the policy its own script arrived with, and the service worker keeps that
 * script, headers included, for as long as its name is unchanged. Mixing the policy into worker file
 * names makes a policy change reach workers too: the Maia worker otherwise stayed on a policy that
 * blocked the model's new host.
 */
export function workerPolicyHash(): Plugin {
  let policy = ''
  return {
    name: 'castle-vision:worker-policy-hash',
    apply: 'build',
    configResolved(config) {
      policy = contentSecurityPolicy(loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_'))
    },
    augmentChunkHash(chunk) {
      return chunk.isEntry ? policy : undefined
    },
  }
}

/** Writes `_headers` into every build, from the build's own environment. */
export function securityHeadersFile(): Plugin {
  let env: Record<string, string> = {}
  return {
    name: 'castle-vision:security-headers',
    apply: 'build',
    configResolved(config) {
      env = loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_')
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile(securityHeaders(env)) })
    },
  }
}
