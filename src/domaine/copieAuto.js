// La copie automatique : à quelle fréquence, et quand c'est l'heure. Pur : pas de téléphone ici (voir donnees/copiesAuto.js).
export const FREQUENCES = [
  { id: 'jour', label: 'Chaque jour', jours: 1 },
  { id: 'semaine', label: 'Chaque semaine', jours: 7 },
  { id: 'mois', label: 'Chaque mois', jours: 30 },
  { id: 'jamais', label: 'Jamais', jours: null },
]
export const FREQUENCE_DEFAUT = 'semaine'
export const MAX_COPIES = 5 // les plus récentes sont gardées, les autres s'effacent d'elles-mêmes

export const frequenceValide = (f) => (FREQUENCES.some((x) => x.id === f) ? f : FREQUENCE_DEFAUT)
export const joursDe = (f) => FREQUENCES.find((x) => x.id === f)?.jours ?? null

// Numéro du jour (heure locale) : deux instants du même jour ont le même numéro
const numeroDeJour = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000)

// La copie automatique du téléphone est-elle due ? « Chaque jour » = une fois par jour de calendrier.
export function copieDue(frequence, derniere, maintenant) {
  const j = joursDe(frequence)
  if (j == null) return false
  if (!derniere) return true
  return numeroDeJour(maintenant) - numeroDeJour(derniere) >= j
}

// Faut-il rappeler au gérant de télécharger un fichier ? (la dernière copie téléchargée date de plus que la fréquence choisie)
export function rappelFichierDu(frequence, derniereCopie, maintenant) {
  const j = joursDe(frequence)
  if (j == null) return false
  if (!derniereCopie) return true
  return maintenant - derniereCopie > j * 86400000
}
