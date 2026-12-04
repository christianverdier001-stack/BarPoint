import { useEffect, useRef, useState } from 'react'

// Un chiffre qui "monte" jusqu'à sa valeur (effet caisse enregistreuse)
export function useCompteur(cible, { depart = null, duree = 800 } = {}) {
  const [v, setV] = useState(depart ?? cible)
  const ref = useRef(depart ?? cible)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ref.current = cible
      setV(cible)
      return
    }
    const de = ref.current
    const t0 = performance.now()
    let raf
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / duree)
      const val = de + (cible - de) * (1 - Math.pow(1 - k, 3))
      ref.current = val
      setV(val)
      if (k < 1) raf = requestAnimationFrame(pas)
    }
    raf = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(raf)
  }, [cible, duree])
  return Math.round(v)
}
