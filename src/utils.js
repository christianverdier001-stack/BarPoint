// 187000 -> "187 000 FCFA" (espace insécable, jamais de $)
export const nombre = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const fcfa = (n) => `${nombre(n)} FCFA`

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

// 78 bouteilles (casier de 12) -> "6 casiers + 6 bouteilles". taille = 1 : "78 unités"
export function casiersEtBouteilles(n, taille = 12) {
  if (taille <= 1) return pluriel(n, 'unité')
  const c = Math.floor(n / taille)
  const b = n % taille
  if (c === 0) return pluriel(b, 'bouteille')
  if (b === 0) return pluriel(c, 'casier')
  return `${pluriel(c, 'casier')} + ${pluriel(b, 'bouteille')}`
}

// 42 -> "3 casiers + 6"
export function casiersCourt(n, taille = 12) {
  if (taille <= 1) return `${n}`
  const c = Math.floor(n / taille)
  const b = n % taille
  if (c === 0) return `${b}`
  if (b === 0) return pluriel(c, 'casier')
  return `${pluriel(c, 'casier')} + ${b}`
}

// Date du jour : "2026-12-03" et "Jeu 3 Déc"
export const isoJour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const NOMS_JOUR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const NOMS_MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
export const libelleJour = (d = new Date()) => `${NOMS_JOUR[d.getDay()]} ${d.getDate()} ${NOMS_MOIS[d.getMonth()]}`

export const heureMaintenant = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Clé pour comparer des noms de table : "Table 4", "table  4" et "TABLE 4" sont la même table
export const cleTable = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')

// « Jeudi 3 Décembre » : la vraie date d'aujourd'hui
const JOURS_LONGS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const MOIS_LONGS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
export const dateLongue = (d = new Date()) => `${JOURS_LONGS[d.getDay()]} ${d.getDate()} ${MOIS_LONGS[d.getMonth()]}`
