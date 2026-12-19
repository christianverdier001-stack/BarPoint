// Outils communs : prix, stock, caisse, ardoise, identifiants, annulations tracées.
import { copie } from './etat.js'
import { cleTable, fcfa, libelleJour } from '../utils'

export function indiceCourbe(courbe, heure) {
  const hh = parseInt(String(heure || '').split(':')[0], 10)
  if (Number.isNaN(hh)) return courbe.length - 1
  const i = courbe.findIndex((x) => parseInt(x.l, 10) === hh)
  if (i >= 0) return i
  return hh >= 6 && hh < 19 ? 0 : courbe.length - 1
}

// Ventes par heure de la journée en cours, lues dans le journal : aucune plage d'heures imposée
// (un bar de jour, de nuit ou ouvert 24 h/24 se lit pareil). La série commence à l'heure d'ouverture de la journée.
export function serieVentesParHeure(etat, maintenantMs = Date.now()) {
  if (!etat.reel) return etat.courbe // la démonstration garde ses chiffres d'exemple
  const par = new Array(24).fill(0)
  for (const t of etat.journal) {
    if (t.statut !== 'payee' || t.ardoise) continue
    const hh = parseInt(String(t.heurePaiement || t.heure || '').split(':')[0], 10)
    if (Number.isNaN(hh) || hh < 0 || hh > 23) continue
    par[hh] += t.total
  }
  const actives = par.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0)
  let debut
  if (etat.ouvertLe) debut = new Date(etat.ouvertLe).getHours()
  else if (!actives.length) debut = new Date(maintenantMs).getHours()
  else {
    // pas d'heure d'ouverture connue : la journée commence après la plus longue pause
    let meilleur = -1
    actives.forEach((h, i) => {
      const suivante = actives[(i + 1) % actives.length]
      const pause = (suivante - h - 1 + 24) % 24
      if (pause > meilleur) { meilleur = pause; debut = suivante }
    })
  }
  const heures = Array.from({ length: 24 }, (_, i) => (debut + i) % 24)
  let fin = 0
  heures.forEach((h, i) => { if (par[h] > 0) fin = i })
  const n = Math.max(6, fin + 1)
  const serie = heures.slice(0, n).map((h) => ({ l: `${String(h).padStart(2, '0')}h`, v: par[h] }))
  if (serie.length <= 8) return serie
  // une longue journée : on regroupe les heures pour que le graphique reste lisible sur un téléphone
  const pas = Math.ceil(serie.length / 8)
  const groupes = []
  for (let i = 0; i < serie.length; i += pas) groupes.push({ l: serie[i].l, v: serie.slice(i, i + pas).reduce((s, x) => s + x.v, 0) })
  return groupes
}

// Le prénom écrit à la création du compte : propre, court, première lettre en majuscule (« céline » devient « Céline »).
export const prenomPropre = (s) => {
  const p = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20).trim()
  return p ? p[0].toLocaleUpperCase('fr-FR') + p.slice(1) : ''
}

