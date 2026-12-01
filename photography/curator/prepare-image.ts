import { gifLimits, imageLimits, maxImageBytes } from '../photos'

export const acceptedImages = 'image/jpeg,image/png,image/webp,image/avif,image/gif,.jpg,.jpeg,.png,.webp,.avif,.gif'
const maxOriginalBytes = 32 * 1024 * 1024

export function isGif(file: File) {
  return file.type === 'image/gif' || /\.gif$/i.test(file.name)
}

export function checkImage(file: File) {
  if (!/\.(jpe?g|png|webp|avif|gif)$/i.test(file.name) && !acceptedImages.split(',').includes(file.type)) {
    return 'Choose a JPEG, PNG, WebP, AVIF, or GIF image.'
  }
  if (isGif(file) && file.size > gifLimits.bytes) return 'Choose a GIF up to 12 MiB.'
  if (!file.size || file.size > maxOriginalBytes) return 'Choose a nonempty image up to 32 MB.'
}

async function resize(image: HTMLImageElement, variant: keyof typeof imageLimits) {
  const scale = Math.min(1, imageLimits[variant] / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not prepare the image in this browser.')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  try {
    for (const quality of [0.86, 0.72, 0.57]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
      if (blob?.type !== 'image/webp') throw new Error('This browser cannot prepare WebP uploads. Try a current Chrome or Firefox browser.')
      if (blob.size <= maxImageBytes[variant]) return blob
    }
    throw new Error('The prepared image is too large. Try a smaller source image.')
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export async function prepareImage(file: File, url: string) {
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    throw new Error('This image could not be opened. Check the file and try again.')
  }
  const gif = isGif(file)
  if (gif && Math.max(image.naturalWidth, image.naturalHeight) > gifLimits.pixels) {
    throw new Error(`GIFs can be up to ${gifLimits.pixels} pixels on their longest side.`)
  }
  return {
    full: gif ? file.slice(0, file.size, 'image/gif') : await resize(image, 'full'),
    thumb: await resize(image, 'thumb'),
    small: await resize(image, 'small'),
  }
}
