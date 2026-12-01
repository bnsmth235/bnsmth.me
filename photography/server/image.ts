import { gifLimits, imageLimits, maxImageBytes } from '../photos.ts'
import { sanitizeGif } from '../gif.ts'

type Size = { width: number; height: number }

function webpSize(buffer: ArrayBuffer): Size | undefined {
  if (buffer.byteLength < 30) return
  const bytes = new Uint8Array(buffer)
  const data = new DataView(buffer)
  const tag = (start: number) => String.fromCharCode(...bytes.subarray(start, start + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || data.getUint32(4, true) !== bytes.length - 8
    || data.getUint32(16, true) > bytes.length - 20) return

  switch (tag(12)) {
    case 'VP8 ':
      if (bytes[23] !== 157 || bytes[24] !== 1 || bytes[25] !== 42) return
      return { width: data.getUint16(26, true) & 0x3fff, height: data.getUint16(28, true) & 0x3fff }
    case 'VP8L': {
      if (bytes[20] !== 47) return
      const dimensions = data.getUint32(21, true)
      return { width: (dimensions & 0x3fff) + 1, height: ((dimensions >>> 14) & 0x3fff) + 1 }
    }
    case 'VP8X': {
      if (data.getUint32(16, true) !== 10 || bytes[20] & 0x0e) return
      const width = data.getUint16(24, true) + bytes[26] * 0x10000 + 1
      const height = data.getUint16(27, true) + bytes[29] * 0x10000 + 1
      return { width, height }
    }
  }
}

export async function readImage(file: FormDataEntryValue | null, variant: keyof typeof imageLimits) {
  if (!(file instanceof Blob)) return
  if (variant === 'full' && file.type === 'image/gif') {
    if (file.size > gifLimits.bytes) return
    const gif = sanitizeGif(await file.arrayBuffer())
    return gif && { ...gif, format: 'gif' as const }
  }
  if (file.type !== 'image/webp' || file.size > maxImageBytes[variant]) return
  const buffer = await file.arrayBuffer()
  const size = webpSize(buffer)
  if (!size || !size.width || !size.height || Math.max(size.width, size.height) > imageLimits[variant]) return
  return { ...size, buffer, format: 'webp' as const }
}
