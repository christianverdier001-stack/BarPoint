// L'ABONNEMENT D'UN BAR : un mois gratuit à partir de la création, puis il faut renouveler son accès auprès du fondateur.
// Pur : ni React, ni réseau. Les données viennent du bar : { statut, essaiFin, abonnementFin } (statut : essai | actif | suspendu | resilie).
// Un bar « actif » avec une date de fin d'abonnement (1, 3, 6 ou 12 mois payés) est relancé comme un essai ; sans date, son accès n'a pas de fin.
// La base fait respecter la règle (un bar dont l'essai est fini n'enregistre plus) ; ce fichier sert à l'écran : mur de fin d'essai et rappels.

const JOUR = 86400000
export const SEUILS_RAPPEL = [7, 3] // on prévient 7 jours puis 3 jours avant la fin

const temps = (x) => { const t = x ? new Date(x).getTime() : NaN; return Number.isFinite(t) ? t : null }

// Jours qu'il reste avant la fin de l'essai, arrondis vers le haut (1 h restante = « 1 jour »). 0 ou moins : c'est fini. null : pas de date.
export function joursRestants(essaiFin, maintenant = Date.now()) {
  const fin = temps(essaiFin)
  return fin === null ? null : Math.ceil((fin - maintenant) / JOUR)
}

// Où en est l'accès de ce bar ?
//   ok                 rien à dire (abonné sans date de fin, ou essai sans date)
//   essai              période gratuite en cours (jours restants)
//   essai_termine      la période gratuite est finie : il faut renouveler
//   abonnement         abonnement payé en cours (jours restants)
//   abonnement_termine l'abonnement payé est fini : il faut renouveler
//   suspendu / resilie : décidé par le fondateur (lecture seule)
export function etatAcces({ statut, essaiFin, abonnementFin } = {}, maintenant = Date.now()) {
  if (statut === 'suspendu' || statut === 'resilie') return { etat: statut, jours: null }
  if (statut === 'essai') {
    const fin = temps(essaiFin)
    if (fin === null) return { etat: 'ok', jours: null }
    const jours = joursRestants(essaiFin, maintenant)
    return fin < maintenant ? { etat: 'essai_termine', jours } : { etat: 'essai', jours }
  }
  if (statut === 'actif') {
    const fin = temps(abonnementFin)
    if (fin === null) return { etat: 'ok', jours: null }
    const jours = joursRestants(abonnementFin, maintenant)
    return fin < maintenant ? { etat: 'abonnement_termine', jours } : { etat: 'abonnement', jours }
  }
  return { etat: 'ok', jours: null }
}

// L'accès est fini et il faut renouveler (essai ou abonnement) ; ou il touche à sa fin (rappels)
export const accesTermine = (etat) => etat === 'essai_termine' || etat === 'abonnement_termine'
export const accesAvecFin = (etat) => etat === 'essai' || etat === 'abonnement'

// Quel rappel montrer maintenant ? « deja » : les seuils déjà montrés sur cet appareil pour ce bar.
// On montre le plus urgent des seuils atteints et pas encore montrés. Si la personne n'ouvre l'app qu'à 2 jours de la fin,
// elle voit le rappel « 3 jours » une fois, et celui de « 7 jours » ne lui est pas montré après coup.
// Rend { seuil, marquer } (marquer : tous les seuils atteints, à retenir) ou null.
export function rappelAMontrer(jours, deja = []) {
  if (jours === null || jours === undefined || jours <= 0) return null
  const atteints = SEUILS_RAPPEL.filter((s) => jours <= s)
  const neufs = atteints.filter((s) => !deja.includes(s))
  return neufs.length ? { seuil: Math.min(...neufs), marquer: atteints } : null
}

// La durée du dernier abonnement activé, pour l'afficher à côté de « Actif » : 3 -> « 3 mois », 0 (offert) -> « à vie ». Inconnue : rien.
export const dureeAbonnement = (mois) => (mois === 0 ? 'à vie' : [1, 3, 6, 12].includes(mois) ? `${mois} mois` : '')

// Ce que le bar lit sur son écran d'accueil : « Actif · 3 mois », « Actif · à vie », « Actif » (durée pas connue),
// « Essai · 12 jours restants ». Rien pour un bar suspendu ou résilié : le bandeau en parle déjà.
export function libelleAcces({ statut, essaiFin, abonnementMois } = {}, maintenant = Date.now()) {
  if (statut === 'actif') { const d = dureeAbonnement(abonnementMois); return d ? `Actif · ${d}` : 'Actif' }
  if (statut === 'essai') {
    const j = joursRestants(essaiFin, maintenant)
    return j !== null && j > 0 ? `Essai · ${j} jour${j > 1 ? 's' : ''} restant${j > 1 ? 's' : ''}` : 'Essai'
  }
  return null
}

export const dansJours = (n) => (n <= 1 ? 'dans 1 jour' : `dans ${n} jours`)

// « 2290196159994 » -> « +229 01 96 15 99 94 »
export function numeroLisible(brut) {
  const n = String(brut || '').replace(/\D/g, '')
  const m = n.match(/^(229)(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/)
  return m ? `+${m[1]} ${m.slice(2).join(' ')}` : n ? `+${n}` : ''
}

// Les textes (une seule fabrique pour le rappel et le mur)
export const texteRappel = (jours, etat = 'essai') => (etat === 'abonnement' ? `Ton abonnement finit ${dansJours(jours)}.` : `Ta période gratuite finit ${dansJours(jours)}.`)
export const titreFin = (etat) => (etat === 'abonnement_termine' ? 'Ton abonnement est terminé' : 'Ta période gratuite est terminée')
export const texteRenouveler = (numero) => `Pour renouveler ton accès, contacte le ${numero}.`
