import { tiroirDe, caissesDe, proprioDe, parDe, prisePourCaisse } from './outils.js'
// Plusieurs caissiers : chaque caissier a ses serveurs, et ne voit que leur argent.
// Pur : pas de React, pas de réseau. Le journal et la base ne changent pas : c'est une VUE de l'état, calculée pour un compte.
//
// Un serveur porte `caissier` (l'identifiant du compte du caissier) et `caissierNom` (son nom, pour l'affichage).
// Un compte qui a le droit « sa_caisse » est RESTREINT : l'app lui montre l'état du bar réduit à ses serveurs.
// Limite assumée : c'est caché dans l'app, pas verrouillé dans la base (l'app télécharge tout le journal).

// Ce compte est-il un caissier qui ne voit que ses serveurs ?
export const estRestreint = (acces) => !!acces && acces.role === 'utilisateur' && acces.actif !== false && (acces.droits || []).includes('sa_caisse')

// « Caissier 1 · Awa » -> « Awa » (le prénom, pour les phrases courtes)
export const prenomDeCaissier = (nom) => String(nom || '').split(' · ').pop()

// Le bar est-il organisé en plusieurs caisses ? (un caissier a pris ou encaissé des commandes, ou a sa caisse, ou un serveur a encore un caissier attribué)
export const plusieursCaisses = (etat) => (etat.serveurs || []).some((s) => !!s.caissier) || (etat.journal || []).some((j) => !!j.proprio) || Object.keys(etat.caissesC || {}).length > 0

// Les serveurs d'un caissier
export const serveursDe = (etat, caissier) => (etat.serveurs || []).filter((s) => s.caissier === caissier)

// Les serveurs qui prennent des commandes mais n'ont pas de caissier : tous les caissiers les voient et les utilisent
export const serveursSansCaissier = (etat) => (etat.serveurs || []).filter((s) => (!s.role || s.role === 'serveur' || s.role === 'serveuse') && !s.caissier)

// L'état du bar tel que le voit UN caissier : tous les serveurs (ils sont à tout le monde), mais seulement ses propres prises et son propre argent.
// Les prises d'un autre caissier ne sont pas là. Les prises ouvertes de personne (prises sur le téléphone d'un serveur) y sont : n'importe quel caissier peut les encaisser.
// Pour les serveurs qui ont travaillé avec plusieurs caissiers, leurs chiffres sont recalculés à partir de ses prises seulement.
// Ce qui reste commun à tout le bar (le stock, la carte, les clients à l'ardoise) reste entier, et le stock reste JUSTE :
// ce que les autres ont sorti est retiré du « reçu », pour que « reste = reçu - sorti » ne change pas.
export function ventesDe(etat, visible) {
  const introuvables = new Set((etat.momo || []).filter((m) => m.statut === 'introuvable').flatMap((m) => (m.ticketParts || []).map((p) => p.ticketId)))
  const out = {}
  for (const s of etat.serveurs || []) {
    const v = etat.ventes?.[s.id]
    if (!v) continue
    const tous = (etat.journal || []).filter((j) => j.serveurId === s.id)
    if (tous.every(visible)) { out[s.id] = v; continue } // toutes ses prises sont à moi : ses chiffres, tels quels
    const r = { espece: 0, momo: 0, remis: 0, remises: [], fin: v.fin || null, qte: {}, ardoise: 0 }
    for (const j of tous.filter(visible)) {
      if (j.statut !== 'annulee') for (const [pid, q] of Object.entries(j.lignes || {})) r.qte[pid] = (r.qte[pid] || 0) + q
      if (j.statut === 'payee') {
        if (j.ardoise) r.ardoise += j.total
        else if (j.momo && !introuvables.has(j.id)) r.momo += j.total
        else r.espece += j.total
      }
    }
    out[s.id] = r
  }
  return out
}

