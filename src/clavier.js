// Le clavier d'un téléphone (surtout l'iPhone) ne réduit pas la page : il se pose dessus, et le navigateur fait glisser toute la page vers le haut
// pour garder le champ visible. Résultat : l'en-tête disparaît, une fenêtre « déborde » derrière le clavier.
// Ici, quand le clavier est ouvert, on donne à l'app exactement la zone qui reste visible (au-dessus du clavier), collée en haut de cette zone.
// Sur ordinateur, ou sans clavier ouvert, rien ne change.
const vv = typeof window !== 'undefined' ? window.visualViewport : null
const racine = typeof document !== 'undefined' ? document.documentElement : null

export function ajusterClavier() {
  if (!vv || !racine) return
  const ouvert = window.innerHeight - vv.height > 120
  if (ouvert) {
    racine.style.setProperty('--hauteur-app', `${Math.round(vv.height)}px`)
    racine.style.setProperty('--decalage-app', `${Math.round(vv.offsetTop)}px`)
    racine.classList.add('clavier')
  } else {
    racine.style.removeProperty('--hauteur-app')
    racine.style.removeProperty('--decalage-app')
    racine.classList.remove('clavier')
  }
}

const champ = (t) => t instanceof HTMLElement && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|color)$/.test(t.type)))

if (vv && racine) {
  vv.addEventListener('resize', ajusterClavier)
  vv.addEventListener('scroll', ajusterClavier)
  // Sur téléphone : une fois le clavier sorti, on amène le champ touché au milieu de sa fenêtre (qui défile), au lieu de laisser la page glisser
  const tactile = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches
  document.addEventListener('focusin', (e) => {
    if (!tactile() || !champ(e.target)) return
    const t = e.target
    setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch { /* rien */ } }, 350)
  })
  // Clavier refermé : la page revient à sa place (l'iPhone la laisse parfois décalée)
  document.addEventListener('focusout', () => {
    setTimeout(() => { if (!champ(document.activeElement)) { window.scrollTo(0, 0); ajusterClavier() } }, 120)
  })
}
