import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, TouchEvent } from 'react'
import { adjacentPhoto, swipeDirection } from './photo-utils'
import type { Photo } from './photo-utils'
import { photos } from './photos'

type ViewerProps = {
  photo: Photo
  index: number
  count: number
  onClose: () => void
  onNavigate: (direction: -1 | 1) => void
}

function PhotoViewer({ photo, index, count, onClose, onNavigate }: ViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const opener = document.activeElement
    const previousOverflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'

    return () => {
      dialog.close()
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = swipeStart.current
    swipeStart.current = null
    const end = event.changedTouches[0]
    if (!start || !end || event.touches.length || count < 2 || (window.visualViewport?.scale ?? 1) > 1) return
    const direction = swipeDirection(end.clientX - start.x, end.clientY - start.y)
    if (direction !== null) onNavigate(direction)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
      return
    }
    if (count < 2) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      onNavigate(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="photo-viewer"
      data-lenis-prevent=""
      aria-label="Wedding photo viewer"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={handleKeyDown}
    >
      <div className="viewer-content">
        <div className="viewer-heading">
          <p aria-live="polite" aria-atomic="true">Photo {index + 1} of {count}</p>
          <button className="viewer-button" type="button" onClick={onClose} autoFocus>Close <span aria-hidden="true">×</span></button>
        </div>
        <figure
          onTouchStart={(event) => {
            const touch = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1 ? event.touches[0] : null
            swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
          }}
          onTouchMove={(event) => { if (event.touches.length !== 1) swipeStart.current = null }}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => { swipeStart.current = null }}
        >
          <img key={photo.src} src={photo.src} alt={photo.caption} width={photo.width} height={photo.height} />
        </figure>
        <div className="viewer-controls">
          <button className="viewer-button" type="button" disabled={count < 2} onClick={() => onNavigate(-1)}>← Previous</button>
          <a href={photo.src} target="_blank" rel="noopener noreferrer">Open photo<span className="visually-hidden"> (opens in a new tab)</span></a>
          <button className="viewer-button" type="button" disabled={count < 2} onClick={() => onNavigate(1)}>Next →</button>
        </div>
      </div>
    </dialog>
  )
}

export default function Album() {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [visibleCount, setVisibleCount] = useState(18)

  function navigate(direction: -1 | 1) {
    setSelectedIndex((index) => index === null ? null : adjacentPhoto(index, direction, photos.length))
  }

  return (
    <section className="wedding-album" id="album" aria-labelledby="album-heading">
      <div className="section-shell">
        <p className="section-kicker" data-reveal><span>03</span> Photos</p>
        <div className="album-intro">
          <h2 id="album-heading" data-reveal="1">Photo <em>album.</em></h2>
        </div>
        {photos.length === 0 ? (
          <div className="album-empty" data-reveal>
            <p>Photos coming soon.</p>
          </div>
        ) : (
          <>
            <div className="photo-grid">
              {photos.slice(0, visibleCount).map((photo, index) => (
                <button className="photo-thumbnail" key={photo.filename} type="button" onClick={() => setSelectedIndex(index)} aria-label={`Enlarge ${photo.caption}`} aria-haspopup="dialog" data-reveal style={{ aspectRatio: `${photo.width} / ${photo.height}` }}>
                  <img src={photo.thumbnail} alt={photo.caption} width={photo.width} height={photo.height} loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
            <div className="album-more">
              {visibleCount < photos.length && <button className="viewer-button" type="button" onClick={() => setVisibleCount(count => count + 18)}>Show more photos</button>}
              <p aria-live="polite">{Math.min(visibleCount, photos.length)} of {photos.length} photos</p>
            </div>
          </>
        )}
        {selectedIndex !== null && (
          <PhotoViewer photo={photos[selectedIndex]} index={selectedIndex} count={photos.length} onClose={() => setSelectedIndex(null)} onNavigate={navigate} />
        )}
      </div>
    </section>
  )
}
