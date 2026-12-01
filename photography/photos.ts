export const mediumLabels = { film: 'Film', digital: 'Digital', iphone: 'iPhone' } as const
export type Medium = keyof typeof mediumLabels
export const media = Object.keys(mediumLabels) as Medium[]

export const textFields = {
  title: 120,
  alt: 250,
  caption: 1000,
  date: 10,
  location: 120,
  camera: 100,
  lens: 100,
  stock: 100,
  exposure: 100,
} as const

export type PhotoDetails = Record<keyof typeof textFields, string> & {
  medium: Medium
  position: number | null
}

export type Photo = PhotoDetails & {
  id: string
  width: number
  height: number
  imageFormat: 'webp' | 'gif'
  src: string
  thumbnail: string
  smallThumbnail: string
}

export type ManagedPhoto = Photo & { published: boolean; version: number }
export type GalleryPage = { photos: Photo[]; counts: Record<Medium, number>; nextOffset: number | null }

export const apiPath = '/photography/api'
export const curatorPath = '/photography/curator'
export const imageLimits = { full: 1920, thumb: 960, small: 480 } as const
export const maxImageBytes = { full: 3 * 1024 * 1024, thumb: 1024 * 1024, small: 384 * 1024 } as const
export const gifLimits = { pixels: 2560, bytes: 12 * 1024 * 1024 } as const

export function isCaptureDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
}
