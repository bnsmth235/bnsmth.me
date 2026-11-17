import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../photo-utils.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
})
const { createPhotos, adjacentPhoto, swipeDirection } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
)

function fixtures(names) {
  return [
    names.map(filename => ({ filename, width: 1200, height: 1800 })),
    Object.fromEntries(names.map(name => [`.generated/full/${name}.webp`, `/full/${name}.webp`])),
    Object.fromEntries(names.map(name => [`.generated/thumb/${name}.webp`, `/thumb/${name}.webp`])),
  ]
}

test('an empty photo folder produces an empty album', () => {
  assert.deepEqual(createPhotos([], {}, {}), [])
})

test('photos sort naturally without changing the metadata order', () => {
  const input = fixtures(['10-first-dance.JPG', '2-ceremony.webp', '1-getting-ready.avif'])
  const photos = createPhotos(...input)
  assert.deepEqual(photos.map(photo => photo.filename), ['1-getting-ready.avif', '2-ceremony.webp', '10-first-dance.JPG'])
  assert.deepEqual(photos.map(photo => photo.caption), ['getting ready', 'ceremony', 'first dance'])
  assert.equal(input[0][0].filename, '10-first-dance.JPG')
})

test('thumbnails use separate assets and retain the image dimensions', () => {
  const [photo] = createPhotos(...fixtures(['001.jpg']))
  assert.equal(photo.src, '/full/001.jpg.webp')
  assert.equal(photo.thumbnail, '/thumb/001.jpg.webp')
  assert.equal(photo.width, 1200)
  assert.equal(photo.height, 1800)
})

test('camera and number-only filenames receive readable captions', () => {
  const photos = createPhotos(...fixtures(['001.png', '1-_DSC2796.jpg', 'CMT_8677.JPG', 'IMG_0437.JPG']))
  assert.deepEqual(photos.map(photo => photo.caption), ['Photo 1', 'Photo 2', 'Photo 3', 'Photo 4'])
})

test('missing prepared images fail instead of producing broken URLs', () => {
  const [metadata, full] = fixtures(['001.jpg'])
  assert.throws(() => createPhotos(metadata, full, {}), /Missing prepared photo: 001.jpg/)
})

test('photo navigation wraps in both directions', () => {
  assert.equal(adjacentPhoto(0, -1, 3), 2)
  assert.equal(adjacentPhoto(2, 1, 3), 0)
  assert.equal(adjacentPhoto(1, -1, 3), 0)
  assert.equal(adjacentPhoto(1, 1, 3), 2)
})

test('single-photo and empty albums have no adjacent photo to navigate to', () => {
  assert.equal(adjacentPhoto(0, -1, 1), 0)
  assert.equal(adjacentPhoto(0, 1, 1), 0)
  assert.equal(adjacentPhoto(0, 1, 0), 0)
})

test('horizontal swipes advance photos while short and vertical gestures do not', () => {
  assert.equal(swipeDirection(-100, 10), 1)
  assert.equal(swipeDirection(100, -10), -1)
  assert.equal(swipeDirection(-48, 0), 1)
  assert.equal(swipeDirection(20, 4), null)
  assert.equal(swipeDirection(10, 100), null)
  assert.equal(swipeDirection(-60, 70), null)
})
