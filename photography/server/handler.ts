import { apiPath, curatorPath, gifLimits, imageLimits, isCaptureDate, maxImageBytes, media, textFields } from '../photos.ts'
import type { GalleryPage, ManagedPhoto, Medium, Photo } from '../photos.ts'
import { isOwner } from './access.ts'
import { readImage } from './image.ts'

type Statement = {
  bind(...values: (string | number | null)[]): Statement
  all<T>(): Promise<{ results: T[] }>
  first<T>(): Promise<T | null>
}

export type PhotographyEnv = Parameters<typeof isOwner>[1] & {
  PHOTOGRAPHY_DB: { prepare(query: string): Statement }
  PHOTOGRAPHY_IMAGES: {
    get(key: string, options?: { onlyIf: Headers }): Promise<{ body?: ReadableStream; httpEtag: string } | null>
    put(key: string, value: ArrayBuffer): Promise<unknown>
    delete(keys: string[]): Promise<void>
  }
}

type PhotoRow = {
  id: string
  image_key: string
  width: number
  height: number
  image_format: Photo['imageFormat']
  details: string
  medium: Medium
  position: number | null
  published: number
  version: number
}

const photoId = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
const photoRoute = new RegExp(`^/(?:manage/)?photos/(${photoId})(?:/(full|thumb|small)\\.(webp|gif))?$`)
const orderBy = 'ORDER BY position IS NULL, position, created_at DESC, id'
const variants = Object.keys(imageLimits) as (keyof typeof imageLimits)[]
const pageSize = 18
const maxUploadSize = gifLimits.bytes + maxImageBytes.thumb + maxImageBytes.small + 64 * 1024
const maxUpdateSize = 16 * 1024

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
}

function problem(error: string, status: number) {
  return json({ error }, status)
}

function serialize(row: PhotoRow, managed: true): ManagedPhoto
function serialize(row: PhotoRow, managed: false): Photo
function serialize(row: PhotoRow, managed: boolean): Photo | ManagedPhoto {
  const prefix = `${apiPath}${managed ? '/manage' : ''}/photos/${row.id}`
  const photo: Photo = {
    ...JSON.parse(row.details) as Record<keyof typeof textFields, string>,
    medium: row.medium,
    position: row.position,
    id: row.id,
    width: row.width,
    height: row.height,
    imageFormat: row.image_format,
    src: `${prefix}/full.${row.image_format}`,
    thumbnail: `${prefix}/thumb.webp`,
    smallThumbnail: `${prefix}/small.webp`,
  }
  return managed ? { ...photo, published: row.published === 1, version: row.version } : photo
}

function readDetails(value: unknown) {
  if (!value || typeof value !== 'object') return
  const input = value as Record<string, unknown>
  const fields = {} as Record<keyof typeof textFields, string>
  for (const field of Object.keys(textFields) as (keyof typeof textFields)[]) {
    const text = input[field]
    if (typeof text !== 'string' || text.length > textFields[field]) return
    fields[field] = text.trim()
  }
  const { medium, position, published } = input
  if (!media.includes(medium as Medium) || typeof published !== 'boolean') return
  if (position !== null && (typeof position !== 'number' || !Number.isInteger(position) || position < 1 || position > 99999)) return
  if (published && (!fields.title || !fields.alt)) return
  if (fields.date && !isCaptureDate(fields.date)) return
  return { details: fields, medium: medium as Medium, position, published: Number(published) }
}

function findPhoto(env: PhotographyEnv, id: string, managed: boolean) {
  return env.PHOTOGRAPHY_DB.prepare(`SELECT * FROM photos WHERE id = ?${managed ? '' : ' AND published = 1'}`)
    .bind(id).first<PhotoRow>()
}

async function photoImage(request: Request, env: PhotographyEnv, id: string, variant: string, format: string, managed: boolean) {
  const photo = await findPhoto(env, id, managed)
  if (!photo) return problem('Photo not found.', 404)
  if (format !== (variant === 'full' ? photo.image_format : 'webp')) return problem('Image not found.', 404)
  const validator = managed ? null : request.headers.get('If-None-Match')
  const options = validator ? { onlyIf: new Headers({ 'If-None-Match': validator }) } : undefined
  const object = await env.PHOTOGRAPHY_IMAGES.get(`${photo.image_key}/${variant}.${format}`, options)
  if (!object) return problem('Image not found.', 404)
  const headers = {
    'Content-Type': `image/${format}`,
    'Cache-Control': managed ? 'private, no-store' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ETag: object.httpEtag,
  }
  if (!object.body) return new Response(null, { headers, status: 304 })
  if (request.method === 'HEAD') await object.body.cancel()
  return new Response(request.method === 'HEAD' ? null : object.body, { headers })
}

