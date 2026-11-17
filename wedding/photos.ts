import metadata from './.generated/photos.json'
import { createPhotos } from './photo-utils'

const selections = [
  ['CMT_8677.JPG', 'Ben and Ellie in the mountains'],
  ['233-_DSC8350.jpg', 'Ben and Ellie sitting on the steps'],
  ['IMG_3132.JPG', 'Ben and Ellie in a mountain meadow'],
  ['32-_DSC7354.jpg', 'Ben and Ellie, close-up'],
  ['IMG_9033.JPG', 'Ben and Ellie among wildflowers'],
  ['213-_DSC8260.jpg', 'Ben and Ellie walking by the reflecting pool'],
  ['IMG_3324.JPG', 'Ben and Ellie in the meadow'],
  ['41-_DSC7385.jpg', 'Ben and Ellie by the reflecting pool'],
  ['IMG_0475.JPG', 'Ben and Ellie under the veil'],
  ['1-_DSC2796.jpg', 'Ben and Ellie by the trees'],
  ['IMG_0524.JPG', 'Ben and Ellie with the mountain backdrop'],
  ['368-_DSC9346.jpg', 'Wedding group portrait'],
]

export const photos = createPhotos(
  metadata,
  import.meta.glob<string>('./.generated/full/*.webp', { eager: true, query: '?url', import: 'default', exhaustive: true }),
  import.meta.glob<string>('./.generated/thumb/*.webp', { eager: true, query: '?url', import: 'default', exhaustive: true }),
)

for (const photo of photos) {
  const selection = selections.find(([filename]) => filename === photo.filename)
  if (selection) photo.caption = selection[1]
}
const rank = (filename: string) => {
  const index = selections.findIndex(([name]) => name === filename)
  return index < 0 ? selections.length : index
}
photos.sort((left, right) => rank(left.filename) - rank(right.filename))

export const [heroPhoto, detailPhoto, widePhoto] = photos
