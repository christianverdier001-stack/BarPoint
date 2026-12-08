// Le format de sauvegarde : écrire, relire, vérifier champ par champ. Aucun accès au téléphone ici (voir donnees/).
import { etatVide } from './etat.js'
import { logoValide } from './logo.js'

export const VERSION = 2 // 2 : identifiants uniques, journées gardées en détail, traces. Les copies de version 1 sont acceptées et remises à niveau.
export const instantane = (etat) => JSON.stringify({ v: VERSION, enregistre: Date.now(), etat: { ...etat, toast: null, succes: null, offre: false, attention: 0 } })

// ---- Vérification d'un fichier de sauvegarde : on regarde chaque champ avant de l'accepter ----
export const nb = (x) => typeof x === 'number' && Number.isFinite(x)
export const tab = (x) => Array.isArray(x)
export const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
export const STATUTS_TICKET = ['ouverte', 'payee', 'impayee', 'annulee']
export const TYPES_ARDOISE = ['dette', 'paiement', 'annulation', 'avoir']

export function verifierEtat(e) {
  const p = []
  const dit = (m) => { if (p.length < 6) p.push(m) }
  if (!obj(e)) return ['Le fichier ne contient pas de données de bar.']
  for (const k of ['serveurs', 'produits', 'journal', 'depenses', 'mouvements', 'momo', 'clients', 'ardoise', 'factures', 'commandesF', 'promos', 'fournisseurs', 'courbe']) {
    if (!tab(e[k])) dit(`« ${k} » est absent ou abîmé.`)
  }
  for (const k of ['ventes', 'stock', 'personnel', 'reglages', 'caisse']) {
    if (!obj(e[k])) dit(`« ${k} » est absent ou abîmé.`)
  }
  if (p.length) return p
  for (const k of ['archive', 'soirees', 'traces', 'opsFaites', 'charges', 'paiementsCharges', 'imprevus']) if (e[k] !== undefined && !tab(e[k])) dit(`« ${k} » est abîmé.`)
  if (!nb(e.caisse.fond) || !tab(e.caisse.mouvements)) dit('La caisse du gérant est abîmée.')
  const ids = new Set()
  for (const s of e.serveurs) {
    if (!obj(s) || s.id == null || typeof s.nom !== 'string') { dit('Un serveur est abîmé.'); continue }
    ids.add(String(s.id))
    const v = e.ventes[s.id]
    if (!obj(v) || !nb(v.espece) || !nb(v.momo) || !nb(v.remis) || !obj(v.qte)) dit(`Les ventes de ${s.nom} sont abîmées.`)
  }
  const pids = new Set()
  for (const x of e.produits) {
    if (!obj(x) || x.id == null || typeof x.nom !== 'string' || !nb(x.prix) || x.prix < 0) dit(`Un produit est abîmé${x?.nom ? ` (${x.nom})` : ''}.`)
    else pids.add(String(x.id))
  }
  for (const [id, st] of Object.entries(e.stock)) if (!obj(st) || !nb(st.recu)) dit(`Le stock de « ${id} » est abîmé.`)
  const vus = new Set()
  for (const c of e.journal) {
    if (!obj(c) || c.id == null || !nb(c.total) || !obj(c.lignes) || !STATUTS_TICKET.includes(c.statut)) { dit('Une commande est abîmée.'); continue }
    if (vus.has(String(c.id))) dit(`Le numéro de commande ${c.id} existe deux fois.`)
    vus.add(String(c.id))
    if (!ids.has(String(c.serveurId))) dit(`Une commande appartient à un serveur qui n'existe pas (${c.serveurId}).`)
    for (const [pid, q] of Object.entries(c.lignes)) if (!nb(q) || q < 0) dit('Une commande a une quantité abîmée.')
  }
  for (const d of e.depenses) if (!obj(d) || !nb(d.montant) || typeof d.label !== 'string') dit('Une dépense est abîmée.')
  for (const m of e.caisse.mouvements) if (!obj(m) || !nb(m.montant) || !['sortie', 'apport'].includes(m.type)) dit('Un mouvement de caisse est abîmé.')
  for (const m of e.momo) if (!obj(m) || !tab(m.ticketParts) || m.ticketParts.some((t) => !nb(t.montant))) dit('Un paiement Mobile Money est abîmé.')
  const cids = new Set(e.clients.map((c) => String(c?.id)))
  for (const l of e.ardoise) {
    if (!obj(l) || !nb(l.montant) || !TYPES_ARDOISE.includes(l.type)) dit('Une ligne d’ardoise est abîmée.')
    else if (!cids.has(String(l.clientId))) dit('Une ligne d’ardoise appartient à un client qui n’existe pas.')
  }
  for (const f of e.factures) if (!obj(f) || !nb(f.montant) || !tab(f.paiements)) dit('Une facture fournisseur est abîmée.')
  for (const [id, pe] of Object.entries(e.personnel)) if (!obj(pe) || !tab(pe.mouvements)) dit(`Le compte du personnel « ${id} » est abîmé.`)
  for (const s of e.soirees || []) if (!obj(s) || typeof s.iso !== 'string' || !obj(s.bilan) || !obj(s.detail)) dit('Une journée gardée est abîmée.')
  return p
}