async function readBody(request: Request, limit: number) {
  if (!request.body || Number(request.headers.get('Content-Length')) > limit) return
  let size = 0
  const bounded = request.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, controller) {
      size += chunk.byteLength
      if (size > limit) controller.error(new RangeError('Upload is too large'))
      else controller.enqueue(chunk)
    },
  }))
  try {
    return await new Response(bounded).blob()
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
}

function orderGalleryPhotos(photos: Pick<PhotoRow, 'id' | 'position'>[], seed: number) {
  const slots = Array<string | null>(photos.length).fill(null)
  const unplaced: string[] = []
  for (const { id, position } of photos) {
    if (position !== null && slots[position - 1] === null) slots[position - 1] = id
    else unplaced.push(id)
  }
  for (let index = unplaced.length - 1; index > 0; index--) {
    // Advance the same random sequence for every page in this visit.
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const swap = Math.floor(seed / 0x100000000 * (index + 1))
    const photo = unplaced[index]
    unplaced[index] = unplaced[swap]
    unplaced[swap] = photo
  }
  return slots.map((id) => id ?? unplaced.pop()!)
}

async function listPublicPhotos(env: PhotographyEnv, query: URLSearchParams) {
  const medium = query.get('medium')
  const offset = Number(query.get('offset') ?? 0)
  const seed = Number(query.get('seed') ?? 0)
  if ((medium !== null && !media.includes(medium as Medium)) || !Number.isSafeInteger(offset) || offset < 0 ||
    !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    return problem('Invalid gallery filter.', 400)
  }

  const database = env.PHOTOGRAPHY_DB
  const visible = `published = 1${medium ? ' AND medium = ?' : ''}`
  const filter = medium ? [medium] : []
  const [available, totals] = await Promise.all([
    database.prepare(`SELECT id, position FROM photos WHERE ${visible} ${orderBy}`)
      .bind(...filter).all<Pick<PhotoRow, 'id' | 'position'>>(),
    database.prepare('SELECT medium, COUNT(*) AS total FROM photos WHERE published = 1 GROUP BY medium').all<{ medium: Medium; total: number }>(),
  ])
  const ids = orderGalleryPhotos(available.results, seed).slice(offset, offset + pageSize)
  const photos = new Map<string, Photo>()
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(', ')
    const { results } = await database.prepare(`SELECT * FROM photos WHERE ${visible} AND id IN (${placeholders})`)
      .bind(...filter, ...ids).all<PhotoRow>()
    for (const row of results) photos.set(row.id, serialize(row, false))
  }
  const counts = { film: 0, digital: 0, iphone: 0 }
  for (const { medium, total } of totals.results) counts[medium] = total
  return json({
    counts,
    photos: ids.map((id) => photos.get(id)).filter((photo) => photo !== undefined),
    nextOffset: offset + pageSize < available.results.length ? offset + pageSize : null,
  } satisfies GalleryPage)
}

