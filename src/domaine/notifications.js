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
  approvisionnement: { droit: 'stock', sensible: false },
  commande_passee: { droit: 'stock', sensible: false },
  ecart_stock: { droit: 'stock', sensible: true },
  depense_elevee: { droit: 'benefice', sensible: true },
  ecart_caisse: { droit: 'tiroir', sensible: true },
  caisse_cloturee: { droit: 'tiroir', sensible: true },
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
  // Une seule phrase COURTE (le titre) : iOS ne montre qu'environ 30 caractères dans la bannière du haut, puis coupe.
  // Donc : qui, combien, comment, rien d'autre. « from BarPoint » est ajouté par iOS, juste en dessous.
  const une = (phrase, vers) => ({ titre: phrase, detail: '', vers })
  switch (type) {
    case 'stock_bas': return une(`${o || 'Une boisson'} : stock critique`, ['stock'])
    // objet : le produit (ou « 3 produits » pour une livraison de plusieurs) ; montant (texte) : ce qui est arrivé, ex. « 2 casiers + 8 bouteilles »
    case 'approvisionnement': return une(`Stock reçu : ${o || 'un produit'}${montant ? `, ${montant}` : ''}`, ['stock'])
    // objet : le produit commandé (ou « 3 produits ») ; montant (texte) : la quantité commandée, ex. « 5 casiers »
    case 'commande_passee': return une(`Commande : ${o || 'un produit'}${montant ? `, ${montant}` : ''}`, ['stock'])
    case 'ecart_stock': return une(montant ? `Stock ${o || 'd’une boisson'} : il en manque ${montant}` : `Écart de stock : ${o || 'une boisson'}`, ['stock'])
    case 'depense_elevee': return une(`Dépense élevée : ${fcfa(montant)}`, ['depenses'])
    case 'ecart_caisse': {
      // objet vide : le tiroir du gérant ; sinon le prénom du caissier qui a compté sa caisse
      const lieu = o ? `Caisse de ${o}` : 'Tiroir'
      return une(montant < 0 ? `${lieu} : il manque ${fcfa(Math.abs(montant))}` : `${lieu} : ${fcfa(Math.abs(montant))} de trop`, ['caissegerant'])
    }
    // un caissier a clôturé sa caisse (montant : l'écart ; 0 = le compte est bon)
    case 'caisse_cloturee': return une(montant === 0 ? `${o || 'Un caissier'} a clôturé sa caisse` : montant < 0 ? `${o || 'Un caissier'} clôture : il manque ${fcfa(Math.abs(montant))}` : `${o || 'Un caissier'} clôture : ${fcfa(montant)} de trop`, ['caissegerant'])
    case 'invitation_acceptee': return une(`${o || 'Quelqu’un'} a rejoint ton bar`, ['comptes'])
    case 'remise_serveur': return une(`${o || 'Un serveur'} a remis ${fcfa(montant)}`, ['equipe'])
    case 'paiement_serveur': {
      // objet : « nom|moyen|table » (le serveur ne reçoit que du texte court, le message est fabriqué ici)
      const [nom, moyen = ''] = String(objet || '').split('|')
      const especes = !moyen || /^esp/i.test(moyen)
      return une(`${nom || 'Un serveur'} a payé ${fcfa(montant)} ${especes ? 'en espèces' : `par ${moyen}`}`, [especes ? 'equipe' : 'momo'])
    }
    case 'retour_boisson': {
      // objet : « serveur|boissons rendues|table »
      const [nom, boissons = ''] = String(objet || '').split('|')
      return une(`${nom || 'Un serveur'} : le client rend ${boissons || 'des boissons'}`, ['caisse'])
    }
    case 'ardoise_prise': return une(`${o || 'Un client'} prend ${fcfa(montant)} sur ardoise`, ['ardoise'])
    case 'ardoise_remboursee': {
      // objet : « client|moyen »
      const [nom, moyen = ''] = String(objet || '').split('|')
      const especes = !moyen || /^esp/i.test(moyen)
      return une(`${nom || 'Un client'} paie ${fcfa(montant)} sur son ardoise`, [especes ? 'ardoise' : 'momo'])
    }
    default: return null
  }
}

