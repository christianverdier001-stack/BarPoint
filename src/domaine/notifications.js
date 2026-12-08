// NOTIFICATIONS : quelles choses méritent de prévenir quelqu'un, et qui doit les voir. Pur : ni React, ni réseau, ni stockage.
//
// Une notification naît d'un CHANGEMENT entre deux états du bar (« avant » et « après »), jamais de l'état tout seul :
// un bar qui s'ouvre avec un stock déjà bas ne sonne pas (c'est déjà dans « À traiter » sur l'accueil).
// La même règle sert à l'écran (bandeau + liste) et à l'envoi sur les téléphones (push).
//
// Qui reçoit : le PROMOTEUR seulement (celui qui a créé le bar), sur tous ses téléphones, même quand c'est lui qui fait le geste.
// Jamais un caissier ni un gérant invité : ils font des gestes, ils ne reçoivent pas les alertes du bar. Les gestes d'un invité sont signalés au promoteur.
import { fcfa, casiersEtBouteilles } from '../utils.js'

// droit : gardé pour mémoire (qui aurait pu voir ce type avant la règle « promoteur seulement ») ; il ne sert plus à décider.
// sensible : touche à l'argent ou aux comptes (affiché en orange dans la liste)
export const TYPES_NOTIF = {
  stock_bas: { droit: 'stock', sensible: false },
  ecart_stock: { droit: 'stock', sensible: true },
  depense_elevee: { droit: 'benefice', sensible: true },
  ecart_caisse: { droit: 'tiroir', sensible: true },
  invitation_acceptee: { droit: null, sensible: true },
  remise_serveur: { droit: 'caisse', sensible: true },
  paiement_serveur: { droit: 'caisse', sensible: true },
  retour_boisson: { droit: 'caisse', sensible: true },
  ardoise_prise: { droit: 'ardoise', sensible: true },
  ardoise_remboursee: { droit: 'ardoise', sensible: true },
}
export const SEUIL_DEPENSE_DEFAUT = 20000

// Ce type est-il pour cette personne ? Seulement le promoteur. (« peut » est gardé dans la signature pour ne pas toucher aux appelants.)
export const peutRecevoir = (type, _peut, promoteur) => !!TYPES_NOTIF[type] && !!promoteur

// Le texte affiché : une seule fabrique, pour l'écran ET pour le téléphone (le serveur ne reçoit que le type et un objet court).
export function texteNotif(type, objet = '', montant = 0) {
  const o = String(objet || '').slice(0, 60)
  // Une seule phrase (le titre) : sur iPhone, iOS la passe à la ligne tout seul si elle est longue, et « from BarPoint » reste juste dessous.
  const une = (phrase, vers) => ({ titre: phrase, detail: '', vers })
  switch (type) {
    case 'stock_bas': return une(`${o || 'Une boisson'} : stock critique${montant ? `, il reste ${montant}` : ''}. Pense à commander.`, ['stock'])
    case 'ecart_stock': return une(`Écart de stock sur ${o || 'une boisson'} : ${montant ? `il manque ${montant} par rapport au stock noté` : 'le comptage ne correspond pas au stock noté'}.`, ['stock'])
    case 'depense_elevee': return une(`Dépense élevée : ${fcfa(montant)}${o ? ` (${o})` : ''}.`, ['depenses'])
    case 'ecart_caisse': return une(montant < 0 ? `Écart de caisse : il manque ${fcfa(Math.abs(montant))} dans le tiroir.` : `Écart de caisse : il y a ${fcfa(Math.abs(montant))} de plus dans le tiroir.`, ['caissegerant'])
    case 'invitation_acceptee': return une(`${o || 'Quelqu’un'} a rejoint ton bar avec les droits que tu as choisis.`, ['comptes'])
    case 'remise_serveur': return une(`${o || 'Un serveur'} a remis ${fcfa(montant)} en espèces au caissier.`, ['equipe'])
    case 'paiement_serveur': {
      // objet : « nom|moyen|table » (le serveur ne reçoit que du texte court, le message est fabriqué ici)
      const [nom, moyen = '', table = ''] = String(objet || '').split('|')
      const especes = !moyen || /^esp/i.test(moyen)
      const lieu = table ? ` (${table})` : ''
      return une(especes ? `${nom || 'Un serveur'} a payé ${fcfa(montant)} en espèces au caissier${lieu}.` : `${nom || 'Un serveur'} a payé ${fcfa(montant)} par ${moyen}${lieu}. À vérifier dans Mobile Money.`, [especes ? 'equipe' : 'momo'])
    }
    case 'retour_boisson': {
      // objet : « serveur|boissons rendues|table » ; montant : la valeur rendue, retirée de l'addition
      const [nom, boissons = '', table = ''] = String(objet || '').split('|')
      return une(`${nom || 'Un serveur'} : le client rend ${boissons || 'des boissons'}${table ? ` (${table})` : ''}. ${fcfa(montant)} en moins sur l’addition.`, ['caisse'])
    }
    case 'ardoise_prise': return une(`${o || 'Un client'} prend ${fcfa(montant)} sur ardoise.`, ['ardoise'])
    case 'ardoise_remboursee': {
      // objet : « client|moyen »
      const [nom, moyen = ''] = String(objet || '').split('|')
      const especes = !moyen || /^esp/i.test(moyen)
      return une(especes ? `${nom || 'Un client'} a remboursé ${fcfa(montant)} sur son ardoise, en espèces au caissier.` : `${nom || 'Un client'} a remboursé ${fcfa(montant)} sur son ardoise par ${moyen}. À vérifier dans Mobile Money.`, [especes ? 'ardoise' : 'momo'])
    }
    default: return null
  }
}

