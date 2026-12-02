import { useEffect, useRef, useState } from 'react'
import { requestPhotos } from './api'
import { imageLimits, media, mediumLabels } from './photos'
import type { GalleryPage, Medium, Photo } from './photos'
import PhotoViewer from './PhotoViewer'
import { useGalleryMotion } from './useGalleryMotion'

const filters = ['all', ...media] as const

function thumbnailSources(photo: Photo) {
  const width = (size: number) => Math.max(1, Math.round(photo.width * Math.min(1, size / Math.max(photo.width, photo.height))))
  const small = width(imageLimits.small)
  const large = width(imageLimits.thumb)
  return small === large ? undefined : `${photo.smallThumbnail} ${small}w, ${photo.thumbnail} ${large}w`
}

export default function Gallery() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [counts, setCounts] = useState<GalleryPage['counts'] | null>(null)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [moreStatus, setMoreStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<Medium | 'all'>('all')
  const [selected, setSelected] = useState<number | null>(null)
  const [seed] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0])
  const activeRequest = useRef<AbortController | null>(null)
  const grid = useGalleryMotion(photos, selected !== null)
  const galleryPath = `/photos?seed=${seed}${filter === 'all' ? '' : `&medium=${filter}`}`

  useEffect(() => {
    const controller = new AbortController()
    activeRequest.current = controller
    requestPhotos<GalleryPage>(galleryPath, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return
      setPhotos(data.photos)
      setCounts(data.counts)
      setNextOffset(data.nextOffset)
      setStatus('ready')
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error')
    })
    return () => controller.abort()
  }, [attempt, galleryPath])

  const total = counts ? Object.values(counts).reduce((sum, count) => sum + count, 0) : 0
  const active = selected === null ? null : photos[selected]

  async function loadMore(advance = false) {
    const signal = activeRequest.current?.signal
    if (nextOffset === null || moreStatus === 'loading' || !signal) return
    setMoreStatus('loading')
    try {
      const data = await requestPhotos<GalleryPage>(`${galleryPath}&offset=${nextOffset}`, { signal })
      if (signal.aborted) return
      const existing = new Set(photos.map((photo) => photo.id))
      const next = data.photos.filter((photo) => !existing.has(photo.id))
      setPhotos([...photos, ...next])
      setCounts(data.counts)
      setNextOffset(data.nextOffset)
      if (advance && next.length) setSelected((index) => index === photos.length - 1 ? photos.length : index)
      setMoreStatus('idle')
    } catch {
      if (!signal.aborted) setMoreStatus('error')
    }
  }

  function changeFilter(choice: Medium | 'all') {
    if (filter === choice) return
    activeRequest.current?.abort()
    setFilter(choice)
    setPhotos([])
    setSelected(null)
    setMoreStatus('idle')
    setNextOffset(null)
    setStatus('loading')
  }

  return (
    <>
      <header className="photo-header">
        <div className="photo-shell photo-header-inner">
          <a href="/" className="photo-label">← bnsmth.me</a>
          <span className="photo-brand">Photography</span>
        </div>
      </header>
      <main className="photo-shell gallery">
        <div className="gallery-intro">
          <h1>Selected works</h1>
          <div className="photo-filters" role="group" aria-label="Filter by medium">
            {filters.map((choice) => (
              <button key={choice} type="button" className="photo-filter photo-label" aria-pressed={filter === choice} onClick={() => changeFilter(choice)}>
                {choice === 'all' ? 'All' : mediumLabels[choice]}
              </button>
            ))}
          </div>
        </div>
        {status === 'loading' && <p className="gallery-message" role="status">Loading photographs…</p>}
        {status === 'error' && (
          <div className="gallery-message">
            <p role="status">The gallery is temporarily unavailable.</p>
            <button type="button" className="photo-button" onClick={() => { setStatus('loading'); setAttempt(attempt + 1) }}>Try again</button>
          </div>
        )}
        {status === 'ready' && photos.length === 0 && (
          <p className="gallery-message" role="status">{filter === 'all' ? 'Photographs coming soon.' : `No ${mediumLabels[filter]} photographs yet.`}</p>
        )}
        {photos.length > 0 && (
          <>
            <div className="gallery-grid" ref={grid}>
              {photos.map((photo, index) => (
                <figure className="gallery-plate" key={photo.id}>
                  <button type="button" className="plate-image" aria-label={`Enlarge ${photo.title}`} aria-haspopup="dialog" onClick={() => setSelected(index)}>
                    <img src={photo.imageFormat === 'gif' ? photo.src : photo.thumbnail}
                      srcSet={photo.imageFormat === 'gif' ? undefined : thumbnailSources(photo)}
                      sizes={`(max-width: 44rem) calc(100vw - 2.5rem), ${index % 4 === 1 || index % 4 === 2 ? 'min(52vw, 800px)' : 'min(36vw, 600px)'}`}
                      alt={photo.alt} width={photo.width} height={photo.height}
                      loading={index === 0 && photo.imageFormat !== 'gif' ? 'eager' : 'lazy'} decoding="async" />
                  </button>
                  <figcaption className="plate-caption">
                    <h2>{photo.title}</h2>
                    <p className="photo-label">{[mediumLabels[photo.medium], photo.location, photo.date.slice(0, 4)].filter(Boolean).join(' · ')}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
            {nextOffset !== null && (
              <div className="gallery-more">
                {moreStatus === 'error' && <p role="status">Could not load more photos.</p>}
                <button type="button" className="photo-button" onClick={() => void loadMore()} disabled={moreStatus === 'loading'}>
                  {moreStatus === 'loading' ? 'Loading…' : 'Show more photos'}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      {active && selected !== null && (
        <PhotoViewer photo={active} index={selected} count={Math.max(photos.length, filter === 'all' ? total : counts?.[filter] ?? 0)}
          label={filter === 'all' ? 'Selected works' : mediumLabels[filter]}
          onClose={() => setSelected(null)}
          onPrevious={selected > 0 ? () => setSelected(selected - 1) : undefined}
          onNext={selected + 1 < photos.length ? () => setSelected(selected + 1)
            : nextOffset !== null && moreStatus !== 'loading' ? () => void loadMore(true) : undefined}
          message={moreStatus === 'loading' ? 'Loading…' : moreStatus === 'error' ? 'Could not load more photos.' : undefined} />
      )}
    </>
  )
}