// Dans un grand bar, plusieurs caissiers : « Caissier 1 », « Caissier 2 »... Propose le prochain numéro libre pour ce poste.
// Un « Caissier » sans numéro compte pour le numéro 1.
export function prochainIntitule(poste, existants = []) {
  const brut = String(poste).trim()
  const esc = brut.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^${esc}(?:\\s+(\\d+))?$`, 'i')
  let max = 0
  for (const l of existants) {
    const m = re.exec(String(l ?? '').trim())
    if (m) max = Math.max(max, m[1] ? parseInt(m[1], 10) : 1)
  }
  return `${brut} ${max + 1}`
}

// Le mot de bienvenue de l'accueil, selon le jour et l'heure du téléphone :
// samedi et dimanche : « Bon week-end » ; vendredi : « Bon vendredi » ; les autres jours : « Bonjour » (0 h à 11 h 59),
// « Bon après-midi » (12 h à 17 h 59), « Bonsoir » (18 h à 23 h 59).
export function salutation(date = new Date()) {
  const j = date.getDay() // 0 dimanche ... 6 samedi
  if (j === 0 || j === 6) return 'Bon week-end'
  if (j === 5) return 'Bon vendredi'
  const h = date.getHours()
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'
}

export const produit = (etat, id) => etat.produits.find((p) => p.id === id)

// ---- Promotions : un prix cassé pendant un horaire, ou allumé à la main ----
export const maintenant = (d = new Date()) => {
  return { jour: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() }
}
export const enMinutes = (t) => {
  const [h, m] = (t || '0:0').split(':').map(Number)
  return h * 60 + m
}
// La promo s'applique-t-elle à cet instant ?
export function promoEnCours(p, now = maintenant()) {
  if (!p.actif) return false
  if (p.mode === 'manuel') return true
  const d = enMinutes(p.debut)
  const f = enMinutes(p.fin)
  const m = now.minutes
  if (d === f) return false
  if (d < f) return p.jours.includes(now.jour) && m >= d && m < f
  // horaire de nuit (ex. 22:00 - 02:00) : la partie après minuit appartient à la veille
  if (m >= d) return p.jours.includes(now.jour)
  if (m < f) return p.jours.includes((now.jour + 6) % 7)
  return false
}
// Prix à cet instant : le plus bas des promos en cours, sinon le prix normal
export function prixEffectif(etat, pid, now = maintenant()) {
  const normal = produit(etat, pid).prix
  let meilleur = { prix: normal, promo: null }
  for (const pr of etat.promos || []) {
    const px = pr.lignes?.[pid]
    if (px != null && promoEnCours(pr, now) && px < meilleur.prix) meilleur = { prix: px, promo: pr.nom }
  }
  return meilleur
}
export const prixDe = (etat, id, now) => prixEffectif(etat, id, now).prix
export const totalPanier = (etat, now = maintenant()) => {
  return Object.entries(etat.panier).reduce((s, [id, q]) => s + prixDe(etat, id, now) * q, 0)
}

// ---- Outils de calcul ----
export const qteVendue = (etat, sid, pid) => etat.ventes[sid]?.qte?.[pid] || 0
export const vendusTotal = (etat, pid) => Object.keys(etat.ventes).reduce((s, sid) => s + qteVendue(etat, sid, pid), 0)
// Jus au verre ET au litre : le produit « verre » porte le stock (compté en verres, `taille` verres par litre).
// Le produit « litre » lui est rattaché (lieA) : il n'a pas de stock à lui, un litre vendu consomme `taille` verres.
export const partsDe = (etat, p) => (p?.lieA ? (produit(etat, p.lieA)?.taille || 1) : 1)
export const racineId = (p) => p?.lieA || p?.id
// Tout ce qui est sorti du stock de ce produit : ses propres ventes + les litres vendus (en verres)
export const consomme = (etat, rid) => vendusTotal(etat, rid) + etat.produits.filter((x) => x.lieA === rid).reduce((s, x) => s + vendusTotal(etat, x.id) * partsDe(etat, x), 0)
// stock restant au comptoir = reçu - sorti (les boissons ne quittent jamais le comptoir sans être notées)
export const resteDe = (etat, pid) => (etat.stock[pid]?.recu ?? 0) - consomme(etat, pid)
// Combien on peut encore vendre de ce produit. Sans stock suivi (un plat, par exemple) : pas de limite.
// Un stock négatif (ancien enregistrement) compte comme zéro : on ne vend pas ce qu'on n'a pas.
// Tant qu'un comptage a trouvé MOINS que ce que l'app note (écart ouvert), on ne vend que ce que le comptage a réellement trouvé :
// sinon, au moment de corriger, le stock passerait sous zéro.
// `panier` : ce qui est déjà dans la commande en cours. Un verre et un litre du même jus puisent dans le même stock.
export const ecartOuvert = (etat, id) => { const l = etat.inventaire?.lignes?.[id]; return l && l.statut === 'ouvert' ? l.ecart : 0 }
export const vendable = (etat, p, panier = {}) => {
  if (!p) return Infinity
  const rid = racineId(p)
  const r = p.lieA ? produit(etat, rid) : p
  if (!r || !r.stockId) return Infinity
  const autres = Object.entries(panier).reduce((t, [pid, q]) => {
    const x = pid === p.id ? null : produit(etat, pid)
    return x && racineId(x) === rid ? t + q * partsDe(etat, x) : t
  }, 0)
  const verres = Math.max(0, (etat.stock[r.stockId]?.recu ?? 0) - consomme(etat, rid) + Math.min(0, ecartOuvert(etat, rid)) - autres)
  return Math.floor(verres / partsDe(etat, p))
}

// Retire de la commande ce que le client n'a pas bu : les boissons reviennent dans le stock
export function appliquerRetours(etat, c, retours) {
  const ventes = copie(etat.ventes)
  const lignes = { ...c.lignes }
  const rendus = {}
  let valeur = 0
  for (const [pid, r] of Object.entries(retours || {})) {
    const n = Math.min(Math.max(0, Math.floor(r) || 0), lignes[pid] || 0)
    if (!n) continue
    lignes[pid] -= n
    if (lignes[pid] === 0) delete lignes[pid]
    ventes[c.serveurId].qte[pid] = (ventes[c.serveurId].qte[pid] || 0) - n
    rendus[pid] = n
    valeur += n * (c.px?.[pid] ?? produit(etat, pid).prix)
  }
  return { ventes, lignes, rendus, valeur, total: c.total - valeur }
}

// Le ticket garde sa version d'origine (origine) et la liste de ce qui a été rendu (retours)
// `silencieux` : un retrait fait par erreur de saisie (marqué par l'écran) ne prévient pas le promoteur — voir notifications.js
export const suiteRetour = (c, r, a) => ({
  origine: c.origine || { lignes: { ...c.lignes }, total: c.total },
  retours: [...(c.retours || []), { id: sid(a, 'rt'), le: a.le, heure: a.heure, lignes: r.rendus, valeur: r.valeur, ...(a.silencieux ? { silencieux: true } : {}) }],
})

// ---- Caisse du gérant : l'argent qui doit être dans le tiroir ----
// Une opération annulée reste dans les données (avec son motif) mais ne compte plus dans les totaux
export const vivante = (x) => !x.annulee
export const resteFacture = (f) => f.montant - f.paiements.filter(vivante).reduce((t, p) => t + p.montant, 0)

// Les changements d'équipe de la journée, avec ce que chaque équipe a encaissé (la différence avec le changement d'avant, annulés ignorés)
export function servicesDe(etat) {
  let avant = 0
  return (etat.releves || []).map((r) => {
    if (r.annulee) return { ...r, part: 0 }
    const s = { ...r, part: Math.max(0, r.vendu - avant) }
    avant = r.vendu
    return s
  })
}

// Espèces encaissées directement par le gérant ou le caissier : l'argent va tout de suite dans le tiroir, le serveur ne doit rien remettre.
// Le geste porte la marque « tiroir » ; les gestes d'avant (sans marque) gardent l'ancien fonctionnement : le serveur remet après (« A payé »).
// Plusieurs caissiers : le ticket porte aussi la caisse (le compte du caissier du serveur) où l'argent est entré.
export const auTiroir = (a, surArdoise, pay, caissier = '') => (a.tiroir === true && !surArdoise && !pay.momo ? (caissier ? { tiroir: true, caisse: caissier, ...(nomPose(a) && a.caisse === caissier ? { caisseNom: nomPose(a) } : {}) } : { tiroir: true }) : {})
export const directDe = (etat, serveurId) =>
  etat.journal.filter((j) => j.serveurId === serveurId && j.statut === 'payee' && j.tiroir && !j.momo && !j.ardoise).reduce((t, j) => t + j.total, 0)

// ---- Plusieurs caisses ----
// Un bar a toujours la caisse « principale » (clé ''), celle du promoteur ou du gérant : etat.caisse. Un bar à plusieurs caissiers a en plus
// une caisse par caissier (clé = son compte) : etat.caissesC[compte] = { fond, mouvements, comptage, cloture }.
// L'argent va dans la caisse du caissier du serveur ; un serveur sans caissier va dans la caisse principale.
export const caissierDe = (etat, serveurId) => serveurDe(etat, serveurId)?.caissier || ''
// À qui est cette prise ? Au caissier qui l'a prise (ou, à défaut, qui l'a encaissée) ; pour les anciennes prises, au caissier du serveur.
// '' = à personne (un serveur l'a prise sur son téléphone, ou le promoteur) : tant qu'elle est ouverte, tous les caissiers peuvent l'encaisser.
export const proprioDe = (etat, j) => j.proprio || caissierDe(etat, j.serveurId) || ''
export const prisePourCaisse = (etat, j, k) => !k || proprioDe(etat, j) === k || (proprioDe(etat, j) === '' && j.statut === 'ouverte')
// le nom (court) d'un caissier posé sur ses prises ou ses encaissements
// un caissier qui encaisse une prise de personne la prend pour lui
export const prendreCaisse = (a, j) => (caisseCle(a) && !j.proprio ? { proprio: caisseCle(a), ...(nomPose(a) ? { proprioNom: nomPose(a) } : {}) } : {})
// Un gérant ou un « autre » (sans caisse à lui) : ses prises et ses encaissements sont signés `par`, pour que le promoteur voie son point. L'argent reste dans la caisse du gérant.
export const prendreCompte = (a, j) => (typeof a.par === 'string' && a.par && !caisseCle(a) && !j.proprio && !j.par ? { par: a.par.slice(0, 64), ...(nomPose(a) ? { parNom: nomPose(a) } : {}) } : {})
export const parDe = (etat, j) => proprioDe(etat, j) || j.par || ''
export const nomPose = (a) => (typeof a.caisseNom === 'string' ? a.caisseNom.trim().slice(0, 60) : '')
export const TIROIR_VIDE = { fond: 0, mouvements: [], comptage: null, cloture: null }
export const tiroirDe = (etat, k) => (k ? etat.caissesC?.[k] || TIROIR_VIDE : etat.caisse)
export const avecTiroir = (etat, k, t) => (k ? { ...etat, caissesC: { ...(etat.caissesC || {}), [k]: t } } : { ...etat, caisse: t })
export const caisseCle = (a) => (typeof a.caisse === 'string' ? a.caisse.slice(0, 64) : '')
// le nom d'un caissier (gardé sur ses serveurs, sinon son compte)
// (un caissier dont la caisse ne reçoit que l'argent de serveurs de personne : son nom est gardé sur ses encaissements)
export const nomCaissier = (etat, k) => {
  const sv = etat.serveurs.find((x) => x.caissier === k && x.caissierNom)
  if (sv) return sv.caissierNom
  const t = (etat.journal || []).find((x) => (x.proprio === k && x.proprioNom) || (x.caisse === k && x.caisseNom))
  return (t && (t.proprio === k && t.proprioNom ? t.proprioNom : t.caisseNom)) || 'ce caissier'
}
// Ce geste touche-t-il la caisse d'un caissier qui l'a clôturée ? Alors il est refusé (la caisse est figée). Rend le compte du caissier, sinon ''.
const SELON_TICKET = new Set(['ENCAISSER_COMMANDE', 'ANNULER_VENTE', 'RETOUR_COMMANDE'])
export function caisseFermeePar(etat, a) {
  const fermee = (k) => !!k && !!etat.caissesC?.[k]?.cloture
  if (a.type === 'PRISE') { const k = caisseCle(a) || caissierDe(etat, a.serveurId ?? etat.serveurId); return fermee(k) ? k : '' }
  if (SELON_TICKET.has(a.type)) { const t = etat.journal.find((j) => j.id === a.id); const k = (a.type === 'ENCAISSER_COMMANDE' ? caisseCle(a) : '') || (t ? proprioDe(etat, t) : ''); return fermee(k) ? k : '' }
  if (a.type === 'ENCAISSER_TABLE') { for (const j of etat.journal) if (j.statut === 'ouverte' && (cleTable(j.table) || '_sans') === a.cle && prisePourCaisse(etat, j, caisseCle(a))) { const k = caisseCle(a) || proprioDe(etat, j); if (fermee(k)) return k } return '' }
  if (a.type === 'REMISE' || a.type === 'ANNULER_REMISE') { const k = caissierDe(etat, a.id); return fermee(k) ? k : '' }
  if (['CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_ANNULER', 'CAISSE_COMPTER'].includes(a.type)) { const k = caisseCle(a); return fermee(k) ? k : '' }
  return ''
}

// L'argent qui doit être dans UNE caisse. Sans clé : la caisse principale (ou, dans la vue d'un caissier, la sienne).
export function detailCaisse(etat, k = etat.caisseId || '') {
  const t = tiroirDe(etat, k)
  const fond = t.fond
  const remis = Object.entries(etat.ventes).reduce((s, [id, v]) => s + (caissierDe(etat, id) === k ? v.remis || 0 : 0), 0)
  const direct = etat.journal.filter((j) => j.statut === 'payee' && j.tiroir && !j.momo && !j.ardoise && (j.caisse || '') === k).reduce((s, j) => s + j.total, 0)
  // les dépenses et les changements d'équipe sont ceux de la caisse principale
  const depenses = k ? 0 : etat.depenses.filter((d) => d.caisse !== false && vivante(d)).reduce((s, d) => s + d.montant, 0)
  const mvts = t.mouvements.filter(vivante)
  const sorties = mvts.filter((m) => m.type === 'sortie').reduce((s, m) => s + m.montant, 0)
  const apports = mvts.filter((m) => m.type === 'apport').reduce((s, m) => s + m.montant, 0)
  // Changement d'équipe : l'écart noté (compté moins attendu) est à l'équipe qui part. L'équipe suivante repart du montant compté.
  const ecartsNotes = k ? 0 : (etat.releves || []).filter(vivante).reduce((s, r) => s + r.ecart, 0)
  return { fond, remis, direct, depenses, sorties, apports, ecartsNotes, attendu: fond + remis + direct - depenses - sorties + apports + ecartsNotes, comptage: t.comptage, cloture: t.cloture || null }
}
// Toutes les caisses du bar, la principale d'abord : [{ cle, nom, d }]. Sans caissier, il n'y a que la principale.
export function caissesDe(etat) {
  const cles = [...new Set([...etat.serveurs.map((s) => s.caissier).filter(Boolean), ...Object.keys(etat.caissesC || {}), ...(etat.journal || []).flatMap((j) => [j.caisse, j.proprio]).filter(Boolean)])]
  return [{ cle: '', nom: 'Gérant', d: detailCaisse(etat, '') }, ...cles.map((k) => ({ cle: k, nom: nomCaissier(etat, k), d: detailCaisse(etat, k) })).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true }))]
}

// ---- L'ardoise : ce qu'un client doit ----
// un remboursement Mobile Money introuvable ne compte pas
export const momoMort = (etat, e) => !!e.momoId && etat.momo.some((m) => m.id === e.momoId && (m.statut === 'introuvable' || m.statut === 'annule'))
// dette : +   paiement / annulation de vente : −   avoir soldé (remboursé ou consommé) : +
// Un total négatif n'est jamais caché : c'est un avoir, l'argent que le bar doit au client.
export const duClient = (etat, id) =>
  etat.ardoise.filter((e) => e.clientId === id && vivante(e)).reduce((t, e) => {
    if (e.type === 'dette' || e.type === 'avoir') return t + e.montant
    return momoMort(etat, e) ? t : t - e.montant
  }, 0)

// Choisit (ou crée) le client d'une vente sur ardoise, et vérifie sa limite
export function clientPourArdoise(etat, a, montant) {
  const nom = (a.nouveauClient || '').trim()
  let clients = etat.clients
  let client
  if (nom) {
    client = clients.find((c) => !c.supprime && c.nom.toLowerCase() === nom.toLowerCase())
    if (!client) { client = { id: sid(a, 'c'), nom, tel: '', limite: 0 }; clients = [...clients, client] }
  } else client = clients.find((c) => c.id === a.clientId && !c.supprime)
  if (!client) return { erreur: 'Choisis le client qui prend sur son ardoise.' }
  const du = duClient(etat, client.id)
  if (client.limite > 0 && du + montant > client.limite) return { erreur: `${client.nom} dépasserait sa limite de ${fcfa(client.limite)}.` }
  return { clients, clientId: client.id, nom: client.nom }
}

// ---- Identifiants, horloge et traces : rien de tout ça n'est inventé dans le réducteur ----
// Chaque geste de l'utilisateur reçoit UN identifiant (opId) et UNE date (le) au moment où il est fait,
// avant d'arriver ici. Les numéros de tout ce que le geste crée en sont dérivés : rejouer le même geste
// donne exactement le même résultat, et le même identifiant reçu deux fois ne crée rien de plus.
export const nouvelId = () => {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID() } catch { /* rien */ }
  const h = () => Math.random().toString(16).slice(2, 10).padEnd(8, '0')
  return `${h()}-${h().slice(0, 4)}-4${h().slice(0, 3)}-a${h().slice(0, 3)}-${h()}${h().slice(0, 4)}`
}
export const sid = (a, k = '') => (k === '' ? String(a.opId) : `${a.opId}.${k}`)
export const entier = (x) => { const n = Math.floor(Number(x)); return Number.isFinite(n) ? n : 0 }
export const PLAFOND = 1e9 // 1 milliard de FCFA : au-delà, c'est une faute de frappe
// montant entier strictement positif, sinon 0
export const montantOk = (x) => { const n = entier(x); return n > 0 && n <= PLAFOND ? n : 0 }
export const motifOk = (m) => (typeof m === 'string' ? m.trim().slice(0, 120) : '')

export const avecToast = (etat, texte, ton = 'info') => {
  const n = (etat.seqToast || 0) + 1
  return { ...etat, seqToast: n, toast: { id: n, texte, ton } }
}
export const serveurDe = (etat, id) => etat.serveurs.find((s) => s.id === id)
export const jourDe = (a) => new Date(a.le || 0)

// Une trace : ce qui a été annulé ou corrigé, quand, pourquoi, et ce que c'était avant. Elle ne s'efface jamais.
export function ajouterTraces(etat, a, ...liste) {
  const faites = liste.filter(Boolean).map((t, i) => ({ id: sid(a, `t${i}`), le: a.le, date: libelleJour(jourDe(a)), heure: a.heure, ...t }))
  return faites.length ? { ...etat, traces: [...faites.reverse(), ...(etat.traces || [])] } : etat
}
export const marque = (a, motif) => ({ le: a.le, heure: a.heure, motif: motifOk(motif) })

// ---- Annuler sans effacer : chaque ligne annulée reste, marquée avec la date, l'heure et le motif ----
export function marquerPersonnel(etat, a, persId, mvtId, motif) {
  const cur = etat.personnel[persId]
  if (!cur) return etat
  return { ...etat, personnel: { ...etat.personnel, [persId]: { ...cur, mouvements: cur.mouvements.map((m) => (m.id === mvtId && !m.annulee ? { ...m, annulee: marque(a, motif) } : m)) } } }
}
export function marquerArdoise(etat, a, ligneId, motif) {
  return { ...etat, ardoise: etat.ardoise.map((l) => (l.id === ligneId && !l.annulee ? { ...l, annulee: marque(a, motif) } : l)) }
}
export function marquerFacture(etat, a, factureId, payId, motif) {
  return { ...etat, factures: etat.factures.map((f) => (f.id === factureId ? { ...f, paiements: f.paiements.map((p) => (p.id === payId && !p.annulee ? { ...p, annulee: marque(a, motif) } : p)) } : f)) }
}
// Annule un mouvement du tiroir. S'il est lié (avance, facture, ardoise), l'autre côté est annulé avec lui :
// le tiroir et le compte du personnel (ou de la facture, ou du client) ne peuvent plus se contredire.
export function annulerCaisseLiee(etat, a, caisseId, motif, depuis) {
  const m = etat.caisse.mouvements.find((x) => x.id === caisseId)
  if (!m || m.annulee) return etat
  let e = { ...etat, caisse: { ...etat.caisse, mouvements: etat.caisse.mouvements.map((x) => (x.id === caisseId ? { ...x, annulee: marque(a, motif) } : x)) } }
  const l = m.lien
  if (l && l.kind !== depuis) {
    if (l.kind === 'personnel') e = marquerPersonnel(e, a, l.id, l.mvtId, motif)
    else if (l.kind === 'ardoise') e = marquerArdoise(e, a, l.id, motif)
    else if (l.kind === 'facture') e = marquerFacture(e, a, l.id, l.payId, motif)
  }
  return e
}

// ---------- Les postes du personnel ----------
// Un bar n'a pas que des serveurs : caissiers, vigiles, agents d'entretien... Tous ont un salaire, des avances et des jours de présence.
// Seuls les serveurs (et serveuses) prennent des commandes, encaissent et remettent de l'argent : eux seuls apparaissent en Caisse, Équipe et Le Point.
export const POSTES = [
  ['serveur', 'Serveur'], ['serveuse', 'Serveuse'],
  ['caissier', 'Caissier'], ['caissiere', 'Caissière'],
  ['cuisinier', 'Cuisinier'], ['cuisiniere', 'Cuisinière'],
  ['gerant', 'Gérant'], ['vigile', 'Vigile'], ['entretien', "Agent d'entretien"], ['autre', 'Autre'],
]
const POSTES_FEMININS = new Set(['serveuse', 'caissiere', 'cuisiniere'])
export const posteValide = (role) => (POSTES.some(([id]) => id === role) ? role : 'serveur')
export const estVendeur = (s) => !s.role || s.role === 'serveur' || s.role === 'serveuse' // les anciennes fiches sans poste sont des serveurs
export const estFeminin = (role) => POSTES_FEMININS.has(role)
// Pour « Autre », le gérant écrit lui-même le poste (ex : « Barman », « Livreur ») : on l'affiche tel quel.
export const libellePoste = (role, libre) => (role === 'autre' && libre ? libre : POSTES.find(([id]) => id === role)?.[1] || 'Serveur')
