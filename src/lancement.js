// L'écran de lancement : le logo carré pulse 2 secondes (il est écrit dans index.html, donc visible avant même que l'app soit chargée),
// puis il s'efface en douceur. L'app se prépare pendant ce temps, dessous : l'écran ne retarde jamais l'app au-delà de ces 2 secondes.
//   - un navigateur piloté par un test (webdriver) ne le voit pas, sauf si l'adresse contient « ?splash » ;
//   - « réduire les animations » (réglage du téléphone) : le logo ne pulse pas et reste moins longtemps.
export const DUREE_MS = 2000
const FONDU_MS = 400

const ecran = typeof document !== 'undefined' ? document.getElementById('splash') : null
if (ecran) {
  const pilote = navigator.webdriver && !/[?&#]splash/.test(location.href)
  if (pilote) {
    ecran.remove()
  } else {
    const reduit = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const duree = reduit ? 800 : DUREE_MS
    // 2 secondes à compter du moment où le logo est apparu à l'écran (premier affichage), pas du début du chargement
    const premier = performance.getEntriesByName('first-paint')[0]
    const deja = premier ? Math.max(0, performance.now() - premier.startTime) : 0
    setTimeout(() => {
      ecran.classList.add('sortie')
      setTimeout(() => ecran.remove(), FONDU_MS)
    }, Math.max(0, duree - deja))
  }
}
