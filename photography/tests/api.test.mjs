import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { after, before, test } from 'node:test'
import sharp from 'sharp'
import { readGifXmp } from '../gif.ts'
import { handlePhotographyRequest } from '../server/handler.ts'
import { apiPath, textFields } from '../photos.ts'

const host = 'https://bnsmth.me'
const env = {
  ACCESS_TEAM_DOMAIN: 'https://photography-test.cloudflareaccess.com',
  ACCESS_AUDIENCE: 'photography-audience',
  ACCESS_OWNER_EMAIL: 'owner@example.com',
}
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
const originalFetch = globalThis.fetch
let keys
let image

before(async () => {
  keys = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])
  const key = await crypto.subtle.exportKey('jwk', keys.publicKey)
  globalThis.fetch = async (url) => {
    assert.equal(url, `${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`)
    return Response.json({ keys: [{ ...key, kid: 'test-key' }] })
  }
  image = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#685544' } }).webp().toBuffer()
})

after(() => { globalThis.fetch = originalFetch })

async function assertion(claims = {}) {
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString('base64url')
  const header = encode({ alg: 'RS256', kid: 'test-key' })
  const body = encode({ iss: env.ACCESS_TEAM_DOMAIN, aud: [env.ACCESS_AUDIENCE], email: env.ACCESS_OWNER_EMAIL,
    exp: Math.floor(Date.now() / 1000) + 60, ...claims })
  const input = `${header}.${body}`
  const signature = await crypto.subtle.sign(algorithm.name, keys.privateKey, Buffer.from(input))
  return `${input}.${Buffer.from(signature).toString('base64url')}`
}

async function fixture(context) {
  const database = new DatabaseSync(':memory:')
  context.after(() => database.close())
  database.exec(await readFile(new URL('../migrations/0001_photos.sql', import.meta.url), 'utf8'))
  database.exec(await readFile(new URL('../migrations/0002_photo_image_format.sql', import.meta.url), 'utf8'))
  const objects = new Map()
  const bindings = {
    ...env,
    PHOTOGRAPHY_DB: {
      prepare(query) {
        const statement = database.prepare(query)
        let values = []
        return {
          bind(...args) { values = args; return this },
          async all() { return { results: statement.all(...values) } },
          async first() { return statement.get(...values) ?? null },
        }
      },
    },
    PHOTOGRAPHY_IMAGES: {
      async put(key, data) { objects.set(key, data) },
      async delete(keys) { keys.forEach((key) => objects.delete(key)) },
      async get(key, options) {
        if (!objects.has(key)) return null
        const httpEtag = '"test-image"'
        if (options?.onlyIf.get('If-None-Match') === httpEtag) return { httpEtag }
        return { httpEtag, body: new Response(objects.get(key)).body }
      },
    },
  }
  const send = (path, options) => handlePhotographyRequest(new Request(`${host}${path}`, options), bindings, async () => new Response('Curator shell'))
  return { send, objects, database }
}

function details(overrides = {}) {
  return { ...Object.fromEntries(Object.keys(textFields).map((key) => [key, ''])),
    title: 'Morning canyon', alt: 'Shadows between sandstone walls', medium: 'film', position: 1, published: false, ...overrides }
}

