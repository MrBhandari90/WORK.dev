import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

/**
 * Lightweight SpotlightCard (no dependency). A soft light follows the finger/pointer and the border
 * glows near it. Overlays are pointer-events:none and listeners are passive, so scrolling is never
 * blocked. Position is written to CSS variables, so there are no React re-renders while moving.
 * Props mirror the visual reference; `theme`, `shape`, `grain` and `ambient` are fixed (dark, circle, none, off).
 */
export default function SpotlightCard({ children, className = '', style, spotlightColor = '#ffffff', intensity = 0.15, spotlightSize = 240, softness = 0.7,
  borderGlow = 0.6, proximity = 80, smoothing = 0.3, flare = true }: {
  children: ReactNode; className?: string; style?: CSSProperties; spotlightColor?: string; intensity?: number; spotlightSize?: number; softness?: number
  borderGlow?: number; proximity?: number; smoothing?: number; flare?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el) return
    let frame = 0
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect()
        const dist = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom))
        el.style.setProperty('--sx', e.clientX - r.left + 'px'); el.style.setProperty('--sy', e.clientY - r.top + 'px')
        el.style.setProperty('--so', String(dist >= proximity ? 0 : 1 - dist / proximity))
      })
    }
    const off = () => { cancelAnimationFrame(frame); el.style.setProperty('--so', '0') }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off); document.addEventListener('pointerleave', off)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); document.removeEventListener('pointerleave', off)
    }
  }, [proximity])

  const hold = Math.round((1 - softness) * 100) // lower softness = harder edge
  const light = `color-mix(in srgb, ${spotlightColor} ${Math.round(intensity * 100)}%, transparent)`
  const core = `color-mix(in srgb, ${spotlightColor} ${Math.round(intensity * 100 * 1.8)}%, transparent)`
  const ring = `color-mix(in srgb, ${spotlightColor} ${Math.round(borderGlow * 100)}%, transparent)`
  const transition = `opacity ${smoothing}s ease-out`
  const at = `circle ${spotlightSize}px at var(--sx, 50%) var(--sy, 50%)`
  return <div ref={root} className={`relative overflow-hidden rounded-2xl border border-line bg-panel ${className}`} style={{ '--so': 0, ...style } as CSSProperties}>
    <div aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:!transition-none" style={{
      opacity: 'var(--so)' as unknown as number, transition,
      background: `radial-gradient(${at}, ${flare ? core : light} 0%, ${light} ${hold}%, transparent 100%)` }} />
    <div aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl motion-reduce:!transition-none" style={{
      opacity: 'var(--so)' as unknown as number, transition, padding: 1,
      background: `radial-gradient(${at}, ${ring}, transparent 70%)`,
      WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', maskComposite: 'exclude' }} />
    <div className="relative">{children}</div>
  </div>
}