// Le prénom du caissier d'une caisse (« Caissier 1 · Awa » -> « Awa »), pris sur ses serveurs.
// Écrit ici et non importé de outils.js : ce fichier est aussi chargé par la fonction serveur /api/notifier, qui ne doit rien tirer d'autre que utils.js.
const prenomCaissier = (etat, k) => String((etat.serveurs || []).find((s) => s.caissier === k && s.caissierNom)?.caissierNom || (etat.journal || []).find((j) => j.proprio === k && j.proprioNom)?.proprioNom || (etat.journal || []).find((j) => j.caisse === k && j.caisseNom)?.caisseNom || 'ce caissier').split(' · ').pop()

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
      sorties.push(fait('stock_bas', `stock_bas:${s.id}`, s.nom, casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)))
    }
  }

  // 1b) du stock vient d'arriver (casiers, bouteilles, litres ajoutés ; livraison d'une commande reçue). Pas la mise en place du stock d'un produit
  // qui vient d'être créé, ni une correction de comptage : seulement un vrai approvisionnement. Une livraison de plusieurs produits = une seule notification.
  const mouvementsVus = new Set((avant.mouvements || []).map((m) => m.id))
  const produitsAvant = new Set((avant.produits || []).map((p) => p.id))
  const produitDe = new Map((apres.produits || []).map((p) => [p.id, p]))
  const arrivees = new Map()
  for (const m of apres.mouvements || []) {
    if (m.type !== 'reception' || m.correction || !(m.n > 0) || mouvementsVus.has(m.id) || !produitsAvant.has(m.produitId)) continue
    const k = m.commandeId || String(m.le)
    arrivees.set(k, [...(arrivees.get(k) || []), m])
  }
  for (const liste of arrivees.values()) {
    const cle = [...liste].map((m) => String(m.id)).sort()[0]
    if (liste.length === 1) {
      const p = produitDe.get(liste[0].produitId)
      sorties.push(fait('approvisionnement', `approvisionnement:${cle}`, String(p?.nomBase || p?.nom || '').slice(0, 40), casiersEtBouteilles(liste[0].n, p?.taille || 1, p?.unite).slice(0, 40)))
    } else {
      sorties.push(fait('approvisionnement', `approvisionnement:${cle}`, `${liste.length} produits`, ''))
    }
  }

  // 1c) une commande vient d'être passée au fournisseur (une notification par commande ; la livraison, elle, est dite par « approvisionnement »)
  const commandesVues = new Set((avant.commandesF || []).map((c) => c.id))
  for (const c of apres.commandesF || []) {
    if (commandesVues.has(c.id) || c.statut !== 'attendue') continue
    const lignes = Object.entries(c.lignes || {}).filter(([, q]) => q > 0)
    if (lignes.length === 0) continue
    if (lignes.length === 1) {
      const p = produitDe.get(lignes[0][0])
      const q = lignes[0][1]
      sorties.push(fait('commande_passee', `commande_passee:${c.id}`, String(p?.nomBase || p?.nom || '').slice(0, 40), casiersEtBouteilles(q * (p?.taille || 1), p?.taille || 1, p?.unite).slice(0, 40)))
    } else {
      sorties.push(fait('commande_passee', `commande_passee:${c.id}`, `${lignes.length} produits`, ''))
    }
  }

  // 2) une dépense élevée vient d'être notée
  if (seuilDepense > 0) {
    const vues = new Set((avant.depenses || []).map((d) => d.id))
    for (const d of apres.depenses || []) {
      if (!vues.has(d.id) && !d.annulee && d.montant >= seuilDepense) sorties.push(fait('depense_elevee', `depense:${d.id}`, d.label, d.montant))
    }
  }

  // 3) un tiroir a été compté et ne tombe pas juste ; un caissier a clôturé sa caisse
  // Un compte qui ne voit que sa caisse (vue restreinte) a un seul tiroir, le sien ; le promoteur les voit tous. Même clé des deux côtés : pas de doublon.
  const tiroirs = (e) => (e.caisseId ? { [e.caisseId]: e.caisse } : { '': e.caisse, ...(e.caissesC || {}) })
  const tAvant = tiroirs(avant)
  for (const [k, t] of Object.entries(tiroirs(apres))) {
    const av = tAvant[k]
    const c = t?.comptage, cl = t?.cloture
    const prenom = k ? prenomCaissier(apres, k).replace(/\|/g, ' ').slice(0, 14) : ''
    const clotureNouvelle = !!cl && cl.le !== av?.cloture?.le
    if (k && clotureNouvelle) sorties.push(fait('caisse_cloturee', `caisse_cloturee:${k}:${cl.le}`, prenom, cl.ecart || 0))
    // le comptage de la clôture est déjà dit par « caisse_cloturee » : on ne le répète pas
    else if (c && c.le !== av?.comptage?.le && c.ecart && c.le !== cl?.le) sorties.push(fait('ecart_caisse', k ? `ecart_caisse:${k}:${c.le}` : `ecart_caisse:${c.le}`, prenom, c.ecart))
  }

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
  // Les retours marqués `silencieux` (retrait par erreur de saisie du caissier) ne préviennent PAS le promoteur.
  const retoursVus = new Set((avant.journal || []).flatMap((c) => (c.retours || []).map((r) => r.id)))
  const nomProduit = new Map((apres.produits || []).map((p) => [p.id, p.nom]))
  for (const c of apres.journal || []) {
    for (const r of c.retours || []) {
      if (retoursVus.has(r.id) || !(r.valeur > 0) || r.silencieux) continue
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
