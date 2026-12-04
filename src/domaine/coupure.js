// D14 : une soirée est liée à son jour d'OUVERTURE, et se coupe toute seule à 6 h du matin si le gérant a oublié de la clôturer.
// Pur : aucune dépendance au réseau ni au téléphone. L'heure est celle de l'appareil (Bénin : pas d'heure d'été).
export const HEURE_COUPURE = 6

// Les gestes qui OUVRENT une soirée : tant qu'aucun n'a eu lieu, il n'y a rien à couper (régler un prix à 17 h n'ouvre pas de soirée).
export const OUVRENT_SOIREE = new Set([
  'PRISE', 'AJOUTER_DEPENSE', 'CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_COMPTER', 'ARDOISE_DETTE', 'ARDOISE_PAYER',
  'PERSONNEL_MVT', 'FACTURE_PAYER', 'COMMANDE_RECUE', 'FIN_SERVICE',
])

// La prochaine 6 h strictement après l'instant t (millisecondes)
export function coupureApres(t) {
  const d = new Date(t)
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate(), HEURE_COUPURE, 0, 0, 0)
  if (c.getTime() <= t) c.setDate(c.getDate() + 1)
  return c.getTime()
}
// Le « jour d'activité » d'un instant : ce qui se passe à 2 h du matin appartient encore à la veille.
export const jourActivite = (t) => new Date(t - HEURE_COUPURE * 3600 * 1000)

// Identifiant fixe pour une même coupure, calculé depuis la soirée : deux téléphones qui coupent la même soirée produisent
// la même ligne, et la base n'en garde qu'une (elle la reconnaît comme déjà enregistrée).
export function idDeterministe(texte) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57, h3 = 0x9e3779b9, h4 = 0x85ebca6b
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); h3 = Math.imul(h3 ^ c, 2246822507); h4 = Math.imul(h4 ^ c, 3266489909)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h3 ^ (h3 >>> 13), 3266489909)
  h3 = Math.imul(h3 ^ (h3 >>> 16), 2246822507) ^ Math.imul(h4 ^ (h4 >>> 13), 3266489909)
  h4 = Math.imul(h4 ^ (h4 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const hex = [h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

// La coupure est-elle due ? Rend le geste à appliquer (CLOTURER automatique, daté de 6 h pile) ou null.
// Conditions : vrai bar, soirée ouverte (pas clôturée, pas en correction), une activité a eu lieu, et la 6 h suivant l'ouverture est passée.
export function coupureDue(etat, maintenant) {
  if (!etat.reel || etat.cloture || etat.correction || !etat.ouvertLe) return null
  const coupe = coupureApres(etat.ouvertLe)
  if (maintenant < coupe) return null
  const d = new Date(coupe)
  return { type: 'CLOTURER', auto: 'coupure', opId: idDeterministe(`coupure|${etat.nomBar}|${etat.ouvertLe}`), le: coupe, heure: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
}