// Lit un fichier de sauvegarde : { etat } si tout est bon, sinon { erreur, details }
export function diagnostiquerSauvegarde(texte) {
  let o
  try { o = JSON.parse(texte) } catch { return { erreur: 'Ce fichier n’est pas une sauvegarde BarPoint (il ne se lit pas).' } }
  if (!obj(o) || !obj(o.etat)) return { erreur: 'Ce fichier n’est pas une sauvegarde BarPoint.' }
  if (o.v !== 1 && o.v !== 2) return { erreur: `Cette sauvegarde vient d’une version inconnue (${String(o.v)}).` }
  const details = verifierEtat(o.etat)
  if (details.length) return { erreur: 'Cette sauvegarde est abîmée : elle n’a pas été chargée.', details }
  const e = { ...etatVide(), ...o.etat }
  // une copie d'avant les charges du mois : on part de zéro charge
  if (!tab(o.etat.charges)) e.charges = []
  if (!tab(o.etat.paiementsCharges)) e.paiementsCharges = []
  if (!tab(o.etat.imprevus)) e.imprevus = []
  if (!logoValide(o.etat.logoBar ?? '')) e.logoBar = ''
  // une copie de la version 1 : ses lignes d'archive n'ont pas de détail derrière elles
  if (o.v === 1) e.archive = (o.etat.archive || []).map((x) => ({ ...x, ancienne: true }))
  return { enregistre: o.enregistre || null, etat: { ...e, toast: null, succes: null, offre: false, attention: 0, intro: false, reel: true, correction: null } }
}
// Même chose, pour les écrans qui veulent seulement « bon ou pas bon »
export function lireSauvegarde(texte) {
  const r = diagnostiquerSauvegarde(texte)
  return r.etat ? r : null
}
export const exporterSauvegarde = (etat) => instantane(etat)

// Ce que contient un bar gardé dans le téléphone : sert à décider s'il vaut la peine de proposer de le rouvrir.
// « Des données » = de l'activité (prises, dépenses, ardoise, journées gardées, mouvements de stock ou de caisse). Un bar créé mais jamais utilisé n'en a pas.
export function resumeBarLocal(etat) {
  const e = etat || {}
  const n = (x) => (Array.isArray(x) ? x.length : 0)
  const l = (x) => (Array.isArray(x) ? x : [])
  const prises = l(e.journal).filter((c) => c && c.statut !== 'annulee')
  const dates = [...l(e.journal), ...l(e.depenses), ...l(e.mouvements), ...l(e.ardoise)].map((x) => x?.le).filter((x) => typeof x === 'number' && x > 0)
  return {
    prises: prises.length,
    soirees: n(e.soirees),
    depenses: n(e.depenses),
    derniere: dates.length ? Math.max(...dates) : null,
    aDesDonnees: prises.length > 0 || n(e.soirees) > 0 || n(e.archive) > 0 || n(e.depenses) > 0 || n(e.ardoise) > 0 || n(e.clients) > 0 || n(e.mouvements) > 0 || n(e.factures) > 0 || n(e.caisse?.mouvements) > 0,
  }
}
