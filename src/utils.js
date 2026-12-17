// 187000 -> "187 000 FCFA" (espace insécable, jamais de $)
export const nombre = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const fcfa = (n) => `${nombre(n)} FCFA`

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Les mots d'un produit selon la façon dont il est reçu : casier de bouteilles, bidon de jus (litres et verres) ou unités.
// Produits vendus en deux formats qui partagent un seul stock : le jus (litre et verre) et les alcools (bouteille et dose).
// Le stock est compté dans le petit format ; `defaut` = combien de petits dans un gros au départ.
export const MODES_LIES = {
  litre: { gros: 'litre', petit: 'verre', min: 2, max: 12, defaut: 4 },
  bouteille: { gros: 'bouteille', petit: 'dose', min: 2, max: 40, defaut: 12 },
}
export const motsDe = (p) => (MODES_LIES[p?.unite] ? { gros: MODES_LIES[p.unite].gros, petit: MODES_LIES[p.unite].petit } : (p?.taille || 1) > 1 ? { gros: 'casier', petit: 'bouteille' } : { gros: 'unité', petit: 'unité' })

// 78 bouteilles (casier de 12) -> "6 casiers + 6 bouteilles". taille = 1 : "78 unités". unite 'litre' : "3 litres + 2 verres", unite 'bouteille' : "3 bouteilles + 2 doses"
export function casiersEtBouteilles(n, taille = 12, unite) {
  if (taille <= 1) return pluriel(n, 'unité')
  const m = MODES_LIES[unite]
  const [gros, petit] = m ? [m.gros, m.petit] : ['casier', 'bouteille']
  const c = Math.floor(n / taille)
  const b = n % taille
  if (c === 0) return pluriel(b, petit)
  if (b === 0) return pluriel(c, gros)
  return `${pluriel(c, gros)} + ${pluriel(b, petit)}`
}

// 42 -> "3 casiers + 6"
export function casiersCourt(n, taille = 12, unite) {
  if (taille <= 1) return `${n}`
  const gros = MODES_LIES[unite]?.gros || 'casier'
  const c = Math.floor(n / taille)
  const b = n % taille
  if (c === 0) return `${b}`
  if (b === 0) return pluriel(c, gros)
  return `${pluriel(c, gros)} + ${b}`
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
