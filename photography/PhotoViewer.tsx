import { useEffect, useRef, useState } from 'react'
import { swipeDirection } from '../wedding/photo-utils'
import { mediumLabels } from './photos'
import type { Photo } from './photos'

type Props = {
  photo: Photo
  index: number
  count: number
  label: string
  onClose: () => void
  onPrevious?: () => void
  onNext?: () => void
  message?: string
}

function ViewerImage({ photo }: { photo: Photo }) {
  const canPlay = photo.imageFormat === 'gif' && photo.src !== photo.thumbnail
  const [playing, setPlaying] = useState(() => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const src = canPlay && !playing ? photo.thumbnail : photo.src

  return (
    <div className="viewer-image">
      <img key={src} src={src} alt={photo.alt} width={photo.width} height={photo.height} />
      {canPlay && <button className="viewer-close photo-label" type="button" onClick={() => setPlaying(!playing)}>
        {playing ? 'Show still image' : 'Play animation'}
      </button>}
    </div>
  )
}

export default function PhotoViewer({ photo, index, count, label, onClose, onPrevious, onNext, message }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  const specs = [
    ['Medium', mediumLabels[photo.medium]], ['Camera', photo.camera], ['Lens', photo.lens],
    ['Film stock', photo.stock], ['Exposure', photo.exposure], ['Location', photo.location], ['Date', photo.date],
  ].filter(([, value]) => value)

  return (
    <dialog className="archive-viewer" ref={dialogRef} aria-label="Photo viewer"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onKeyDown={(event) => {
        if (count < 2 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          if (event.key === 'ArrowLeft') onPrevious?.()
          else onNext?.()
        }
      }}>
      <div className="archive-viewer-content">
        <header className="viewer-heading">
          <p className="photo-label" aria-live="polite">{label} · {index + 1} / {count}</p>
          {message && <p role="status">{message}</p>}
          <button className="viewer-close photo-label" type="button" onClick={onClose} autoFocus>Close <span aria-hidden="true">×</span></button>
        </header>
        <figure className="viewer-stage"
          onTouchStart={(event) => {
            const start = event.touches[0]
            touch.current = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1
              ? { x: start.clientX, y: start.clientY } : null
          }}
          onTouchMove={(event) => { if (event.touches.length !== 1) touch.current = null }}
          onTouchCancel={() => { touch.current = null }}
          onTouchEnd={(event) => {
            const start = touch.current
            touch.current = null
            const end = event.changedTouches[0]
            if (!start || !end || event.touches.length || count < 2 || (window.visualViewport?.scale ?? 1) > 1) return
            const direction = swipeDirection(end.clientX - start.x, end.clientY - start.y)
            if (direction === -1) onPrevious?.()
            if (direction === 1) onNext?.()
          }}>
          <button className="viewer-arrow" type="button" aria-label="Previous photo" disabled={!onPrevious} onClick={onPrevious}>‹</button>
          <ViewerImage key={photo.src} photo={photo} />
          <button className="viewer-arrow" type="button" aria-label="Next photo" disabled={!onNext} onClick={onNext}>›</button>
        </figure>
        <div className="viewer-details">
          <div>
            <h2>{photo.title || 'Untitled photograph'}</h2>
            {photo.caption && <p>{photo.caption}</p>}
          </div>
          <dl className="viewer-specs">
            {specs.map(([name, value]) => <div key={name}><dt className="photo-label">{name}</dt><dd>{value}</dd></div>)}
          </dl>
        </div>
      </div>
    </dialog>
  )
}
