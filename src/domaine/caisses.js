import { tiroirDe, caissesDe, caissierDe } from './outils.js'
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

// Le bar est-il organisé en plusieurs caisses ? (au moins un serveur est attribué à un caissier)
export const plusieursCaisses = (etat) => (etat.serveurs || []).some((s) => !!s.caissier)

// Les serveurs d'un caissier
export const serveursDe = (etat, caissier) => (etat.serveurs || []).filter((s) => s.caissier === caissier)

// Les serveurs qui prennent des commandes mais n'ont pas de caissier : tous les caissiers les voient et les utilisent
export const serveursSansCaissier = (etat) => (etat.serveurs || []).filter((s) => (!s.role || s.role === 'serveur' || s.role === 'serveuse') && !s.caissier)

// L'état du bar tel que le voit UN caissier : ses serveurs, leurs prises, leur argent. Rien des autres.
// Ce qui reste commun à tout le bar (le stock, la carte, les clients à l'ardoise) reste entier, et le stock reste JUSTE :
// ce que les autres serveurs ont sorti est retiré du « reçu », pour que « reste = reçu - sorti » ne change pas.
export function vueCaisse(etat, caissier) {
  // ses serveurs, plus ceux qui ne sont attribués à personne : ils sont à la disposition de tous les caissiers
  // (sans compte connu, '-' ou vide : aucun serveur, jamais tous)
  const connu = !!caissier && caissier !== '-'
  const mes = new Set([...serveursDe(etat, caissier), ...(connu ? serveursSansCaissier(etat) : [])].map((s) => s.id))
  const ventes = Object.fromEntries(Object.entries(etat.ventes || {}).filter(([id]) => mes.has(id)))
  const journal = (etat.journal || []).filter((j) => mes.has(j.serveurId))
  const idsPrises = new Set(journal.map((j) => j.id))
  const momo = (etat.momo || [])
    .map((m) => ({ ...m, ticketParts: (m.ticketParts || []).filter((p) => mes.has(p.serveurId)) }))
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
    serveurs: (etat.serveurs || []).filter((s) => mes.has(s.id)),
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
    const encaisse = (d.journal || []).filter((j) => j.statut === 'payee' && !j.ardoise && caissierDe(d, j.serveurId) === cle).reduce((s, j) => s + (j.total || 0), 0)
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
