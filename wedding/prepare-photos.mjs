import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const source = new URL('./assets/photos/', import.meta.url)
const output = new URL('./.generated/', import.meta.url)
const sizes = { full: 1800, thumb: 640 }
const scriptTime = (await stat(fileURLToPath(import.meta.url))).mtimeMs
const files = (await readdir(source)).filter(name => /\.(jpe?g|png|webp|avif)$/i.test(name))
const expected = new Set(files.map(name => `${name}.webp`))
let previous = []
try { previous = JSON.parse(await readFile(new URL('photos.json', output), 'utf8')) }
catch (error) { if (error.code !== 'ENOENT') throw error }

sharp.concurrency(1)
for (const size of Object.keys(sizes)) {
  const directory = new URL(`${size}/`, output)
  await mkdir(directory, { recursive: true })
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.webp') && !expected.has(entry.name)) {
      await unlink(new URL(encodeURIComponent(entry.name), directory))
    }
  }
}

async function prepare(filename) {
  const input = new URL(encodeURIComponent(filename), source)
  const targets = Object.fromEntries(Object.keys(sizes).map(size => [size,
    fileURLToPath(new URL(`${size}/${encodeURIComponent(filename)}.webp`, output)),
  ]))
  const modified = Math.max((await stat(input)).mtimeMs, scriptTime)
  const cached = previous.find(photo => photo.filename === filename)
  if (cached && (await Promise.all(Object.values(targets).map(path => stat(path).catch(() => null))))
    .every(file => file && file.mtimeMs >= modified)) return cached

  const results = await Promise.all(Object.entries(sizes).map(async ([size, edge]) => {
    return sharp(fileURLToPath(input)).rotate()
      .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: size === 'full' ? 82 : 76 }).toFile(targets[size])
  }))
  return { filename, width: results[0].width, height: results[0].height }
}

const photos = []
for (let index = 0; index < files.length; index += 2) {
  photos.push(...await Promise.all(files.slice(index, index + 2).map(prepare)))
}
await writeFile(new URL('photos.json', output), `${JSON.stringify(photos)}\n`)
console.log(`Prepared ${photos.length} wedding photos (display images and thumbnails).`)
