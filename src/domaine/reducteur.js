// Les règles du bar : chaque geste (PRISE, ENCAISSER, CLÔTURER...) transforme l’état. Pur : pas de React, pas de réseau, pas de stockage.
import { copie, etatDepart, etatVide } from './etat.js'
import { verifierEtat } from './sauvegarde.js'
import { PLAFOND, auTiroir, proprioDe, prisePourCaisse, nomPose, prendreCaisse, prendreCompte, avecTiroir, caisseCle, caisseFermeePar, caissierDe, nomCaissier, tiroirDe, directDe, estFeminin, posteValide, ajouterTraces, annulerCaisseLiee, appliquerRetours, avecToast, clientPourArdoise, detailCaisse, duClient, ecartOuvert, entier, indiceCourbe, jourDe, maintenant, marque, marquerArdoise, marquerPersonnel, montantOk, motifOk, prixEffectif, produit, resteDe, resteFacture, serveurDe, sid, suiteRetour, totalPanier, vendable, vivante } from './outils.js'
import { calculer } from './calcul.js'
import { GELEES, toucheLeTiroir } from './droits.js'
import { cleTable, fcfa, isoJour, libelleJour, MODES_LIES } from '../utils'
import { logoValide } from './logo.js'
import { ligneCharge, libelleMois, moisAvantCle, moisDe, moisValide } from './charges.js'
import { OUVRENT_SOIREE, jourActivite } from './journee.js'
import { COURBE_DEPART, DEPART, PAIEMENTS } from '../data'

// ---- La journée clôturée : une photo complète, qui ne bouge plus (sauf par une correction tracée) ----
export const bilanDe = (c) => ({
  vendu: c.totalVendu, momo: c.momoRecu, cout: c.coutMarchandises, depenses: c.totalDepenses, benefice: c.benefice,
  manque: c.especesARecevoir + c.totalImpayes + c.totalAEncaisser,
  ardoiseVendue: c.ardoiseVendue, ardoiseRecue: c.ardoiseRecue, tiroirAttendu: c.caisse.attendu, tiroirCompte: c.caisse.comptage?.compte ?? null,
})
export function photoSoiree(etat, a, ancienne, auto = false) {
  const c = calculer(etat, maintenant(jourDe(a)))
  const d = jourDe(a)
  // D14 : la journée porte le nom de son jour d'OUVERTURE (ce qui se passe avant 6 h du matin compte pour la veille)
  const dj = etat.ouvertLe ? jourActivite(etat.ouvertLe) : d
  return {
    id: ancienne?.id || sid(a),
    iso: ancienne?.iso || isoJour(dj),
    mois: ancienne?.mois ?? dj.getMonth(),
    date: ancienne?.date || libelleJour(dj),
    clotureLe: ancienne?.clotureLe ?? a.le,
    clotureHeure: ancienne?.clotureHeure ?? a.heure,
    nomBar: etat.nomBar,
    auto: ancienne ? (ancienne.auto || false) : auto,
    corrigee: !!ancienne?.corrigee,
    corrections: ancienne?.corrections || [],
    annexes: ancienne?.annexes || null,
    bilan: bilanDe(c),
    detail: {
      serveurs: copie(etat.serveurs),
      produits: etat.produits.map(({ id, nom, prix, achat, taille, categorie }) => ({ id, nom, prix, achat, taille, categorie })),
      ventes: copie(etat.ventes),
      journal: copie(etat.journal),
      depenses: copie(etat.depenses),
      momo: copie(etat.momo),
      momoControle: copie(etat.momoControle),
      caisse: copie(etat.caisse),
      caissesC: copie(etat.caissesC || {}),
      ardoise: copie(etat.ardoise.filter((l) => l.ceSoir)),
      courbe: copie(etat.courbe),
      releves: copie(etat.releves || []),
      presence: Object.fromEntries(c.lignes.map((l) => [l.id, c.personnel[l.id]?.present ?? false])),
      lignes: c.lignesVente.map(({ id, nom, vendu, espece, momo, remis, direct, doit, impayes, ardoise, aEncaisser }) => ({ id, nom, vendu, espece, momo, remis, direct, doit, impayes, ardoise, aEncaisser })),
    },
  }
}
// l'archive : une ligne par journée gardée (plus les lignes des anciennes copies, qui n'ont pas de détail derrière elles)
export const lignesArchive = (soirees) => soirees.map((s) => ({ soireeId: s.id, iso: s.iso, mois: s.mois, date: s.date, vendu: s.bilan.vendu, momo: s.bilan.momo, cout: s.bilan.cout, depenses: s.bilan.depenses, benefice: s.bilan.benefice, manque: s.bilan.manque, corrigee: !!s.corrigee }))
export const reconstruireArchive = (etat, soirees) => [...(etat.archive || []).filter((x) => x.ancienne), ...lignesArchive(soirees)].sort((x, y) => x.iso.localeCompare(y.iso))
// une ligne par JOUR (deux journées le même jour s'additionnent), pour les Rapports
export function joursArchive(archive) {
  const par = new Map()
  for (const x of archive || []) {
    const j = par.get(x.iso)
    if (!j) par.set(x.iso, { iso: x.iso, mois: x.mois, date: x.date, vendu: x.vendu, momo: x.momo, cout: x.cout, depenses: x.depenses, benefice: x.benefice, manque: x.manque, corrigee: !!x.corrigee })
    else for (const k of ['vendu', 'momo', 'cout', 'depenses', 'benefice', 'manque']) { j[k] += x[k]; j.corrigee = j.corrigee || !!x.corrigee }
  }
  return [...par.values()].sort((x, y) => x.iso.localeCompare(y.iso))
}

export function cloturer(etat, a, auto) {
  const journal = etat.journal.map((c) => (c.statut === 'ouverte' ? { ...c, statut: 'impayee' } : c))
  let e = { ...etat, cloture: true, journal }
  // vrai bar : la journée est gardée en entier, et sa ligne d'archive en découle
  if (e.reel) {
    const soiree = photoSoiree(e, a, null, auto)
    const soirees = [...(e.soirees || []), soiree]
    e = { ...e, soirees, soireeId: soiree.id, archive: reconstruireArchive(e, soirees) }
    e = ajouterTraces(e, a, { genre: 'decision', objet: 'clôture', label: `Journée du ${soiree.date} clôturée${auto === 'coupure' ? ' automatiquement à 6 h du matin (personne ne l’avait clôturée)' : auto ? ' (automatiquement, avant la nouvelle journée)' : ''}`, motif: '', ref: soiree.id, montant: soiree.bilan.benefice })
  }
  return e
}
export function fermerCorrection(etat, a, avecMessage) {
  const corr = etat.correction
  if (!corr) return etat
  const ancienne = (etat.soirees || []).find((s) => s.id === etat.soireeId)
  // les commandes rouvertes pendant la correction repartent en « impayées », comme à la clôture
  let e = { ...etat, correction: null, journal: etat.journal.map((c) => (c.statut === 'ouverte' ? { ...c, statut: 'impayee' } : c)) }
  if (!ancienne) return e
  const nouvelle = photoSoiree(e, a, ancienne)
  if (JSON.stringify(nouvelle.detail) === JSON.stringify(ancienne.detail)) return avecMessage ? avecToast(e, 'Correction terminée : rien n’a changé.', 'info') : e
  const entree = { id: corr.id, le: corr.le, heure: corr.heure, motif: corr.motif, termineLe: a.le, avant: ancienne.bilan, apres: nouvelle.bilan, detailAvant: ancienne.detail }
  const soiree = { ...nouvelle, corrigee: true, corrections: [...ancienne.corrections, entree] }
  const soirees = e.soirees.map((s) => (s.id === soiree.id ? soiree : s))
  e = { ...e, soirees, archive: reconstruireArchive(e, soirees) }
  e = ajouterTraces(e, a, { genre: 'correction', objet: 'journée clôturée', label: `Journée du ${soiree.date} corrigée : bénéfice ${fcfa(ancienne.bilan.benefice)} → ${fcfa(soiree.bilan.benefice)}`, motif: corr.motif, ref: soiree.id, montant: soiree.bilan.benefice - ancienne.bilan.benefice, avant: ancienne.bilan, apres: soiree.bilan })
  return avecMessage ? avecToast(e, 'Correction enregistrée. Le rapport de cette journée est marqué « corrigé après clôture ».', 'ok') : e
}

// les gestes d'écran : rien à garder en mémoire, les rejouer ne change rien
export const GESTES_ECRAN = new Set(['SET_QTE', 'RETIRER_DU_PANIER', 'SET_TABLE', 'VIDER_PANIER', 'CHOISIR_SERVEUR', 'FIN_INTRO', 'OUVRIR_OFFRE', 'FERMER_OFFRE', 'TOAST', 'FERMER_TOAST', 'FERMER_SUCCES', 'COPIE_FAITE', 'MOYEN', 'REGLAGE', 'PRESENCE', 'MOMO_CONTROLE'])
export const MAX_OPS = 400
export const SANS_EFFET = new Set(['toast', 'seqToast', 'attention'])
// vrai si le geste a changé autre chose qu'un message à l'écran
export function achange(x, y) {
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!SANS_EFFET.has(k) && x[k] !== y[k]) return true
  return false
}

// L'entrée du réducteur : le geste a déjà son identifiant (opId) et sa date (le), posés avant d'arriver ici.
export function reducteur(etat, a0) {
  let a = a0
  let base = etat
  // un geste sans identifiant (ancien code, test) en reçoit un, dérivé de l'état : toujours le même pour le même état
  if (!a.opId) { a = { ...a0, opId: `auto${etat.seq || 0}` }; base = { ...etat, seq: (etat.seq || 0) + 1 } }
  const memorise = !GESTES_ECRAN.has(a.type)
  // le même geste reçu deux fois (nouvel essai, double appui) ne fait rien la deuxième fois
  if (memorise && (base.opsFaites || []).includes(a.opId)) return etat
  if (base.cloture && !base.correction && (GELEES.has(a.type) || toucheLeTiroir(a))) {
    return avecToast(base, base.reel ? 'La journée est clôturée : elle ne bouge plus. Pour la corriger, ouvre une correction dans Le Point. Sinon, lance la nouvelle journée.' : 'La journée est clôturée. Lance une nouvelle journée.', 'erreur')
  }
  // Plusieurs caissiers : une caisse clôturée est figée (plus de prise, d'encaissement ni de mouvement pour ses serveurs)
  const figee = caisseFermeePar(base, a)
  if (figee) return avecToast(base, `La caisse de ${nomCaissier(base, figee)} est clôturée. Pour la rouvrir, demande au promoteur.`, 'erreur')
  let apres = reducteurMetier(base, a)
  if (apres === base) return base
  // D14 : la journée s'ouvre au premier geste qui compte vraiment (une vente, une dépense, un mouvement d'argent)
  if (base.reel && !apres.cloture && !apres.ouvertLe && OUVRENT_SOIREE.has(a.type) && achange(base, apres)) apres = { ...apres, ouvertLe: a.le }
  // un refus ou un geste sans effet (seul un message change) n'est pas une opération faite : on ne le mémorise pas
  if (!memorise || !achange(base, apres)) return apres
  return { ...apres, opsFaites: [a.opId, ...(apres.opsFaites || [])].slice(0, MAX_OPS) }
}

