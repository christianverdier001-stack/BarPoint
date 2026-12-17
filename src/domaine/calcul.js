// Tous les chiffres, calculés à un seul endroit : les écrans, la clôture et les Rapports lisent le même calcul.
import { consomme, caissesDe, detailCaisse, directDe, duClient, estFeminin, estVendeur, maintenant, momoMort, prixEffectif, promoEnCours, resteFacture, totalPanier, vendusTotal, vivante } from './outils.js'

// ---- Tous les chiffres, calculés à un seul endroit : les écrans, la clôture et les Rapports lisent le même calcul ----
export function calculer(etat, now = maintenant()) {
  const coutUnitaire = (p) => (p.achat > 0 ? p.achat / ((p.taille || 1) > 1 ? p.taille : 1) : 0)
  const produits = etat.produits.filter((p) => p.actif).map((p) => {
    const e = prixEffectif(etat, p.id, now)
    const cu = coutUnitaire(p)
    return { ...p, prixNormal: p.prix, prix: e.prix, promo: e.promo, coutUnitaire: cu, marge: cu > 0 ? e.prix - cu : null }
  })
  const promosEnCours = (etat.promos || []).filter((p) => promoEnCours(p, now))
  // ---- Prix d'achat, marge et vrai bénéfice ----
  const enAttente = {} // ce qui est sorti mais pas encore réglé par le client : on ne le compte pas encore
  for (const c of etat.journal) if (c.statut === 'ouverte') for (const [pid, q] of Object.entries(c.lignes)) enAttente[pid] = (enAttente[pid] || 0) + q
  let coutMarchandises = 0
  for (const p of etat.produits) coutMarchandises += Math.max(0, vendusTotal(etat, p.id) - (enAttente[p.id] || 0)) * coutUnitaire(p)
  coutMarchandises = Math.round(coutMarchandises)
  // ---- Mobile Money ----
  const montantM = (m) => m.ticketParts.filter(vivante).reduce((x, p) => x + p.montant, 0)
  const momoActifs = etat.momo.filter((m) => m.statut !== 'annule')
  const parOp = Object.fromEntries(['mtn', 'moov', 'celtiis'].map((op) => {
    const declare = momoActifs.filter((m) => m.operateur === op && m.statut !== 'introuvable').reduce((x, m) => x + montantM(m), 0)
    const controle = etat.momoControle[op]
    return [op, { declare, controle, ecart: controle == null ? null : controle - declare }]
  }))
  const momoSomme = (st) => momoActifs.filter((m) => m.statut === st).reduce((x, m) => x + montantM(m), 0)
  const momoDetail = {
    liste: momoActifs.map((m) => ({ ...m, montant: montantM(m) })),
    parOp,
    declare: Object.values(parOp).reduce((x, o) => x + o.declare, 0),
    verifie: momoSomme('recu'),
    aVerifier: momoSomme('attendu'),
    nbAVerifier: momoActifs.filter((m) => m.statut === 'attendu').length,
    sansRef: momoActifs.filter((m) => m.statut === 'attendu' && !m.reference).length,
    introuvable: momoSomme('introuvable'),
  }
  const sansAchat = etat.produits.filter((p) => p.actif && p.stockId && !(p.achat > 0))
  const lignes = etat.serveurs.map((s) => {
    const v = etat.ventes[s.id]
    const cmds = etat.journal.filter((j) => j.serveurId === s.id)
    const sorties = cmds.filter((j) => j.statut !== 'annulee').length
    const aEncaisser = cmds.filter((j) => j.statut === 'ouverte').reduce((t, j) => t + j.total, 0)
    const nbOuvertes = cmds.filter((j) => j.statut === 'ouverte').length
    const impayes = cmds.filter((j) => j.statut === 'impayee').reduce((t, j) => t + j.total, 0)
    const direct = directDe(etat, s.id) // espèces prises par le caissier : rien à remettre
    const valeurPrises = etat.produits.reduce((t, p) => t + (v.qte?.[p.id] || 0) * p.prix, 0)
    return {
      ...s,
      il: estFeminin(s.role) ? 'Elle' : 'Il',
      vend: estVendeur(s),
      vendu: v.espece + v.momo,
      espece: v.espece,
      momo: v.momo,
      remis: v.remis,
      direct,
      remises: (v.remises || []).filter(vivante),
      remisesAnnulees: (v.remises || []).filter((r) => r.annulee),
      fin: v.fin || null,
      ecart: v.remis + direct - v.espece,
      doit: v.espece - v.remis - direct, // négatif = excédent
      qte: v.qte || {},
      sorties,
      aEncaisser,
      nbOuvertes,
      impayes,
      ardoise: v.ardoise || 0,
      valeurPrises,
    }
  })
  // ---- Personnel : le compte de chaque employé ----
  const personnelCalc = {}
  for (const l of lignes) {
    const pe0 = etat.personnel[l.id] || { salaire: null, jours: 0, mouvements: [] }
    const pe = { ...pe0, mouvements: pe0.mouvements.filter(vivante) }
    const present = etat.presence[l.id] ?? (l.sorties > 0 || l.vendu > 0 || !!l.fin)
    const jours = pe.jours + (present ? 1 : 0)
    const sal = pe.salaire
    const gagne = sal ? (sal.periode === 'soir' ? jours * sal.montant : sal.montant) : 0
    const somme = (type) => pe.mouvements.filter((m) => m.type === type).reduce((x, m) => x + m.montant, 0)
    const avances = somme('avance')
    const retenues = somme('retenue')
    const payes = somme('paiement')
    const decide = !!pe.ecartDecision || !!pe.ecartRetenu // décision déjà prise (retenue ou « laisser tomber »)
    const ecartSoir = l.fin && !decide ? Math.max(0, l.doit) + l.impayes : 0
    personnelCalc[l.id] = { ...pe, mouvementsAnnules: pe0.mouvements.filter((m) => m.annulee), present, jours, gagne, avances, retenues, payes, reste: gagne - avances - retenues - payes, ecartSoir }
  }
  const personnelAPayer = Object.values(personnelCalc).reduce((x, p) => x + Math.max(0, p.reste), 0)
  // ---- Ardoise ----
  const clientsCalc = etat.clients.filter((c) => !c.supprime).map((c) => ({ ...c, du: duClient(etat, c.id) }))
  const ardoiseTotal = clientsCalc.reduce((x, c) => x + Math.max(0, c.du), 0)
  const avoirTotal = clientsCalc.reduce((x, c) => x + Math.max(0, -c.du), 0) // ce que le bar doit à des clients (vente annulée après un paiement partiel)
  const ardoiseVendue = etat.journal.filter((j) => j.ardoise && j.statut === 'payee').reduce((x, j) => x + j.total, 0)
  const ardoiseRecue = etat.ardoise.filter((l) => l.type === 'paiement' && l.ceSoir && vivante(l) && !momoMort(etat, l)).reduce((x, l) => x + l.montant, 0)
  const totalVendu = lignes.reduce((s, l) => s + l.vendu, 0)
  const totalAEncaisser = lignes.reduce((s, l) => s + l.aEncaisser, 0)
  const nbOuvertes = lignes.reduce((s, l) => s + l.nbOuvertes, 0)
  const totalImpayes = lignes.reduce((s, l) => s + l.impayes, 0)
  const especesARecevoir = lignes.reduce((s, l) => s + Math.max(0, l.doit), 0)
  const momoRecu = lignes.reduce((s, l) => s + l.momo, 0)
  const depenses = etat.depenses.filter(vivante)
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0)
  const stocks = produits.filter((p) => p.stockId).map((p) => {
    const taille = p.taille || 1
    const recu = etat.stock[p.stockId]?.recu ?? 0
    const vendu = consomme(etat, p.id) // les litres vendus comptent en verres
    const reste = recu - vendu
    const seuilCasiers = p.seuil ?? etat.reglages.seuil
    const casiersEnCommande = (etat.commandesF || []).filter((c) => c.statut === 'attendue').reduce((t, c) => t + (c.lignes[p.id] || 0), 0)
    const maxCasiers = Math.max(p.max ?? seuilCasiers * 4, seuilCasiers + 1)
    const maxUnites = maxCasiers * taille
    const niveau = reste < seuilCasiers * taille ? 'bas' : reste > maxUnites ? 'trop' : 'normal'
    return { ...p, taille, recu, vendu, reste, seuilCasiers, maxCasiers, maxUnites, niveau, trop: niveau === 'trop', casiersEnCommande, enCommande: casiersEnCommande * taille, alerte: niveau === 'bas' }
  })
  const top = produits
    .map((p) => {
      const q = vendusTotal(etat, p.id)
      return { ...p, qte: q, ca: q * p.prix }
    })
    .sort((x, y) => y.ca - x.ca)
  return {
    produits,
    promosEnCours,
    lignes, // tout le personnel
    lignesVente: lignes.filter((l) => l.vend), // ceux qui prennent des commandes et remettent de l'argent
    totalVendu,
    totalAEncaisser,
    nbOuvertes,
    totalImpayes,
    especesARecevoir,
    momoRecu,
    totalDepenses,
    depenses,
    depensesAnnulees: etat.depenses.filter((d) => d.annulee),
    avoirTotal,
    ecartsStock: Object.entries(etat.inventaire?.lignes || {}).filter(([, l]) => l.statut === 'ouvert').map(([id, l]) => ({ id, ...l })),
    caisse: detailCaisse(etat),
    // plusieurs caissiers : toutes les caisses du bar (la principale d'abord), et le total en espèces. Dans la vue d'un caissier : sa seule caisse.
    caisses: etat.caisseId ? [] : caissesDe(etat),
    caisseTotale: etat.caisseId ? detailCaisse(etat).attendu : caissesDe(etat).reduce((t, c) => t + c.d.attendu, 0),
    clients: clientsCalc,
    ardoiseTotal,
    ardoiseVendue,
    ardoiseRecue,
    personnel: personnelCalc,
    personnelAPayer,
    dettesFournisseurs: etat.factures.reduce((x, f) => x + resteFacture(f), 0),
    momoDetail,
    coutMarchandises,
    margeBrute: totalVendu - coutMarchandises,
    sansAchat,
    benefice: totalVendu + ardoiseRecue - coutMarchandises - totalDepenses,
    panierTotal: totalPanier(etat, now),
    stocks,
    nbAlertes: stocks.filter((s) => s.alerte).length,
    top,
  }
}
