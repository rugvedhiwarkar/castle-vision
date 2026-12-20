import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, headersFile, securityHeaders, workerPolicyHash } from '../vite.headers.ts'

const directive = (policy: string, name: string): string[] =>
  policy
    .split('; ')
    .find((part) => part.startsWith(`${name} `))
    ?.split(' ')
    .slice(1) ?? []

describe('contentSecurityPolicy', () => {
  it('lets the app reach only the services it uses', () => {
    const connect = directive(contentSecurityPolicy({}), 'connect-src')
    expect(connect).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://lichess.org',
        'https://api.chess.com',
        'https://generativelanguage.googleapis.com',
        'https://api.anthropic.com',
      ]),
    )
    expect(connect).not.toContain('https:')
  })

  it('adds the Maia model’s host only when the model comes from elsewhere', () => {
    expect(directive(contentSecurityPolicy({}), 'connect-src')).not.toContain(
      'https://raw.githubusercontent.com',
    )
    const env = { VITE_MAIA_URL: 'https://raw.githubusercontent.com/CSSLab/maia/abc/maia3.onnx' }
    expect(directive(contentSecurityPolicy(env), 'connect-src')).toContain(
      'https://raw.githubusercontent.com',
    )
  })

  it('runs no inline or evaluated script, only WebAssembly', () => {
    const scripts = directive(contentSecurityPolicy({}), 'script-src')
    expect(scripts).toContain("'wasm-unsafe-eval'")
    expect(scripts).not.toContain("'unsafe-inline'")
    expect(scripts).not.toContain("'unsafe-eval'")
  })

  it('refuses to be framed', () => {
    expect(directive(contentSecurityPolicy({}), 'frame-ancestors')).toEqual(["'none'"])
  })
})

describe('headersFile', () => {
  it('writes every header for every path, as Cloudflare Pages reads it', () => {
    const file = headersFile(securityHeaders({}))
    const [path, ...lines] = file.trimEnd().split('\n')
    expect(path).toBe('/*')
    expect(lines.every((line) => /^ {2}[A-Za-z-]+: \S/.test(line))).toBe(true)
    expect(file).toContain('  X-Content-Type-Options: nosniff\n')
  })
})

/** The string the plugin mixes into a chunk's hash, for a build whose environment sets these values. */
function hashInput(env: string, chunk: { isEntry: boolean }): string | undefined {
  const dir = mkdtempSync(join(tmpdir(), 'cv-env-'))
  try {
    writeFileSync(join(dir, '.env.beta'), env)
    const plugin = workerPolicyHash()
    const configResolved = plugin.configResolved as (config: { mode: string; envDir: string }) => void
    const augment = plugin.augmentChunkHash as (chunk: { isEntry: boolean }) => string | undefined
    configResolved({ mode: 'beta', envDir: dir })
    return augment(chunk)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('workerPolicyHash', () => {
  it('renames a worker whenever the policy it runs under changes', () => {
    const before = hashInput('VITE_MAIA_URL=https://raw.githubusercontent.com/maia3.onnx\n', {
      isEntry: true,
    })
    const after = hashInput('VITE_MAIA_URL=https://models.castlevision.app/maia3.onnx\n', { isEntry: true })
    expect(before).toContain('https://raw.githubusercontent.com')
    expect(after).toContain('https://models.castlevision.app')
    expect(after).not.toBe(before)
  })

  it('leaves the chunks a worker imports to their content hash', () => {
    expect(hashInput('', { isEntry: false })).toBeUndefined()
  })
})
