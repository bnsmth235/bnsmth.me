import { useEffect, useRef } from 'react'
import Lenis from 'lenis'

export function useWeddingMotion() {
  const pageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const page = pageRef.current
    if (!page) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const hero = page.querySelector<HTMLElement>('.hero')
    const meadow = page.querySelector<HTMLElement>('.landscape-photo')
    const meadowScrollRate = 0.375
    let observer: IntersectionObserver | undefined
    let frame = 0
    const scrolling = new Lenis({ autoRaf: true, lerp: 0.085, anchors: true })

    function updateScroll() {
      if (!page) return
      const distance = document.documentElement.scrollHeight - window.innerHeight
      const progress = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0
      page.style.setProperty('--reading-progress', String(progress))
      page.classList.toggle('is-scrolled', window.scrollY > 32)

      const heroHeight = hero?.offsetHeight ?? window.innerHeight
      const offset = reducedMotion.matches ? 0 : Math.min(window.scrollY, heroHeight) * 0.16
      page.style.setProperty('--hero-shift', `${offset}px`)
      if (meadow) {
        const bounds = meadow.getBoundingClientRect()
        const lag = 1 - meadowScrollRate
        const travel = reducedMotion.matches ? 0 : (window.innerHeight + bounds.height) * lag / 2
        const shift = reducedMotion.matches ? 0 : Math.max(-travel, Math.min(travel,
          (window.innerHeight / 2 - bounds.top - bounds.height / 2) * lag))
        meadow.style.setProperty('--meadow-travel', `${travel}px`)
        meadow.style.setProperty('--meadow-shift', `${shift}px`)
      }
      frame = 0
    }

    function requestScrollUpdate() {
      if (!frame) frame = window.requestAnimationFrame(updateScroll)
    }

    function configureReveals() {
      observer?.disconnect()
      page?.classList.remove('motion-ready')
      if (!reducedMotion.matches && 'IntersectionObserver' in window) {
        observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible')
              observer?.unobserve(entry.target)
            }
          }
        }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })
        page?.querySelectorAll('[data-reveal]').forEach((target) => observer?.observe(target))
        page?.classList.add('motion-ready')
      }
      requestScrollUpdate()
    }

    configureReveals()
    const additions = new MutationObserver((records) => {
      if (page.querySelector('dialog[open]')) scrolling.stop()
      else scrolling.start()
      if (reducedMotion.matches || !observer) return
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches('[data-reveal]')) observer.observe(node)
          node.querySelectorAll('[data-reveal]').forEach(target => observer?.observe(target))
        }
      }
      requestScrollUpdate()
    })
    additions.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] })
    scrolling.on('scroll', requestScrollUpdate)
    window.addEventListener('scroll', requestScrollUpdate, { passive: true })
    window.addEventListener('resize', requestScrollUpdate)
    reducedMotion.addEventListener('change', configureReveals)

    return () => {
      observer?.disconnect()
      additions.disconnect()
      scrolling.destroy()
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', requestScrollUpdate)
      window.removeEventListener('resize', requestScrollUpdate)
      reducedMotion.removeEventListener('change', configureReveals)
      page.classList.remove('motion-ready')
    }
  }, [])

  return pageRef
}
