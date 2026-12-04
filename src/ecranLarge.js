// Ordinateur ou téléphone ? Les écrans larges (1024 px et plus, ou téléphone à l'horizontal : 700 px et plus) ont un menu à gauche et des mises en page à colonnes.
// On choisit en JavaScript (et pas seulement en CSS) pour ne mettre dans la page QUE le menu utile : jamais deux menus à la fois.
import { useEffect, useState } from 'react'

const PC = '(min-width: 1024px), (min-width: 700px) and (orientation: landscape)'
const LARGE = '(min-width: 1024px)'

// Menu à gauche, plus de barre du bas : ordinateur, ou téléphone à l'horizontal
export const useEcranPC = () => useMedia(PC)
// Vraiment large (1024 px et plus) : colonnes multiples et tableaux
export const useEcranLarge = () => useMedia(LARGE)

function useMedia(requete) {
  const lire = () => typeof matchMedia === 'function' && matchMedia(requete).matches
  const [oui, setOui] = useState(lire)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const m = matchMedia(requete), f = () => setOui(m.matches)
    m.addEventListener('change', f); f()
    return () => m.removeEventListener('change', f)
  }, [])
  return oui
}