async function uploadPhoto(request: Request, env: PhotographyEnv, id: string) {
  const existing = await findPhoto(env, id, true)
  if (existing) return json(serialize(existing, true))

  const body = await readBody(request, maxUploadSize)
  if (!body) return problem('Upload is too large.', 413)
  let form: FormData
  let data: ReturnType<typeof readDetails>
  try {
    form = await new Response(body, { headers: { 'Content-Type': request.headers.get('Content-Type') ?? '' } }).formData()
    const details = form.get('details')
    if (typeof details === 'string') data = readDetails(JSON.parse(details))
  } catch {
    return problem('Invalid photo upload.', 400)
  }
  if (!data) return problem('Check the photo details. Publishing requires a title and image description.', 400)
  const parts = variants.map((variant) => form.get(variant))
  if (parts.some((part) => typeof part === 'string')) {
    return problem('The upload server parsed an image as text. Enable FormData File support in Cloudflare Pages.', 503)
  }
  const [full, thumb, small] = await Promise.all(variants.map((variant, index) => readImage(parts[index], variant)))
  if (!full) return problem('The full-size image is missing or invalid.', 400)
  if (!thumb) return problem('The gallery thumbnail is missing or invalid.', 400)
  if (!small) return problem('The small thumbnail is missing or invalid.', 400)

  const imageKey = crypto.randomUUID()
  const images = [full, thumb, small]
  const files = variants.map((variant, index) => `${imageKey}/${variant}.${images[index].format}`)
  const writes = await Promise.allSettled(images.map((image, index) => env.PHOTOGRAPHY_IMAGES.put(files[index], image.buffer)))
  if (writes.some((write) => write.status === 'rejected')) {
    await env.PHOTOGRAPHY_IMAGES.delete(files)
    return problem('Could not store the photo. Please retry.', 503)
  }

  let row: PhotoRow | null
  try {
    row = await env.PHOTOGRAPHY_DB.prepare(`INSERT INTO photos (id, image_key, width, height, image_format, details, medium, position, published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING *`)
      .bind(id, imageKey, full.width, full.height, full.format, JSON.stringify(data.details), data.medium, data.position, data.published).first<PhotoRow>()
  } catch (error) {
    const saved = await findPhoto(env, id, true)
    if (saved?.image_key === imageKey) return json(serialize(saved, true), 201)
    await env.PHOTOGRAPHY_IMAGES.delete(files)
    if (saved) return json(serialize(saved, true))
    throw error
  }
  if (row) return json(serialize(row, true), 201)

  await env.PHOTOGRAPHY_IMAGES.delete(files)
  const saved = await findPhoto(env, id, true)
  return saved ? json(serialize(saved, true)) : problem('Could not save the photo. Please retry.', 503)
}

async function updatePhoto(request: Request, env: PhotographyEnv, id: string) {
  const body = await readBody(request, maxUpdateSize)
  if (!body) return problem('Photo details are too large.', 413)
  let input: { version?: unknown; details?: unknown }
  try {
    input = JSON.parse(await body.text())
  } catch {
    return problem('Invalid photo details.', 400)
  }
  const version = input?.version
  const data = readDetails(input?.details)
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1 || !data) {
    return problem('Check the photo details. Publishing requires a title and image description.', 400)
  }
  const row = await env.PHOTOGRAPHY_DB.prepare(`UPDATE photos SET details = ?, medium = ?, position = ?, published = ?, version = version + 1
    WHERE id = ? AND version = ? RETURNING *`)
    .bind(JSON.stringify(data.details), data.medium, data.position, data.published, id, version).first<PhotoRow>()
  return row ? json(serialize(row, true)) : problem('This photo changed in another session. Reload the curator before saving.', 409)
}

export async function handlePhotographyRequest(request: Request, env: PhotographyEnv, getAsset: () => Promise<Response>) {
  const url = new URL(request.url)
  const path = url.pathname
  const isCurator = path === curatorPath || path.startsWith(`${curatorPath}/`)
  if (!isCurator && path !== apiPath && !path.startsWith(`${apiPath}/`)) return getAsset()

  const route = path.slice(apiPath.length)
  const read = request.method === 'GET' || request.method === 'HEAD'
  const managed = route === '/manage' || route.startsWith('/manage/')
  try {
    if ((isCurator || managed) && !await isOwner(request, env)) return problem('Curator sign-in is required.', 401)
    if (isCurator) {
      if (!read) return problem('Method not allowed.', 405)
      const asset = await getAsset()
      const response = new Response(asset.body, asset)
      response.headers.set('Cache-Control', 'private, no-store')
      return response
    }
    if (!read && managed && request.headers.get('Origin') !== url.origin) return problem('Invalid request origin.', 403)
    if (request.method === 'GET' && route === '/photos') return await listPublicPhotos(env, url.searchParams)
    if (request.method === 'GET' && route === '/manage/photos') {
      const { results } = await env.PHOTOGRAPHY_DB.prepare(`SELECT * FROM photos ${orderBy}`).all<PhotoRow>()
      return json(results.map((row) => serialize(row, true)))
    }
    const match = photoRoute.exec(route)
    if (!match) return problem('Route not found.', 404)
    const [, id, variant, format] = match
    if (variant && read) return await photoImage(request, env, id, variant, format, managed)
    if (managed && !variant && request.method === 'PUT') return await uploadPhoto(request, env, id)
    if (managed && !variant && request.method === 'PATCH') return await updatePhoto(request, env, id)
    return problem('Method not allowed.', 405)
  } catch (error) {
    console.error('Photography request failed', error)
    return problem('The photo archive is temporarily unavailable.', 503)
  }
}
