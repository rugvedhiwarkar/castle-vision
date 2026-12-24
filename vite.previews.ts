import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { loadEnv, type Plugin } from 'vite'
import { documentTitle, HOME_META, PUBLIC_PAGES, SITE_NAME, type PageMeta } from './src/app/pageMeta.ts'

/**
 * Gives each public page an HTML file of its own, with the title, description and picture that search engines and
 * shared links read without running the app. The app itself is the same in every one.
 *
 * Addresses in the tags must be complete, so the picture, the official address and the sitemap need `VITE_SITE_URL`;
 * builds without it (this computer's, or someone's own copy) carry the words only, and never point at our site.
 */

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

interface TagOptions {
  /** The site's origin, without a slash at the end. */
  site: string | null
  /**
   * Whether the file answers its own address only. The app's `index.html` also answers every address without a file, so
   * it must not claim that they are all the home page.
   */
  ownAddress: boolean
}

export function previewTags(page: PageMeta, { site, ownAddress }: TagOptions): string {
  const title = page.path === '/' ? `${SITE_NAME}: ${page.title}` : documentTitle(page)
  const picture = site && `${site}/previews/${page.picture}.png`
  const address = site && ownAddress ? `${site}${page.path}` : null
  const meta: [kind: 'name' | 'property', key: string, value: string][] = [
    ['name', 'description', page.description],
    ['property', 'og:site_name', SITE_NAME],
    ['property', 'og:type', 'website'],
    ['property', 'og:title', title],
    ['property', 'og:description', page.description],
    ...(address ? [['property', 'og:url', address] as ['property', string, string]] : []),
    ...(picture
      ? ([
          ['property', 'og:image', picture],
          ['property', 'og:image:width', '1200'],
          ['property', 'og:image:height', '630'],
          ['name', 'twitter:card', 'summary_large_image'],
        ] as ['property' | 'name', string, string][])
      : []),
  ]
  return [
    `<title>${escaped(title)}</title>`,
    ...meta.map(([kind, key, value]) => `<meta ${kind}="${key}" content="${escaped(value)}" />`),
    ...(address ? [`<link rel="canonical" href="${escaped(address)}" />`] : []),
  ].join('\n    ')
}

const TITLE = /<title>[^<]*<\/title>/

/** The app's page with `page`'s tags in place of its plain title. */
export function previewPage(html: string, page: PageMeta, options: TagOptions): string {
  if (!TITLE.test(html)) throw new Error('index.html has no <title> to replace')
  return html.replace(TITLE, () => previewTags(page, options))
}

/** `/courses/vienna` → `courses/vienna.html`, which hosts serve at the address without the ending. */
export const fileOf = (path: string): string => `${path.slice(1)}.html`

export const sitemap = (site: string): string =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...PUBLIC_PAGES.map(({ path }) => `  <url><loc>${escaped(`${site}${path}`)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')

export const robots = (site: string | null): string =>
  ['User-agent: *', 'Disallow: /api/', ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []), ''].join('\n')

export function pagePreviews(): Plugin {
  let site: string | null = null
  /** Vite's index.html as it was before it took the home page's tags. */
  let html = ''
  return {
    name: 'castle-vision:page-previews',
    apply: 'build',
    // After Vite has made index.html, and after the service worker's file list, which must hold no pages.
    enforce: 'post',
    configResolved(config) {
      const url = loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_')['VITE_SITE_URL']?.trim()
      site = url ? new URL(url).origin : null
    },
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (index?.type !== 'asset') return this.error('index.html was not built')
      html = String(index.source)
      index.source = previewPage(html, HOME_META, { site, ownAddress: false })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(site) })
      if (site) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(site) })
    },
    // Written here, not emitted: the bundler skips a file it already emitted in an earlier build, so after a rebuild
    // (npm run serve) these pages would go on loading the code of the first one.
    async writeBundle({ dir }) {
      if (!dir) return this.error('The build has no output folder for the pages')
      await Promise.all(
        PUBLIC_PAGES.filter(({ path }) => path !== '/').map(async (page) => {
          const file = join(dir, fileOf(page.path))
          await mkdir(dirname(file), { recursive: true })
          await writeFile(file, previewPage(html, page, { site, ownAddress: true }))
        }),
      )
    },
  }
}
