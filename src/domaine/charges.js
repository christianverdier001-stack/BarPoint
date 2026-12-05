// Les charges du mois (loyer, électricité, eau, internet...) : des dépenses qui reviennent chaque MOIS, à part des dépenses du soir.
// Pur : aucune dépendance. Un mois s'écrit « 2026-12 ». Les dates sont celles de l'appareil.
export const SUGGESTIONS_CHARGES = ['Loyer', 'Électricité', 'Eau', 'Internet', 'Canal+']
// Celles dont la facture change chaque mois : proposées en « variable » d'office (les autres sont « fixes »)
export const SUGGESTIONS_VARIABLES = ['Électricité', 'Eau']
// Les imprévus : des dépenses d'un seul mois, qui ne reviennent pas (une panne, une réparation, une amende...)
export const SUGGESTIONS_IMPREVUS = ['Réparation', 'Plomberie', 'Amende ou taxe', 'Matériel']

const deux = (n) => String(n).padStart(2, '0')
export const moisDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}` }
export const moisValide = (m) => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
const decale = (cle, n) => { const [a, m] = cle.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}` }
export const moisAvantCle = (cle) => decale(cle, -1)
export const moisApresCle = (cle) => decale(cle, 1)
export const libelleMois = (cle) => new Date(Number(cle.slice(0, 4)), Number(cle.slice(5, 7)) - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

// Jour d'échéance dans ce mois (le 31 d'un mois de 30 jours devient le 30) : une date à minuit, ou null si la charge n'a pas d'échéance
export function echeance(cle, jour) {
  const j = Math.floor(Number(jour))
  if (!Number.isFinite(j) || j < 1) return null
  const a = Number(cle.slice(0, 4)), m = Number(cle.slice(5, 7))
  return new Date(a, m - 1, Math.min(j, new Date(a, m, 0).getDate()))
}
const debutDuJour = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()) }

// Le dernier montant réellement payé pour une charge, avant ce mois (null si jamais payée)
function dernierPaye(etat, chargeId, mois) {
  const avant = (etat.paiementsCharges || []).filter((p) => p.chargeId === chargeId && !p.annulee && p.mois < mois)
  return avant.length ? avant.reduce((a, b) => (b.mois > a.mois ? b : a)).montant : null
}

// Ce que le bar doit (ou a payé) pour un mois : une ligne par charge qui s'applique à ce mois.
// Une charge s'applique du mois où elle a été créée (`depuis`) jusqu'au mois avant son retrait (`fin`). Sans `depuis` : depuis toujours.
// Un paiement déjà fait compte toujours, même si la charge a été retirée depuis.
// Une charge FIXE (loyer, internet, Canal+) compte son montant habituel, payée ou non. Une charge VARIABLE (eau, électricité) non payée
// compte une ESTIMATION : le dernier montant payé (sinon le montant noté à la création), jusqu'à ce que la vraie facture soit saisie.
export function chargesDuMois(etat, mois) {
  const paiements = (etat.paiementsCharges || []).filter((p) => p.mois === mois && !p.annulee)
  const lignes = []
  for (const c of etat.charges || []) {
    const paiement = paiements.find((p) => p.chargeId === c.id) || null
    const applique = (!c.depuis || c.depuis <= mois) && (!c.fin || c.fin >= mois)
    if (!applique && !paiement) continue
    const dernier = !paiement && c.variable ? dernierPaye(etat, c.id, mois) : null
    const prevu = dernier != null ? dernier : c.montant
    lignes.push({ charge: c, paiement, paye: !!paiement, variable: !!c.variable, estime: dernier != null, prevu, montant: paiement ? paiement.montant : prevu, echeance: echeance(mois, c.jour) })
  }
  const imprevus = (etat.imprevus || []).filter((i) => i.mois === mois && !i.annulee).sort((x, y) => y.le - x.le)
  const totalImprevus = imprevus.reduce((t, i) => t + i.montant, 0)
  const somme = (l) => l.reduce((s, x) => s + x.montant, 0)
  const payees = lignes.filter((l) => l.paye), restantes = lignes.filter((l) => !l.paye)
  const total = somme(lignes)
  // total = les charges seules ; tout = charges + imprévus (ce qu'on retire du bénéfice du mois)
  return { mois, lignes, total, paye: somme(payees), reste: somme(restantes), nbAPayer: restantes.length, imprevus, totalImprevus, tout: total + totalImprevus }
}

// Les charges de CE mois à ne pas oublier : pas encore payées, et l'échéance est dans `avance` jours ou déjà passée.
export function chargesUrgentes(etat, t, avance = 3) {
  const auj = debutDuJour(t).getTime()
  return chargesDuMois(etat, moisDe(t)).lignes
    .filter((l) => !l.paye && l.echeance && l.echeance.getTime() - auj <= avance * 86400000)
    .map((l) => ({ ...l, enRetard: l.echeance.getTime() < auj, aujourdhui: l.echeance.getTime() === auj }))
    .sort((x, y) => x.echeance - y.echeance)
}