const fait = (type, cle, objet, montant, extra = {}) => ({ type, cle, objet, montant, sensible: TYPES_NOTIF[type].sensible, ...texteNotif(type, objet, montant), ...extra })

// Ce qui vient de se passer entre deux états. avant / apres : l'état du bar (réducteur) ; calcAvant / calcApres : calculer(etat).
// seuilDepense : à partir de quel montant une dépense est « élevée » (0 ou rien : jamais).
export function detecter({ avant, apres, calcAvant, calcApres, seuilDepense = SEUIL_DEPENSE_DEFAUT }) {
  const sorties = []
  if (!avant || !apres || avant === apres) return sorties

  // 1) un produit vient de passer sous son seuil (et aucune commande n'est déjà en route)
  const niveauAvant = new Map((calcAvant?.stocks || []).map((s) => [s.id, s.niveau]))
  for (const s of calcApres?.stocks || []) {
    if (s.niveau === 'bas' && niveauAvant.has(s.id) && niveauAvant.get(s.id) !== 'bas' && !(s.enCommande > 0)) {
      sorties.push(fait('stock_bas', `stock_bas:${s.id}`, s.nom, casiersEtBouteilles(Math.max(0, s.reste), s.taille)))
    }
  }

  // 2) une dépense élevée vient d'être notée
  if (seuilDepense > 0) {
    const vues = new Set((avant.depenses || []).map((d) => d.id))
    for (const d of apres.depenses || []) {
      if (!vues.has(d.id) && !d.annulee && d.montant >= seuilDepense) sorties.push(fait('depense_elevee', `depense:${d.id}`, d.label, d.montant))
    }
  }

  // 3) le tiroir a été compté et ne tombe pas juste
  const c = apres.caisse?.comptage
  if (c && c.le !== avant.caisse?.comptage?.le && c.ecart) sorties.push(fait('ecart_caisse', `ecart_caisse:${c.le}`, '', c.ecart))

  // 4) un comptage de stock donne un écart (manque)
  const ancien = avant.inventaire?.lignes || {}
  const noms = new Map((apres.produits || []).map((p) => [p.id, p.nom]))
  for (const [id, l] of Object.entries(apres.inventaire?.lignes || {})) {
    if (l.id !== ancien[id]?.id && l.ecart < 0) sorties.push(fait('ecart_stock', `ecart_stock:${l.id}`, noms.get(id) || '', -l.ecart))
  }

  // 5) un serveur vient de remettre ses espèces
  const nomDe = new Map((apres.serveurs || []).map((x) => [x.id, x.nom]))
  for (const [id, v] of Object.entries(apres.ventes || {})) {
    const vues = new Set((avant.ventes?.[id]?.remises || []).map((r) => r.id || `${id}:${r.le}`))
    for (const r of v.remises || []) {
      const cle = r.id || `${id}:${r.le}`
      if (!vues.has(cle) && !r.annulee && r.montant > 0) sorties.push(fait('remise_serveur', `remise:${cle}`, nomDe.get(id) || '', r.montant))
    }
  }

  // 6) une prise vient d'être encaissée (espèces ou MoMo) : c'est le moment où le serveur remet l'argent au caissier. Pas l'ardoise (elle a sa propre notification, plus bas).
  const dejaPayees = new Set((avant.journal || []).filter((c) => c.statut === 'payee').map((c) => c.id))
  const groupes = new Map()
  for (const c of apres.journal || []) {
    if (c.statut !== 'payee' || dejaPayees.has(c.id) || !c.paiement || c.paiement === 'Ardoise' || !(c.total > 0)) continue
    const k = `${c.serveurId}|${c.paiement}|${c.lePaiement}` // un même paiement de plusieurs prises d'une table = une seule notification
    const g = groupes.get(k) || { serveurId: c.serveurId, serveur: c.serveur, moyen: c.paiement, premier: c.id, total: 0, tables: new Set() }
    g.total += c.total; if (c.table) g.tables.add(c.table); groupes.set(k, g)
  }
  for (const g of groupes.values()) {
    const nom = (nomDe.get(g.serveurId) || g.serveur || '').replace(/\|/g, ' ')
    const table = [...g.tables].join(', ').replace(/\|/g, ' ').slice(0, 20)
    sorties.push(fait('paiement_serveur', `paiement:${g.premier}`, `${nom}|${g.moyen}|${table}`.slice(0, 60), g.total))
  }

  // 7) un client rend une boisson qu'il n'a pas bue (à l'encaissement ou avant) : chaque retour noté sur une prise
  const retoursVus = new Set((avant.journal || []).flatMap((c) => (c.retours || []).map((r) => r.id)))
  const nomProduit = new Map((apres.produits || []).map((p) => [p.id, p.nom]))
  for (const c of apres.journal || []) {
    for (const r of c.retours || []) {
      if (retoursVus.has(r.id) || !(r.valeur > 0)) continue
      const nom = (nomDe.get(c.serveurId) || c.serveur || '').replace(/\|/g, ' ').slice(0, 14)
      const table = (c.table || '').replace(/\|/g, ' ').slice(0, 10)
      let boissons = Object.entries(r.lignes || {}).map(([pid, n]) => `${n} ${(nomProduit.get(pid) || 'boisson').replace(/\|/g, ' ')}`).join(', ')
      const place = 60 - nom.length - table.length - 2
      if (boissons.length > place) boissons = `${boissons.slice(0, Math.max(1, place - 1))}…`
      sorties.push(fait('retour_boisson', `retour:${r.id}`, `${nom}|${boissons}|${table}`, r.valeur))
    }
  }

  // 8) l'ardoise : un client prend à crédit (vente sur ardoise ou dette notée à la main), ou rembourse (espèces ou MoMo). Chaque ligne nouvelle, non annulée.
  const lignesVues = new Set((avant.ardoise || []).map((l) => l.id))
  const nomClient = new Map((apres.clients || []).map((c) => [c.id, c.nom]))
  for (const l of apres.ardoise || []) {
    if (lignesVues.has(l.id) || l.annulee || !(l.montant > 0)) continue
    const client = String(nomClient.get(l.clientId) || '').replace(/\|/g, ' ').slice(0, 30)
    if (l.type === 'dette') sorties.push(fait('ardoise_prise', `ardoise:${l.id}`, client, l.montant))
    else if (l.type === 'paiement') sorties.push(fait('ardoise_remboursee', `ardoise:${l.id}`, `${client}|${String(l.moyen || '').replace(/\|/g, ' ')}`.slice(0, 60), l.montant))
  }
  return sorties
}

// Garder une liste courte, sans doublons rapprochés : même clé dans les 12 dernières heures = même nouvelle.
export const DOUBLON_MS = 12 * 3600 * 1000
export const GARDEES = 50
export function ajouterNotifs(liste, nouvelles, maintenant) {
  let l = liste
  const ajoutees = []
  for (const n of nouvelles) {
    if (l.some((x) => x.cle === n.cle && maintenant - x.le < DOUBLON_MS)) continue
    const ligne = { id: `${n.cle}@${maintenant}`, cle: n.cle, type: n.type, titre: n.titre, detail: n.detail, vers: n.vers, sensible: n.sensible, le: maintenant, lue: false }
    l = [ligne, ...l]; ajoutees.push(ligne)
  }
  return { liste: l.slice(0, GARDEES), ajoutees }
}
