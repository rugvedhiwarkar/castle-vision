import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOME_META, PUBLIC_PAGES } from '../src/app/pageMeta.ts'
import { fileOf, previewPage, previewTags, robots, sitemap } from '../vite.previews.ts'

const SITE = 'https://castlevision.app'
const html = readFileSync('index.html', 'utf8')
const vienna = PUBLIC_PAGES.find(({ path }) => path === '/courses/vienna') ?? HOME_META

describe('page previews', () => {
  it('give a page its own title, description, picture and address, and keep the app', () => {
    const page = previewPage(html, vienna, { site: SITE, ownAddress: true })
    expect(page.match(/<title>/g)).toHaveLength(1)
    expect(page).toContain('<title>The Vienna Game · Castle Vision</title>')
    expect(page).toContain(`<meta name="description" content="${vienna.description}" />`)
    expect(page).toContain(`<meta property="og:image" content="${SITE}/previews/vienna.png" />`)
    expect(page).toContain(`<link rel="canonical" href="${SITE}/courses/vienna" />`)
    expect(page).toContain('<div id="root"></div>')
    expect(fileOf(vienna.path)).toBe('courses/vienna.html')
  })

  it('claim no address for index.html, which also answers addresses without a page', () => {
    const tags = previewTags(HOME_META, { site: SITE, ownAddress: false })
    expect(tags).toContain(`${SITE}/previews/home.png`)
    expect(tags).not.toMatch(/canonical|og:url/)
  })

  it('never name our site in a build that has no address of its own', () => {
    expect(previewTags(vienna, { site: null, ownAddress: true })).not.toMatch(/https?:/)
    expect(robots(null)).not.toContain('Sitemap')
  })

  it('escape what they write, and refuse a page they cannot change', () => {
    const odd = { ...vienna, title: 'Rooks & "Pawns" <b>', description: '$& $1' }
    const page = previewPage(html, odd, { site: null, ownAddress: true })
    expect(page).toContain('Rooks &amp; &quot;Pawns&quot; &lt;b&gt;')
    expect(page).toContain('content="$&amp; $1"')
    expect(() => previewPage('<html></html>', vienna, { site: null, ownAddress: true })).toThrow('no <title>')
  })

  it('list every public page for search engines, and keep them out of the server’s routes', () => {
    expect(sitemap(SITE).match(/<loc>/g)).toHaveLength(PUBLIC_PAGES.length)
    expect(robots(SITE)).toBe(`User-agent: *\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`)
  })
})
