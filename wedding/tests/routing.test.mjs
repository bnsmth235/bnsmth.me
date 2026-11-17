import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

let server
let origin

before(async () => {
  server = await createServer({
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
  })
  await server.listen()
  origin = `http://127.0.0.1:${server.httpServer.address().port}`
})

after(async () => { await server?.close() })

test('the wedding URL redirects to its directory and preserves query parameters', async () => {
  for (const query of ['', '?from=invitation']) {
    const response = await fetch(`${origin}/wedding${query}`, { redirect: 'manual' })
    assert.equal(response.status, 308)
    assert.equal(response.headers.get('location'), `/wedding/${query}`)
  }
})

test('the portfolio and invitation serve distinct HTML and indexing metadata', async () => {
  const portfolio = await (await fetch(origin)).text()
  const invitation = await (await fetch(`${origin}/wedding/`)).text()
  assert.match(portfolio, /<title>Benjamin Smith Portfolio<\/title>/)
  assert.doesNotMatch(portfolio, /noindex/)
  assert.match(invitation, /Ben &amp; Ellie/)
  assert.match(invitation, /name="robots" content="noindex, nofollow, noimageindex"/)
  assert.match(invitation, /src="\/wedding\/main.tsx"/)
  assert.match(invitation, /rel="icon" type="image\/svg\+xml" href="\/wedding\/assets\/favicon.svg"/)
  const icon = await fetch(`${origin}/wedding/assets/favicon.svg`)
  assert.equal(icon.status, 200)
  assert.match(icon.headers.get('content-type'), /image\/svg\+xml/)
})

test('the wedding renders its details and working section links without browser motion APIs', async () => {
  const { default: Wedding } = await server.ssrLoadModule('/wedding/Wedding.tsx')
  const html = renderToStaticMarkup(createElement(Wedding))

  assert.match(html, /aria-label="Ben and Ellie"/)
  assert.match(html, /April 22, 2027/)
  assert.match(html, /Crescent Hall/)
  assert.match(html, /11020 State St/)
  assert.match(html, /6–9 p.m./)
  assert.match(html, /href="https:\/\/www.amazon.com\/wedding\/guest-view\/2Y6ZI55W54IPD"/)
  assert.match(html, /href="https:\/\/venmo.com\/elliemiller02"/)
  assert.match(html, /href="https:\/\/ineedyouraddress.com\/ellie-ben"/)
  assert.match(html, /Request a physical invitation/)
  assert.match(html, /Derek and Laura Miller/)
  assert.match(html, /Matt and Patti Smith/)
  assert.equal([...html.matchAll(/class="photo-thumbnail"/g)].length, 18)
  assert.match(html, /Show more photos/)
  assert.doesNotMatch(html, /In full bloom|next chapter|celebration of love|favorite present/i)
  assert.doesNotMatch(html, /\.\/assets\/photos\//)
  assert.doesNotMatch(html, /class="[^"]*motion-ready/)

  const links = [...html.matchAll(/href="#([^"]+)"/g)]
  assert.ok(links.length > 0)
  for (const [, target] of links) {
    assert.ok(html.includes(`id="${target}"`), `Missing section for #${target}`)
  }
})

test('prepared photos have separate web-sized display images and thumbnails', async () => {
  const metadata = JSON.parse(await readFile(new URL('../.generated/photos.json', import.meta.url), 'utf8'))
  assert.ok(metadata.length > 0)
  const name = encodeURIComponent(metadata[0].filename)
  const full = await sharp(fileURLToPath(new URL(`../.generated/full/${name}.webp`, import.meta.url))).metadata()
  const thumb = await sharp(fileURLToPath(new URL(`../.generated/thumb/${name}.webp`, import.meta.url))).metadata()
  assert.equal(full.format, 'webp')
  assert.ok(Math.max(full.width, full.height) <= 1800)
  assert.ok(Math.max(thumb.width, thumb.height) <= 640)
  assert.equal(full.exif, undefined)
})
