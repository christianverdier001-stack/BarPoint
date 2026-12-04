import { useEffect, useRef } from 'react'

// Braises qui montent : l'ambiance du bar le soir.
export default function Braises({ densite = 38, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, raf = 0
    const nouvelle = (init) => ({
      x: Math.random() * w,
      y: init ? Math.random() * h : h + 12,
      r: Math.random() * 2.2 + 0.7,
      v: Math.random() * 0.7 + 0.25,
      d: Math.random() * 6.28,
      t: Math.random() * 60 + 40,
    })
    const taille = () => {
      const r = c.getBoundingClientRect()
      w = r.width
      h = r.height
      c.width = w * dpr
      c.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    taille()
    const ro = new ResizeObserver(taille)
    ro.observe(c)
    const P = Array.from({ length: densite }, () => nouvelle(true))
    const dessiner = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      for (const p of P) {
        if (!reduit) {
          p.y -= p.v
          p.d += 0.025
          p.x += Math.sin(p.d) * 0.35
        }
        if (p.y < -12) Object.assign(p, nouvelle(false))
        const a = Math.max(0, Math.min(1, (p.y / h) * 1.15))
        ctx.fillStyle = `rgba(255,${110 + p.t},20,${a * 0.9})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, 6.28)
        ctx.fill()
        ctx.fillStyle = `rgba(255,110,0,${a * 0.14})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 4.5, 0, 6.28)
        ctx.fill()
      }
      if (!reduit) raf = requestAnimationFrame(dessiner)
    }
    dessiner()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [densite])
  return <canvas ref={ref} className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true" />
}