function upload(data, authHeaders, bytes = image, format = 'webp') {
  const boundary = '----ExampleBrowserBoundaryAb12'
  const parts = [`--${boundary}\r\nContent-Disposition: form-data; name="details"\r\n\r\n${JSON.stringify(data)}\r\n`]
  for (const variant of ['full', 'thumb', 'small']) {
    const type = variant === 'full' ? format : 'webp'
    parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="${variant}"; filename="${variant}.${type}"\r\nContent-Type: image/${type}\r\n\r\n`, variant === 'full' || format === 'webp' ? bytes : image, '\r\n')
  }
  parts.push(`--${boundary}--\r\n`)
  return { method: 'PUT', headers: { ...authHeaders, 'Content-Type': `multipart/form-data; boundary=${boundary}` }, body: new Blob(parts) }
}

test('curator and uploads require a genuine, unexpired owner token and a same-origin write', async (context) => {
  const { send } = await fixture(context)
  const token = await assertion()
  const headers = { 'Cf-Access-Jwt-Assertion': token }
  assert.equal((await send('/photography/curator/')).status, 401)
  assert.equal((await send('/photography/curator/', { headers })).headers.get('cache-control'), 'private, no-store')
  assert.equal((await send(`${apiPath}/manage/photos`, { headers: { 'Cf-Access-Authenticated-User-Email': env.ACCESS_OWNER_EMAIL } })).status, 401)
  for (const invalid of [await assertion({ email: 'someone-else@example.com' }), await assertion({ aud: ['different-app'] }),
    await assertion({ exp: 1 }), await assertion({ nbf: Math.floor(Date.now() / 1000) + 60 }), `${token.split('.').slice(0, 2).join('.')}.AAAA`]) {
    assert.equal((await send(`${apiPath}/manage/photos`, { headers: { 'Cf-Access-Jwt-Assertion': invalid } })).status, 401)
  }
  const id = crypto.randomUUID()
  assert.equal((await send(`${apiPath}/manage/photos/${id}`, upload(details(), { ...headers, Origin: 'https://example.org' }))).status, 403)
  const malformed = await send(`${apiPath}/manage/photos/${id}`, upload(details(), { ...headers, Origin: host }, Buffer.from('invalid image')))
  assert.equal(malformed.status, 400)
  assert.match((await malformed.json()).error, /full-size image/)
})

test('image parts parsed as text report a server configuration error', async (context) => {
  const { send } = await fixture(context)
  const form = new FormData()
  form.set('details', JSON.stringify(details()))
  form.set('full', 'file contents parsed as text')
  const response = await send(`${apiPath}/manage/photos/${crypto.randomUUID()}`, {
    method: 'PUT', body: form, headers: { Origin: host, 'Cf-Access-Jwt-Assertion': await assertion() },
  })
  assert.equal(response.status, 503)
  assert.match((await response.json()).error, /parsed an image as text/)
})

test('browser-style WebP uploads can carry an ICC color profile', async (context) => {
  const { send } = await fixture(context)
  const webp = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#685544' } })
    .withIccProfile('srgb').webp().toBuffer()
  assert.equal(webp.toString('ascii', 12, 16), 'VP8X')
  const response = await send(`${apiPath}/manage/photos/${crypto.randomUUID()}`, upload(details(), {
    Origin: host, 'Cf-Access-Jwt-Assertion': await assertion(),
  }, webp))
  assert.equal(response.status, 201, await response.clone().text())
  const photo = await response.json()
  assert.equal(photo.width, 64)
  assert.equal(photo.height, 48)
})

test('an upload can be retried, edited, published, filtered, and unpublished with all variants kept private when drafted', async (context) => {
  const { send, objects } = await fixture(context)
  const headers = { Origin: host, 'Cf-Access-Jwt-Assertion': await assertion() }
  const id = crypto.randomUUID()
  const manage = `${apiPath}/manage/photos/${id}`
  const publicPhoto = `${apiPath}/photos/${id}`
  const response = await send(manage, upload(details(), headers))
  assert.equal(response.status, 201, await response.clone().text())
  const draft = await response.json()
  assert.equal(draft.published, false)
  assert.equal(draft.width, 32)
  assert.equal(draft.height, 24)
  assert.equal((await send(manage, upload(details(), headers))).status, 200)
  assert.equal(objects.size, 3)
  assert.equal((await (await send(`${apiPath}/photos`)).json()).photos.length, 0)
  assert.equal((await send(`${publicPhoto}/full.webp`)).status, 404)
  assert.equal((await send(draft.smallThumbnail)).status, 401)
  assert.equal((await send(draft.smallThumbnail, { headers })).headers.get('cache-control'), 'private, no-store')

  const edit = (version, overrides) => send(manage, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version, details: details(overrides) }) })
  assert.equal((await edit(1, { published: true, alt: '' })).status, 400)
  const published = await edit(1, { published: true, lens: '35 mm' })
  assert.equal(published.status, 200)
  assert.equal((await edit(1, { title: 'Stale title' })).status, 409)
  const page = await (await send(`${apiPath}/photos?medium=film`)).json()
  assert.equal(page.photos[0].lens, '35 mm')
  assert.equal(page.photos[0].version, undefined)
  assert.equal(page.photos[0].smallThumbnail, `${publicPhoto}/small.webp`)
  assert.equal(page.nextOffset, null)
  assert.deepEqual(page.counts, { film: 1, digital: 0, iphone: 0 })
  assert.equal((await (await send(`${apiPath}/photos?medium=digital`)).json()).photos.length, 0)

  for (const variant of ['small', 'thumb', 'full']) {
    const path = `${publicPhoto}/${variant}.webp`
    const shown = await send(path)
    assert.equal(shown.headers.get('content-type'), 'image/webp')
    assert.equal(shown.headers.get('cache-control'), 'no-cache')
    assert.deepEqual(Buffer.from(await shown.arrayBuffer()), image)
    assert.equal((await send(path, { headers: { 'If-None-Match': '"test-image"' } })).status, 304)
  }
  assert.equal((await edit(2, { published: false })).status, 200)
  assert.equal((await send(`${publicPhoto}/full.webp`, { headers: { 'If-None-Match': '"test-image"' } })).status, 404)
  assert.equal(objects.size, 3)
})

test('the public gallery returns at most 18 published photos in display order per page', async (context) => {
  const { send, database } = await fixture(context)
  const insert = database.prepare(`INSERT INTO photos (id, image_key, width, height, details, medium, position, published)
    VALUES (?, ?, 32, 24, '{}', ?, ?, ?)`)
  for (let index = 24; index > 0; index--) {
    const id = crypto.randomUUID()
    insert.run(id, id, index > 20 ? 'iphone' : 'film', index, index !== 20 ? 1 : 0)
  }
  const first = await (await send(`${apiPath}/photos?medium=film`)).json()
  assert.deepEqual(first.photos.map((photo) => photo.position), Array.from({ length: 18 }, (_, index) => index + 1))
  assert.equal(first.nextOffset, 18)
  assert.deepEqual(first.counts, { film: 19, digital: 0, iphone: 4 })
  const second = await (await send(`${apiPath}/photos?medium=film&offset=18`)).json()
  assert.deepEqual(second.photos.map((photo) => photo.position), [19])
  assert.equal(second.nextOffset, null)
  assert.equal((await send(`${apiPath}/photos?medium=other`)).status, 400)
})

test('numbered photos reserve their slots while a visit seed shuffles the rest across pages', async (context) => {
  const { send, database } = await fixture(context)
  const insert = database.prepare(`INSERT INTO photos (id, image_key, width, height, details, medium, position, published, created_at)
    VALUES (?, ?, 32, 24, '{}', ?, ?, ?, ?)`)
  function add(id, position = null, medium = 'film', published = 1, createdAt = '2025-01-01') {
    insert.run(id, id, medium, position, published, createdAt)
    return id
  }
  const shuffled = Array.from({ length: 18 }, (_, index) => add(`photo-${index}`))
  const duplicate = add('older-third', 3)
  const third = add('third', 3, 'film', 1, '2025-01-02')
  const twentieth = add('twentieth', 20)
  const outOfRange = add('future-slot', 99)
  add('digital', 3, 'digital')
  add('draft', 1, 'film', 0)

  async function load(seed, offset = 0) {
    const response = await send(`${apiPath}/photos?medium=film&seed=${seed}&offset=${offset}`)
    assert.equal(response.status, 200)
    return response.json()
  }

  const first = await load(42)
  assert.equal(first.nextOffset, 18)
  assert.deepEqual(first.counts, { film: 22, digital: 1, iphone: 0 })
  assert.notEqual(first.photos[0].id, third)
  assert.equal(first.photos[2].id, third)
  const second = await load(42, first.nextOffset)
  assert.equal(second.photos[1].id, twentieth)
  assert.equal(second.nextOffset, null)
  assert.deepEqual(new Set([...first.photos, ...second.photos].map((photo) => photo.id)),
    new Set([...shuffled, duplicate, third, twentieth, outOfRange]))
  assert.deepEqual(await load(42), first)
  assert.deepEqual(await load(42, 18), second)

  const otherVisit = await load(2026)
  assert.equal(otherVisit.photos[2].id, third)
  assert.notDeepEqual(otherVisit.photos.map((photo) => photo.id), first.photos.map((photo) => photo.id))
  assert.equal((await send(`${apiPath}/photos?seed=-1`)).status, 400)
})

test('GIF uploads preserve animation and remove embedded comments and metadata from the served file', async (context) => {
  const { send } = await fixture(context)
  const headers = { Origin: host, 'Cf-Access-Jwt-Assertion': await assertion() }
  const id = crypto.randomUUID()
  const frames = Buffer.concat([Buffer.alloc(4 * 4 * 3, 0x22), Buffer.alloc(4 * 4 * 3, 0xcc)])
  const gif = await sharp(frames, { raw: { width: 4, height: 8, channels: 3, pageHeight: 4 } })
    .gif({ delay: [150, 250], loop: 3 }).toBuffer()
  const comment = Buffer.from([0x21, 0xfe, 0x03, 0x61, 0x62, 0x63, 0])
  const packet = '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:tiff="http://ns.adobe.com/tiff/1.0/" tiff:Model="Camera"/></rdf:RDF>'
  const xmp = Buffer.concat([Buffer.from([0x21, 0xff, 11]), Buffer.from('XMP DataXMP'), Buffer.from(packet),
    Buffer.from([1, ...Array.from({ length: 256 }, (_, index) => 255 - index), 0])])
  const annotated = Buffer.concat([gif.subarray(0, -1), comment, xmp, gif.subarray(-1)])
  assert.equal(readGifXmp(await new Blob([annotated]).arrayBuffer()), packet)
  const path = `${apiPath}/manage/photos/${id}`
  assert.equal((await send(path, upload(details({ published: true }), headers, gif.subarray(0, -1), 'gif'))).status, 400)
  const response = await send(path, upload(details({ published: true }), headers, annotated, 'gif'))
  assert.equal(response.status, 201, await response.clone().text())
  const photo = await response.json()
  assert.equal(photo.imageFormat, 'gif')
  assert.equal(photo.src, `${path}/full.gif`)
  assert.equal(photo.height, 4)

  const publicImage = await send(`${apiPath}/photos/${id}/full.gif`)
  assert.equal(publicImage.headers.get('Content-Type'), 'image/gif')
  const animation = Buffer.from(await publicImage.arrayBuffer())
  assert.deepEqual(animation, gif)
  const metadata = await sharp(animation, { animated: true }).metadata()
  assert.equal(metadata.pages, 2)
  assert.deepEqual(metadata.delay, [150, 250])
  assert.equal(metadata.loop, 3)
  assert.equal((await send(`${apiPath}/photos/${id}/full.webp`)).status, 404)
  assert.equal((await send(`${apiPath}/photos/${id}/full.gif`, { headers: { 'If-None-Match': '"test-image"' } })).status, 304)
  assert.equal((await send(`${apiPath}/photos/${id}/thumb.webp`)).headers.get('Content-Type'), 'image/webp')
})

test('the image format migration keeps the WebP type for photos already in the archive', async (context) => {
  const database = new DatabaseSync(':memory:')
  context.after(() => database.close())
  database.exec(await readFile(new URL('../migrations/0001_photos.sql', import.meta.url), 'utf8'))
  database.exec("INSERT INTO photos (id, image_key, width, height, details, medium, published) VALUES ('saved', 'stored', 32, 24, '{}', 'film', 1)")
  database.exec(await readFile(new URL('../migrations/0002_photo_image_format.sql', import.meta.url), 'utf8'))
  assert.equal(database.prepare("SELECT image_format FROM photos WHERE id = 'saved'").get().image_format, 'webp')
})
