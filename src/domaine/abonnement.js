// L'ABONNEMENT D'UN BAR : un mois gratuit à partir de la création, puis il faut renouveler son accès auprès du fondateur.
// Pur : ni React, ni réseau. Les données viennent du bar : { statut, essaiFin } (statut : essai | actif | suspendu | resilie).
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
//   ok             rien à dire (abonné, ou essai sans date)
//   essai          période gratuite en cours (jours restants)
//   essai_termine  la période gratuite est finie : il faut renouveler
//   suspendu / resilie : décidé par le fondateur (lecture seule)
export function etatAcces({ statut, essaiFin } = {}, maintenant = Date.now()) {
  if (statut === 'suspendu' || statut === 'resilie') return { etat: statut, jours: null }
  if (statut === 'essai') {
    const fin = temps(essaiFin)
    if (fin === null) return { etat: 'ok', jours: null }
    const jours = joursRestants(essaiFin, maintenant)
    return fin < maintenant ? { etat: 'essai_termine', jours } : { etat: 'essai', jours }
  }
  return { etat: 'ok', jours: null }
}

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

export const dansJours = (n) => (n <= 1 ? 'dans 1 jour' : `dans ${n} jours`)

// « 2290196159994 » -> « +229 01 96 15 99 94 »
export function numeroLisible(brut) {
  const n = String(brut || '').replace(/\D/g, '')
  const m = n.match(/^(229)(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/)
  return m ? `+${m[1]} ${m.slice(2).join(' ')}` : n ? `+${n}` : ''
}

// Les textes (une seule fabrique pour le rappel et le mur)
export const texteRappel = (jours) => `Ta période gratuite finit ${dansJours(jours)}.`
export const texteRenouveler = (numero) => `Pour renouveler ton accès, contacte le ${numero}.`
