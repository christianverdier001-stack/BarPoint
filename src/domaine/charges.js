// Les charges du mois (loyer, électricité, eau, internet...) : des dépenses qui reviennent chaque MOIS, à part des dépenses du jour.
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

const somme = (l, k) => l.reduce((t, x) => t + x[k], 0)

// Ce qui a été payé pour une charge, un mois (plusieurs paiements possibles : le propriétaire peut payer une partie, puis le reste),
// et ce qui est dû : le montant noté sur le dernier paiement (« du »), sinon, pour un ancien paiement sans « du », ce qui a été payé
// (il comptait comme payé en entier), sinon le montant prévu.
function bilan(paiements, prevu) {
  const actifs = [...paiements].sort((x, y) => x.le - y.le)
  const payeSomme = somme(actifs, 'montant')
  const avecDu = actifs.filter((p) => p.du > 0)
  const du = avecDu.length ? avecDu[avecDu.length - 1].du : actifs.length ? payeSomme : prevu
  return { actifs, payeSomme, du, duConnu: avecDu.length > 0 || actifs.length > 0 }
}

// Le dernier montant réellement dû et payé pour une charge, avant ce mois (null si jamais payée)
function dernierPaye(etat, chargeId, mois) {
  const avant = (etat.paiementsCharges || []).filter((p) => p.chargeId === chargeId && !p.annulee && p.mois < mois)
  if (!avant.length) return null
  const dernierMois = avant.reduce((a, b) => (b.mois > a.mois ? b : a)).mois
  const b = bilan(avant.filter((p) => p.mois === dernierMois), 0)
  return Math.max(b.du, b.payeSomme)
}

// Une ligne : une charge pour un mois. Cherchée aussi par le geste CHARGE_PAYER (pour savoir ce qu'il reste à payer).
export function ligneCharge(etat, c, mois) {
  const paiements = (etat.paiementsCharges || []).filter((p) => p.mois === mois && p.chargeId === c.id && !p.annulee)
  const dernier = !paiements.length && c.variable ? dernierPaye(etat, c.id, mois) : null
  const prevu = dernier != null ? dernier : c.montant
  const b = bilan(paiements, prevu)
  const montant = Math.max(b.du, b.payeSomme) // ce que la charge coûte ce mois-ci
  const reste = Math.max(0, b.du - b.payeSomme)
  const paye = paiements.length > 0 && reste === 0
  return { charge: c, paiements: b.actifs, paiement: b.actifs[b.actifs.length - 1] || null, paye, partiel: paiements.length > 0 && !paye, variable: !!c.variable, estime: dernier != null, prevu, du: b.du, dejaPaye: b.payeSomme, reste, montant, echeance: echeance(mois, c.jour) }
}

// Ce que le bar doit (ou a payé) pour un mois : une ligne par charge qui s'applique à ce mois.
// Une charge s'applique du mois où elle a été créée (`depuis`) jusqu'au mois avant son retrait (`fin`). Sans `depuis` : depuis toujours.
// Un paiement déjà fait compte toujours, même si la charge a été retirée depuis.
// Une charge FIXE (loyer, internet, Canal+) compte son montant habituel, payée ou non. Une charge VARIABLE (eau, électricité) non payée
// compte une ESTIMATION : le dernier montant payé (sinon le montant noté à la création), jusqu'à ce que la vraie facture soit saisie.
// Payée en plusieurs fois : « payé » = la somme des paiements, « reste » = ce qu'il manque encore.
export function chargesDuMois(etat, mois) {
  const lignes = []
  for (const c of etat.charges || []) {
    const l = ligneCharge(etat, c, mois)
    const applique = (!c.depuis || c.depuis <= mois) && (!c.fin || c.fin >= mois)
    if (!applique && !l.paiement) continue
    lignes.push(l)
  }
  const imprevus = (etat.imprevus || []).filter((i) => i.mois === mois && !i.annulee).sort((x, y) => y.le - x.le)
  const totalImprevus = imprevus.reduce((t, i) => t + i.montant, 0)
  const total = somme(lignes, 'montant')
  // total = les charges seules ; tout = charges + imprévus (ce qu'on retire du bénéfice du mois)
  return { mois, lignes, total, paye: somme(lignes, 'dejaPaye'), reste: somme(lignes, 'reste'), nbAPayer: lignes.filter((l) => !l.paye).length, imprevus, totalImprevus, tout: total + totalImprevus }
}

// Les charges de CE mois à ne pas oublier : pas encore payées, et l'échéance est dans `avance` jours ou déjà passée.
export function chargesUrgentes(etat, t, avance = 3) {
  const auj = debutDuJour(t).getTime()
  return chargesDuMois(etat, moisDe(t)).lignes
    .filter((l) => !l.paye && l.echeance && l.echeance.getTime() - auj <= avance * 86400000)
    .map((l) => ({ ...l, enRetard: l.echeance.getTime() < auj, aujourdhui: l.echeance.getTime() === auj }))
    .sort((x, y) => x.echeance - y.echeance)
}
