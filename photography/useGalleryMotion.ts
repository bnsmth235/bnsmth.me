import { useEffect, useLayoutEffect, useRef } from 'react'
import Lenis from 'lenis'
import type { Photo } from './photos'

export function useGalleryMotion(photos: Photo[], viewerOpen: boolean) {
  const grid = useRef<HTMLDivElement>(null)
  const hasPhotos = photos.length > 0

  useLayoutEffect(() => {
    const gallery = grid.current
    if (!gallery || !('IntersectionObserver' in window)) return

    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        target.classList.add('is-visible')
        observer.unobserve(target)
      }
    })
    gallery.querySelectorAll('.gallery-plate:not(.is-visible)').forEach((plate) => observer.observe(plate))
    gallery.classList.add('has-reveals')
    return () => observer.disconnect()
  }, [photos])

  useEffect(() => {
    if (!hasPhotos || viewerOpen) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let scroll: Lenis | undefined
    function configureScroll() {
      scroll?.destroy()
      scroll = reducedMotion.matches ? undefined : new Lenis({ autoRaf: true, lerp: 0.12 })
    }

    configureScroll()
    reducedMotion.addEventListener('change', configureScroll)
    return () => {
      scroll?.destroy()
      reducedMotion.removeEventListener('change', configureScroll)
    }
  }, [hasPhotos, viewerOpen])

  return grid
}
