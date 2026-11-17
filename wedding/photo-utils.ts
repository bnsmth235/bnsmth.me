export type Photo = {
  filename: string
  src: string
  thumbnail: string
  width: number
  height: number
  caption: string
}

export function createPhotos(
  metadata: { filename: string; width: number; height: number }[],
  files: Record<string, string>,
  thumbnails: Record<string, string>,
): Photo[] {
  return [...metadata]
    .sort((left, right) => left.filename.localeCompare(right.filename, 'en', { numeric: true }))
    .map(({ filename, width, height }, index) => {
      const src = files[`.generated/full/${filename}.webp`]
      const thumbnail = thumbnails[`.generated/thumb/${filename}.webp`]
      if (!src || !thumbnail) throw new Error(`Missing prepared photo: ${filename}`)
      const caption = filename
        .replace(/\.[^.]+$/, '')
        .replace(/^\d+[-_ ]*/, '')
        .replace(/[-_]+/g, ' ')
        .trim()

      return { filename, src, thumbnail, width, height,
        caption: !caption || /^(DSC|IMG|CMT)\s*\d/i.test(caption) ? `Photo ${index + 1}` : caption }
    })
}

export function adjacentPhoto(index: number, direction: -1 | 1, count: number): number {
  return count === 0 ? 0 : (index + direction + count) % count
}

export function swipeDirection(x: number, y: number): -1 | 1 | null {
  if (Math.abs(x) < 48 || Math.abs(x) < Math.abs(y) * 1.25) return null
  return x < 0 ? 1 : -1
}