export function reducteurMetier(etat, a) {
  switch (a.type) {
    // ---------- Caisse ----------
    // La quantité d'un produit s'ÉCRIT directement dans la commande
    case 'SET_QTE': {
      if (etat.cloture) return avecToast(etat, 'La journée est clôturée.', 'erreur')
      if (!etat.serveurId) {
        return { ...avecToast(etat, "Choisis d'abord qui sert cette commande.", 'erreur'), attention: etat.attention + 1 }
      }
      const p = produit(etat, a.id)
      let q = Math.max(0, Math.floor(a.qte) || 0)
      // Pas de stock, pas de vente (décision du gérant). On ramène la quantité à ce qui reste et on le dit.
      const dispo = vendable(etat, p, etat.panier)
      let refus = null
      if (q > dispo) {
        const ecart = ecartOuvert(etat, p.id) < 0 ? ' Un écart de stock est à régler dans l’onglet Stock.' : ''
        refus = dispo === 0
          ? `${p.nom} : épuisé. Entre le stock reçu dans l’onglet Stock pour pouvoir en vendre.${ecart}`
          : `${p.nom} : il n’en reste que ${dispo}. Quantité ramenée à ${dispo}.${ecart}`
        q = dispo
      }
      const panier = { ...etat.panier }
      if (q === 0) delete panier[a.id]
      else panier[a.id] = q
      return refus ? avecToast({ ...etat, panier }, refus, 'erreur') : { ...etat, panier }
    }
    case 'RETIRER_DU_PANIER': {
      const panier = { ...etat.panier }
      if ((panier[a.id] || 0) <= 1) delete panier[a.id]
      else panier[a.id] -= 1
      return { ...etat, panier }
    }
    case 'SET_TABLE':
      return { ...etat, table: String(a.table).slice(0, 30) }
    case 'ORDER_TABLE': {
      const journal = etat.journal.map((c) => (c.id === a.id && c.statut === 'ouverte' ? { ...c, table: String(a.table).trim().slice(0, 30) } : c))
      return avecToast({ ...etat, journal }, a.table.trim() ? `Table : ${a.table.trim()}.` : 'Table retirée.', 'ok')
    }
    case 'VIDER_PANIER':
      return { ...etat, panier: {} }
    case 'CHOISIR_SERVEUR': {
      if (etat.ventes[a.id]?.fin) return avecToast(etat, `Le service de ${serveurDe(etat, a.id).nom} est terminé.`, 'erreur')
      return { ...etat, serveurId: a.id }
    }

    // Le serveur vient prendre : la commande reste OUVERTE jusqu'à ce que le client paie
    case 'PRISE': {
      if (etat.cloture) return avecToast(etat, 'La journée est clôturée. Lance une nouvelle journée.', 'erreur')
      // Une prise peut porter elle-même son panier, son serveur et sa table (c'est ce qui est gardé dans le journal d'opérations
      // et rejoué plus tard). Sans ces champs, on prend ce qui est à l'écran, comme avant.
      const panier = a.panier ?? etat.panier
      const serveurId = a.serveurId ?? etat.serveurId
      const tableSaisie = a.table ?? etat.table
      if (!serveurId) {
        return { ...avecToast(etat, "Choisis d'abord quel serveur vient prendre.", 'erreur'), attention: etat.attention + 1 }
      }
      if (a.panier && !(panier && typeof panier === 'object' && Object.entries(panier).every(([pid, q]) => produit(etat, pid) && Number.isInteger(q) && q > 0 && q <= 999))) {
        return avecToast(etat, 'Cette prise contient un produit ou une quantité qui n’existe pas.', 'erreur')
      }
      if (!serveurDe(etat, serveurId)) return avecToast(etat, 'Ce serveur n’existe pas.', 'erreur')
      const now = maintenant(jourDe(a))
      const total = totalPanier({ ...etat, panier }, now)
      if (total === 0) return avecToast(etat, 'Écris la quantité de chaque produit.', 'erreur')
      // le stock a pu changer depuis la saisie : on revérifie avant de noter la prise
      for (const [pid, q] of Object.entries(panier)) {
        const p = produit(etat, pid)
        const dispo = vendable(etat, p, panier)
        if (q > dispo) return avecToast(etat, `${p.nom} : il n’en reste que ${dispo}. Baisse la quantité, la prise n’est pas notée.`, 'erreur')
      }
      const serveur = serveurDe(etat, serveurId)
      const ventes = copie(etat.ventes)
      const v = ventes[serveur.id]
      for (const [id, q] of Object.entries(panier)) v.qte[id] = (v.qte[id] || 0) + q
      const id = sid(a)
      const px = {}
      const promo = {}
      for (const pid of Object.keys(panier)) {
        const e = prixEffectif(etat, pid, now)
        px[pid] = e.prix
        if (e.promo) promo[pid] = e.promo
      }
      return avecToast({
        ...etat,
        ventes,
        panier: {},
        serveurId: null, // chaque prise demande son serveur
        table: '',
        mouvements: [{ id: sid(a, 'm'), type: 'sortie', ticketId: id, serveurId: serveur.id, lignes: { ...panier }, heure: a.heure, le: a.le }, ...etat.mouvements],
        journal: [{ id, num: etat.journal.length + 1, le: a.le, table: (tableSaisie || '').trim(), serveurId: serveur.id, serveur: serveur.nom, lignes: { ...panier }, px, promo, total, paiement: null, momo: false, heure: a.heure, h: null, statut: 'ouverte', ...(caisseCle(a) ? { proprio: caisseCle(a), ...(nomPose(a) ? { proprioNom: nomPose(a) } : {}) } : prendreCompte(a, {})) }, ...etat.journal],
      }, `Prise de ${serveur.nom}${(tableSaisie || '').trim() ? ` (${tableSaisie.trim()})` : ''} notée : ${fcfa(total)} à encaisser.`, 'ok')
    }

    // Le client paie. Il n'a peut-être pas bu tout ce qu'il a pris : on retire ce qu'il rend, puis on encaisse le reste.
    case 'ENCAISSER_COMMANDE': {
      const c = etat.journal.find((x) => x.id === a.id)
      if (!c || c.statut !== 'ouverte') return etat
      const r = appliquerRetours(etat, c, a.retours)
      const vide = Object.keys(r.lignes).length === 0
      const mouvements = r.valeur > 0 ? [{ id: sid(a, 'r'), type: 'retour', serveurId: c.serveurId, lignes: r.rendus, heure: a.heure, le: a.le }, ...etat.mouvements] : etat.mouvements
      // le ticket d'origine reste lisible : ce que le client a rendu s'ajoute, ne remplace pas
      const suite = r.valeur > 0 ? suiteRetour(c, r, a) : {}
      if (vide) {
        const journal = etat.journal.map((x) => (x.id === c.id ? { ...x, ...suite, lignes: {}, total: 0, statut: 'annulee' } : x))
        return avecToast({ ...etat, ventes: r.ventes, journal, mouvements }, `Tout est retourné : la commande de ${c.serveur} est annulée.`, 'info')
      }
      const surArdoise = a.paiementId === 'ardoise'
      const cl = surArdoise ? clientPourArdoise(etat, a, r.total) : null
      if (cl?.erreur) return avecToast(etat, cl.erreur, 'erreur')
      const pay = surArdoise ? { nom: 'Ardoise', momo: false } : PAIEMENTS.find((p) => p.id === a.paiementId) || PAIEMENTS[0]
      const ventes = r.ventes
      if (surArdoise) ventes[c.serveurId].ardoise = (ventes[c.serveurId].ardoise || 0) + r.total
      else ventes[c.serveurId][pay.momo ? 'momo' : 'espece'] += r.total
      const h = indiceCourbe(etat.courbe, a.heure)
      const courbe = surArdoise ? etat.courbe : etat.courbe.map((x, i) => (i === h ? { ...x, v: x.v + r.total } : x))
      const journal = etat.journal.map((x) => (x.id === c.id ? { ...x, ...suite, lignes: r.lignes, total: r.total, statut: 'payee', paiement: pay.nom, momo: pay.momo, ardoise: cl?.clientId || null, heurePaiement: a.heure, lePaiement: a.le, h, ...auTiroir(a, surArdoise, pay, caisseCle(a) || caissierDe(etat, c.serveurId)), ...prendreCaisse(a, x), ...prendreCompte(a, x) } : x))
      const ardoise = surArdoise ? [{ id: sid(a, 'a'), clientId: cl.clientId, type: 'dette', montant: r.total, note: c.table || `Prise n°${c.num ?? c.id} de ${c.serveur}`, heure: a.heure, le: a.le, ticketIds: [c.id], ceSoir: true }, ...etat.ardoise] : etat.ardoise
      const retourne = Object.entries(r.rendus).map(([pid, n]) => `${n} ${produit(etat, pid).nom}`).join(', ')
      const momo = pay.momo
        ? [{ id: sid(a, 'm'), operateur: pay.id, reference: (a.reference || '').trim().slice(0, 30), heure: a.heure, le: a.le, statut: 'attendu', libelle: c.table || c.serveur, ticketParts: [{ ticketId: c.id, serveurId: c.serveurId, montant: r.total }] }, ...etat.momo]
        : etat.momo
      return { ...etat, ventes, courbe, journal, mouvements, momo, ardoise, clients: cl?.clients ?? etat.clients, succes: { id: sid(a, 's'), total: r.total, serveur: c.serveur, paiement: surArdoise ? `ardoise de ${cl.nom}` : pay.nom, retourne } }
    }

    // Le client de la table paie tout d'un coup : toutes les prises ouvertes de la table sont encaissées
    case 'ENCAISSER_TABLE': {
      const ouvertes = etat.journal.filter((c) => c.statut === 'ouverte' && (cleTable(c.table) || '_sans') === a.cle && prisePourCaisse(etat, c, caisseCle(a)))
      if (ouvertes.length === 0) return etat
      const surArdoise = a.paiementId === 'ardoise'
      const totalTable = ouvertes.reduce((t, c) => t + c.total, 0)
      const cl = surArdoise ? clientPourArdoise(etat, a, totalTable) : null
      if (cl?.erreur) return avecToast(etat, cl.erreur, 'erreur')
      const pay = surArdoise ? { nom: 'Ardoise', momo: false } : PAIEMENTS.find((p) => p.id === a.paiementId) || PAIEMENTS[0]
      const ventes = copie(etat.ventes)
      let total = 0
      for (const c of ouvertes) {
        if (surArdoise) ventes[c.serveurId].ardoise = (ventes[c.serveurId].ardoise || 0) + c.total
        else ventes[c.serveurId][pay.momo ? 'momo' : 'espece'] += c.total
        total += c.total
      }
      const h = indiceCourbe(etat.courbe, a.heure)
      const courbe = surArdoise ? etat.courbe : etat.courbe.map((x, i) => (i === h ? { ...x, v: x.v + total } : x))
      const ids = new Set(ouvertes.map((c) => c.id))
      const journal = etat.journal.map((x) => (ids.has(x.id) ? { ...x, statut: 'payee', paiement: pay.nom, momo: pay.momo, ardoise: cl?.clientId || null, heurePaiement: a.heure, lePaiement: a.le, h, ...auTiroir(a, surArdoise, pay, caisseCle(a) || caissierDe(etat, x.serveurId)), ...prendreCaisse(a, x), ...prendreCompte(a, x) } : x))
      const ardoise = surArdoise ? [{ id: sid(a, 'a'), clientId: cl.clientId, type: 'dette', montant: total, note: ouvertes[0].table || 'Table', heure: a.heure, le: a.le, ticketIds: ouvertes.map((c) => c.id), ceSoir: true }, ...etat.ardoise] : etat.ardoise
      const momo = pay.momo
        ? [{ id: sid(a, 'm'), operateur: pay.id, reference: (a.reference || '').trim().slice(0, 30), heure: a.heure, le: a.le, statut: 'attendu', libelle: ouvertes[0].table || 'Table', ticketParts: ouvertes.map((c) => ({ ticketId: c.id, serveurId: c.serveurId, montant: c.total })) }, ...etat.momo]
        : etat.momo
      return { ...etat, ventes, courbe, journal, momo, ardoise, clients: cl?.clients ?? etat.clients, succes: { id: sid(a, 's'), total, serveur: ouvertes[0].table || 'Table', paiement: surArdoise ? `ardoise de ${cl.nom}` : pay.nom } }
    }

    // Retour de boissons sans encaisser (le client change d'avis en cours de journée)
    case 'RETOUR_COMMANDE': {
      const c = etat.journal.find((x) => x.id === a.id)
      if (!c || c.statut !== 'ouverte') return etat
      const r = appliquerRetours(etat, c, a.retours)
      if (!r.valeur) return avecToast(etat, 'Écris la quantité retournée.', 'erreur')
      const vide = Object.keys(r.lignes).length === 0
      const journal = etat.journal.map((x) => (x.id === c.id ? { ...x, ...suiteRetour(c, r, a), lignes: r.lignes, total: r.total, statut: vide ? 'annulee' : 'ouverte' } : x))
      const mouvements = [{ id: sid(a, 'r'), type: 'retour', serveurId: c.serveurId, lignes: r.rendus, heure: a.heure, le: a.le }, ...etat.mouvements]
      return avecToast({ ...etat, ventes: r.ventes, journal, mouvements }, vide ? `Tout est retourné : la commande de ${c.serveur} est annulée.` : `Retour noté : ${fcfa(r.valeur)} en moins sur la commande de ${c.serveur}.`, 'ok')
    }
    case 'ANNULER_COMMANDE': {
      const c = etat.journal.find((x) => x.id === a.id)
      if (!c || c.statut !== 'ouverte') return etat
      const ventes = copie(etat.ventes)
      for (const [pid, q] of Object.entries(c.lignes)) ventes[c.serveurId].qte[pid] = (ventes[c.serveurId].qte[pid] || 0) - q
      const journal = etat.journal.map((x) => (x.id === c.id ? { ...x, statut: 'annulee', annulation: marque(a, a.motif) } : x))
      const mouvements = [{ id: sid(a, 'r'), type: 'retour', serveurId: c.serveurId, lignes: { ...c.lignes }, heure: a.heure, le: a.le }, ...etat.mouvements]
      return avecToast({ ...etat, ventes, journal, mouvements }, `Commande de ${c.serveur} annulée : les boissons reviennent au stock.`, 'info')
    }
    // Annuler une vente déjà payée (le client est remboursé). La vente reste dans le journal, marquée « annulée », avec son motif.
    case 'ANNULER_VENTE': {
      const e = etat.journal.find((x) => x.id === a.id)
      if (!e || e.statut !== 'payee') return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules cette vente.', 'erreur')
      const ventes = copie(etat.ventes)
      const v = ventes[e.serveurId]
      const rec = e.momo ? etat.momo.find((m) => m.ticketParts.some((p) => p.ticketId === e.id && !p.annulee)) : null
      // un paiement MoMo introuvable a déjà été transformé en dette en espèces
      if (e.ardoise) v.ardoise = (v.ardoise || 0) - e.total
      else v[e.momo && rec?.statut !== 'introuvable' ? 'momo' : 'espece'] -= e.total
      for (const [pid, q] of Object.entries(e.lignes)) v.qte[pid] = (v.qte[pid] || 0) - q
      const courbe = e.ardoise ? etat.courbe : etat.courbe.map((c, i) => (i === e.h ? { ...c, v: Math.max(0, c.v - e.total) } : c))
      // la dette notée sur l'ardoise n'est pas effacée : une ligne « vente annulée » la compense.
      // Si le client avait déjà payé une partie, le total devient négatif : c'est un avoir, il se voit.
      const dette = e.ardoise ? etat.ardoise.find((l) => l.type === 'dette' && l.ticketIds?.includes(e.id) && vivante(l)) : null
      const ardoise = dette ? [{ id: sid(a, 'a'), clientId: dette.clientId, type: 'annulation', montant: e.total, note: `Vente annulée : ${motif}`, ref: dette.id, ticketIds: [e.id], heure: a.heure, le: a.le, ceSoir: true }, ...etat.ardoise] : etat.ardoise
      const journal = etat.journal.map((x) => (x.id === a.id ? { ...x, statut: 'annulee', annulation: marque(a, motif) } : x))
      // le paiement MoMo garde ses lignes d'origine, la part de cette vente est marquée annulée
      const momo = rec
        ? etat.momo.map((m) => {
            if (m !== rec) return m
            const ticketParts = m.ticketParts.map((p) => (p.ticketId === e.id ? { ...p, annulee: true } : p))
            return { ...m, ticketParts, statut: ticketParts.every((p) => p.annulee) ? 'annule' : m.statut }
          })
        : etat.momo
      const apres = ajouterTraces({ ...etat, ventes, courbe, journal, momo, ardoise }, a, { genre: 'annulation', objet: 'vente', label: `Vente de ${fcfa(e.total)} (${e.serveur}, ${e.paiement || ''})`, montant: e.total, motif, ref: e.id, avant: { statut: 'payee', paiement: e.paiement, lignes: e.lignes, total: e.total, heure: e.heure } })
      return avecToast(apres, `Vente de ${fcfa(e.total)} annulée.`, 'info')
    }

    // Démo : 17 serveurs de plus, chacun avec ses prises (la plupart encaissées, quelques-unes en attente)
    case 'SIMULER_EQUIPE': {
      if (etat.serveurs.length >= 15) return avecToast(etat, "L'équipe de démonstration est déjà là.", 'info')
      const NOMS = ['Fatou', 'Ibrahim', 'Adjoa', 'Sèna', 'Codjo', 'Rosine', 'Yves', 'Pélagie', 'Gildas', 'Nadège', 'Armand', 'Carine', 'Moïse', 'Flora', 'Kossi', 'Estelle', 'Rodrigue']
      let graine = 7
      const rnd = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648
      const serveurs = [...etat.serveurs]
      const ventes = copie(etat.ventes)
      const courbe = copie(etat.courbe)
      const journal = [...etat.journal]
      const stock = copie(etat.stock)
      const ajoutes = {}
      NOMS.forEach((nom, i) => {
        const id = `d${i}`
        serveurs.push({ id, nom, role: i % 3 === 1 ? 'serveuse' : 'serveur' })
        ventes[id] = { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {} }
        const n = 7 + Math.floor(rnd() * 6)
        const nbOuvertes = 1 + Math.floor(rnd() * 3)
        for (let k = 0; k < n; k++) {
          const lignes = {}
          const nb = 1 + Math.floor(rnd() * 3)
          for (let j = 0; j < nb; j++) {
            const actifs = etat.produits.filter((x) => x.actif)
            const p = actifs[Math.floor(rnd() * actifs.length)]
            lignes[p.id] = (lignes[p.id] || 0) + (p.stockId ? 1 + Math.floor(rnd() * 6) : 1 + Math.floor(rnd() * 3))
          }
          const total = Object.entries(lignes).reduce((t, [pid, q]) => t + q * produit(etat, pid).prix, 0)
          const minutes = 19 * 60 + Math.floor((k / n) * 330)
          const heure = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
          const h = Math.min(5, Math.floor((minutes - 19 * 60) / 60))
          const ouverte = k >= n - nbOuvertes
          const momo = !ouverte && rnd() < 0.3
          for (const [pid, q] of Object.entries(lignes)) {
            ventes[id].qte[pid] = (ventes[id].qte[pid] || 0) + q
            ajoutes[pid] = (ajoutes[pid] || 0) + q
          }
          if (!ouverte) {
            ventes[id][momo ? 'momo' : 'espece'] += total
            courbe[h].v += total
          }
          journal.push({ id: sid(a, `j${i}_${k}`), num: journal.length + 1, le: a.le, serveurId: id, serveur: nom, lignes, total, paiement: ouverte ? null : momo ? 'MTN MoMo' : 'Espèces', momo, heure, heurePaiement: ouverte ? undefined : heure, h: ouverte ? null : h, statut: ouverte ? 'ouverte' : 'payee' })
        }
      })
      const mouvements = [...etat.mouvements]
      for (const p of etat.produits.filter((x) => x.stockId && x.actif)) {
        const plus = (ajoutes[p.id] || 0) + 2 * (p.taille || 1)
        stock[p.stockId] = { recu: (stock[p.stockId]?.recu ?? 0) + plus }
        mouvements.unshift({ id: sid(a, `rc${p.id}`), type: 'reception', produitId: p.id, n: plus, heure: '08:20', le: a.le })
      }
      return avecToast({ ...etat, serveurs, ventes, courbe, journal, stock, mouvements }, `${NOMS.length} serveurs de démonstration ajoutés.`, 'ok')
    }

    // ---------- Équipe ----------
    case 'AJOUTER_SERVEUR': {
      const nom = (a.nom || '').trim().slice(0, 40)
      if (!nom) return avecToast(etat, 'Écris le nom.', 'erreur')
      const id = sid(a)
      const role = posteValide(a.role)
      const poste = role === 'autre' ? String(a.poste || '').trim().slice(0, 30) : ''
      if (role === 'autre' && !poste) return avecToast(etat, 'Écris son poste (ex : barman).', 'erreur')
      const serveur = poste ? { id, nom, role, poste } : { id, nom, role }
      // Plusieurs caissiers : le serveur peut naître déjà attribué à un caissier (son compte + son nom pour l'affichage)
      if (typeof a.caissier === 'string' && a.caissier) { serveur.caissier = a.caissier.slice(0, 64); serveur.caissierNom = String(a.caissierNom || '').trim().slice(0, 60) }
      const ventes = { ...etat.ventes, [id]: { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {} } }
      return avecToast({ ...etat, serveurs: [...etat.serveurs, serveur], ventes, personnel: { ...etat.personnel, [id]: { salaire: null, jours: 0, ecartDecision: null, mouvements: [] } } }, `${nom} ajouté${estFeminin(role) ? 'e' : ''}.`, 'ok')
    }
    // Plusieurs caissiers : à quel caissier ce serveur remet-il son argent ? (caissier vide = personne : le serveur n'est plus attribué)
    case 'AFFECTER_CAISSIER': {
      const s = serveurDe(etat, a.id)
      if (!s) return avecToast(etat, 'Ce serveur n’existe pas.', 'erreur')
      const caissier = typeof a.caissier === 'string' ? a.caissier.slice(0, 64) : ''
      const suite = { ...s }
      delete suite.caissier
      delete suite.caissierNom
      if (caissier) { suite.caissier = caissier; suite.caissierNom = String(a.caissierNom || '').trim().slice(0, 60) }
      return avecToast({ ...etat, serveurs: etat.serveurs.map((x) => (x.id === s.id ? suite : x)) }, caissier ? `${s.nom} est attribué${estFeminin(s.role) ? 'e' : ''} à ${suite.caissierNom || 'ce caissier'}.` : `${s.nom} n’a plus de caissier.`, 'ok')
    }
    case 'REMISE': {
      const montant = montantOk(a.montant)
      if (!montant) return avecToast(etat, 'Écris la somme que tu as reçue.', 'erreur')
      const v = etat.ventes[a.id]
      if (!v) return etat
      const nom = serveurDe(etat, a.id).nom
      const attendu = v.espece - v.remis - directDe(etat, a.id)
      const ventes = copie(etat.ventes)
      ventes[a.id].remis += montant
      ventes[a.id].remises.push({ id: sid(a, 'r'), montant, heure: a.heure, le: a.le })
      const diff = montant - attendu
      const msg =
        diff === 0 ? [`Compte bon : ${nom} a tout remis.`, 'ok'] :
        diff < 0 ? [`Manque de ${fcfa(-diff)} chez ${nom}.`, 'erreur'] :
        [`Excédent de ${fcfa(diff)} remis par ${nom}.`, 'info']
      return avecToast({ ...etat, ventes }, msg[0], msg[1])
    }
    // La remise annulée reste dans la liste, barrée, avec son motif
    case 'ANNULER_REMISE': {
      if (!etat.ventes[a.id]) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules cette remise.', 'erreur')
      const ventes = copie(etat.ventes)
      const liste = ventes[a.id].remises
      let i = liste.length - 1
      while (i >= 0 && liste[i].annulee) i--
      if (i < 0) return etat
      const r = liste[i]
      liste[i] = { ...r, annulee: marque(a, motif) }
      ventes[a.id].remis -= r.montant
      const apres = ajouterTraces({ ...etat, ventes }, a, { genre: 'annulation', objet: 'remise', label: `Remise de ${fcfa(r.montant)} de ${serveurDe(etat, a.id).nom}`, montant: r.montant, motif, ref: r.id || null, avant: { montant: r.montant, heure: r.heure } })
      return avecToast(apres, 'Dernière remise annulée.', 'info')
    }
    case 'FIN_SERVICE': {
      if (!etat.ventes[a.id]) return etat
      const ventes = copie(etat.ventes)
      // on ne garde pas les écarts : ils se calculent en direct (un chiffre figé devient faux dès qu'une remise change)
      ventes[a.id].fin = { heure: a.heure, le: a.le }
      const journal = etat.journal.map((c) => (c.serveurId === a.id && c.statut === 'ouverte' ? { ...c, statut: 'impayee' } : c))
      return avecToast({ ...etat, ventes, journal, serveurId: etat.serveurId === a.id ? null : etat.serveurId }, `Service de ${serveurDe(etat, a.id).nom} terminé.`, 'ok')
    }
    case 'ROUVRIR_SERVICE': {
      const ventes = copie(etat.ventes)
      ventes[a.id].fin = null
      const journal = etat.journal.map((c) => (c.serveurId === a.id && c.statut === 'impayee' ? { ...c, statut: 'ouverte' } : c))
      return avecToast({ ...etat, ventes, journal }, 'Service rouvert.', 'info')
    }

    // ---------- Stock ----------
    case 'AJOUTER_CASIERS': {
      const p = produit(etat, a.id)
      // des casiers entiers, et/ou des bouteilles seules en plus (2 casiers et 8 bouteilles) : `plus` compte dans la plus petite unité
      const casiers = Math.max(0, entier(a.casiers))
      const plus = (p?.taille || 1) > 1 ? Math.max(0, entier(a.plus)) : 0
      if (!p || casiers + plus <= 0 || casiers > 100000 || plus > 100000) return avecToast(etat, 'Écris combien tu as reçu.', 'erreur')
      const unites = casiers * (p.taille || 1) + plus
      const stock = copie(etat.stock)
      stock[a.id] = { recu: (stock[a.id]?.recu ?? 0) + unites }
      const mouvements = [{ id: sid(a, 'm'), serveurId: null, produitId: a.id, n: unites, type: 'reception', heure: a.heure, le: a.le }, ...etat.mouvements]
      const mot = MODES_LIES[p.unite]?.gros || ((p.taille || 1) > 1 ? 'casier' : 'unité')
      const petit = MODES_LIES[p.unite]?.petit || 'bouteille'
      const fem = (m) => m === 'bouteille' || m === 'unité'
      const parts = []
      if (casiers > 0) parts.push(`${casiers} ${mot}${casiers > 1 ? 's' : ''}`)
      if (plus > 0) parts.push(`${plus} ${petit}${plus > 1 ? 's' : ''}`)
      const accord = (m, n) => `ajouté${fem(m) ? 'e' : ''}${n > 1 ? 's' : ''}`
      const fin = casiers > 0 && plus > 0 ? 'ajoutés' : plus > 0 ? accord(petit, plus) : accord(mot, casiers)
      return avecToast({ ...etat, stock, mouvements }, `${parts.join(' et ')} ${fin}.`, 'ok')
    }
    // ---------- Commandes au fournisseur : le stock ne bouge qu'à la réception ----------
    case 'COMMANDE_ENREGISTRER': {
      const lignes = Object.entries(a.lignes).map(([pid, q]) => [pid, entier(q)]).filter(([pid, q]) => q > 0 && produit(etat, pid))
      if (lignes.length === 0) return avecToast(etat, 'Choisis au moins un produit à commander.', 'erreur')
      // une commande par fournisseur : chaque produit va chez son fournisseur
      const groupes = {}
      for (const [pid, q] of lignes) {
        const fid = produit(etat, pid).fournisseurId || ''
        groupes[fid] = { ...(groupes[fid] || {}), [pid]: q }
      }
      let commandesF = etat.commandesF
      let mouvements = etat.mouvements
      const noms = []
      Object.entries(groupes).forEach(([fid, l], i) => {
        const id = sid(a, `c${i}`)
        commandesF = [{ id, fournisseurId: fid || null, lignes: l, heure: a.heure, le: a.le, statut: 'attendue' }, ...commandesF]
        mouvements = [{ id: sid(a, `m${i}`), type: 'commande', commandeId: id, lignes: l, heure: a.heure, le: a.le }, ...mouvements]
        noms.push(etat.fournisseurs.find((f) => f.id === fid)?.nom || 'sans fournisseur')
      })
      const n = Object.keys(groupes).length
      return avecToast({ ...etat, commandesF, mouvements }, n === 1 ? `Commande enregistrée (${noms[0]}). Elle sera ajoutée au stock quand tu la recevras.` : `${n} commandes enregistrées : ${noms.join(', ')}.`, 'ok')
    }
    case 'COMMANDE_RECUE': {
      const c = etat.commandesF.find((x) => x.id === a.id)
      if (!c || c.statut !== 'attendue') return etat
      const stock = copie(etat.stock)
      let mouvements = etat.mouvements
      const recus = {}
      Object.entries(c.lignes).forEach(([pid, qCommandee], i) => {
        const q = Math.max(0, entier(a.recus?.[pid] ?? qCommandee)) // casiers réellement reçus
        recus[pid] = q
        if (q <= 0) return
        const unites = q * (produit(etat, pid).taille || 1)
        stock[pid] = { recu: (stock[pid]?.recu ?? 0) + unites }
        mouvements = [{ id: sid(a, `m${i}`), type: 'reception', produitId: pid, n: unites, heure: a.heure, le: a.le, commandeId: c.id }, ...mouvements]
      })
      const commandesF = etat.commandesF.map((x) => (x.id === c.id ? { ...x, statut: 'recue', heureRecue: a.heure, recus } : x))
      // ce que vaut la livraison : une facture, payée tout de suite ou à payer plus tard
      let valeur = 0
      for (const [pid, q] of Object.entries(recus)) valeur += q * (produit(etat, pid).achat || 0)
      let factures = etat.factures
      let caisse = etat.caisse
      const fo = etat.fournisseurs.find((f) => f.id === c.fournisseurId)
      if (valeur > 0 && fo) {
        const mode = a.paiement || 'plustard'
        const fid = sid(a, 'F')
        const payId = sid(a, 'fp')
        const kId = sid(a, 'k')
        factures = [{ id: fid, fournisseurId: fo.id, montant: valeur, heure: a.heure, le: a.le, motif: 'Livraison', commandeId: c.id, paiements: mode === 'plustard' ? [] : [{ id: payId, montant: valeur, heure: a.heure, le: a.le, source: mode, caisseId: mode === 'tiroir' ? kId : undefined }] }, ...factures]
        if (mode === 'tiroir') caisse = { ...caisse, mouvements: [{ id: kId, type: 'sortie', montant: valeur, motif: `Fournisseur : ${fo.nom}`, heure: a.heure, le: a.le, lien: { kind: 'facture', id: fid, payId } }, ...caisse.mouvements] }
      }
      return avecToast({ ...etat, stock, mouvements, commandesF, factures, caisse }, valeur > 0 && fo ? `Commande reçue : le stock est à jour. ${a.paiement === 'plustard' || !a.paiement ? `${fcfa(valeur)} à payer à ${fo.nom}.` : 'Livraison payée.'}` : 'Commande reçue : le stock est à jour.', 'ok')
    }
    case 'COMMANDE_ANNULER': {
      const commandesF = etat.commandesF.map((x) => (x.id === a.id && x.statut === 'attendue' ? { ...x, statut: 'annulee', annulation: marque(a, a.motif) } : x))
      return avecToast({ ...etat, commandesF }, 'Commande annulée.', 'info')
    }

    // Je compte ce qu'il reste. L'écart est NOTÉ, pas corrigé en silence : le stock ne change que quand le gérant décide (STOCK_ECART_REGLER).
    case 'STOCK_COMPTER': {
      const p = produit(etat, a.id)
      if (!p || a.compte === '' || a.compte == null || !Number.isFinite(Number(a.compte))) return avecToast(etat, 'Écris combien il y en a.', 'erreur')
      const theorique = resteDe(etat, a.id)
      const compte = Math.max(0, entier(a.compte))
      const ecart = compte - theorique
      const ligne = { id: sid(a), compte, theorique, ecart, statut: ecart === 0 ? 'ok' : 'ouvert', heure: a.heure, le: a.le }
      const mouvements = [{ id: sid(a, 'm'), type: 'comptage', produitId: a.id, n: ecart, heure: a.heure, le: a.le, comptageId: ligne.id }, ...etat.mouvements]
      const inventaire = { heure: a.heure, lignes: { ...(etat.inventaire?.lignes || {}), [a.id]: ligne } }
      const u = MODES_LIES[p.unite]?.petit || ((p.taille || 1) > 1 ? 'bouteille' : 'unité')
      const msg = ecart === 0 ? ['Le compte est bon : aucun écart.', 'ok'] : ecart < 0 ? [`Il manque ${-ecart} ${u}${-ecart > 1 ? 's' : ''} de ${p.nom}. Écart noté : à toi de décider.`, 'erreur'] : [`${ecart} ${u}${ecart > 1 ? 's' : ''} de ${p.nom} en plus. Écart noté : à toi de décider.`, 'info']
      return avecToast({ ...etat, mouvements, inventaire }, msg[0], msg[1])
    }
    // Le gérant tranche : corriger le stock (un mouvement signé s'ajoute) ou garder le stock noté (écart non retenu, avec motif)
    case 'STOCK_ECART_REGLER': {
      const l = etat.inventaire?.lignes?.[a.id]
      const p = produit(etat, a.id)
      if (!l || !p || l.statut !== 'ouvert') return etat
      const garder = a.decision === 'garder'
      const motif = motifOk(a.motif)
      if (garder && !motif) return avecToast(etat, 'Dis pourquoi tu gardes le stock noté.', 'erreur')
      const stock = copie(etat.stock)
      let mouvements = etat.mouvements
      if (!garder) {
        stock[a.id] = { recu: (stock[a.id]?.recu ?? 0) + l.ecart }
        mouvements = [{ id: sid(a, 'm'), type: 'ajustement', produitId: a.id, n: l.ecart, heure: a.heure, le: a.le, comptageId: l.id }, ...mouvements]
      }
      const ligne = { ...l, statut: garder ? 'garde' : 'corrige', decision: marque(a, motif) }
      const inventaire = { ...etat.inventaire, lignes: { ...etat.inventaire.lignes, [a.id]: ligne } }
      const apres = ajouterTraces({ ...etat, stock, mouvements, inventaire }, a, { genre: 'decision', objet: 'écart de stock', label: `${p.nom} : ${l.ecart > 0 ? '+' : ''}${l.ecart} (compté ${l.compte}, noté ${l.theorique})`, motif: motif || 'Comptage', ref: l.id, avant: { compte: l.compte, theorique: l.theorique, ecart: l.ecart }, issue: garder ? 'stock noté gardé' : 'stock corrigé' })
      return avecToast(apres, garder ? 'Stock noté gardé. L’écart reste écrit.' : `Stock corrigé : ${l.ecart > 0 ? '+' : ''}${l.ecart} ${p.nom}.`, 'ok')
    }

    // ---------- Ardoise : les clients qui paient plus tard ----------
    case 'CLIENT_SAUVER': {
      const nom = (a.client.nom || '').trim()
      if (!nom) return avecToast(etat, 'Écris le nom du client.', 'erreur')
      const limite = Math.min(PLAFOND, Math.max(0, entier(a.client.limite)))
      const c = { id: a.client.id || sid(a, 'c'), nom, tel: (a.client.tel || '').trim(), limite }
      const clients = a.client.id ? etat.clients.map((x) => (x.id === c.id ? { ...x, ...c } : x)) : [...etat.clients, c]
      return avecToast({ ...etat, clients }, a.client.id ? 'Client modifié.' : `${nom} a maintenant une ardoise.`, 'ok')
    }
    // Un client « retiré » n'est pas effacé : il disparaît des listes, son historique reste
    case 'CLIENT_SUPPRIMER': {
      const cl = etat.clients.find((c) => c.id === a.id)
      if (!cl) return etat
      if (duClient(etat, a.id) !== 0) return avecToast(etat, 'Ce client a encore une dette ou un avoir : on ne peut pas le retirer.', 'erreur')
      const apres = ajouterTraces({ ...etat, clients: etat.clients.map((c) => (c.id === a.id ? { ...c, supprime: marque(a, a.motif) } : c)) }, a, { genre: 'annulation', objet: 'client retiré', label: cl.nom, motif: motifOk(a.motif) || 'Client retiré', ref: cl.id })
      return avecToast(apres, 'Client retiré.', 'info')
    }
    // une dette ajoutée à la main (boissons prises avant BarPoint, par exemple)
    case 'ARDOISE_DETTE': {
      const cl = etat.clients.find((c) => c.id === a.clientId && !c.supprime)
      const montant = montantOk(a.montant)
      if (!cl || !montant) return avecToast(etat, 'Écris le montant.', 'erreur')
      if (cl.limite > 0 && duClient(etat, cl.id) + montant > cl.limite) return avecToast(etat, `${cl.nom} dépasserait sa limite de ${fcfa(cl.limite)}.`, 'erreur')
      const l = { id: sid(a, 'a'), clientId: cl.id, type: 'dette', montant, note: a.note || 'Dette notée', heure: a.heure, le: a.le, ceSoir: true }
      return avecToast({ ...etat, ardoise: [l, ...etat.ardoise] }, `${fcfa(montant)} ajoutés sur l’ardoise de ${cl.nom}.`, 'ok')
    }
    case 'ARDOISE_PAYER': {
      const cl = etat.clients.find((c) => c.id === a.clientId && !c.supprime)
      if (!cl) return etat
      const montant = Math.min(montantOk(a.montant), Math.max(0, duClient(etat, cl.id)))
      if (montant <= 0) return avecToast(etat, 'Écris combien il paie.', 'erreur')
      const pay = PAIEMENTS.find((p) => p.id === a.moyen) || PAIEMENTS[0]
      const l = { id: sid(a, 'a'), clientId: cl.id, type: 'paiement', montant, moyen: pay.nom, note: '', heure: a.heure, le: a.le, ceSoir: true }
      let momo = etat.momo
      let caisse = etat.caisse
      if (pay.momo) {
        l.momoId = sid(a, 'm')
        momo = [{ id: l.momoId, operateur: pay.id, reference: (a.reference || '').trim().slice(0, 30), heure: a.heure, le: a.le, statut: 'attendu', libelle: `Ardoise : ${cl.nom}`, ticketParts: [{ ticketId: null, serveurId: null, montant }] }, ...etat.momo]
      } else {
        l.caisseId = sid(a, 'k')
        caisse = { ...caisse, mouvements: [{ id: l.caisseId, type: 'apport', montant, motif: `Ardoise : ${cl.nom}`, heure: a.heure, le: a.le, lien: { kind: 'ardoise', id: l.id } }, ...caisse.mouvements] }
      }
      return avecToast({ ...etat, ardoise: [l, ...etat.ardoise], momo, caisse }, `${cl.nom} a payé ${fcfa(montant)} sur son ardoise.`, 'ok')
    }
    // Une ligne d'ardoise annulée reste visible (barrée, avec son motif). L'argent entré au tiroir est annulé avec elle.
    case 'ARDOISE_ANNULER': {
      const l = etat.ardoise.find((x) => x.id === a.id)
      if (!l || l.annulee || l.ticketIds) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu enlèves cette ligne.', 'erreur')
      let e = marquerArdoise(etat, a, l.id, motif)
      if (l.caisseId) e = annulerCaisseLiee(e, a, l.caisseId, motif, 'ardoise')
      if (l.momoId) e = { ...e, momo: e.momo.map((m) => (m.id === l.momoId ? { ...m, statut: 'annule' } : m)) }
      const cl = etat.clients.find((c) => c.id === l.clientId)
      const apres = ajouterTraces(e, a, { genre: 'annulation', objet: 'ligne d’ardoise', label: `${cl?.nom || 'Client'} : ${l.type === 'dette' ? 'dette' : l.type === 'paiement' ? 'paiement' : l.type} de ${fcfa(l.montant)}`, montant: l.montant, motif, ref: l.id, avant: { type: l.type, montant: l.montant, note: l.note, moyen: l.moyen, heure: l.heure } })
      return avecToast(apres, 'Ligne enlevée.', 'info')
    }
    // Le client avait déjà payé une partie d'une vente annulée : le bar lui doit un avoir. Le gérant le solde ici (rendu en espèces, ou utilisé en boissons).
    case 'ARDOISE_AVOIR_SOLDER': {
      const cl = etat.clients.find((c) => c.id === a.clientId)
      if (!cl) return etat
      const du = duClient(etat, cl.id)
      if (du >= 0) return avecToast(etat, `${cl.nom} n’a pas d’avoir.`, 'erreur')
      const montant = -du
      const rend = a.mode === 'rembourse'
      const l = { id: sid(a, 'a'), clientId: cl.id, type: 'avoir', montant, note: rend ? 'Avoir rendu en espèces' : 'Avoir utilisé en boissons', mode: rend ? 'rembourse' : 'consomme', heure: a.heure, le: a.le, ceSoir: true }
      let caisse = etat.caisse
      if (rend) {
        l.caisseId = sid(a, 'k')
        caisse = { ...caisse, mouvements: [{ id: l.caisseId, type: 'sortie', montant, motif: `Avoir rendu : ${cl.nom}`, heure: a.heure, le: a.le, lien: { kind: 'ardoise', id: l.id } }, ...caisse.mouvements] }
      }
      const apres = ajouterTraces({ ...etat, ardoise: [l, ...etat.ardoise], caisse }, a, { genre: 'decision', objet: 'avoir', label: `Avoir de ${cl.nom}`, montant, motif: motifOk(a.motif) || (rend ? 'Rendu en espèces' : 'Utilisé en boissons'), ref: l.id })
      return avecToast(apres, rend ? `${fcfa(montant)} rendus à ${cl.nom}.` : `Avoir de ${fcfa(montant)} utilisé par ${cl.nom}.`, 'ok')
    }

    // ---------- Personnel : salaire, avances, retenues ----------
    case 'PRESENCE':
      return { ...etat, presence: { ...etat.presence, [a.id]: a.present } }
    case 'SALAIRE': {
      if (!etat.personnel[a.id]) return etat
      const montant = Math.min(PLAFOND, entier(a.montant))
      const personnel = { ...etat.personnel, [a.id]: { ...etat.personnel[a.id], salaire: montant > 0 ? { montant, periode: a.periode } : null } }
      return avecToast({ ...etat, personnel }, 'Salaire noté.', 'ok')
    }
    case 'PERSONNEL_MVT': {
      const montant = montantOk(a.montant)
      if (!montant || !['avance', 'retenue', 'paiement'].includes(a.mvt) || !etat.personnel[a.id]) return avecToast(etat, 'Écris le montant.', 'erreur')
      const nom = serveurDe(etat, a.id).nom
      const avecTiroir = a.source === 'tiroir' && (a.mvt === 'avance' || a.mvt === 'paiement')
      const m = { id: sid(a, 'p'), type: a.mvt, montant, motif: a.motif, source: a.source || null, heure: a.heure, le: a.le, caisseId: avecTiroir ? sid(a, 'k') : undefined }
      const cur = etat.personnel[a.id]
      const decision = (a.motif === 'Écart du jour' || a.motif === 'Écart du soir') && !cur.ecartDecision ? { type: 'retenue', montant, ...marque(a, 'Retenu sur le salaire') } : cur.ecartDecision
      const personnel = { ...etat.personnel, [a.id]: { ...cur, ecartDecision: decision || null, mouvements: [m, ...cur.mouvements] } }
      // l'argent sort du tiroir : la caisse du gérant baisse, et les deux lignes restent liées
      let caisse = etat.caisse
      if (avecTiroir) {
        caisse = { ...caisse, mouvements: [{ id: m.caisseId, type: 'sortie', montant, motif: `${a.mvt === 'avance' ? 'Avance' : 'Salaire'} : ${nom}`, heure: a.heure, le: a.le, lien: { kind: 'personnel', id: a.id, mvtId: m.id } }, ...caisse.mouvements] }
      }
      const txt = a.mvt === 'avance' ? `Avance de ${fcfa(montant)} donnée à ${nom}.` : a.mvt === 'retenue' ? `${fcfa(montant)} retenus sur le salaire de ${nom}.` : `Salaire de ${fcfa(montant)} payé à ${nom}.`
      return avecToast({ ...etat, personnel, caisse }, txt, 'ok')
    }
    // Décision du gérant sur un écart de fin de service : datée et motivée
    case 'ECART_IGNORER': {
      const cur = etat.personnel[a.id]
      if (!cur) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu laisses tomber cet écart.', 'erreur')
      const ligne = calculer(etat, maintenant(jourDe(a))).lignes.find((l) => l.id === a.id)
      const montant = ligne ? Math.max(0, ligne.doit) + ligne.impayes : 0
      const apres = ajouterTraces({ ...etat, personnel: { ...etat.personnel, [a.id]: { ...cur, ecartDecision: { type: 'ignore', montant, ...marque(a, motif) } } } }, a, { genre: 'decision', objet: 'écart de fin de service', label: `${serveurDe(etat, a.id).nom} : ${fcfa(montant)} non retenus`, montant, motif, ref: a.id })
      return apres
    }
    case 'PERSONNEL_ANNULER': {
      const cur = etat.personnel[a.id]
      const m = cur?.mouvements.find((x) => x.id === a.mvtId)
      if (!m || m.annulee) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu enlèves cette ligne.', 'erreur')
      let e = marquerPersonnel(etat, a, a.id, m.id, motif)
      if (m.caisseId) e = annulerCaisseLiee(e, a, m.caisseId, motif, 'personnel')
      const apres = ajouterTraces(e, a, { genre: 'annulation', objet: m.type === 'avance' ? 'avance' : m.type === 'retenue' ? 'retenue' : 'salaire payé', label: `${serveurDe(etat, a.id).nom} : ${fcfa(m.montant)}`, montant: m.montant, motif, ref: m.id, avant: { type: m.type, montant: m.montant, source: m.source, heure: m.heure } })
      return avecToast(apres, m.caisseId ? 'Ligne enlevée, et la sortie du tiroir est annulée avec elle.' : 'Ligne enlevée. Si l’argent était sorti du tiroir, corrige aussi la caisse du gérant.', 'info')
    }
    // « Repartir à zéro » : le compte est vidé mais son historique est rangé, pas détruit
    case 'PERSONNEL_RAZ': {
      const cur = etat.personnel[a.id]
      if (!cur) return etat
      const rangee = { id: sid(a, 'h'), ...marque(a, 'Compte réglé'), jours: cur.jours, salaire: cur.salaire, mouvements: cur.mouvements }
      const apres = ajouterTraces({ ...etat, personnel: { ...etat.personnel, [a.id]: { ...cur, jours: 0, ecartDecision: null, ecartRetenu: false, mouvements: [], historique: [...(cur.historique || []), rangee] } } }, a, { genre: 'decision', objet: 'compte du personnel', label: `${serveurDe(etat, a.id).nom} : compte remis à zéro (${cur.mouvements.length} lignes rangées)`, motif: 'Compte réglé', ref: a.id })
      return avecToast(apres, 'Compte remis à zéro. L’historique est gardé.', 'ok')
    }

    // ---------- Fournisseurs ----------
    case 'FOURNISSEUR_SAUVER': {
      const nom = a.fournisseur.nom.trim()
      if (!nom) return avecToast(etat, 'Écris le nom du fournisseur.', 'erreur')
      const existe = a.fournisseur.id && etat.fournisseurs.some((f) => f.id === a.fournisseur.id)
      const fo = { id: existe ? a.fournisseur.id : sid(a, 'f'), nom, tel: (a.fournisseur.tel || '').trim() }
      const fournisseurs = existe ? etat.fournisseurs.map((f) => (f.id === fo.id ? fo : f)) : [...etat.fournisseurs, fo]
      return avecToast({ ...etat, fournisseurs }, existe ? `${nom} mis à jour.` : `${nom} ajouté.`, 'ok')
    }
    case 'FOURNISSEUR_SUPPRIMER': {
      const lie = etat.produits.some((p) => p.fournisseurId === a.id) || etat.factures.some((f) => f.fournisseurId === a.id) || etat.commandesF.some((c) => c.fournisseurId === a.id)
      if (lie) return avecToast(etat, 'Tu ne peux pas le supprimer : il a des produits, des commandes ou des dettes.', 'erreur')
      return avecToast({ ...etat, fournisseurs: etat.fournisseurs.filter((f) => f.id !== a.id) }, 'Fournisseur supprimé.', 'info')
    }
    case 'FACTURE_AJOUTER': {
      const montant = montantOk(a.montant)
      if (!montant) return avecToast(etat, 'Écris le montant.', 'erreur')
      return avecToast({ ...etat, factures: [{ id: sid(a, 'F'), fournisseurId: a.fournisseurId, montant, heure: a.heure, le: a.le, motif: a.motif || 'Livraison', paiements: [] }, ...etat.factures] }, `${fcfa(montant)} à payer notés.`, 'ok')
    }
    case 'FACTURE_PAYER': {
      const f = etat.factures.find((x) => x.id === a.id)
      if (!f) return etat
      const montant = Math.min(montantOk(a.montant), Math.max(0, resteFacture(f)))
      if (montant <= 0) return avecToast(etat, 'Écris combien tu paies.', 'erreur')
      const payId = sid(a, 'fp')
      const kId = a.source === 'tiroir' ? sid(a, 'k') : undefined
      const factures = etat.factures.map((x) => (x.id === f.id ? { ...x, paiements: [...x.paiements, { id: payId, montant, heure: a.heure, le: a.le, source: a.source, caisseId: kId }] } : x))
      let caisse = etat.caisse
      const fo = etat.fournisseurs.find((x) => x.id === f.fournisseurId)
      if (kId) caisse = { ...caisse, mouvements: [{ id: kId, type: 'sortie', montant, motif: `Fournisseur : ${fo?.nom || ''}`, heure: a.heure, le: a.le, lien: { kind: 'facture', id: f.id, payId } }, ...caisse.mouvements] }
      const reste = resteFacture(f) - montant
      return avecToast({ ...etat, factures, caisse }, reste > 0 ? `${fcfa(montant)} payés. Il reste ${fcfa(reste)} à payer.` : `Tout est payé à ${fo?.nom || 'ce fournisseur'}.`, 'ok')
    }

    // ---------- Mobile Money : on vérifie chaque paiement sur le téléphone du gérant ----------
    case 'MOMO_STATUT': {
      const rec = etat.momo.find((m) => m.id === a.id)
      if (!rec || rec.statut === a.statut || rec.statut === 'annule' || !['attendu', 'recu', 'introuvable'].includes(a.statut)) return etat
      const ventes = copie(etat.ventes)
      const parts = rec.ticketParts.filter((x) => x.serveurId && !x.annulee)
      // "Pas reçu" : l'argent n'est jamais arrivé, le serveur doit le remettre en espèces. Revenir en arrière annule ce transfert.
      if (a.statut === 'introuvable') for (const p of parts) { ventes[p.serveurId].momo -= p.montant; ventes[p.serveurId].espece += p.montant }
      if (rec.statut === 'introuvable') for (const p of parts) { ventes[p.serveurId].momo += p.montant; ventes[p.serveurId].espece -= p.montant }
      const momo = etat.momo.map((m) => (m.id === a.id ? { ...m, statut: a.statut, historique: [...(m.historique || []), { de: rec.statut, vers: a.statut, le: a.le, heure: a.heure }] } : m))
      // un paiement d'ardoise « pas reçu » que le client a déjà repayé ne peut pas redevenir valable : il paierait deux fois
      const lAr = etat.ardoise.find((l) => l.momoId === rec.id && vivante(l))
      if (lAr && duClient({ ...etat, momo }, lAr.clientId) < Math.min(0, duClient(etat, lAr.clientId))) return avecToast(etat, 'Ce client a déjà repayé cette somme autrement : annule d’abord son autre paiement.', 'erreur')
      const msg = a.statut === 'recu' ? ['Paiement vérifié.', 'ok'] : a.statut === 'introuvable' ? ['Paiement introuvable : le serveur doit remettre cet argent en espèces.', 'erreur'] : ['Paiement remis « à vérifier ».', 'info']
      return avecToast({ ...etat, ventes, momo }, msg[0], msg[1])
    }
    case 'MOMO_CONTROLE':
      return { ...etat, momoControle: { ...etat.momoControle, [a.operateur]: a.montant === '' || a.montant == null ? null : Math.max(0, entier(a.montant)) } }

    // ---------- Caisse du gérant ----------
    case 'CAISSE_FOND': {
      const k = caisseCle(a)
      return avecToast(avecTiroir(etat, k, { ...tiroirDe(etat, k), fond: Math.min(PLAFOND, Math.max(0, entier(a.montant))) }), 'Argent de départ noté.', 'ok')
    }
    case 'CAISSE_MOUVEMENT': {
      const montant = montantOk(a.montant)
      if (!montant || !['sortie', 'apport'].includes(a.sens)) return avecToast(etat, 'Écris le montant.', 'erreur')
      const k = caisseCle(a)
      const t = tiroirDe(etat, k)
      const m = { id: sid(a, 'k'), type: a.sens, montant, motif: a.motif || 'Autre', heure: a.heure, le: a.le }
      return avecToast(avecTiroir(etat, k, { ...t, mouvements: [m, ...t.mouvements] }), a.sens === 'sortie' ? `${fcfa(montant)} sortis de la caisse.` : `${fcfa(montant)} ajoutés à la caisse.`, 'ok')
    }
    // Un mouvement annulé reste dans la liste. S'il était lié à une avance, une facture ou une ardoise, l'autre côté est annulé aussi.
    case 'CAISSE_ANNULER': {
      const k = caisseCle(a)
      const t = tiroirDe(etat, k)
      const m = t.mouvements.find((x) => x.id === a.id)
      if (!m || m.annulee) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules ce mouvement.', 'erreur')
      // la caisse d'un caissier n'a pas de lien avec le personnel, les factures ou l'ardoise : on barre juste la ligne
      const e = k ? avecTiroir(etat, k, { ...t, mouvements: t.mouvements.map((x) => (x.id === m.id ? { ...x, annulee: marque(a, motif) } : x)) }) : annulerCaisseLiee(etat, a, m.id, motif, null)
      const apres = ajouterTraces(e, a, { genre: 'annulation', objet: m.type === 'sortie' ? 'sortie de caisse' : 'entrée en caisse', label: `${m.motif} : ${fcfa(m.montant)}`, montant: m.montant, motif, ref: m.id, avant: { type: m.type, montant: m.montant, motif: m.motif, heure: m.heure, lien: m.lien || null } })
      return avecToast(apres, m.lien ? 'Mouvement annulé, ainsi que la ligne liée.' : 'Mouvement annulé.', 'info')
    }
    case 'CAISSE_COMPTER': {
      const k = caisseCle(a)
      const attendu = detailCaisse(etat, k).attendu
      const compte = Math.max(0, entier(a.compte))
      const ecart = compte - attendu
      const msg = ecart === 0 ? ['Le compte est bon : le tiroir est juste.', 'ok'] : ecart < 0 ? [`Il manque ${fcfa(-ecart)} dans le tiroir.`, 'erreur'] : [`Il y a ${fcfa(ecart)} de plus que prévu.`, 'info']
      return avecToast(avecTiroir(etat, k, { ...tiroirDe(etat, k), comptage: { heure: a.heure, le: a.le, compte, attendu, ecart } }), msg[0], msg[1])
    }
    // Plusieurs caissiers : un caissier clôture SA caisse. Il compte, l'écart est noté, et la caisse est figée jusqu'à ce que le promoteur la rouvre.
    case 'CAISSE_CLOTURER': {
      const k = caisseCle(a)
      if (!k) return avecToast(etat, 'Seule la caisse d’un caissier se clôture ici.', 'erreur')
      if (a.compte === undefined || a.compte === null || String(a.compte).trim() === '') return avecToast(etat, 'Compte ta caisse et écris le total.', 'erreur')
      const t = tiroirDe(etat, k)
      if (t.cloture) return avecToast(etat, 'Cette caisse est déjà clôturée.', 'info')
      const attendu = detailCaisse(etat, k).attendu
      const compte = Math.max(0, entier(a.compte))
      const ecart = compte - attendu
      const cloture = { heure: a.heure, le: a.le, compte, attendu, ecart }
      const e = avecTiroir(etat, k, { ...t, comptage: { heure: a.heure, le: a.le, compte, attendu, ecart }, cloture })
      const apres = ajouterTraces(e, a, { genre: 'decision', objet: 'clôture de caisse', label: `Caisse de ${nomCaissier(etat, k)} clôturée : compté ${fcfa(compte)}, attendu ${fcfa(attendu)}${ecart === 0 ? '' : ecart < 0 ? `, il manque ${fcfa(-ecart)}` : `, ${fcfa(ecart)} de plus`}`, motif: '', ref: k, montant: compte })
      return avecToast(apres, ecart === 0 ? 'Caisse clôturée : le compte est bon.' : ecart < 0 ? `Caisse clôturée. Il manque ${fcfa(-ecart)}.` : `Caisse clôturée. Il y a ${fcfa(ecart)} de plus.`, ecart < 0 ? 'erreur' : 'ok')
    }
    case 'CAISSE_ROUVRIR': {
      const k = caisseCle(a)
      const t = tiroirDe(etat, k)
      if (!k || !t.cloture) return avecToast(etat, 'Cette caisse n’est pas clôturée.', 'info')
      const apres = ajouterTraces(avecTiroir(etat, k, { ...t, cloture: null }), a, { genre: 'decision', objet: 'caisse rouverte', label: `Caisse de ${nomCaissier(etat, k)} rouverte`, motif: motifOk(a.motif), ref: k, montant: 0 })
      return avecToast(apres, `La caisse de ${nomCaissier(etat, k)} est rouverte.`, 'ok')
    }

    // ---------- Changement d'équipe ----------
    // L'équipe qui part compte le tiroir. L'écart (compté moins attendu) est noté pour elle ; la journée continue, et l'équipe suivante
    // repart du montant compté (voir detailCaisse). Un bar sans équipes qui se relaient n'utilise jamais ce geste.
    case 'RELEVE': {
      if (a.compte === undefined || a.compte === null || String(a.compte).trim() === '') return avecToast(etat, 'Compte le tiroir et écris le total.', 'erreur')
      const compte = Math.max(0, entier(a.compte))
      const attendu = detailCaisse(etat).attendu
      const ecart = compte - attendu
      const vues = (etat.releves || []).filter(vivante)
      const precedente = vues.at(-1)
      const releve = {
        id: sid(a, 'r'), le: a.le, heure: a.heure,
        de: precedente?.a || '', a: String(a.equipe || '').trim().slice(0, 30),
        compte, attendu, ecart,
        vendu: calculer(etat, maintenant(jourDe(a))).totalVendu, // total vendu de la journée à ce moment (la part de chaque équipe = la différence avec le changement d'avant)
      }
      const msg = ecart === 0 ? ['Changement d’équipe noté : le tiroir est juste.', 'ok'] : ecart < 0 ? [`Changement d’équipe noté. Il manque ${fcfa(-ecart)} : c’est pour l’équipe qui part.`, 'erreur'] : [`Changement d’équipe noté. Il y a ${fcfa(ecart)} de plus que prévu.`, 'info']
      return avecToast({ ...etat, releves: [...(etat.releves || []), releve], caisse: { ...etat.caisse, comptage: { heure: a.heure, le: a.le, compte, attendu, ecart } } }, msg[0], msg[1])
    }
    // Se tromper de chiffre arrive : on annule la dernière ligne (elle reste écrite, avec son motif), et on recommence.
    case 'RELEVE_ANNULER': {
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules ce changement d’équipe.', 'erreur')
      const liste = [...(etat.releves || [])]
      let i = liste.length - 1
      while (i >= 0 && liste[i].annulee) i--
      if (i < 0) return etat
      const r = liste[i]
      liste[i] = { ...r, annulee: marque(a, motif) }
      const apres = ajouterTraces({ ...etat, releves: liste }, a, { genre: 'annulation', objet: 'changement d’équipe', label: `Changement d’équipe de ${r.heure} (compté ${fcfa(r.compte)}, écart ${fcfa(r.ecart)})`, montant: r.compte, motif, ref: r.id || null, avant: { compte: r.compte, ecart: r.ecart }, apres: null })
      return avecToast(apres, 'Dernier changement d’équipe annulé.', 'info')
    }

    // ---------- Dépenses ----------
    case 'AJOUTER_DEPENSE': {
      const montant = montantOk(a.montant)
      const label = (a.label || '').trim().slice(0, 60)
      if (!montant) return avecToast(etat, 'Écris le montant (un nombre plus grand que zéro).', 'erreur')
      if (!label) return avecToast(etat, 'Écris à quoi sert cette dépense.', 'erreur')
      const depenses = [...etat.depenses, { id: sid(a), label, montant, heure: a.heure, le: a.le, caisse: a.caisse !== false }]
      return avecToast({ ...etat, depenses }, 'Dépense ajoutée.', 'ok')
    }
    // Une dépense annulée reste dans la liste (barrée, avec son motif) mais ne compte plus
    case 'SUPPRIMER_DEPENSE': {
      const d = etat.depenses.find((x) => x.id === a.id)
      if (!d || d.annulee) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules cette dépense.', 'erreur')
      const apres = ajouterTraces({ ...etat, depenses: etat.depenses.map((x) => (x.id === d.id ? { ...x, annulee: marque(a, motif) } : x)) }, a, { genre: 'annulation', objet: 'dépense', label: `${d.label} : ${fcfa(d.montant)}`, montant: d.montant, motif, ref: d.id, avant: { label: d.label, montant: d.montant, heure: d.heure, caisse: d.caisse } })
      return avecToast(apres, 'Dépense annulée.', 'info')
    }

    // ---------- Charges du mois (loyer, électricité, eau, internet...) ----------
    // Elles ne touchent ni le tiroir ni le bénéfice du jour : elles se comptent par mois (Rapports, Charges du mois).
    case 'CHARGE_SAUVER': {
      const f = a.charge || {}
      const nom = String(f.nom || '').trim().slice(0, 40)
      const montant = montantOk(f.montant)
      const jourBrut = f.jour === '' || f.jour == null ? 0 : Math.floor(Number(f.jour))
      if (!nom) return avecToast(etat, 'Écris le nom de la charge (loyer, électricité...).', 'erreur')
      if (!montant) return avecToast(etat, 'Écris le montant du mois (un nombre plus grand que zéro).', 'erreur')
      if (!Number.isFinite(jourBrut) || jourBrut < 0 || jourBrut > 31) return avecToast(etat, 'Le jour du mois doit être entre 1 et 31 (ou laisse vide).', 'erreur')
      const charges = etat.charges || []
      const existe = f.id && charges.find((c) => c.id === f.id)
      if (charges.some((c) => c.id !== f.id && !c.fin && cleTable(c.nom) === cleTable(nom))) return avecToast(etat, `« ${nom} » existe déjà dans tes charges.`, 'erreur')
      const fiche = existe
        ? { ...existe, nom, montant, jour: jourBrut, variable: !!f.variable }
        : { id: sid(a, 'c'), nom, montant, jour: jourBrut, variable: !!f.variable, depuis: moisDe(a.le) }
      return avecToast({ ...etat, charges: existe ? charges.map((c) => (c.id === fiche.id ? fiche : c)) : [...charges, fiche] }, existe ? `${nom} mis à jour.` : `${nom} ajoutée aux charges du mois.`, 'ok')
    }
    // On retire une charge à partir de ce mois : les mois passés et les paiements déjà notés restent dans les rapports
    case 'CHARGE_SUPPRIMER': {
      const c = (etat.charges || []).find((x) => x.id === a.id)
      if (!c || c.fin) return etat
      return avecToast({ ...etat, charges: etat.charges.map((x) => (x.id === c.id ? { ...x, fin: moisAvantCle(moisDe(a.le)) } : x)) }, `${c.nom} retirée des charges. L'historique reste.`, 'info')
    }
    // Un paiement s'AJOUTE : le propriétaire peut payer une partie, puis le reste. « du » = ce que la charge coûte ce mois-ci
    // (la vraie facture pour une charge variable) ; sans « du », on garde ce qui était déjà noté, sinon le montant habituel.
    case 'CHARGE_PAYER': {
      const c = (etat.charges || []).find((x) => x.id === a.chargeId)
      if (!c) return avecToast(etat, 'Cette charge n’existe plus.', 'erreur')
      if (!moisValide(a.mois) || a.mois > moisDe(a.le)) return avecToast(etat, 'On ne peut pas noter le paiement d’un mois qui n’est pas encore arrivé.', 'erreur')
      const montant = montantOk(a.montant)
      if (!montant) return avecToast(etat, 'Écris le montant payé (un nombre plus grand que zéro).', 'erreur')
      const du = a.du == null ? null : montantOk(a.du)
      if (a.du != null && !du) return avecToast(etat, 'Écris le montant de la facture (un nombre plus grand que zéro).', 'erreur')
      const avant = ligneCharge(etat, c, a.mois)
      // déjà payée en entier : on ne paie pas deux fois (double tap) ; pour corriger, on retire d'abord le paiement
      if (avant.paye && !(du && du > avant.dejaPaye)) return avecToast(etat, `${c.nom} est déjà payé en entier pour ${libelleMois(a.mois)}. Pour corriger, retire d’abord le paiement.`, 'info')
      const nouveauDu = du || (avant.paiements.length ? avant.du : c.variable ? avant.dejaPaye + montant : c.montant)
      const paiement = { id: sid(a, 'p'), chargeId: c.id, mois: a.mois, montant, du: nouveauDu, le: a.le, heure: a.heure }
      const apres = { ...etat, paiementsCharges: [...(etat.paiementsCharges || []), paiement] }
      const reste = Math.max(0, nouveauDu - avant.dejaPaye - montant)
      const quand = libelleMois(a.mois)
      return avecToast(apres, reste > 0 ? `${c.nom} : ${fcfa(montant)} payés pour ${quand}, il reste ${fcfa(reste)}.` : `${c.nom} payé : ${fcfa(avant.dejaPaye + montant)} pour ${quand}.`, 'ok')
    }
    case 'CHARGE_ANNULER_PAIEMENT': {
      const p = (etat.paiementsCharges || []).find((x) => x.id === a.id)
      if (!p || p.annulee) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu annules ce paiement.', 'erreur')
      const c = (etat.charges || []).find((x) => x.id === p.chargeId)
      const apres = { ...etat, paiementsCharges: etat.paiementsCharges.map((x) => (x.id === p.id ? { ...x, annulee: marque(a, motif) } : x)) }
      return avecToast(ajouterTraces(apres, a, { genre: 'annulation', objet: 'charge', label: `${c?.nom || 'Charge'}, ${libelleMois(p.mois)} : ${fcfa(p.montant)}`, montant: p.montant, motif, ref: p.id, avant: { montant: p.montant } }), 'Paiement retiré : la charge est de nouveau à payer.', 'info')
    }

    // ---------- Imprévus du mois : une dépense d'un seul mois (panne, réparation, amende...), qui ne revient pas ----------
    case 'IMPREVU_AJOUTER': {
      const label = String(a.label || '').trim().slice(0, 60)
      const montant = montantOk(a.montant)
      const mois = a.mois == null ? moisDe(a.le) : a.mois
      if (!label) return avecToast(etat, 'Écris ce qui s’est passé (réparation, panne...).', 'erreur')
      if (!montant) return avecToast(etat, 'Écris le montant (un nombre plus grand que zéro).', 'erreur')
      if (!moisValide(mois) || mois > moisDe(a.le)) return avecToast(etat, 'On ne peut pas noter un imprévu d’un mois qui n’est pas encore arrivé.', 'erreur')
      return avecToast({ ...etat, imprevus: [...(etat.imprevus || []), { id: sid(a, 'i'), label, montant, mois, le: a.le, heure: a.heure }] }, `Imprévu noté : ${label}, ${fcfa(montant)}.`, 'ok')
    }
    // Un imprévu retiré reste dans l'historique (barré, avec la raison), il ne compte plus dans le mois
    case 'IMPREVU_ANNULER': {
      const i = (etat.imprevus || []).find((x) => x.id === a.id)
      if (!i || i.annulee) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu retires cet imprévu.', 'erreur')
      const apres = { ...etat, imprevus: etat.imprevus.map((x) => (x.id === i.id ? { ...x, annulee: marque(a, motif) } : x)) }
      return avecToast(ajouterTraces(apres, a, { genre: 'annulation', objet: 'imprévu', label: `${i.label}, ${libelleMois(i.mois)} : ${fcfa(i.montant)}`, montant: i.montant, motif, ref: i.id, avant: { montant: i.montant } }), 'Imprévu retiré du mois.', 'info')
    }

    // ---------- Promotions ----------
    case 'PROMO_SAUVER': {
      const f = a.promo
      const nom = f.nom.trim()
      if (!nom) return avecToast(etat, 'Écris le nom de la promotion.', 'erreur')
      if (Object.keys(f.lignes).length === 0) return avecToast(etat, 'Choisis au moins un produit en promo.', 'erreur')
      if (f.mode === 'horaire' && (f.jours.length === 0 || !f.debut || !f.fin || f.debut === f.fin)) return avecToast(etat, 'Choisis les jours et les heures de la promotion.', 'erreur')
      const existe = f.id && etat.promos.some((p) => p.id === f.id)
      const promo = { ...f, id: existe ? f.id : sid(a, 'pr'), nom, actif: existe ? f.actif : true }
      const promos = existe ? etat.promos.map((p) => (p.id === promo.id ? promo : p)) : [...etat.promos, promo]
      return avecToast({ ...etat, promos }, existe ? `${nom} mise à jour.` : `${nom} créée.`, 'ok')
    }
    case 'PROMO_ACTIF': {
      const promos = etat.promos.map((p) => (p.id === a.id ? { ...p, actif: a.actif } : p))
      const p = promos.find((x) => x.id === a.id)
      return avecToast({ ...etat, promos }, a.actif ? `${p.nom} activée.` : `${p.nom} désactivée.`, 'info')
    }
    case 'PROMO_SUPPRIMER': {
      const p = etat.promos.find((x) => x.id === a.id)
      return avecToast({ ...etat, promos: etat.promos.filter((x) => x.id !== a.id) }, `${p.nom} supprimée.`, 'info')
    }

    // ---------- Réglages / produits ----------
    // ---------- La carte : ajouter / modifier un produit, régler son stock ----------
    case 'PRODUIT_SAUVER': {
      const f = a.produit
      let nom = f.nom.trim()
      if (!nom) return avecToast(etat, 'Écris le nom du produit.', 'erreur')
      if (!montantOk(f.prix)) return avecToast(etat, 'Écris le prix du produit.', 'erreur')
      const existe = f.id && etat.produits.some((p) => p.id === f.id)
      const id = existe ? f.id : sid(a, 'p')
      const ancien = existe ? etat.produits.find((p) => p.id === id) : null
      // Deux formats, un seul stock (jus : verre et litre ; alcool : dose et bouteille) : le petit format porte le stock,
      // le gros format lui est rattaché. On ne passe un produit existant dans ce mode qu'à sa création : changer ses unités fausserait son stock.
      const unite = existe ? ancien.unite : f.unite
      const mode = MODES_LIES[unite]
      const litre = !!mode // (nom historique de la variable : vaut pour les deux modes)
      if (litre && !existe && !f.suivi) return avecToast(etat, 'Un produit en deux formats se suit en stock.', 'erreur')
      let base = nom
      if (litre) {
        if (ancien && nom === ancien.nom && ancien.nomBase) base = ancien.nomBase // l'écran Stock renvoie le nom complet
        nom = `${base} (${mode.petit})`
      }
      const taille = litre ? (existe ? ancien.taille : Math.min(mode.max, Math.max(mode.min, entier(f.taille) || mode.defaut))) : f.suivi ? f.taille || 1 : undefined
      // fournisseur écrit à la main : on retrouve la fiche du même nom, sinon on la crée
      let fournisseurs = etat.fournisseurs
      let fournisseurId = f.fournisseurId
      const nomF = String(f.fournisseurNom || '').trim().slice(0, 40)
      let nouveauF = null
      if (nomF) {
        const deja = fournisseurs.find((x) => cleTable(x.nom) === cleTable(nomF))
        if (deja) fournisseurId = deja.id
        else { nouveauF = { id: sid(a, 'f'), nom: nomF, tel: '' }; fournisseurs = [...fournisseurs, nouveauF]; fournisseurId = nouveauF.id }
      }
      const suivi = litre ? true : f.suivi
      const nouveau = { id, nom, prix: montantOk(f.prix), categorie: f.categorie, art: f.art, etiquette: f.etiquette, ...(litre ? { unite, nomBase: base } : {}), stockId: suivi ? id : undefined, taille, seuil: suivi ? f.seuil : undefined, max: suivi ? Math.max(f.max ?? 0, (f.seuil ?? 1) + 1) : undefined, achat: f.achat === undefined ? ancien?.achat : f.achat > 0 ? f.achat : undefined, fournisseurId: fournisseurId === undefined ? ancien?.fournisseurId : fournisseurId || undefined, actif: true }
      let produits = existe ? etat.produits.map((p) => (p.id === id ? { ...p, ...nouveau } : p)) : [...etat.produits, nouveau]
      let panierApres = etat.panier
      if (litre) {
        // le produit « litre » : son prix à lui, le même prix d'achat (c'est le prix d'un litre), et il suit le produit « verre »
        const enfant = produits.find((x) => x.lieA === id)
        const prixLitre = f.prixLitre === undefined ? (enfant && !enfant.sansLitre ? enfant.prix : 0) : montantOk(f.prixLitre)
        const achatL = produits.find((x) => x.id === id).achat
        if (prixLitre > 0) {
          const fiche = { nom: `${base} (${mode.gros})`, nomBase: base, prix: prixLitre, categorie: f.categorie, art: nouveau.art, etiquette: f.etiquette, lieA: id, achat: achatL, taille: undefined, actif: true, sansLitre: undefined }
          produits = enfant ? produits.map((x) => (x.id === enfant.id ? { ...x, ...fiche } : x)) : [...produits, { id: sid(a, 'l'), ...fiche }]
        } else if (enfant) {
          produits = produits.map((x) => (x.id === enfant.id ? { ...x, actif: false, sansLitre: true } : x))
          if (panierApres[enfant.id]) { panierApres = { ...panierApres }; delete panierApres[enfant.id] }
        }
      }
      const stock = copie(etat.stock)
      let mouvements = etat.mouvements
      if (suivi) {
        const avant = stock[id]?.recu
        // sans quantité envoyée (fiche enregistrée sans toucher au stock), le stock d'un produit existant ne bouge pas
        const recu = existe && f.recu === undefined ? (avant ?? 0) : Math.max(0, entier(f.recu))
        stock[id] = { recu }
        if (!existe && recu > 0) mouvements = [{ id: sid(a, 'm'), type: 'reception', produitId: id, n: recu, heure: a.heure, le: a.le }, ...mouvements]
        if (existe && avant !== recu) mouvements = [{ id: sid(a, 'm'), type: 'reception', produitId: id, n: recu - (avant ?? 0), heure: a.heure, le: a.le, correction: true }, ...mouvements]
      }
      const nomAffiche = litre ? base : nom
      return avecToast({ ...etat, produits, stock, mouvements, fournisseurs, panier: panierApres }, (existe ? `${nomAffiche} mis à jour.` : `${nomAffiche} ajouté à la carte.`) + (nouveauF ? ` Fournisseur « ${nouveauF.nom} » ajouté.` : ''), 'ok')
    }
    case 'PRODUIT_ACTIF': {
      const p = produit(etat, a.id)
      const panier = { ...etat.panier }
      // le litre d'un jus suit son verre : retirer l'un retire l'autre, remettre l'un remet l'autre (sauf s'il n'a plus de prix au litre)
      const lie = (x) => x.id === a.id || (x.lieA === a.id && (!a.actif || !x.sansLitre))
      for (const x of etat.produits) if (!a.actif && lie(x)) delete panier[x.id]
      const produits = etat.produits.map((x) => (lie(x) ? { ...x, actif: a.actif } : x))
      const nomP = p.nomBase || p.nom
      return avecToast({ ...etat, produits, panier }, a.actif ? `${nomP} remis sur la carte.` : `${nomP} retiré de la carte.`, 'info')
    }
    case 'REGLAGE':
      return { ...etat, reglages: { ...etat.reglages, [a.cle]: a.valeur } }
    case 'MOYEN': {
      if (a.id === 'especes') return avecToast(etat, 'Les espèces restent toujours actives.', 'info')
      const moyens = { ...etat.reglages.moyens, [a.id]: a.valeur }
      return { ...etat, reglages: { ...etat.reglages, moyens } }
    }

    // ---------- Clôture ----------
    case 'CLOTURER': {
      if (etat.cloture) return etat
      return cloturer(etat, a, a.auto === 'coupure' ? 'coupure' : false)
    }
    // Corriger une journée déjà clôturée : on ouvre une correction (avec son motif), on corrige, on termine.
    // La journée garde sa version d'avant, et ses rapports sont marqués « corrigé après clôture ».
    case 'CORRECTION_OUVRIR': {
      if (!etat.reel) return avecToast(etat, 'En démo, relance une nouvelle journée. La correction après clôture existe pour le vrai bar.', 'info')
      if (!etat.cloture || !etat.soireeId) return avecToast(etat, 'Il n’y a pas de journée clôturée à corriger.', 'erreur')
      if (etat.correction) return etat
      const motif = motifOk(a.motif)
      if (!motif) return avecToast(etat, 'Dis pourquoi tu corriges cette journée.', 'erreur')
      return avecToast({ ...etat, correction: { id: sid(a), motif, le: a.le, heure: a.heure } }, 'Correction ouverte. Fais tes changements, puis termine la correction.', 'info')
    }
    case 'CORRECTION_FERMER': {
      if (!etat.correction) return etat
      return fermerCorrection(etat, a, true)
    }
    case 'NOUVELLE_JOURNEE': {
      if (!etat.reel) {
        return avecToast({ ...etatDepart(), seqToast: etat.seqToast || 0, intro: false, reglages: etat.reglages, clients: etat.clients, ardoise: etat.ardoise.map(({ ceSoir, ticketIds, ...l }) => l), produits: etat.produits, promos: etat.promos, stock: { ...etatDepart().stock, ...Object.fromEntries(Object.entries(etat.stock).filter(([id]) => !DEPART.stock[id])) } }, 'Nouvelle journée prête.', 'ok')
      }
      // vrai bar : une correction ouverte est terminée, une journée pas clôturée l'est d'abord (rien ne se perd).
      let e = etat
      if (e.correction) e = fermerCorrection(e, a, false)
      if (!e.cloture) e = cloturer(e, a, true)
      // la journée garde aussi ses mouvements de stock et les décisions prises après la clôture
      const soirees = e.soirees.map((s) => (s.id === e.soireeId ? { ...s, annexes: { mouvements: copie(e.mouvements), inventaire: copie(e.inventaire), decisions: Object.fromEntries(Object.entries(e.personnel).filter(([, p]) => p.ecartDecision).map(([id, p]) => [id, p.ecartDecision])) } } : s))
      // on garde tout ce qui dure (équipe, stock restant, dettes, ardoise, argent du tiroir), on remet à zéro ce qui est du soir
      const stock = Object.fromEntries(Object.keys(e.stock).map((id) => [id, { ...e.stock[id], recu: Math.max(0, resteDe(e, id)) }]))
      const personnel = Object.fromEntries(Object.entries(e.personnel).map(([id, p]) => [id, { ...p, jours: a.jours?.[id] ?? p.jours, ecartDecision: null, ecartRetenu: false }]))
      // un écart de stock pas encore tranché ne disparaît pas
      const ouverts = Object.fromEntries(Object.entries(e.inventaire?.lignes || {}).filter(([, l]) => l.statut === 'ouvert'))
      return avecToast({
        ...e,
        soirees,
        soireeId: null,
        correction: null,
        ventes: Object.fromEntries(e.serveurs.map((s) => [s.id, { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {} }])),
        stock,
        personnel,
        presence: {},
        depenses: [],
        panier: {},
        journal: [],
        mouvements: [],
        courbe: COURBE_DEPART.map((x) => ({ ...x, v: 0 })),
        momo: [],
        momoControle: { mtn: null, moov: null, celtiis: null },
        caisse: { fond: Math.min(PLAFOND, Math.max(0, entier(a.fond))), mouvements: [], comptage: null },
        caissesC: Object.fromEntries(Object.keys(e.caissesC || {}).map((k) => { const t = e.caissesC[k]; return [k, { fond: Math.min(PLAFOND, Math.max(0, t.cloture?.compte ?? t.comptage?.compte ?? detailCaisse(e, k).attendu)), mouvements: [], comptage: null, cloture: null }] })),
        ardoise: e.ardoise.map(({ ceSoir, ticketIds, ...l }) => l),
        inventaire: Object.keys(ouverts).length ? { heure: e.inventaire.heure, lignes: ouverts } : null,
        serveurId: null,
        table: '',
        cloture: false,
        ouvertLe: null,
        releves: [], // les changements d'équipe appartiennent à la journée qui vient d'être gardée
      }, 'Nouvelle journée prête. Le stock restant et l’argent du tiroir sont gardés.', 'ok')
    }

    // ---------- Sauvegarde ----------
    case 'COMMENCER_REEL':
      return avecToast({ ...etatVide(a.nom), seqToast: etat.seqToast || 0 }, 'Ton bar est prêt. Ajoute tes serveurs dans Équipe.', 'ok')
    // démo seulement : on efface tout ce qui y a été fait, on retombe sur la page d'accueil (un vrai bar n'est jamais touché)
    case 'EFFACER_DEMO':
      return etat.reel ? etat : { ...etatDepart(), seqToast: etat.seqToast || 0 }
    case 'REMETTRE_DEMO':
      return { ...etatDepart(), seqToast: etat.seqToast || 0, intro: false }
    // une sauvegarde n'est acceptée que si chaque champ est bon (le réducteur revérifie, même si l'écran l'a déjà fait)
    case 'RESTAURER': {
      const problemes = verifierEtat(a.etat)
      if (problemes.length) return avecToast(etat, 'Cette sauvegarde est abîmée : rien n’a été changé.', 'erreur')
      return avecToast({ ...a.etat, seqToast: Math.max(a.etat.seqToast || 0, etat.seqToast || 0) }, 'Sauvegarde restaurée.', 'ok')
    }
    case 'NOM_BAR': {
      const nom = (a.nom || '').trim()
      return nom ? avecToast({ ...etat, nomBar: nom.slice(0, 40) }, 'Nom enregistré.', 'ok') : etat
    }
    // Le logo du bar : une petite image (déjà réduite par l'écran). Vide = on retire le logo.
    case 'LOGO_BAR': {
      const logo = a.logo == null ? '' : a.logo
      if (!logoValide(logo)) return avecToast(etat, 'Cette image ne peut pas servir de logo (trop lourde ou pas une image).', 'erreur')
      return avecToast({ ...etat, logoBar: logo }, logo ? 'Logo enregistré.' : 'Logo retiré.', 'ok')
    }
    case 'COPIE_FAITE':
      return { ...etat, derniereCopie: a.le }

    case 'FIN_INTRO':
      return { ...etat, intro: false }
    case 'OUVRIR_OFFRE':
      return { ...etat, offre: true }
    case 'FERMER_OFFRE':
      return { ...etat, offre: false }
    case 'TOAST':
      return avecToast(etat, a.texte, a.ton)
    case 'FERMER_TOAST':
      return { ...etat, toast: null }
    case 'FERMER_SUCCES':
      return { ...etat, succes: null }
    default:
      return etat
  }
}
