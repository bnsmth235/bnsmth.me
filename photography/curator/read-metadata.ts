import ExifReader from 'exifreader'
import { readGifXmp } from '../gif.ts'
import { isCaptureDate, textFields } from '../photos.ts'
import type { PhotoDetails } from '../photos.ts'

const tags = ['Make', 'Model', 'LensModel', 'Lens', 'FocalLength', 'FNumber', 'ExposureTime',
  'ISOSpeedRatings', 'PhotographicSensitivity', 'ISO', 'FilmStock', 'DateTimeOriginal', 'DateCreated'] as const

type Tag = typeof tags[number]
export type PhotoMetadata = Partial<Pick<PhotoDetails, 'camera' | 'lens' | 'exposure' | 'stock' | 'date'>>

function decimal(value: string) {
  const fraction = /^(\d+)\/(\d+)$/.exec(value)
  if (!fraction || Number(fraction[2]) === 0) return value
  return String(Number((Number(fraction[1]) / Number(fraction[2])).toFixed(2)))
}

function parseGifXmp(packet: string | undefined) {
  if (!packet || typeof DOMParser === 'undefined') return {}
  const xml = new DOMParser().parseFromString(packet, 'application/xml')
  const descriptions = Array.from(xml.getElementsByTagNameNS('http://www.w3.org/1999/02/22-rdf-syntax-ns#', 'Description'))
  const values: Partial<Record<Tag, string>> = {}
  for (const description of descriptions) {
    for (const name of tags) {
      const attribute = Array.from(description.attributes).find((item) => item.localName === name)
      const value = (attribute?.value ?? description.getElementsByTagNameNS('*', name)[0]?.textContent)?.trim()
      if (value && !values[name]) values[name] = value
    }
  }
  return values
}

export async function readTechnicalMetadata(file: Blob): Promise<PhotoMetadata> {
  try {
    const bytes = await file.arrayBuffer()
    const packet = readGifXmp(bytes)
    const gifXmp = parseGifXmp(packet)
    const { exif, xmp } = packet ? {} : await ExifReader.load(bytes, {
      async: true,
      expanded: true,
      includeTags: { exif: [...tags], xmp: [...tags] },
    })
    const description = (source: unknown, name: Tag) => {
      const tag = (source as Partial<Record<Tag, { description?: unknown }>> | undefined)?.[name]
      return typeof tag?.description === 'string' ? tag.description : ''
    }
    const get = (name: Tag) => (description(exif, name) || description(xmp, name) || gifXmp[name] || '').replace(/\0/g, '').trim()

    const make = get('Make')
    const model = get('Model')
    const camera = make && model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ')
    const focalLength = decimal(get('FocalLength'))
    const lens = [get('LensModel') || get('Lens'), /^\d+(\.\d+)?$/.test(focalLength) ? `${focalLength} mm` : focalLength].filter(Boolean).join(' · ')
    const aperture = decimal(get('FNumber'))
    const shutter = get('ExposureTime')
    const iso = get('ISOSpeedRatings') || get('PhotographicSensitivity') || get('ISO')
    const exposure = [
      /^\d+(\.\d+)?$/.test(aperture) ? `f/${aperture}` : aperture,
      /^\d+(?:[./]\d+)?$/.test(shutter) ? `${shutter} s` : shutter,
      iso && `ISO ${iso.replace(/^ISO\s*/i, '')}`,
    ].filter(Boolean).join(' · ')
    const date = (get('DateTimeOriginal') || get('DateCreated')).slice(0, 10).replace(/:/g, '-')
    const fields = { camera, lens, exposure, stock: get('FilmStock'), date: isCaptureDate(date) ? date : '' }
    const values: PhotoMetadata = {}
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      if (fields[key]) values[key] = fields[key].slice(0, textFields[key])
    }
    return values
  } catch {
    return {}
  }
}
