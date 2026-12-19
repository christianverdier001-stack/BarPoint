// LA FACTURE D'UN ENCAISSEMENT : construite à partir du journal (jamais stockée).
// Pure : ni React, ni réseau, ni stockage — comme tout src/domaine/.
//
// Un encaissement = une ou plusieurs prises payées dans le MÊME geste (même `lePaiement`).
// Le numéro est le rang du paiement dans le journal, trié par `lePaiement` : stable, réimprimable à l'identique.
// Une vente annulée (ANNULER_VENTE) garde son rang mais n'a plus de facture (statut ≠ 'payee').
import { dateLongue } from '../utils.js'

export const numeroFacture = (n) => `F-${String(n).padStart(4, '0')}`

// Tous les paiements distincts du journal, triés par lePaiement croissant. C'est ce qui fixe les numéros.
export function paiementsDistincts(etat) {
  const s = new Set()
  for (const c of etat.journal || []) if (typeof c.lePaiement === 'number') s.add(c.lePaiement)
  return [...s].sort((a, b) => a - b)
}

export function numeroDePaiement(etat, lePaiement) {
  const i = paiementsDistincts(etat).indexOf(lePaiement)
  return i >= 0 ? i + 1 : null
}

// Les prises PAYÉES dans le même geste (même lePaiement). Les annulées sont exclues.
export function prisesDuPaiement(etat, lePaiement) {
  return (etat.journal || [])
    .filter((c) => c.lePaiement === lePaiement && c.statut === 'payee')
    .sort((a, b) => (a.num || 0) - (b.num || 0))
}

// La facture d'un paiement (une ou plusieurs prises payées ensemble). null si rien à facturer.
export function construireFacture(etat, lePaiement) {
  const prises = prisesDuPaiement(etat, lePaiement)
  if (!prises.length) return null
  const numero = numeroDePaiement(etat, lePaiement)
  if (numero === null) return null

  const premiere = prises[0]
  const d = new Date(lePaiement)
  const date = `${dateLongue(d)} ${d.getFullYear()}`
  const heure = premiere.heurePaiement || premiere.heure || ''

  // Client (ardoise)
  const ardoiseId = premiere.ardoise || null
  const client = ardoiseId ? (etat.clients || []).find((c) => c.id === ardoiseId) : null

  // Mode de paiement : libellé déjà posé sur la prise. Référence MoMo : dans etat.momo, via ticketParts.
  const paiement = premiere.paiement || 'Espèces'
  const refMomo = premiere.momo
    ? (etat.momo || []).find((m) => (m.ticketParts || []).some((p) => prises.some((x) => x.id === p.ticketId) && !p.annulee))?.reference || ''
    : ''

  // Lignes : on fusionne les lignes de toutes les prises du groupe, par produit.
  const parProduit = new Map()
  for (const c of prises) {
    for (const [pid, q] of Object.entries(c.lignes || {})) {
      const p = (etat.produits || []).find((x) => x.id === pid)
      const pu = c.px?.[pid] ?? p?.prix ?? 0
      const promo = c.promo?.[pid] || null
      const nom = p?.nom || pid
      const ex = parProduit.get(pid)
      if (ex) ex.quantite += q
      else parProduit.set(pid, { produitId: pid, nom, quantite: q, prixUnitaire: pu, promo })
    }
  }
  const lignes = [...parProduit.values()].map((l) => ({ ...l, total: l.quantite * l.prixUnitaire }))

  // Retours (boissons rendues) : fusionnés par produit, hors total (information seulement).
  const retoursParProduit = new Map()
  for (const c of prises) {
    for (const r of c.retours || []) {
      for (const [pid, q] of Object.entries(r.lignes || {})) {
        retoursParProduit.set(pid, (retoursParProduit.get(pid) || 0) + q)
      }
    }
  }
  const retours = [...retoursParProduit.entries()].map(([pid, q]) => ({
    nom: (etat.produits || []).find((x) => x.id === pid)?.nom || pid,
    quantite: q,
  }))

  const total = prises.reduce((t, c) => t + (c.total || 0), 0)
  const serveurs = [...new Set(prises.map((c) => c.serveur).filter(Boolean))]
  const tables = [...new Set(prises.map((c) => (c.table || '').trim()).filter(Boolean))]
  const caissier = premiere.caisseNom || premiere.proprioNom || premiere.parNom || ''
  const numerosPrises = prises.map((c) => c.num ?? null).filter((x) => x !== null)

  return {
    numero: numeroFacture(numero),
    numeroChiffre: numero,
    date,
    heure,
    nomBar: etat.nomBar || '',
    logoBar: etat.logoBar || '',
    lignes,
    retours,
    total,
    paiement,
    refMomo,
    ardoise: ardoiseId ? { id: ardoiseId, nom: client?.nom || 'un client' } : null,
    serveurs,
    tables,
    caissier,
    numerosPrises,
    nombrePrises: prises.length,
    ids: prises.map((c) => c.id),
    lePaiement,
  }
}

// La facture d'une prise (payée). null si la prise n'est pas payée ou n'a pas de lePaiement (démo pré-remplie).
export function factureDe(etat, priseId) {
  const c = (etat.journal || []).find((x) => x.id === priseId)
  if (!c || c.statut !== 'payee' || typeof c.lePaiement !== 'number') return null
  return construireFacture(etat, c.lePaiement)
}

// La facture d'une liste de prises (pratique pour l'UI : après un encaissement, on connaît les ids).
// Accepte aussi un identifiant seul (l'UI peut envoyer une chaîne au lieu d'une liste) : dans ce cas, on le met dans une liste.
export function factureDepuisIds(etat, ids) {
  if (!ids) return null
  const liste = Array.isArray(ids) ? ids : [ids]
  if (!liste.length) return null
  const prises = liste.map((id) => (etat.journal || []).find((c) => c.id === id)).filter(Boolean)
  if (!prises.length || prises.some((c) => c.statut !== 'payee')) return null
  const lePaiement = prises[0].lePaiement
  if (typeof lePaiement !== 'number' || prises.some((c) => c.lePaiement !== lePaiement)) return null
  return construireFacture(etat, lePaiement)
}
