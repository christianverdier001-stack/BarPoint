// Ordinateur ou téléphone ? Les écrans larges (1024 px et plus) ont un menu à gauche et des mises en page à colonnes.
// On choisit en JavaScript (et pas seulement en CSS) pour ne mettre dans la page QUE le menu utile : jamais deux menus à la fois.
import { useEffect, useState } from 'react'

const requete = '(min-width: 1024px)'
const lire = () => typeof matchMedia === 'function' && matchMedia(requete).matches

export function useEcranLarge() {
  const [large, setLarge] = useState(lire)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const m = matchMedia(requete), f = () => setLarge(m.matches)
    m.addEventListener('change', f); f()
    return () => m.removeEventListener('change', f)
  }, [])
  return large
}
