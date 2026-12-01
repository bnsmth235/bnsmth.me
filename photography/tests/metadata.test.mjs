import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { readTechnicalMetadata } from '../curator/read-metadata.ts'

test('EXIF capture details fill only the supported fields', async () => {
  const jpeg = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#685544' } })
    .jpeg().withExif({
      IFD0: { Make: 'Canon', Model: 'Canon EOS R5' },
      IFD2: { LensModel: 'RF 24-70mm F2.8 L', FocalLength: '35/1', FNumber: '28/10', ExposureTime: '1/125',
        ISOSpeedRatings: '400', DateTimeOriginal: '2024:10:04 13:22:30', BodySerialNumber: '123456' },
    }).toBuffer()
  assert.deepEqual(await readTechnicalMetadata(new Blob([jpeg])), {
    camera: 'Canon EOS R5',
    lens: 'RF 24-70mm F2.8 L · 35 mm',
    exposure: 'f/2.8 · 1/125 s · ISO 400',
    date: '2024-10-04',
  })
})

test('missing or unreadable metadata leaves the entry editable', async () => {
  const png = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#685544' } }).png().toBuffer()
  assert.deepEqual(await readTechnicalMetadata(new Blob([png])), {})
  assert.deepEqual(await readTechnicalMetadata(new Blob(['invalid file'])), {})
})
