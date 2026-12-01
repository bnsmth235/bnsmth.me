import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let server
let origin

before(async () => {
  server = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
  origin = `http://127.0.0.1:${server.httpServer.address().port}`
})

after(async () => { await server?.close() })

test('photography and its curator are separate directory entries', async () => {
  for (const [path, title, entry] of [
    ['/photography', 'Photography | Ben Smith', '/photography/main.tsx'],
    ['/photography/curator', 'Photography Curator | Ben Smith', '/photography/curator/main.tsx'],
  ]) {
    const redirect = await fetch(`${origin}${path}?test=route`, { redirect: 'manual' })
    assert.equal(redirect.status, 308)
    assert.equal(redirect.headers.get('location'), `${path}/?test=route`)
    const response = await fetch(`${origin}${path}/`)
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.ok(html.includes(`<title>${title}</title>`))
    assert.ok(html.includes(`src="${entry}"`))
  }
})

test('robots.txt advertises a sitemap of canonical public pages only', async () => {
  const [robots, sitemap] = await Promise.all([fetch(`${origin}/robots.txt`), fetch(`${origin}/sitemap.xml`)])
  assert.equal(robots.status, 200)
  assert.match(robots.headers.get('content-type'), /text\/plain/)
  assert.match(await robots.text(), /^Sitemap: https:\/\/bnsmth\.me\/sitemap\.xml\s*$/m)
  assert.equal(sitemap.status, 200)
  assert.match(sitemap.headers.get('content-type'), /(?:application|text)\/xml/)
  const xml = await sitemap.text()
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/)
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)
  assert.deepEqual(urls, ['https://bnsmth.me/', 'https://bnsmth.me/photography/', 'https://bnsmth.me/wedding/'])

  await Promise.all(urls.map(async (url) => {
    const page = await fetch(new URL(new URL(url).pathname, origin), { redirect: 'manual' })
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.ok(html.includes(`<link rel="canonical" href="${url}"`))
    assert.match(html, /<meta name="description" content="[^"]+"/)
    assert.doesNotMatch(html, /noindex/)
  }))

  const curator = await fetch(`${origin}/photography/curator/`)
  assert.match(await curator.text(), /<meta name="robots" content="noindex, nofollow"/)
})

test('the portfolio header and public gallery leave curator and gallery entry links unlisted', async () => {
  const { default: Gallery } = await server.ssrLoadModule('/photography/Gallery.tsx')
  const { default: Navbar } = await server.ssrLoadModule('/bnsmth.me/src/components/Misc/Navbar.tsx')
  assert.doesNotMatch(renderToStaticMarkup(createElement(Gallery)), /curator/i)

  globalThis.window = { innerHeight: 800 }
  try {
    assert.doesNotMatch(renderToStaticMarkup(createElement(Navbar)), /photography/i)
  } finally {
    delete globalThis.window
  }
})

test('the portfolio About section links to the public gallery from a fourth card', async () => {
  const { default: About } = await server.ssrLoadModule('/bnsmth.me/src/components/About/About.tsx')
  const html = renderToStaticMarkup(createElement(About))
  assert.match(html, /I love traveling, exploring art, and taking photos/)
  assert.equal([...html.matchAll(/class="card(?: |")/g)].length, 4)
  assert.match(html, /href="\/photography\/"[^>]*>View the gallery<\/a>/)
})

test('the curator explains when a plain Vite server returns HTML in place of the API', async (context) => {
  const { requestPhotos } = await server.ssrLoadModule('/photography/api.ts')
  const fetchFromServer = globalThis.fetch
  context.mock.method(globalThis, 'fetch', (path, options) => fetchFromServer(new URL(path, origin), options))
  await assert.rejects(requestPhotos('/manage/photos', undefined, true), /Open the API-backed local preview/)
})