export function vueCaisse(etat, caissier) {
  // (sans compte connu, '-' ou vide : aucune prise, jamais toutes)
  const connu = !!caissier && caissier !== '-'
  const visible = (j) => connu && prisePourCaisse(etat, j, caissier)
  const journal = (etat.journal || []).filter(visible)
  const idsPrises = new Set(journal.map((j) => j.id))
  const ventes = ventesDe(etat, visible)
  const momo = (etat.momo || [])
    .map((m) => ({ ...m, ticketParts: (m.ticketParts || []).filter((p) => idsPrises.has(p.ticketId)) }))
    .filter((m) => m.ticketParts.length > 0)
  // le stock : on retire du « reçu » ce que les autres ont sorti, pour que le reste à vendre soit inchangé
  const sorti = (v, pid) => Object.values(v).reduce((s, x) => s + (x?.qte?.[pid] || 0), 0)
  const stock = { ...etat.stock }
  for (const p of etat.produits || []) {
    if (!p.stockId || !stock[p.stockId]) continue
    const cache = sorti(etat.ventes || {}, p.id) - sorti(ventes, p.id)
    if (cache) stock[p.stockId] = { ...stock[p.stockId], recu: (stock[p.stockId].recu ?? 0) - cache }
  }
  return {
    ...etat,
    serveurs: connu ? etat.serveurs || [] : [],
    ventes,
    journal,
    momo,
    stock,
    momoControle: { mtn: null, moov: null, celtiis: null }, // ce que le promoteur a vraiment reçu : son affaire
    // sa caisse : son tiroir à lui (fond, mouvements, comptage, clôture). Dépenses et changements d'équipe sont ceux du promoteur.
    caisse: tiroirDe(etat, caissier),
    caisseId: caissier,
    caissesC: { [caissier]: tiroirDe(etat, caissier) }, // (les écrans lisent aussi `caisse`, qui est la même)
    depenses: [],
    releves: [],
    traces: (etat.traces || []).filter((t) => idsPrises.has(t.ref)),
    archive: [], // les totaux des journées passées sont ceux de tout le bar
    soirees: [], // et le détail des journées passées aussi : il montre les serveurs des autres
  }
}

// ---- Après coup : les caisses d'une journée gardée, et d'un caissier sur plusieurs journées ----
// `d` est le détail d'une journée clôturée (soiree.detail) : il garde les serveurs, les prises, les ventes et les tiroirs tels qu'ils étaient à la clôture.
// Rend [] quand le bar n'avait qu'une caisse ce jour-là (rien à détailler). Sinon une ligne par caisse, celle du gérant d'abord :
// { cle, nom, encaisse (tout ce que ses serveurs ont encaissé, hors ardoise), attendu (espèces), compte, ecart, cloturee, heure }
export function caissesDuJour(d) {
  if (!d || !plusieursCaisses(d)) return []
  return caissesDe(d).map(({ cle, nom, d: t }) => {
    const encaisse = (d.journal || []).filter((j) => j.statut === 'payee' && !j.ardoise && proprioDe(d, j) === cle).reduce((s, j) => s + (j.total || 0), 0)
    const cl = t.cloture || null
    const compte = cl ? cl.compte : t.comptage ? t.comptage.compte : null
    return { cle, nom, encaisse, attendu: t.attendu, compte, ecart: cl ? cl.ecart : t.comptage ? t.comptage.ecart : null, cloturee: !!cl, heure: cl?.heure || t.comptage?.heure || '' }
  })
}

// Un caissier sur plusieurs journées gardées : ce que ses serveurs ont encaissé, et les écarts de sa caisse
// -> [{ cle, nom, jours, encaisse, ecart (somme des écarts comptés), nbEcarts, pasCloturee (jours où il n'a pas clôturé) }]
export function bilanCaissiers(soirees) {
  const par = new Map()
  for (const s of soirees || []) {
    for (const c of caissesDuJour(s.detail)) {
      if (!c.cle) continue
      const l = par.get(c.cle) || { cle: c.cle, nom: c.nom, jours: 0, encaisse: 0, ecart: 0, nbEcarts: 0, pasCloturee: 0 }
      l.nom = c.nom; l.jours += 1; l.encaisse += c.encaisse
      if (c.cloturee) { l.ecart += c.ecart || 0; if (c.ecart) l.nbEcarts += 1 } else l.pasCloturee += 1
      par.set(c.cle, l)
    }
  }
  return [...par.values()].sort((a, b) => a.nom.localeCompare(b.nom))
}

// ---- Le point d'UN caissier, vu par le promoteur (dans Caisse) ----
// Ses prises et ses encaissements : celles qu'il a faites ou encaissées (ou, pour les anciennes, celles de ses serveurs attribués).
// -> { payees (les plus récentes d'abord), ouvertes, especes, momo, ardoise, encaisse (espèces + Mobile Money), aEncaisser }
export function bilanDuCaissier(etat, cle) {
  const miennes = (etat.journal || []).filter((j) => parDe(etat, j) === cle)
  const payees = miennes.filter((j) => j.statut === 'payee').sort((a, b) => (b.lePaiement || b.le || 0) - (a.lePaiement || a.le || 0))
  const ouvertes = miennes.filter((j) => j.statut === 'ouverte')
  const somme = (l) => l.reduce((t, j) => t + (j.total || 0), 0)
  const especes = somme(payees.filter((j) => !j.momo && !j.ardoise)), momo = somme(payees.filter((j) => j.momo && !j.ardoise)), ardoise = somme(payees.filter((j) => !!j.ardoise))
  return { payees, ouvertes, especes, momo, ardoise, encaisse: especes + momo, aEncaisser: somme(ouvertes) }
}
