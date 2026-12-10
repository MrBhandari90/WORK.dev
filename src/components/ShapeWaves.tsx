import { useEffect, useRef } from 'react'
export default function ShapeWaves({ calm = false }: { calm?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')
    if (!g) return
    const low = (navigator.hardwareConcurrency || 8) <= 4, gap = low ? 14 : 10, frame = low ? 66 : 33
    const still = calm || matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, raf = 0, last = 0, mask: Uint8ClampedArray, hit = { x: 0, y: 0, t: -1e4 }
    const draw = (t: number) => {
      g.clearRect(0, 0, w, h)
      for (let y = 5, i = 0; y < h; y += gap) for (let x = 5; x < w; x += gap, i++) {
        const wave = (Math.sin(x / 55 + t / 1100) + Math.cos(y / 70 - t / 1500) + 2) / 4
        const age = t - hit.t
        const splash = age < 700 && Math.hypot(x - hit.x, y - hit.y) < 40 ? 0.4 * (1 - age / 700) : 0
        const inText = mask[(y * w + x) * 4 + 3] > 100
        const fade = 1 - 0.25 * (y / h)
        g.globalAlpha = Math.min(1, (wave * (inText ? 0.4 : 0.14) + splash) * fade * Math.min(1, t / 1600))
        g.fillStyle = splash ? '#fff' : '#94a3b8'
        const s = 1 + wave * 2.5, shape = i % 3
        if (shape === 0) g.fillRect(x - s / 2, y - s / 2, s, s)
        else { g.beginPath(); if (shape === 1) g.arc(x, y, s / 2, 0, 7); else { g.moveTo(x, y - s); g.lineTo(x + s, y + s / 2); g.lineTo(x - s, y + s / 2) } g.fill() }
      }
    }
    const resize = () => {
      w = c.width = innerWidth; h = c.height = innerHeight
      g.font = `500 ${w * 0.6}px "Geist Variable", system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText('</>', w / 2, h / 2)
      mask = g.getImageData(0, 0, w, h).data
      if (still) draw(5000)
    }
    const loop = (t: number) => { raf = requestAnimationFrame(loop); if (t - last > frame) { last = t; draw(t) } }
    const touch = (e: PointerEvent) => { hit = { x: e.clientX, y: e.clientY, t: performance.now() } }
    resize()
    addEventListener('resize', resize); addEventListener('pointerdown', touch)
    const visibility = () => { cancelAnimationFrame(raf); if (!still && !document.hidden) raf = requestAnimationFrame(loop) }
    document.addEventListener('visibilitychange', visibility); visibility()
    return () => { document.removeEventListener('visibilitychange', visibility); cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('pointerdown', touch) }
  }, [calm])
  return <canvas ref={ref} aria-hidden className="fixed inset-0 -z-10 pointer-events-none opacity-60" />
}
