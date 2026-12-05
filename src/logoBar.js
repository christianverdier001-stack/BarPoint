// Réduire une image choisie par le gérant pour en faire un logo léger (affichage en haut de l'application).
// Tout se passe sur le téléphone : l'image ne part nulle part avant d'être réduite. Renvoie du texte « data: » ou lance une erreur lisible.
import { LOGO_MAX, logoValide } from './domaine/logo.js'

const lire = (fichier) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(new Error('Impossible de lire ce fichier.')); r.readAsDataURL(fichier) })
const charger = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Ce fichier n’est pas une image que le téléphone sait lire.')); i.src = src })

export async function preparerLogo(fichier) {
  if (!fichier || !/^image\//.test(fichier.type || '')) throw new Error('Choisis une image (photo ou logo).')
  if (fichier.size > 15 * 1024 * 1024) throw new Error('Cette image est trop lourde. Choisis-en une plus petite.')
  const img = await charger(await lire(fichier))
  if (!img.naturalWidth || !img.naturalHeight) throw new Error('Cette image est vide.')
  // on essaie des tailles de plus en plus petites jusqu'à ce que le logo soit léger
  for (const cote of [320, 240, 160, 96]) {
    const echelle = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * echelle)); c.height = Math.max(1, Math.round(img.naturalHeight * echelle))
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    for (const [type, q] of [['image/webp', 0.88], ['image/png']]) {
      const url = c.toDataURL(type, q)
      if (url.startsWith(`data:${type}`) && url.length <= LOGO_MAX && logoValide(url)) return url
    }
  }
  throw new Error('Impossible de réduire cette image assez. Essaie une autre.')
}
