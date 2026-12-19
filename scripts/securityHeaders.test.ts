import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, headersFile, securityHeaders } from '../vite.headers.ts'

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
