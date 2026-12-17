import * as M from './store.bundle.mjs'
import { casiersEtBouteilles } from './src/utils.js'
const { reducteur: R, etatVide, etatDepart, lireSauvegarde, diagnostiquerSauvegarde, exporterSauvegarde, duClient, detailCaisse, servicesDe, DROIT_DU_GESTE, peutServeur, resteDe, calculer, joursArchive } = M
const H = { heure: '21:00' }
let N = 0
const LE0 = Date.UTC(2026, 11, 1, 20, 0) // 1er décembre 2026, 21h à Cotonou
// comme la façade de l'app : chaque geste reçoit UN identifiant et UNE date, posés avant d'arriver au réducteur
const res = []
const T = (id, titre, attendu, observe, ok) => { res.push({ id, titre, attendu, observe, ok }); console.log(`${ok ? 'OK  ' : 'ECHEC'} ${id} ${titre}\n      attendu : ${attendu}\n      observé : ${observe}`) }
const run = (e, ...acts) => acts.reduce((s, a) => { N++; return R(s, { ...H, opId: `op${N}`, le: LE0 + N * 1000, ...a }) }, e)
const bar = () => { let e = etatVide('Test'); e = run(e, { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' }, { type: 'AJOUTER_SERVEUR', nom: 'Mariam', role: 'serveuse' }); return e }
const sid = (e, n) => e.serveurs.find((s) => s.nom === n).id
const prise = (e, who, lignes, table = '', extra = {}) => {
  e = run(e, { type: 'CHOISIR_SERVEUR', id: sid(e, who) })
  // règle « pas de stock, pas de vente » : le bar de test reçoit juste ce qui manque, comme un gérant qui a rentré sa livraison
  for (const [id, q] of Object.entries(lignes)) { const p = e.produits.find((x) => x.id === id); const manque = p?.stockId ? q - resteDe(e, id) : 0; if (manque > 0) e = run(e, { type: 'AJOUTER_CASIERS', id, casiers: Math.ceil(manque / (p.taille || 1)) }) }
  for (const [id, q] of Object.entries(lignes)) e = run(e, { type: 'SET_QTE', id, qte: q })
  if (table) e = run(e, { type: 'SET_TABLE', table })
  return run(e, { type: 'PRISE', ...extra })
}
const ids = (e) => e.journal.map((j) => j.id)
const sumPayee = (e, who) => e.journal.filter((j) => j.serveurId === sid(e, who) && j.statut === 'payee').reduce((t, j) => t + j.total, 0)

// ---- Scénarios métier (les 30 du plan d'audit, rejoués sur le code corrigé) ----
const payer = (e, who, lignes, pay = 'especes', extra = {}) => { e = prise(e, who, lignes); return run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: pay, ...extra }) }
{ // T1 espèces
  let e = prise(bar(), 'Jean', { beninoise: 3 }) // 3 x 700
  const id = e.journal[0].id
  e = run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: 'especes' })
  const v = e.ventes[sid(e, 'Jean')]
  T('T1', 'Vente payée en espèces', 'espece=2100, momo=0, ticket payé, pas de ligne MoMo', `espece=${v.espece} momo=${v.momo} statut=${e.journal[0].statut} momoLignes=${e.momo.length}`, v.espece === 2100 && v.momo === 0 && e.journal[0].statut === 'payee' && e.momo.length === 0)
  const e2 = run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: 'especes' })
  T('T8a', 'Double encaissement du même ticket (nouveau geste, même état)', 'rien ne change (2100)', `espece=${e2.ventes[sid(e2, 'Jean')].espece}`, e2.ventes[sid(e2, 'Jean')].espece === 2100)
}
{ // T2 MoMo
  let e = prise(bar(), 'Jean', { castel: 2, poisson: 1 }) // 1400+5000
  const id = e.journal[0].id
  e = run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: 'mtn', reference: 'TX123' })
  const v = e.ventes[sid(e, 'Jean')]
  T('T2', 'Vente payée par Mobile Money', 'momo=6400, espece=0, 1 ligne MoMo « attendu »', `momo=${v.momo} espece=${v.espece} ligne=${e.momo[0]?.statut}`, v.momo === 6400 && v.espece === 0 && e.momo[0]?.statut === 'attendu')
  const e2 = run(e, { type: 'MOMO_STATUT', id: e.momo[0].id, statut: 'introuvable' })
  const v2 = e2.ventes[sid(e2, 'Jean')]
  T('T2b', 'MoMo introuvable', 'le montant devient espèces dues (espece=6400, momo=0)', `espece=${v2.espece} momo=${v2.momo}`, v2.espece === 6400 && v2.momo === 0)
  // annuler une vente MoMo : le paiement garde ses lignes d'origine, la part est marquée annulée
  const e3 = run(e, { type: 'ANNULER_VENTE', id, motif: 'Client remboursé' })
  T('T2c', 'Annuler une vente payée en MoMo', 'compteur à 0, ligne MoMo gardée (statut annulé, part annulée), trace', `momo=${e3.ventes[sid(e3, 'Jean')].momo} ligneMomo=${e3.momo.length} statut=${e3.momo[0].statut} partAnnulee=${!!e3.momo[0].ticketParts[0].annulee} traces=${e3.traces.length}`, e3.ventes[sid(e3, 'Jean')].momo === 0 && e3.momo.length === 1 && e3.momo[0].statut === 'annule' && e3.momo[0].ticketParts[0].annulee && e3.traces.length === 1)
}
{ // T3 à encaisser / ardoise / partiel
  let e = prise(bar(), 'Jean', { beninoise: 2 })
  const aEnc = e.journal.filter((j) => j.statut === 'ouverte').reduce((t, j) => t + j.total, 0)
  T('T3a', 'Vente « à encaisser » (prise ouverte)', 'ticket ouvert 1400, rien dans espece/momo', `ouvert=${aEnc} espece=${e.ventes[sid(e, 'Jean')].espece}`, aEnc === 1400 && e.ventes[sid(e, 'Jean')].espece === 0)
  const id = e.journal[0].id
  const e2 = run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: 'especes', retours: { beninoise: 1 } })
  T('T3b', 'Partiellement encaissée (1 bouteille rendue)', 'encaissé 700, 1 bouteille revenue au stock (12 reçues − 2 prises + 1 rendue = 11), trace du retour', `espece=${e2.ventes[sid(e2, 'Jean')].espece} lignes=${JSON.stringify(e2.journal[0].lignes)} totalTicket=${e2.journal[0].total} retourTrace=${e2.mouvements.some((m) => m.type === 'retour')}`, e2.ventes[sid(e2, 'Jean')].espece === 700 && e2.mouvements.some((m) => m.type === 'retour') && resteDe(e2, 'beninoise') === 11)
  const t2 = e2.journal[0]
  T('T3b-bis', '… le ticket garde-t-il ce qui a été servi à l’origine ?', 'ticket d’origine (2 bouteilles / 1400) toujours lisible + une ligne « rendu »', `origine=${JSON.stringify(t2.origine)} retours=${JSON.stringify(t2.retours?.map((r) => r.lignes))} total actuel=${t2.total}`, t2.origine?.total === 1400 && t2.origine?.lignes.beninoise === 2 && t2.retours?.length === 1 && t2.total === 700)
  let e3 = run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: 'ardoise', nouveauClient: 'Koffi' })
  const cid = e3.clients[0]?.id
  T('T3c', 'Vente sur ardoise', 'dette client = 1400, pas d’espèces', `dû=${duClient(e3, cid)} espece=${e3.ventes[sid(e3, 'Jean')].espece} ardoise=${e3.ventes[sid(e3, 'Jean')].ardoise}`, duClient(e3, cid) === 1400)
  const e4 = run(e3, { type: 'ANNULER_VENTE', id, motif: 'Erreur de saisie' })
  const tk4 = e4.journal[0]
  T('T6a', 'Annuler une vente sur ardoise', 'la dette est neutralisée MAIS la ligne d’ardoise et une trace datée (quand, pourquoi) restent', `dû=${duClient(e4, cid)} lignesArdoise=${e4.ardoise.length} ticket=${tk4.statut} annulation=${JSON.stringify(tk4.annulation)} traces=${e4.traces.length} (${e4.traces[0]?.objet}, motif « ${e4.traces[0]?.motif} »)`, duClient(e4, cid) === 0 && e4.ardoise.length === 2 && tk4.statut === 'annulee' && tk4.annulation?.motif === 'Erreur de saisie' && tk4.annulation?.le && e4.traces.length === 1 && tk4.total === 1400 && Object.keys(tk4.lignes).length === 1)
  const e5 = run(e3, { type: 'ANNULER_VENTE', id })
  T('T6b', 'Annuler une vente sans dire pourquoi', 'refusé (motif obligatoire), rien ne change', `statut=${e5.journal[0].statut} traces=${e5.traces.length} toast=${e5.toast?.ton}`, e5.journal[0].statut === 'payee' && e5.traces.length === 0 && e5.toast?.ton === 'erreur')
  const e6 = run(e4, { type: 'ANNULER_VENTE', id, motif: 'Encore' })
  T('T6c', 'Annuler deux fois la même vente', 'la deuxième fois ne fait rien', `traces=${e6.traces.length} lignesArdoise=${e6.ardoise.length}`, e6.traces.length === 1 && e6.ardoise.length === 2)
}
{ // T4 dépenses
  let e = run(bar(), { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 5000, caisse: true })
  const id = e.depenses[0].id
  const c1 = detailCaisse(e).attendu
  e = run(e, { type: 'SUPPRIMER_DEPENSE', id, motif: 'Saisie en double' })
  const c = calculer(e)
  T('T4', 'Dépense enregistrée puis annulée', 'la dépense reste dans l’historique, marquée annulée, et ne compte plus', `lignes=${e.depenses.length} annulée=${!!e.depenses[0].annulee} totalDépenses=${c.totalDepenses} tiroir avant=${c1} après=${detailCaisse(e).attendu} traces=${e.traces.length}`, e.depenses.length === 1 && !!e.depenses[0].annulee && c.totalDepenses === 0 && detailCaisse(e).attendu === c1 + 5000 && e.traces.length === 1)
  const e2 = run(bar(), { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: -5000, caisse: true })
  T('T4b', 'Dépense avec montant négatif envoyée au store', 'refusée par le store', `lignes=${e2.depenses.length}`, e2.depenses.length === 0)
  const e3 = run(bar(), { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 0 }, { type: 'AJOUTER_DEPENSE', label: '  ', montant: 500 }, { type: 'AJOUTER_DEPENSE', label: 'x', montant: 'abc' }, { type: 'AJOUTER_DEPENSE', label: 'x', montant: 5e12 })
  const e4 = run(bar(), { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 1250.9 })
  T('T4c', 'Dépense à zéro, sans libellé, en texte, démesurée ; décimale', 'les 4 premières refusées, 1250.9 → 1250 entier', `refusées=${e3.depenses.length === 0} décimale→${e4.depenses[0]?.montant}`, e3.depenses.length === 0 && e4.depenses[0]?.montant === 1250)
  const e5 = run(bar(), { type: 'REMISE', id: bar().serveurs[0]?.id ?? 'x', montant: 0 }, { type: 'CAISSE_MOUVEMENT', sens: 'sortie', montant: -3 }, { type: 'CAISSE_MOUVEMENT', sens: 'nimporte', montant: 3 })
  T('T4d', 'Montants invalides sur remise et caisse', 'refusés', `mouvements caisse=${e5.caisse.mouvements.length}`, e5.caisse.mouvements.length === 0)
}
{ // T5 stock
  let e = bar()
  e = run(e, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 2 }) // 24
  e = prise(e, 'Jean', { beninoise: 5 })
  const reste = resteDe(e, 'beninoise')
  let e2 = run(e, { type: 'STOCK_COMPTER', id: 'beninoise', compte: 15 }) // théorique 19
  T('T5a', 'Mouvement de stock : réception + vente', 'reste = 24 - 5 = 19', `reste=${reste}`, reste === 19)
  const lg = e2.inventaire.lignes.beninoise
  T('T5b', 'Comptage avec écart (-4)', 'l’écart est noté « ouvert », le stock n’est PAS corrigé sans décision', `reste après comptage=${resteDe(e2, 'beninoise')} écart=${lg.ecart} statut=${lg.statut}`, resteDe(e2, 'beninoise') === 19 && lg.ecart === -4 && lg.statut === 'ouvert')
  const e2b = run(e2, { type: 'STOCK_ECART_REGLER', id: 'beninoise', decision: 'corriger' })
  T('T5b2', '… le gérant corrige : un mouvement signé s’ajoute', 'reste = 15, mouvement « ajustement » -4, trace', `reste=${resteDe(e2b, 'beninoise')} mvt=${JSON.stringify(e2b.mouvements[0])} statut=${e2b.inventaire.lignes.beninoise.statut} traces=${e2b.traces.length}`, resteDe(e2b, 'beninoise') === 15 && e2b.mouvements[0].type === 'ajustement' && e2b.mouvements[0].n === -4 && e2b.traces.length === 1)
  const e2c = run(e2, { type: 'STOCK_ECART_REGLER', id: 'beninoise', decision: 'garder' })
  const e2d = run(e2, { type: 'STOCK_ECART_REGLER', id: 'beninoise', decision: 'garder', motif: 'Bouteilles chez le voisin' })
  T('T5b3', '… le gérant garde le stock noté (motif obligatoire)', 'sans motif refusé ; avec motif stock inchangé (19), écart gardé écrit', `sansMotif=${e2c.inventaire.lignes.beninoise.statut} avecMotif=${e2d.inventaire.lignes.beninoise.statut}/reste ${resteDe(e2d, 'beninoise')}`, e2c.inventaire.lignes.beninoise.statut === 'ouvert' && e2d.inventaire.lignes.beninoise.statut === 'garde' && resteDe(e2d, 'beninoise') === 19)
  const e2e = run(e2b, { type: 'STOCK_ECART_REGLER', id: 'beninoise', decision: 'corriger' })
  T('T5b4', '… régler deux fois le même écart', 'la deuxième fois ne fait rien (reste 15)', `reste=${resteDe(e2e, 'beninoise')}`, resteDe(e2e, 'beninoise') === 15)
  let e3 = run(bar(), { type: 'CHOISIR_SERVEUR', id: sid(bar(), 'Jean') })
  e3 = run(bar(), { type: 'CHOISIR_SERVEUR', id: e3.serveurs[0].id }, { type: 'SET_QTE', id: 'beninoise', qte: 50 }, { type: 'PRISE' })
  T('T5c', 'Vente de 50 bières avec 0 en stock', 'REFUSÉE (décision du gérant, D6 : pas de stock, pas de vente) : aucun ticket, stock inchangé à 0', `tickets=${e3.journal.length} reste=${resteDe(e3, 'beninoise')} message=${e3.toast?.texte}`, e3.journal.length === 0 && resteDe(e3, 'beninoise') === 0)
  let e4 = bar()
  for (let i = 0; i < 100; i++) e4 = run(e4, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 })
  T('T5d', '100 réceptions de stock, historique conservé', '100 mouvements gardés', `mouvements gardés=${e4.mouvements.length}`, e4.mouvements.length === 100)
  const e5 = run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 0 }, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: -2 }, { type: 'STOCK_COMPTER', id: 'beninoise', compte: '' }, { type: 'STOCK_COMPTER', id: 'beninoise', compte: 'abc' })
  T('T5e', 'Casiers à 0 ou négatifs, comptage vide ou en texte', 'refusés, stock intact', `reçu=${e5.stock.beninoise.recu} mouvements=${e5.mouvements.length}`, e5.stock.beninoise.recu === 0 && e5.mouvements.length === 0)
}
{ // T7 clôture figée
  let e = prise(bar(), 'Jean', { beninoise: 10 })
  e = run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes' }) // 7000 espèces
  e = run(e, { type: 'REMISE', id: sid(e, 'Jean'), montant: 6000 }) // manque 1000
  const v = e.ventes[sid(e, 'Jean')]
  T('T7a', 'Clôture avec écart : l’écart est visible', 'écart -1000 visible', `remis-espece=${v.remis - v.espece}`, v.remis - v.espece === -1000)
  let c = run(e, { type: 'CLOTURER' })
  const journée = c.soirees[0]
  T('T7a2', 'Clôture : la journée est gardée en entier et l’archive en découle', '1 journée avec tickets/remises/caisse, archive.vendu=7000 manque=1000', `soirees=${c.soirees.length} tickets=${journée.detail.journal.length} archive=${JSON.stringify(c.archive[0])}`, c.soirees.length === 1 && journée.detail.journal.length === 1 && c.archive[0].vendu === 7000 && c.archive[0].manque === 1000)
  let c2 = run(c, { type: 'REMISE', id: sid(c, 'Jean'), montant: 1000 }, { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 3000, caisse: true })
  T('T7b', 'Après clôture : une remise et une dépense sont-elles refusées ?', 'refusées (journée figée)', `remis=${c2.ventes[sid(c2, 'Jean')].remis} (avant 6000), dépenses=${c2.depenses.length} (avant 0)`, c2.ventes[sid(c2, 'Jean')].remis === 6000 && c2.depenses.length === 0)
  const tous = ['ANNULER_VENTE', 'SUPPRIMER_DEPENSE', 'CAISSE_MOUVEMENT', 'CAISSE_FOND', 'CAISSE_COMPTER', 'MOMO_STATUT', 'ARDOISE_PAYER', 'FIN_SERVICE', 'ROUVRIR_SERVICE', 'ANNULER_REMISE', 'ENCAISSER_COMMANDE']
  const avantJson = JSON.stringify({ ...c, toast: null, seqToast: 0 })
  let c3 = c; for (const t of tous) c3 = run(c3, { type: t, id: c.journal[0].id, montant: 100, sens: 'sortie', compte: 1, motif: 'x', statut: 'recu', clientId: 'x' })
  T('T7b2', 'Après clôture : 11 autres gestes qui touchent la journée', 'tous refusés, état identique', `identique=${JSON.stringify({ ...c3, toast: null, seqToast: 0 }) === avantJson}`, JSON.stringify({ ...c3, toast: null, seqToast: 0 }) === avantJson)
  const tir = run(c, { type: 'PERSONNEL_MVT', id: sid(c, 'Jean'), mvt: 'avance', montant: 5000, motif: 'Avance', source: 'tiroir' }, { type: 'FACTURE_PAYER', id: 'x', montant: 100, source: 'tiroir' })
  T('T7b3', 'Après clôture : une avance prise dans le tiroir', 'refusée (le tiroir de la journée ne bouge plus)', `mouvements personnel=${tir.personnel[sid(tir, 'Jean')].mouvements.length} caisse=${tir.caisse.mouvements.length}`, tir.personnel[sid(tir, 'Jean')].mouvements.length === 0 && tir.caisse.mouvements.length === 0)
  const dep7 = c2.depenses.reduce((t, d) => t + d.montant, 0)
  T('T7c', '… l’archive (rapports) reste-t-elle égale aux chiffres de la journée ?', 'archive = journée = chiffres en direct (dépenses 0, manque 1000)', `archive.depenses=${c2.archive[0].depenses} / réelles=${dep7} ; archive.manque=${c2.archive[0].manque} / écart réel=${Math.max(0, c2.ventes[sid(c2, 'Jean')].espece - c2.ventes[sid(c2, 'Jean')].remis)}`, c2.archive[0].depenses === dep7 && c2.archive[0].manque === 1000)
  let n = run(c2, { type: 'NOUVELLE_JOURNEE', fond: 0 })
  const sn = n.soirees[0]
  T('T7d', 'Nouvelle journée : le détail de la journée précédente reste consultable', 'tickets, paiements, remises de la veille conservés dans la journée gardée', `journal du jour=${n.journal.length}; journée gardée: tickets=${sn.detail.journal.length} remises=${sn.detail.ventes[sid(n, 'Jean')].remises.length} caisse=${!!sn.detail.caisse}`, n.journal.length === 0 && sn.detail.journal.length === 1 && sn.detail.ventes[sid(n, 'Jean')].remises.length === 1 && n.soireeId === null)
}
{ // T7f correction après clôture
  let e = prise(bar(), 'Jean', { beninoise: 10 })
  e = run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes' }, { type: 'REMISE', id: sid(e, 'Jean'), montant: 6000 }, { type: 'CLOTURER' })
  const sans = run(e, { type: 'CORRECTION_OUVRIR' })
  T('T7f1', 'Ouvrir une correction sans motif', 'refusé', `correction=${JSON.stringify(sans.correction)}`, sans.correction === null)
  let c = run(e, { type: 'CORRECTION_OUVRIR', motif: 'Dépense oubliée' })
  c = run(c, { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 3000, caisse: true }, { type: 'REMISE', id: sid(c, 'Jean'), montant: 1000 })
  c = run(c, { type: 'CORRECTION_FERMER' })
  const s = c.soirees[0]
  T('T7f2', 'Correction après clôture : dépense oubliée + remise tardive', 'journée marquée corrigée, avant/après gardés, version d’origine gardée, archive mise à jour, trace', `corrigee=${s.corrigee} avant.dépenses=${s.corrections[0].avant.depenses} après=${s.corrections[0].apres.depenses} avant.benefice=${s.corrections[0].avant.benefice} après=${s.corrections[0].apres.benefice} origineGardée=${s.corrections[0].detailAvant.depenses.length === 0} archive=${c.archive[0].depenses}/corrigee=${c.archive[0].corrigee} traces=${c.traces.map((t) => t.genre).join(',')} correctionOuverte=${c.correction}`, s.corrigee && s.corrections[0].avant.depenses === 0 && s.corrections[0].apres.depenses === 3000 && s.corrections[0].avant.benefice === 7000 && s.corrections[0].apres.benefice === 4000 && s.corrections[0].detailAvant.depenses.length === 0 && c.archive[0].depenses === 3000 && c.archive[0].corrigee === true && c.traces[0].genre === 'correction' && c.correction === null)
  const sans2 = run(e, { type: 'CORRECTION_OUVRIR', motif: 'Test' }, { type: 'CORRECTION_FERMER' })
  T('T7f3', 'Correction ouverte puis fermée sans rien changer', 'la journée n’est PAS marquée corrigée', `corrigee=${sans2.soirees[0].corrigee} corrections=${sans2.soirees[0].corrections.length}`, !sans2.soirees[0].corrigee && sans2.soirees[0].corrections.length === 0)
  const x = run(c, { type: 'CORRECTION_OUVRIR', motif: 'Deuxième retouche' }, { type: 'SUPPRIMER_DEPENSE', id: c.depenses[0].id, motif: 'Finalement non' }, { type: 'NOUVELLE_JOURNEE', fond: 0 })
  T('T7f4', 'Nouvelle journée lancée pendant une correction ouverte', 'la correction est terminée d’abord : 2 corrections gardées, la 1re version reste lisible', `corrections=${x.soirees[0].corrections.length} bénéfice=${x.soirees[0].bilan.benefice} 1reOrigine.dépenses=${x.soirees[0].corrections[0].detailAvant.depenses.length} correctionOuverte=${x.correction}`, x.soirees[0].corrections.length === 2 && x.soirees[0].bilan.benefice === 7000 && x.soirees[0].corrections[0].detailAvant.depenses.length === 0 && !x.soirees[0].corrections[1].detailAvant.depenses[0].annulee && !!x.soirees[0].detail.depenses[0].annulee)
  const d = run(etatDepart(), { type: 'CLOTURER' }, { type: 'CORRECTION_OUVRIR', motif: 'x' })
  T('T7f5', 'Démo : correction après clôture', 'indisponible (message), la démo ne garde rien', `correction=${d.correction} soirees=${d.soirees.length}`, d.correction === null && d.soirees.length === 0)
  const auto = run(prise(bar(), 'Jean', { beninoise: 2 }), { type: 'NOUVELLE_JOURNEE', fond: 0 })
  T('T7f6', 'Nouvelle journée lancée SANS avoir clôturé', 'la journée est clôturée d’abord (automatiquement) et gardée : rien ne se perd', `soirees=${auto.soirees.length} auto=${auto.soirees[0]?.auto} tickets=${auto.soirees[0]?.detail.journal.length} statut=${auto.soirees[0]?.detail.journal[0].statut} traces=${auto.traces.length}`, auto.soirees.length === 1 && auto.soirees[0].auto && auto.soirees[0].detail.journal.length === 1 && auto.soirees[0].detail.journal[0].statut === 'impayee')
  const deux = run(c, { type: 'NOUVELLE_JOURNEE', fond: 0 }, { type: 'AJOUTER_SERVEUR', nom: 'Z', role: 'serveur' })
  const z = prise(deux, 'Z', { castel: 1 }); const z2 = run(z, { type: 'ENCAISSER_COMMANDE', id: z.journal[0].id, paiementId: 'especes' }, { type: 'CLOTURER' })
  const j = joursArchive(z2.archive)
  T('T7f7', 'Deux journées le même jour', 'deux journées gardées, une seule ligne par jour dans les rapports (somme)', `soirees=${z2.soirees.length} archive=${z2.archive.length} jours=${j.length} vendu=${j[0]?.vendu}`, z2.soirees.length === 2 && j.length === 1 && j[0].vendu === 7000 + 700)
}
{ // T9 corrections / traces
  let e = payer(bar(), 'Jean', { beninoise: 2 })
  const id = e.journal[0].id
  const e2 = run(e, { type: 'ANNULER_VENTE', id, motif: 'Mauvais client' })
  const tk9 = e2.journal[0]
  T('T9a', 'Annuler une vente payée', 'compteurs corrigés (espece=0) ET trace datée de l’annulation', `espece=${e2.ventes[sid(e2, 'Jean')].espece} ticket=${tk9.statut} annulation=${JSON.stringify(tk9.annulation)} trace=${e2.traces[0]?.label}`, e2.ventes[sid(e2, 'Jean')].espece === 0 && tk9.annulation?.le && tk9.annulation.motif === 'Mauvais client' && e2.traces.length === 1)
  let p = run(bar(), { type: 'CAISSE_FOND', montant: 50000 })
  const jean = sid(p, 'Jean')
  p = run(p, { type: 'PERSONNEL_MVT', id: jean, mvt: 'avance', montant: 10000, motif: 'Avance', source: 'tiroir' })
  const apres = detailCaisse(p).attendu
  const lien = p.caisse.mouvements[0].lien
  const pa = run(p, { type: 'PERSONNEL_ANNULER', id: jean, mvtId: p.personnel[jean].mouvements[0].id, motif: 'Avance annulée' })
  T('T9b', 'Annuler une avance prise dans le tiroir', 'le tiroir attendu revient à 50 000, les deux lignes restent (annulées)', `attendu après avance=${apres}, après annulation=${detailCaisse(pa).attendu}, lien=${JSON.stringify(lien)}, caisse annulée=${!!pa.caisse.mouvements[0].annulee}, avance annulée=${!!pa.personnel[jean].mouvements[0].annulee}, lignes: ${pa.caisse.mouvements.length}/${pa.personnel[jean].mouvements.length}`, detailCaisse(pa).attendu === 50000 && pa.caisse.mouvements[0].annulee && pa.personnel[jean].mouvements[0].annulee && pa.caisse.mouvements.length === 1)
  const pb = run(p, { type: 'CAISSE_ANNULER', id: p.caisse.mouvements[0].id, motif: 'Erreur' })
  T('T9b2', 'Annuler la sortie de caisse d’une avance (dans l’autre sens)', 'l’avance du serveur est annulée aussi (le compte du serveur suit)', `attendu=${detailCaisse(pb).attendu} avanceAnnulée=${!!pb.personnel[jean].mouvements[0].annulee} avances=${calculer(pb).personnel[jean].avances}`, detailCaisse(pb).attendu === 50000 && pb.personnel[jean].mouvements[0].annulee && calculer(pb).personnel[jean].avances === 0)
  const pc = run(p, { type: 'PERSONNEL_ANNULER', id: jean, mvtId: p.personnel[jean].mouvements[0].id })
  T('T9b3', 'Annuler une avance sans motif', 'refusé', `annulée=${!!pc.personnel[jean].mouvements[0].annulee}`, !pc.personnel[jean].mouvements[0].annulee)
  const pd = run(p, { type: 'PERSONNEL_RAZ', id: jean })
  T('T9b4', '« Repartir à zéro » le compte d’un serveur', 'compte vidé, ancien compte rangé dans l’historique, trace', `mouvements=${pd.personnel[jean].mouvements.length} historique=${pd.personnel[jean].historique?.[0]?.mouvements.length} traces=${pd.traces.length}`, pd.personnel[jean].mouvements.length === 0 && pd.personnel[jean].historique?.[0]?.mouvements.length === 1 && pd.traces.length === 1)
  let q = payer(bar(), 'Jean', { beninoise: 10 }) // 7000 espèces
  q = run(q, { type: 'FIN_SERVICE', id: sid(q, 'Jean') })
  const avantEc = calculer(q).personnel[sid(q, 'Jean')].ecartSoir
  const q0 = run(q, { type: 'ECART_IGNORER', id: sid(q, 'Jean') })
  q = run(q, { type: 'ECART_IGNORER', id: sid(q, 'Jean'), motif: 'Mariam règle demain' })
  const d = q.personnel[sid(q, 'Jean')].ecartDecision
  for (const motif of ['Écart du jour', 'Écart du soir']) {
    const bj = bar(); const qm = run(bj, { type: 'PERSONNEL_MVT', id: sid(bj, 'Jean'), mvt: 'retenue', montant: 500, motif, source: null })
    T(`T9c-${motif.slice(9)}`, `La retenue « ${motif} » (nouveau nom ou ancien nom déjà gardé dans le journal) est une décision sur l’écart`, 'ecartDecision = retenue', JSON.stringify(qm.personnel[sid(qm, 'Jean')].ecartDecision?.type), qm.personnel[sid(qm, 'Jean')].ecartDecision?.type === 'retenue')
  }
  T('T9c', 'Ignorer l’écart d’un serveur', 'refusé sans motif ; sinon décision datée avec motif et montant, écart plus compté', `sansMotif=${q0.personnel[sid(q0, 'Jean')].ecartDecision} décision=${JSON.stringify(d)} écartAvant=${avantEc} écartAprès=${calculer(q).personnel[sid(q, 'Jean')].ecartSoir}`, q0.personnel[sid(q0, 'Jean')].ecartDecision === null && d?.type === 'ignore' && d.motif && d.le && d.montant === 7000 && calculer(q).personnel[sid(q, 'Jean')].ecartSoir === 0)
}
{ // T9d avoir (ardoise partiellement payée puis vente annulée)
  let e = prise(bar(), 'Jean', { beninoise: 2 })
  const tid = e.journal[0].id
  e = run(e, { type: 'ENCAISSER_COMMANDE', id: tid, paiementId: 'ardoise', nouveauClient: 'Koffi' })
  const cid = e.clients[0].id
  e = run(e, { type: 'ARDOISE_PAYER', clientId: cid, montant: 1000, moyen: 'especes' })
  const k = e.caisse.mouvements[0]
  const a = run(e, { type: 'ANNULER_VENTE', id: tid, motif: 'Vente par erreur' })
  const c = calculer(a)
  T('T9d', 'Vente sur ardoise annulée alors que le client avait déjà payé 1000', 'le client n’est pas à -1000 en silence : un avoir de 1000 est affiché', `dû=${duClient(a, cid)} avoirTotal=${c.avoirTotal} dettes=${c.ardoiseTotal}`, duClient(a, cid) === -1000 && c.avoirTotal === 1000 && c.ardoiseTotal === 0)
  const r = run(a, { type: 'ARDOISE_AVOIR_SOLDER', clientId: cid, mode: 'rembourse' })
  T('T9d2', 'Solder l’avoir en le rendant en espèces', 'dû = 0, sortie du tiroir de 1000 liée à la ligne d’avoir, trace', `dû=${duClient(r, cid)} tiroir=${detailCaisse(r).attendu} (avant ${detailCaisse(a).attendu}) lien=${JSON.stringify(r.caisse.mouvements[0].lien)} traces=${r.traces.length}`, duClient(r, cid) === 0 && detailCaisse(r).attendu === detailCaisse(a).attendu - 1000 && r.caisse.mouvements[0].lien?.kind === 'ardoise' && r.traces.length === 2)
  const r2 = run(r, { type: 'CAISSE_ANNULER', id: r.caisse.mouvements[0].id, motif: 'Finalement non rendu' })
  T('T9d3', 'Annuler cette sortie du tiroir', 'la ligne d’avoir est annulée avec elle : l’avoir revient (-1000)', `dû=${duClient(r2, cid)} tiroir=${detailCaisse(r2).attendu}`, duClient(r2, cid) === -1000 && detailCaisse(r2).attendu === detailCaisse(a).attendu)
  const pas = run(e, { type: 'ARDOISE_AVOIR_SOLDER', clientId: cid, mode: 'consomme' })
  T('T9d4', 'Solder un « avoir » alors que le client doit encore de l’argent', 'refusé', `lignes=${pas.ardoise.length} (avant ${e.ardoise.length})`, pas.ardoise.length === e.ardoise.length)
  const an = run(e, { type: 'ARDOISE_ANNULER', id: k.lien.id, motif: 'Paiement mal noté' })
  T('T9d5', 'Annuler un paiement d’ardoise reçu en espèces', 'dette revient à 1400, apport du tiroir annulé avec lui, lignes gardées', `dû=${duClient(an, cid)} tiroir=${detailCaisse(an).attendu} apportAnnulé=${!!an.caisse.mouvements[0].annulee} lignes=${an.ardoise.length}`, duClient(an, cid) === 1400 && !!an.caisse.mouvements[0].annulee && an.ardoise.length === 2)
  const cs = run(bar(), { type: 'CLIENT_SAUVER', client: { nom: 'Ama', limite: 0 } })
  const cs2 = run(cs, { type: 'ARDOISE_DETTE', clientId: cs.clients[0].id, montant: 500, note: 'Avant BarPoint' }, { type: 'ARDOISE_PAYER', clientId: cs.clients[0].id, montant: 500, moyen: 'especes' }, { type: 'CLIENT_SUPPRIMER', id: cs.clients[0].id })
  T('T9d6', 'Retirer un client dont le compte est à zéro', 'le client disparaît des listes, son historique reste (2 lignes)', `listes=${calculer(cs2).clients.length} lignesGardées=${cs2.ardoise.length} trace=${cs2.traces.length}`, calculer(cs2).clients.length === 0 && cs2.ardoise.length === 2 && cs2.traces.length === 1)
}
{ // T9e MoMo d'ardoise « pas reçu » puis client repaie : le premier paiement ne peut plus revivre (trouvé par le tirage aléatoire, seeds 7 et 39)
  let e = prise(bar(), 'Jean', { beninoise: 2 })
  e = run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'ardoise', nouveauClient: 'Koffi' })
  const cid = e.clients[0].id
  e = run(e, { type: 'ARDOISE_PAYER', clientId: cid, montant: 1400, moyen: 'mtn', reference: 'A1' })
  const m1 = e.momo[0].id
  e = run(e, { type: 'MOMO_STATUT', id: m1, statut: 'introuvable' })
  e = run(e, { type: 'ARDOISE_PAYER', clientId: cid, montant: 1400, moyen: 'especes' })
  const avant = duClient(e, cid)
  const e2 = run(e, { type: 'MOMO_STATUT', id: m1, statut: 'recu' })
  T('T9e', 'Paiement MoMo d’ardoise « pas reçu », le client repaie en espèces, puis on remet le MoMo en « reçu »', 'refusé : le client ne doit pas se retrouver à -1400 sans qu’on le voie', `dû avant=${avant} après=${duClient(e2, cid)} statutMomo=${e2.momo.find((m) => m.id === m1).statut}`, avant === 0 && duClient(e2, cid) === 0 && e2.momo.find((m) => m.id === m1).statut === 'introuvable')
}
{ // T10 identifiants et rejouabilité
  const e = run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 })
  const g = (x) => run(x, { type: 'CHOISIR_SERVEUR', id: sid(x, 'Jean') }, { type: 'SET_QTE', id: 'beninoise', qte: 1 })
  const base = g(e)
  const act = { ...H, type: 'PRISE', opId: 'geste-fixe', le: LE0 }
  const e1 = R(base, act); const e2 = R(base, act)
  T('T10a', 'Même geste sur le même état, deux fois (rejouabilité)', 'résultat identique octet pour octet, mêmes identifiants', `ids ${ids(e1)} puis ${ids(e2)}, identique=${JSON.stringify(e1) === JSON.stringify(e2)}`, JSON.stringify(e1) === JSON.stringify(e2) && ids(e1)[0] === 'geste-fixe')
  const e3 = R(e1, act)
  T('T8b', 'Le MÊME geste (même identifiant) reçu une 2e fois, sur l’état suivant', 'une seule prise (1 ticket, 1 quantité vendue)', `tickets=${e3.journal.length} qte=${e3.ventes[sid(e3, 'Jean')].qte.beninoise}`, e3.journal.length === 1 && e3.ventes[sid(e3, 'Jean')].qte.beninoise === 1)
  let z = prise(bar(), 'Jean', { beninoise: 1 }); z = run(z, { type: 'ENCAISSER_COMMANDE', id: z.journal[0].id, paiementId: 'mtn', nouveauClient: '' })
  const types = new Set([typeof z.journal[0].id, typeof z.momo[0].id, typeof z.serveurs[0].id, typeof z.mouvements[0].id])
  T('T10b', 'Types d’identifiants homogènes', 'un seul type (texte)', `types trouvés : ${[...types].join(' + ')} (ticket=${z.journal[0].id}, momo=${z.momo[0].id}, serveur=${z.serveurs[0].id})`, types.size === 1)
  const enc = { type: 'ENCAISSER_COMMANDE', id: z.journal[0].id, paiementId: 'especes', opId: 'enc-1', le: LE0 }
  const z0 = prise(bar(), 'Jean', { beninoise: 1 })
  const a1 = R(z0, { ...H, ...enc, id: z0.journal[0].id }); const a2 = R(a1, { ...H, ...enc, id: z0.journal[0].id })
  T('T10c', 'Encaissement envoyé deux fois (même identifiant)', 'encaissé une seule fois (700)', `espece=${a2.ventes[sid(a2, 'Jean')].espece}`, a2.ventes[sid(a2, 'Jean')].espece === 700)
  const ardo = (x) => R(x, { ...H, type: 'ENCAISSER_COMMANDE', id: x.journal[0].id, paiementId: 'ardoise', nouveauClient: 'K', opId: 'ar-1', le: LE0 })
  const b1 = ardo(z0), b2 = ardo(b1)
  T('T10d', 'Encaissement sur ardoise envoyé deux fois', 'une seule dette, un seul client', `dettes=${b2.ardoise.length} clients=${b2.clients.length}`, b2.ardoise.length === 1 && b2.clients.length === 1)
  const sans = R(R(etatVide('x'), { ...H, type: 'AJOUTER_SERVEUR', nom: 'A', role: 'serveur' }), { ...H, type: 'AJOUTER_SERVEUR', nom: 'B', role: 'serveur' })
  T('T10e', 'Geste sans identifiant (ancien code)', 'le réducteur lui en donne un, jamais deux fois le même', `ids=${sans.serveurs.map((s) => s.id)}`, sans.serveurs.length === 2 && sans.serveurs[0].id !== sans.serveurs[1].id)
  const ref = R(R(etatVide('x'), { type: 'AJOUTER_SERVEUR', nom: 'A', role: 'serveur', le: 1 }), { type: 'AJOUTER_SERVEUR', nom: 'B', role: 'serveur', le: 2 })
  T('T10f', '… et c’est déterministe', 'même suite de gestes = même état exactement', `identique=${JSON.stringify(sans.serveurs.map((s) => s.id)) === JSON.stringify(ref.serveurs.map((s) => s.id))}`, JSON.stringify(sans.serveurs.map((s) => s.id)) === JSON.stringify(ref.serveurs.map((s) => s.id)))
}
{ // T11 sauvegarde
  let e = prise(bar(), 'Jean', { beninoise: 2 }); const txt = exporterSauvegarde(e)
  const back = lireSauvegarde(txt)
  T('T11a', 'Aller-retour sauvegarde (rechargement de page)', 'état identique', `journal=${back?.etat.journal.length} ventes=${JSON.stringify(back?.etat.ventes[sid(e, 'Jean')].qte)} identiqueTicket=${JSON.stringify(back?.etat.journal) === JSON.stringify(e.journal)}`, back && JSON.stringify(back.etat.journal) === JSON.stringify(e.journal) && JSON.stringify(back.etat.traces) === JSON.stringify(e.traces))
  const faux = JSON.stringify({ v: 1, etat: { serveurs: [], produits: [], journal: [], ventes: {}, stock: {}, depenses: 'nimporte quoi', caisse: null } })
  const lu = lireSauvegarde(faux)
  const dg = diagnostiquerSauvegarde(faux)
  T('T11b', 'Fichier de restauration incohérent (caisse=null)', 'refusé, avec une explication', `accepté=${!!lu} message=« ${dg.erreur} » détails=${(dg.details || []).slice(0, 2).join(' | ')}`, !lu && !!dg.erreur && dg.details?.length > 0)
  let casse = false; try { if (lu) detailCaisse(lu.etat) } catch { casse = true }
  T('T11c', '… et l’app tourne ensuite ?', 'oui', casse ? 'plante au calcul de la caisse' : 'ok', !casse)
  const cas = {}
  const abime = (nom, f) => { const o = JSON.parse(txt); f(o.etat, o); cas[nom] = !!lireSauvegarde(JSON.stringify(o)) }
  abime('ticket d’un serveur inconnu', (s) => { s.journal[0].serveurId = 'fantome' })
  abime('montant NaN (null)', (s) => { s.journal[0].total = null })
  abime('quantité négative', (s) => { s.journal[0].lignes.beninoise = -4 })
  abime('même numéro de ticket deux fois', (s) => { s.journal.push({ ...s.journal[0] }) })
  abime('statut inconnu', (s) => { s.journal[0].statut = 'bizarre' })
  abime('stock illisible', (s) => { s.stock.beninoise = 'beaucoup' })
  abime('ventes d’un serveur absentes', (s) => { delete s.ventes[s.serveurs[0].id] })
  abime('ligne d’ardoise d’un client inconnu', (s) => { s.ardoise.push({ id: 'a', clientId: 'zz', type: 'dette', montant: 5 }) })
  abime('version inconnue', (s, o) => { o.v = 99 })
  abime('prix produit absent', (s) => { delete s.produits[0].prix })
  abime('tableau remplacé par un texte', (s) => { s.depenses = 'x' })
  const refus = Object.values(cas).filter((x) => !x).length
  T('T11d', '11 façons d’abîmer un fichier de sauvegarde', 'les 11 sont refusées', `refusées ${refus}/11 ; acceptées à tort : ${Object.entries(cas).filter(([, v]) => v).map(([k]) => k).join(', ') || 'aucune'}`, refus === 11)
  const bon = lireSauvegarde(JSON.stringify({ ...JSON.parse(txt), v: 1, etat: { ...JSON.parse(txt).etat, archive: [{ iso: '2026-11-30', mois: 10, date: 'Lun 30 Nov', vendu: 100000, momo: 0, cout: 0, depenses: 0, benefice: 100000, manque: 0 }], soirees: undefined, traces: undefined, opsFaites: undefined } }))
  T('T11e', 'Ancienne copie (version 1) : acceptée et remise à niveau', 'acceptée, archive marquée « ancienne », nouveaux champs présents', `acceptée=${!!bon} ancienne=${bon?.etat.archive[0]?.ancienne} soirees=${JSON.stringify(bon?.etat.soirees)} traces=${JSON.stringify(bon?.etat.traces)}`, !!bon && bon.etat.archive[0].ancienne === true && Array.isArray(bon.etat.soirees) && Array.isArray(bon.etat.traces))
  if (bon) { // une vieille copie doit pouvoir continuer : clôturer une journée à côté de l'archive ancienne
    let v = bon.etat
    v = run(v, { type: 'CLOTURER' })
    const j = joursArchive(v.archive)
    T('T11f', 'Ancienne copie : on clôture une journée à côté de l’archive ancienne', 'l’archive ancienne est gardée, la nouvelle s’ajoute', `lignes=${v.archive.length} jours=${j.map((x) => x.iso).join(',')}`, v.archive.some((x) => x.ancienne && x.vendu === 100000) && v.archive.length === 2)
  }
  const e5 = run(bar(), { type: 'RESTAURER', etat: { serveurs: 'non' } })
  T('T11g', 'Action RESTAURER avec des données abîmées (même si l’écran n’a rien vu)', 'refusée, l’état actuel est intact', `serveurs=${e5.serveurs.length}`, e5.serveurs.length === 2)
}
{ // T7e clôture sans écart + T12 comptage de caisse
  let e = prise(bar(), 'Jean', { beninoise: 10 })
  e = run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes' }, { type: 'REMISE', id: sid(e, 'Jean'), montant: 7000 })
  const v = e.ventes[sid(e, 'Jean')]
  const c = run(e, { type: 'CLOTURER' })
  T('T7e', 'Clôture sans écart', 'écart = 0, journée clôturée, 1 ligne d’archive', `écart=${v.remis - v.espece} cloture=${c.cloture} archive=${c.archive.length}`, v.remis - v.espece === 0 && c.cloture && c.archive.length === 1)
  let k = run(bar(), { type: 'CAISSE_FOND', montant: 50000 })
  const att = detailCaisse(k).attendu
  k = run(k, { type: 'CAISSE_COMPTER', compte: 47000 })
  T('T12', 'Comptage du tiroir avec écart (-3000)', 'écart affiché, attendu non modifié', `écart=${k.caisse.comptage.ecart} attendu avant=${att} après=${detailCaisse(k).attendu}`, k.caisse.comptage.ecart === -3000 && detailCaisse(k).attendu === att)
}
{ // T13 écart de fin de service en direct, factures
  let e = payer(bar(), 'Jean', { beninoise: 10 })
  const s = sid(e, 'Jean')
  e = run(e, { type: 'REMISE', id: s, montant: 6000 }, { type: 'FIN_SERVICE', id: s })
  const avant = calculer(e).lignes[0].ecart
  e = run(e, { type: 'REMISE', id: s, montant: 1000 })
  const apres = calculer(e).lignes[0].ecart
  T('T13a', 'Fin de service puis remise de rattrapage : l’écart affiché', 'toujours juste (aucun chiffre figé) : -1000 puis 0', `avant=${avant} après=${apres} champFigé=${'ecartArgent' in e.ventes[s].fin}`, avant === -1000 && apres === 0 && !('ecartArgent' in e.ventes[s].fin))
  let f = run(bar(), { type: 'CAISSE_FOND', montant: 100000 }, { type: 'FOURNISSEUR_SAUVER', fournisseur: { nom: 'Brasserie', tel: '' } })
  f = run(f, { type: 'FACTURE_AJOUTER', fournisseurId: f.fournisseurs[0].id, montant: 20000 })
  f = run(f, { type: 'FACTURE_PAYER', id: f.factures[0].id, montant: 20000, source: 'tiroir' })
  const fa = run(f, { type: 'CAISSE_ANNULER', id: f.caisse.mouvements[0].id, motif: 'Payée par erreur' })
  T('T13b', 'Annuler la sortie de tiroir d’un paiement fournisseur', 'la facture redevient à payer (20 000), tiroir revenu à 100 000', `reste=${M.resteFacture(fa.factures[0])} tiroir=${detailCaisse(fa).attendu} paiementGardé=${fa.factures[0].paiements.length}`, M.resteFacture(fa.factures[0]) === 20000 && detailCaisse(fa).attendu === 100000 && fa.factures[0].paiements.length === 1)
}
{ // T14 écart de stock non tranché à travers une nouvelle journée + capacité
  let e = run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 2 })
  e = run(e, { type: 'STOCK_COMPTER', id: 'beninoise', compte: 20 }, { type: 'CLOTURER' }, { type: 'NOUVELLE_JOURNEE', fond: 0 })
  T('T14a', 'Un écart de stock pas encore tranché traverse la nouvelle journée', 'l’écart (-4) est toujours là, ouvert', `ligne=${JSON.stringify(e.inventaire?.lignes?.beninoise)}`, e.inventaire?.lignes?.beninoise?.statut === 'ouvert' && e.inventaire.lignes.beninoise.ecart === -4)
  e = run(e, { type: 'STOCK_ECART_REGLER', id: 'beninoise', decision: 'corriger' })
  T('T14b', '… et on peut le trancher le lendemain', 'stock = 20', `reste=${resteDe(e, 'beninoise')}`, resteDe(e, 'beninoise') === 20)
}
{ // T15 « pas de stock, pas de vente » (décision du gérant, D6)
  const sj = (e) => run(e, { type: 'CHOISIR_SERVEUR', id: sid(e, 'Jean') })
  // a. aucun stock rentré : la quantité reste à zéro, un message dit quoi faire
  let e = sj(bar())
  e = run(e, { type: 'SET_QTE', id: 'beninoise', qte: 3 })
  T('T15a', 'Produit suivi sans aucun stock : impossible d’en mettre dans la commande', 'panier vide, message « épuisé »', `panier=${JSON.stringify(e.panier)} toast=${e.toast?.texte} ton=${e.toast?.ton}`, Object.keys(e.panier).length === 0 && /épuisé/.test(e.toast?.texte || '') && e.toast.ton === 'erreur')
  // b. un casier (12) : 13 est ramené à 12, avec message
  e = sj(run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 }))
  e = run(e, { type: 'SET_QTE', id: 'beninoise', qte: 13 })
  T('T15b', 'Demander plus que le stock : ramené à ce qui reste', 'panier = 12, message « il n’en reste que 12 »', `panier=${e.panier.beninoise} toast=${e.toast?.texte}`, e.panier.beninoise === 12 && /n’en reste que 12/.test(e.toast?.texte || ''))
  e = run(e, { type: 'PRISE' })
  T('T15c', 'On peut prendre exactement tout le stock', 'prise notée, stock = 0', `tickets=${e.journal.length} reste=${resteDe(e, 'beninoise')}`, e.journal.length === 1 && resteDe(e, 'beninoise') === 0)
  // d. stock à zéro : une bouteille de plus est refusée
  e = run(sj(e), { type: 'SET_QTE', id: 'beninoise', qte: 1 })
  T('T15d', 'Stock épuisé après la prise : plus rien à vendre', 'panier vide', `panier=${JSON.stringify(e.panier)}`, Object.keys(e.panier).length === 0)
  // e. annuler la commande remet les bouteilles : on peut revendre
  e = run(e, { type: 'ANNULER_COMMANDE', id: e.journal[0].id, motif: 'Client parti' })
  e = run(sj(e), { type: 'SET_QTE', id: 'beninoise', qte: 5 })
  T('T15e', 'Commande annulée : les bouteilles reviennent et se revendent', 'stock 12, panier = 5, sans message d’erreur', `reste=${resteDe(e, 'beninoise')} panier=${e.panier.beninoise} ton=${e.toast?.ton}`, resteDe(e, 'beninoise') === 12 && e.panier.beninoise === 5 && e.toast?.ton !== 'erreur')
  // f. un produit sans stock suivi (le poisson) se vend toujours
  let f = run(sj(bar()), { type: 'SET_QTE', id: 'poisson', qte: 2 })
  T('T15f', 'Produit sans stock suivi (plat) : aucune limite', 'panier poisson = 2', `panier=${JSON.stringify(f.panier)}`, f.panier.poisson === 2)
  // g. le stock baisse entre la saisie et la prise (comptage corrigé) : la prise est refusée, rien n’est noté
  let g = sj(run(bar(), { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 1 }))
  g = run(g, { type: 'SET_QTE', id: 'castel', qte: 10 })
  g = run(g, { type: 'STOCK_COMPTER', id: 'castel', compte: 4 }, { type: 'STOCK_ECART_REGLER', id: 'castel', decision: 'corriger' })
  g = run(g, { type: 'PRISE' })
  T('T15g', 'Stock corrigé à la baisse après la saisie : la prise est refusée', '0 ticket, panier gardé, message', `tickets=${g.journal.length} panier=${JSON.stringify(g.panier)} toast=${g.toast?.texte}`, g.journal.length === 0 && g.panier.castel === 10 && /n’en reste que 4/.test(g.toast?.texte || ''))
  // i. un comptage a trouvé moins que prévu (écart ouvert) : on ne vend que ce qui a été trouvé, sinon la correction ferait passer le stock sous zéro
  let h = sj(run(bar(), { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 1 }, { type: 'STOCK_COMPTER', id: 'castel', compte: 7 })) // noté 12, trouvé 7
  h = run(h, { type: 'SET_QTE', id: 'castel', qte: 8 })
  T('T15i', 'Écart ouvert (noté 12, trouvé 7) : on ne peut vendre que 7', 'panier = 7, message qui parle de l’écart', `panier=${h.panier.castel} toast=${h.toast?.texte}`, h.panier.castel === 7 && /écart de stock/.test(h.toast?.texte || ''))
  h = run(h, { type: 'PRISE' }, { type: 'STOCK_ECART_REGLER', id: 'castel', decision: 'corriger' })
  T('T15j', '… puis le gérant corrige : le stock tombe à 0, jamais en dessous', 'reste = 0', `reste=${resteDe(h, 'castel')}`, resteDe(h, 'castel') === 0)
  let k = sj(run(bar(), { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 1 }, { type: 'STOCK_COMPTER', id: 'castel', compte: 7 }, { type: 'STOCK_ECART_REGLER', id: 'castel', decision: 'garder', motif: 'Bouteilles chez le voisin' }))
  k = run(k, { type: 'SET_QTE', id: 'castel', qte: 12 })
  T('T15k', 'Écart gardé par le gérant (motif donné) : la vente reprend sur le stock noté', 'panier = 12', `panier=${k.panier.castel}`, k.panier.castel === 12)
  // h. aucune vente enregistrée ne fait passer le stock sous zéro
  T('T15h', 'Le stock ne devient jamais négatif', 'reste ≥ 0 partout', `beninoise=${resteDe(e, 'beninoise')} castel=${resteDe(g, 'castel')}`, resteDe(e, 'beninoise') >= 0 && resteDe(g, 'castel') >= 0)
}
{ // T16 droits et journal : chaque geste est classé, et une prise peut se rejouer toute seule
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('./src/domaine/reducteur.js', import.meta.url), 'utf8')
  const cas = [...src.matchAll(/^    case '([A-Z_]+)'/gm)].map((m) => m[1])
  const classes = M.TOUS_LES_GESTES
  const doublons = classes.filter((g, i) => classes.indexOf(g) !== i)
  const nonClasses = cas.filter((g) => !classes.includes(g))
  const inconnus = classes.filter((g) => !cas.includes(g))
  T('T16a', 'Chaque geste du réducteur est classé (local, serveur ou gérant), une seule fois', `${cas.length} gestes, 0 non classé, 0 en double, 0 inconnu`, `${cas.length} gestes, non classés=[${nonClasses}] doublons=[${doublons}] inconnus=[${inconnus}]`, cas.length > 60 && !nonClasses.length && !doublons.length && !inconnus.length)
  const gardes = new Set([...M.SERVEUR_PEUT, ...M.GERANT_SEUL])
  const horsGardes = [...M.GELEES, ...M.GEL_TOTAL, ...Object.keys(M.GEL_TIROIR)].filter((g) => !gardes.has(g))
  T('T16b', 'Tout geste gelé après clôture est un geste gardé dans le journal', 'aucun geste gelé qui reste local', `hors journal=[${horsGardes}]`, horsGardes.length === 0)
  const sansDroit = [...gardes].filter((g) => !M.DROIT_DU_GESTE[g]), droitInconnu = Object.entries(M.DROIT_DU_GESTE).filter(([, d]) => !M.CLES_DROITS.includes(d)).map(([g]) => g), droitSurLocal = Object.keys(M.DROIT_DU_GESTE).filter((g) => !gardes.has(g))
  T('T16e', 'Chaque geste gardé a un droit connu (comptes utilisateurs), et aucun geste local n\u2019en a', 'rien de non classé', `sans droit=[${sansDroit}] droit inconnu=[${droitInconnu}] sur un geste local=[${droitSurLocal}]`, sansDroit.length === 0 && droitInconnu.length === 0 && droitSurLocal.length === 0)
  T('T16f', 'Les droits « secrets » sont ceux du bénéfice, du tiroir, des fournisseurs, du personnel et des charges', '5 droits secrets', M.DROITS_SECRETS.join(','), M.DROITS_SECRETS.length === 5 && ['benefice', 'tiroir', 'fournisseurs', 'personnel', 'charges'].every((d) => M.DROITS_SECRETS.includes(d)))
  const gerant = M.ROLES_UTILISATEUR.find((r) => r.libelle === 'Gérant').droits
  T('T16h', 'Le rôle « Gérant » ne reçoit jamais « sa_caisse » (ce droit RESTREINT : un gérant verrait seulement ses serveurs)', 'sans sa_caisse, avec caisse et tiroir', gerant.join(','), !gerant.includes('sa_caisse') && gerant.includes('caisse') && gerant.includes('tiroir'))
  const tt = [M.avecTousLesAcces(['caisse']).includes('sa_caisse'), M.avecTousLesAcces(['caisse']).length === M.CLES_DROITS.length - 1, M.avecTousLesAcces(['caisse', 'sa_caisse', 'tiroir']).includes('sa_caisse'), M.aTousLesAcces(M.avecTousLesAcces([])), M.aTousLesAcces(['caisse']), M.aTousLesAcces([]), M.avecTousLesAcces(M.avecTousLesAcces([])).length === M.CLES_DROITS.length - 1].join(',')
  T('T16i', '« Tout sélectionner » coche tous les droits d’accès SAUF « sa_caisse » (qui restreint) ; un « sa_caisse » déjà mis par le promoteur reste', 'false,true,true,true,false,false,true', tt, tt === 'false,true,true,true,false,false,true')
  T('T16g', 'Les rôles proposés ne contiennent que des droits connus ; le caissier n\u2019a aucun droit secret', 'rôles valides', JSON.stringify(M.ROLES_UTILISATEUR.map((r) => r.libelle)), M.ROLES_UTILISATEUR.every((r) => r.droits.every((d) => M.CLES_DROITS.includes(d))) && !M.ROLES_UTILISATEUR.find((r) => r.libelle === 'Caissier').droits.some((d) => M.DROITS_SECRETS.includes(d)))
  // prise autonome = même résultat que la prise par l'écran
  let a1 = run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 2 })
  const jid = sid(a1, 'Jean')
  const viaEcran = run(a1, { type: 'CHOISIR_SERVEUR', id: jid }, { type: 'SET_QTE', id: 'beninoise', qte: 3 }, { type: 'SET_TABLE', table: 'Table 9' })
  const act = { ...H, type: 'PRISE', opId: 'prise-t16', le: LE0 + 5000 }
  const e1 = R(viaEcran, act)
  const e2 = R(a1, { ...act, panier: { beninoise: 3 }, serveurId: jid, table: 'Table 9' })
  const garde = (e) => JSON.stringify({ j: e.journal, v: e.ventes, m: e.mouvements, s: e.stock })
  T('T16c', 'Une prise qui porte son panier, son serveur et sa table donne le même résultat que celle montée à l’écran', 'journal, ventes, mouvements et stock identiques', `identique=${garde(e1) === garde(e2)} tickets=${e2.journal.length}`, garde(e1) === garde(e2) && e2.journal.length === 1)
  const mauvais = R(a1, { ...act, opId: 'prise-t16b', panier: { fantome: 2 }, serveurId: jid })
  const mauvais2 = R(a1, { ...act, opId: 'prise-t16c', panier: { beninoise: -3 }, serveurId: jid })
  const mauvais3 = R(a1, { ...act, opId: 'prise-t16d', panier: { beninoise: 1 }, serveurId: 'personne' })
  T('T16d', 'Prise autonome invalide (produit inconnu, quantité négative, serveur inconnu) : refusée, rien noté', '0 ticket pour les 3', `${mauvais.journal.length}/${mauvais2.journal.length}/${mauvais3.journal.length}`, mauvais.journal.length + mauvais2.journal.length + mauvais3.journal.length === 0)
}

// ---- Journée libre : plus aucune coupure automatique (bar de jour, de nuit ou 24 h sur 24) ----
{
  process.env.TZ = 'Africa/Porto-Novo' // heure du Bénin : l'appareil du gérant
  const { jourActivite } = M
  const heure = (j, h, m = 0) => new Date(2026, 11, j, h, m, 0, 0).getTime()   // décembre 2026, heure de l'appareil
  const at = (e, le, a) => R(e, { ...H, opId: `d14-${N++}`, le, ...a })
  const preparer = (leOuverture) => {
    let e = etatVide('Bar D14'); e = at(e, leOuverture - 5000, { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
    e = at(e, leOuverture - 4000, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 2 })
    e = at(e, leOuverture - 3000, { type: 'CHOISIR_SERVEUR', id: e.serveurs[0].id }); e = at(e, leOuverture - 2000, { type: 'SET_QTE', id: 'beninoise', qte: 2 })
    return at(e, leOuverture, { type: 'PRISE' })
  }
  const lundi21 = heure(7, 21)
  let e = preparer(lundi21)
  T('K1a', 'La journée s’ouvre à la première vente (pas au réglage du bar)', `ouvertLe = lundi 21 h ; avant la vente : vide`, `ouvertLe=${e.ouvertLe === lundi21} avant=${etatVide('x').ouvertLe}`, e.ouvertLe === lundi21 && !etatVide('x').ouvertLe)
  T('K1b', 'Il n’existe plus de coupure automatique (ni calcul d’heure de coupure, ni geste automatique)', 'coupureDue, coupureApres absents', `${typeof M.coupureDue} ${typeof M.coupureApres}`, M.coupureDue === undefined && M.coupureApres === undefined && M.HEURE_COUPURE === undefined)
  // Un geste très tard (mardi 14 h, 17 h après la « 6 h » d'avant) est accepté : la journée du lundi est toujours ouverte
  const tard = at(e, heure(8, 14, 0), { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 3000 })
  T('K1c', 'Mardi 14 h, la journée ouverte lundi 21 h est toujours ouverte : on y note une dépense', 'pas clôturée, dépense notée', `cloture=${tard.cloture} depenses=${tard.depenses.length}`, !tard.cloture && tard.depenses.length === e.depenses.length + 1 && tard.soirees.length === e.soirees.length)
  // On clôture quand on veut, avec l'heure qu'on veut
  const c = at(tard, heure(8, 14, 30), { type: 'CLOTURER', heure: '14:30' })
  const s = c.soirees.at(-1)
  T('K2a', 'Le point se fait à la main, à l’heure choisie ; la journée porte le nom du jour d’OUVERTURE (lundi)', 'cloture, date « Lun 7 Déc », pas auto', `cloture=${c.cloture} date=${s?.date} auto=${s?.auto}`, c.cloture && s.date === 'Lun 7 Déc' && !s.auto && s.clotureHeure === '14:30')
  // Les anciennes clôtures automatiques (déjà dans le journal du vrai bar) se relisent toujours
  const ancien = R(e, { ...H, type: 'CLOTURER', auto: 'coupure', opId: 'ancienne-coupure', le: heure(8, 6, 0), heure: '06:00' })
  T('K2b', 'Une ancienne clôture automatique « à 6 h » déjà gardée se relit encore (commande non payée → impayée, trace)', 'cloture, impayee, trace « 6 h du matin »', `${ancien.cloture} ${ancien.journal[0].statut} / ${ancien.traces?.at(-1)?.label}`, ancien.cloture && ancien.journal[0].statut === 'impayee' && /6 h du matin/.test(ancien.traces.at(-1).label) && ancien.soirees.at(-1).auto === 'coupure')
  T('K2c', 'Rejouer une clôture ne change rien (double réception)', 'même état', 'identique=' + (R(c, { ...H, type: 'CLOTURER', opId: 'x2', le: heure(8, 15) }) === c), R(c, { ...H, type: 'CLOTURER', opId: 'x2', le: heure(8, 15) }) === c)
  const refus = at(c, heure(8, 15, 0), { type: 'PRISE' })
  T('K2e', 'Une vente après le point est refusée avec un message (la journée est close)', 'journal inchangé', `${refus.journal.length} ticket(s)`, refus.journal.length === c.journal.length)
  // nouvelle journée quand on veut
  let n = at(c, heure(8, 16, 0), { type: 'NOUVELLE_JOURNEE', fond: 5000 })
  T('K3a', 'Nouvelle journée quand on veut : plus d’ouverture en cours', 'ouvertLe vide, journée ouverte', `ouvertLe=${n.ouvertLe} cloture=${n.cloture}`, !n.ouvertLe && !n.cloture)
  n = at(n, heure(8, 20), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 }); n = at(n, heure(8, 20, 1), { type: 'CHOISIR_SERVEUR', id: n.serveurs[0].id }); n = at(n, heure(8, 20, 2), { type: 'SET_QTE', id: 'beninoise', qte: 1 }); n = at(n, heure(8, 20, 3), { type: 'PRISE' })
  T('K3c', 'La journée suivante s’ouvre à sa propre première vente', 'ouvertLe = mardi 20 h 03 (heure de la première vente)', `${new Date(n.ouvertLe).toISOString()}`, n.ouvertLe === heure(8, 20, 3))
  T('K5a', 'Date d’une journée : un premier geste à 2 h du matin porte le nom de la veille (règle gardée pour les journées déjà gardées)', 'lundi', jourActivite(heure(8, 2)).getDate() + '', jourActivite(heure(8, 2)).getDate() === 7 && jourActivite(heure(8, 6)).getDate() === 8)
  // rejouer depuis une sauvegarde : l'heure d'ouverture est gardée
  const relu = lireSauvegarde(exporterSauvegarde(e))
  T('K8', 'L’heure d’ouverture survit à une sauvegarde / restauration', 'ouvertLe identique', `${relu?.etat?.ouvertLe === lundi21}`, relu?.etat?.ouvertLe === lundi21)
}
{
  let e = bar()
  e = run(e, { type: 'AJOUTER_SERVEUR', nom: 'Koffi', role: 'vigile' }, { type: 'AJOUTER_SERVEUR', nom: 'Ama', role: 'caissiere' }, { type: 'AJOUTER_SERVEUR', nom: 'Zed', role: 'n_importe_quoi' })
  const c = calculer(e)
  const noms = (l) => l.map((x) => x.nom).join(',')
  T('P1', 'Vigile et caissière : dans le personnel, pas dans les ventes', 'lignes 5, lignesVente Jean,Mariam,Zed', `${c.lignes.length} | ${noms(c.lignesVente)}`, c.lignes.length === 5 && noms(c.lignesVente) === 'Jean,Mariam,Zed')
  T('P2', 'Un poste inconnu devient serveur ; la fiche salaire existe pour tous', 'Zed serveur, 5 fiches', `${e.serveurs.find((s) => s.nom === 'Zed').role} | ${Object.keys(c.personnel).length}`, e.serveurs.find((s) => s.nom === 'Zed').role === 'serveur' && Object.keys(c.personnel).length === 5)
  T('P3', 'Le féminin suit le poste', 'Ama = Elle, Koffi = Il', `${c.lignes.find((l) => l.nom === 'Ama').il} ${c.lignes.find((l) => l.nom === 'Koffi').il}`, c.lignes.find((l) => l.nom === 'Ama').il === 'Elle' && c.lignes.find((l) => l.nom === 'Koffi').il === 'Il')
  const g = run(bar(), { type: 'AJOUTER_SERVEUR', nom: 'Yao', role: 'autre', poste: 'Barman' }, { type: 'AJOUTER_SERVEUR', nom: 'Chef', role: 'gerant' }, { type: 'AJOUTER_SERVEUR', nom: 'Sans', role: 'autre', poste: '  ' })
  T('P4', 'Poste libre gardé tel quel ; « autre » sans texte refusé ; gérant reconnu', 'Yao=Barman, Chef=gerant, Sans absent', `${g.serveurs.find((s) => s.nom === 'Yao')?.poste} ${g.serveurs.find((s) => s.nom === 'Chef')?.role} ${g.serveurs.some((s) => s.nom === 'Sans')}`, g.serveurs.find((s) => s.nom === 'Yao')?.poste === 'Barman' && g.serveurs.find((s) => s.nom === 'Chef')?.role === 'gerant' && !g.serveurs.some((s) => s.nom === 'Sans'))
  // fournisseur écrit à la main dans la fiche produit
  const prod = { nom: 'Flag', categorie: 'Bières', prix: 700, art: 'bouteille', suivi: false }
  let fz = run(etatVide('Bar F'), { type: 'PRODUIT_SAUVER', heure: '10:00', produit: { ...prod, fournisseurNom: '  Mama Rose ' } })
  const f1 = fz.fournisseurs.find((x) => x.nom === 'Mama Rose')
  T('P5', 'Un fournisseur écrit à la main est créé et lié au produit', '1 fournisseur « Mama Rose », produit lié', `${fz.fournisseurs.length} / ${fz.produits.find((p) => p.nom === 'Flag')?.fournisseurId === f1?.id}`, fz.fournisseurs.length === 1 && !!f1 && fz.produits.find((p) => p.nom === 'Flag').fournisseurId === f1.id)
  fz = run(fz, { type: 'PRODUIT_SAUVER', heure: '10:05', produit: { ...prod, nom: 'Beaufort', fournisseurNom: 'mama  rose' } })
  T('P6', 'Le même nom (majuscules, espaces) retrouve la fiche : pas de doublon', 'toujours 1 fournisseur, 2 produits liés', `${fz.fournisseurs.length} / ${fz.produits.filter((p) => p.fournisseurId === f1.id).length}`, fz.fournisseurs.length === 1 && fz.produits.filter((p) => p.fournisseurId === f1.id).length === 2)
  const sans = run(etatVide('Bar G'), { type: 'PRODUIT_SAUVER', heure: '10:00', produit: { ...prod, fournisseurNom: '   ' } })
  T('P7', 'Un nom vide ne crée aucun fournisseur', '0 fournisseur', String(sans.fournisseurs.length), sans.fournisseurs.length === 0)
// ---- Charges du mois : loyer, électricité, eau, internet ----
{
  const MOIS = M.moisDe(LE0), AVANT = M.moisAvantCle(MOIS)
  const ch = (e, nom, montant, jour) => run(e, { type: 'CHARGE_SAUVER', charge: { nom, montant, jour } })
  const fiche = (e, nom) => (e.charges || []).find((c) => c.nom === nom)
  let e = ch(ch(etatVide('Bar C'), 'Loyer', 150000, 5), 'Électricité', 45000, '')
  T('C1', 'Une charge se crée avec son montant et son jour ; un vrai bar démarre sans charge', '2 charges, Loyer jour 5, départ à 0', `${e.charges.length} / ${fiche(e, 'Loyer')?.jour} / départ ${etatVide('x').charges.length}`, e.charges.length === 2 && fiche(e, 'Loyer').jour === 5 && fiche(e, 'Électricité').jour === 0 && etatVide('x').charges.length === 0)
  const refus = [run(e, { type: 'CHARGE_SAUVER', charge: { nom: '  ', montant: 1000 } }), run(e, { type: 'CHARGE_SAUVER', charge: { nom: 'Eau', montant: 0 } }), run(e, { type: 'CHARGE_SAUVER', charge: { nom: 'Eau', montant: 8000, jour: 40 } }), run(e, { type: 'CHARGE_SAUVER', charge: { nom: ' électricité ', montant: 9000 } })]
  T('C2', 'Refusées : nom vide, montant 0, jour 40, nom déjà pris (majuscules et accents ignorés)', '4 refus, toujours 2 charges', refus.map((x) => x.charges.length).join(','), refus.every((x) => x.charges.length === 2 && x.toast?.ton === 'erreur'))
  e = run(e, { type: 'CHARGE_SAUVER', charge: { id: fiche(e, 'Loyer').id, nom: 'Loyer', montant: 160000, jour: 5 } })
  T('C3', 'Modifier une charge change son montant, sans doublon', '160000, 2 charges', `${fiche(e, 'Loyer').montant} / ${e.charges.length}`, fiche(e, 'Loyer').montant === 160000 && e.charges.length === 2)
  const loyer = fiche(e, 'Loyer')
  let p = run(e, { type: 'CHARGE_PAYER', chargeId: loyer.id, mois: MOIS, montant: 160000 })
  let d = M.chargesDuMois(p, MOIS)
  T('C4', 'Payer le loyer : payé 160 000, reste 45 000', 'payé 160000 reste 45000 total 205000', `${d.paye} ${d.reste} ${d.total}`, d.paye === 160000 && d.reste === 45000 && d.total === 205000 && d.nbAPayer === 1)
  T('C5', 'Un mois qui n’est pas encore arrivé est refusé', 'aucun paiement', String(run(e, { type: 'CHARGE_PAYER', chargeId: loyer.id, mois: M.moisApresCle(MOIS), montant: 1000 }).paiementsCharges.length), run(e, { type: 'CHARGE_PAYER', chargeId: loyer.id, mois: M.moisApresCle(MOIS), montant: 1000 }).paiementsCharges.length === 0)
  let p2 = run(p, { type: 'CHARGE_PAYER', chargeId: loyer.id, mois: MOIS, montant: 160000 })
  T('C6', 'Payer une charge déjà payée en entier est refusé (double tap) : un seul paiement', '1 paiement, payé 160000, message', `${p2.paiementsCharges.length} / ${M.chargesDuMois(p2, MOIS).paye} / ${p2.toast?.texte}`, p2.paiementsCharges.length === 1 && M.chargesDuMois(p2, MOIS).paye === 160000 && !!p2.toast)
  const sansMotif = run(p2, { type: 'CHARGE_ANNULER_PAIEMENT', id: p2.paiementsCharges[0].id, motif: '' })
  const annule = run(p2, { type: 'CHARGE_ANNULER_PAIEMENT', id: p2.paiementsCharges[0].id, motif: 'Cliqué par erreur' })
  d = M.chargesDuMois(annule, MOIS)
  T('C7', 'Annuler un paiement demande un motif, remet la charge à payer et garde la ligne', 'refus sans motif ; ensuite payé 0, 1 ligne barrée, trace', `${M.chargesDuMois(sansMotif, MOIS).paye} / ${d.paye} / ${annule.paiementsCharges.length} / ${annule.traces[0]?.genre}`, M.chargesDuMois(sansMotif, MOIS).paye === 160000 && d.paye === 0 && d.nbAPayer === 2 && annule.paiementsCharges.length === 1 && annule.paiementsCharges[0].annulee && annule.traces[0].genre === 'annulation')
  // une charge créée ce mois ne réclame rien pour les mois d'avant ; un retrait ne touche ni le passé ni ce qui est payé
  T('C8', 'Une charge créée ce mois n’existe pas pour le mois précédent', '0 ligne avant, 2 ce mois', `${M.chargesDuMois(e, AVANT).lignes.length} / ${M.chargesDuMois(e, MOIS).lignes.length}`, M.chargesDuMois(e, AVANT).lignes.length === 0 && M.chargesDuMois(e, MOIS).lignes.length === 2)
  const retire = run(p, { type: 'CHARGE_SUPPRIMER', id: loyer.id })
  const elec = fiche(retire, 'Électricité')
  const retire2 = run(retire, { type: 'CHARGE_SUPPRIMER', id: elec.id })
  T('C9', 'Retirer une charge : son paiement du mois reste compté, une charge non payée disparaît du mois', 'loyer payé gardé, électricité absente', `${M.chargesDuMois(retire2, MOIS).lignes.map((l) => l.charge.nom).join(',')} / ${M.chargesDuMois(retire2, MOIS).total}`, M.chargesDuMois(retire2, MOIS).lignes.length === 1 && M.chargesDuMois(retire2, MOIS).total === 160000)
  const nom2 = run(retire2, { type: 'CHARGE_SAUVER', charge: { nom: 'Loyer', montant: 100000, jour: 1 } })
  T('C10', 'Un nom retiré peut être recréé', '2 fiches « Loyer » (1 retirée)', `${nom2.charges.filter((c) => c.nom === 'Loyer').length}`, nom2.charges.filter((c) => c.nom === 'Loyer').length === 2)
  // alertes de l'accueil : dans 3 jours ou moins, ou en retard ; jamais si payé ou sans échéance
  const le = (j) => new Date(2026, 11, j, 10).getTime()
  let u = ch(ch(ch(ch(etatVide('Bar U'), 'Loyer', 1000, 5), 'Eau', 1000, 9), 'Internet', 1000, 20), 'Gaz', 1000, '')
  const noms = (t) => M.chargesUrgentes(u, t).map((x) => `${x.charge.nom}${x.enRetard ? '!' : ''}${x.aujourdhui ? '*' : ''}`).join(',')
  T('C11', 'À partir de 3 jours avant l’échéance ; « ! » en retard, « * » aujourd’hui ; rien sans échéance', 'le 3 : Loyer ; le 5 : Loyer* ; le 7 : Loyer!,Eau ; le 10 : Loyer!,Eau!', `${noms(le(1)) || '-'} | ${noms(le(3))} | ${noms(le(5))} | ${noms(le(7))} | ${noms(le(10))}`, noms(le(1)) === '' && noms(le(3)) === 'Loyer' && noms(le(5)) === 'Loyer*' && noms(le(7)) === 'Loyer!,Eau' && noms(le(10)) === 'Loyer!,Eau!')
  u = run(u, { type: 'CHARGE_PAYER', chargeId: fiche(u, 'Loyer').id, mois: M.moisDe(le(10)), montant: 1000 })
  T('C12', 'Une charge payée ne s’affiche plus en alerte', 'le 10 : Eau!', noms(le(10)), noms(le(10)) === 'Eau!')
  const j = (a, b) => M.echeance(a, b)
  T('C13', 'Le 31 d’un mois de 30 jours tombe le 30 ; sans jour : pas d’échéance', '30 avril ; null', `${j('2026-04', 31)?.getDate()} ; ${j('2026-04', 0)}`, j('2026-04', 31).getDate() === 30 && j('2026-04', 0) === null)
  // les charges du mois ne touchent ni le bénéfice du jour ni le tiroir
  const avant = calculer(e, LE0), apres = calculer(p, LE0)
  T('C14', 'Payer une charge ne change ni le bénéfice du jour ni le tiroir', 'identiques', `${avant.benefice}=${apres.benefice} / ${avant.caisse.attendu}=${apres.caisse.attendu}`, avant.benefice === apres.benefice && avant.caisse.attendu === apres.caisse.attendu)
  // le même geste rejoué ne paie pas deux fois
  const g1 = { type: 'CHARGE_PAYER', chargeId: loyer.id, mois: MOIS, montant: 160000, opId: 'rejeu1', le: LE0, heure: '10:00' }
  const rejoue = R(R(e, g1), g1)
  T('C15', 'Le même geste reçu deux fois ne paie qu’une fois', '1 paiement', String(rejoue.paiementsCharges.length), rejoue.paiementsCharges.length === 1)
  // une ancienne copie (sans charges) se charge sans erreur
  const ancien = JSON.parse(exporterSauvegarde(etatVide('Ancien'))); delete ancien.etat.charges; delete ancien.etat.paiementsCharges
  const lu = diagnostiquerSauvegarde(JSON.stringify(ancien))
  T('C16', 'Une copie faite avant les charges se charge : 0 charge', 'chargée, 0 charge', `${!!lu.etat} / ${lu.etat?.charges?.length}`, !!lu.etat && lu.etat.charges.length === 0 && lu.etat.paiementsCharges.length === 0)
  // charges fixes et variables : une charge variable non payée compte le dernier montant payé (estimation) ; une charge fixe, son montant
  {
    const MOIS_PREC = M.moisAvantCle(MOIS)
    let v = run(etatVide('Bar V'), { type: 'CHARGE_SAUVER', charge: { nom: 'Loyer', montant: 150000, jour: 5 } }, { type: 'CHARGE_SAUVER', charge: { nom: 'Électricité', montant: 45000, jour: 15, variable: true } })
    const elec = v.charges.find((c) => c.nom === 'Électricité'), loy = v.charges.find((c) => c.nom === 'Loyer')
    T('C18', 'Une charge se crée « fixe » (par défaut) ou « variable »', 'Loyer fixe, Électricité variable', `${!!loy.variable} / ${!!elec.variable}`, loy.variable === false && elec.variable === true)
    const ligne = (e, mois, nom) => M.chargesDuMois(e, mois).lignes.find((l) => l.charge.nom === nom)
    T('C19', 'Sans paiement passé, une charge variable compte le montant noté (pas une estimation)', '45000, pas estimé', `${ligne(v, MOIS, 'Électricité').montant} ${ligne(v, MOIS, 'Électricité').estime}`, ligne(v, MOIS, 'Électricité').montant === 45000 && ligne(v, MOIS, 'Électricité').estime === false)
    // un paiement le mois dernier (la fiche existe « depuis toujours » pour ce test)
    v = { ...v, charges: v.charges.map((c) => ({ ...c, depuis: undefined })), paiementsCharges: [{ id: 'x1', chargeId: elec.id, mois: MOIS_PREC, montant: 52300, le: LE0, heure: '10:00' }, { id: 'x2', chargeId: loy.id, mois: MOIS_PREC, montant: 140000, le: LE0, heure: '10:00' }] }
    const e1 = ligne(v, MOIS, 'Électricité'), l1 = ligne(v, MOIS, 'Loyer')
    T('C20', 'Charge variable non payée : estimation = dernier montant payé ; charge fixe : son montant noté', 'Électricité ≈ 52300 (estimée), Loyer 150000', `${e1.montant} ${e1.estime} / ${l1.montant} ${l1.estime}`, e1.montant === 52300 && e1.estime === true && l1.montant === 150000 && l1.estime === false)
    const vp = run(v, { type: 'CHARGE_PAYER', chargeId: elec.id, mois: MOIS, montant: 61000 })
    T('C21', 'Une fois la vraie facture saisie, elle remplace l’estimation', '61000, plus estimée', `${ligne(vp, MOIS, 'Électricité').montant} ${ligne(vp, MOIS, 'Électricité').estime}`, ligne(vp, MOIS, 'Électricité').montant === 61000 && ligne(vp, MOIS, 'Électricité').estime === false)
    const mod = run(v, { type: 'CHARGE_SAUVER', charge: { id: elec.id, nom: 'Électricité', montant: 45000, jour: 15, variable: false } })
    T('C22', 'On peut passer une charge de variable à fixe', 'fixe, 45000', `${mod.charges.find((c) => c.id === elec.id).variable} ${ligne(mod, MOIS, 'Électricité').montant}`, mod.charges.find((c) => c.id === elec.id).variable === false && ligne(mod, MOIS, 'Électricité').montant === 45000)
  }
  // ---- payer en plusieurs fois : le propriétaire paie une partie, puis le reste ----
  {
    const lo = fiche(e, 'Loyer')
    const l0 = (x) => M.chargesDuMois(x, MOIS).lignes.find((l) => l.charge.nom === 'Loyer')
    let q = run(e, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 100000 })
    T('C23', 'Payer une partie du loyer (100 000 sur 160 000) : partiel, il reste 60 000, toujours à payer', 'partiel, payé 100000, reste 60000, 1 à payer', `${l0(q).partiel} / ${l0(q).dejaPaye} / ${l0(q).reste} / ${M.chargesDuMois(q, MOIS).nbAPayer}`, l0(q).partiel && !l0(q).paye && l0(q).dejaPaye === 100000 && l0(q).reste === 60000 && M.chargesDuMois(q, MOIS).nbAPayer === 2)
    const total = M.chargesDuMois(q, MOIS)
    T('C24', 'Le total du mois reste 205 000 (la charge coûte 160 000) ; payé 100 000 ; reste 105 000', 'total 205000 payé 100000 reste 105000', `${total.total} ${total.paye} ${total.reste}`, total.total === 205000 && total.paye === 100000 && total.reste === 105000)
    q = run(q, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 60000 })
    T('C25', 'Payer le reste (60 000) : payé en entier, 2 paiements, plus rien à payer', 'payé, 2 paiements, reste 0', `${l0(q).paye} / ${l0(q).paiements.length} / ${l0(q).reste}`, l0(q).paye && l0(q).paiements.length === 2 && l0(q).reste === 0 && l0(q).montant === 160000)
    const triple = run(q, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 5000 })
    T('C26', 'Une fois tout payé, un paiement de plus est refusé', '2 paiements', String(triple.paiementsCharges.length), triple.paiementsCharges.length === 2)
    const retire = run(q, { type: 'CHARGE_ANNULER_PAIEMENT', id: q.paiementsCharges[1].id, motif: 'Erreur' })
    T('C27', 'Retirer le 2e paiement : le loyer redevient partiel (100 000 payés)', 'partiel, reste 60000', `${l0(retire).partiel} / ${l0(retire).reste}`, l0(retire).partiel && l0(retire).reste === 60000)
    const ex = run(e, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 100000 }, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 70000 })
    T('C28', 'Payer plus que prévu : payé en entier, la charge coûte ce qui a été payé (170 000)', 'payé, montant 170000, reste 0', `${l0(ex).paye} / ${l0(ex).montant} / ${l0(ex).reste}`, l0(ex).paye && l0(ex).montant === 170000 && l0(ex).reste === 0)
    // variable : la vraie facture est notée avec le premier paiement
    let v = run(etatVide('Bar V'), { type: 'CHARGE_SAUVER', charge: { nom: 'Électricité', montant: 45000, jour: 15, variable: true } })
    const el = fiche(v, 'Électricité')
    const le0 = () => M.chargesDuMois(v, MOIS).lignes[0]
    v = run(v, { type: 'CHARGE_PAYER', chargeId: el.id, mois: MOIS, montant: 30000, du: 52300 })
    T('C29', 'Électricité : facture 52 300, 30 000 payés : partiel, il reste 22 300, plus estimée', 'partiel, reste 22300, estime false', `${le0().partiel} / ${le0().reste} / ${le0().estime} / ${le0().montant}`, le0().partiel && le0().reste === 22300 && le0().estime === false && le0().montant === 52300)
    v = run(v, { type: 'CHARGE_PAYER', chargeId: el.id, mois: MOIS, montant: 22300 })
    T('C30', 'Le 2e paiement garde la facture notée : payé en entier à 52 300', 'payé, 52300', `${le0().paye} / ${le0().montant}`, le0().paye && le0().montant === 52300)
    // le mois suivant, l'estimation = la facture complète du mois d'avant (pas le dernier morceau)
    const suiv = M.moisApresCle(MOIS)
    const l1 = M.chargesDuMois(v, suiv).lignes[0]
    T('C31', 'Le mois suivant, l’estimation de l’électricité est la facture complète (52 300), pas le dernier morceau', '52300 estimée', `${l1?.prevu} ${l1?.estime}`, l1?.prevu === 52300 && l1?.estime === true)
    const rien = run(e, { type: 'CHARGE_PAYER', chargeId: lo.id, mois: MOIS, montant: 5000, du: 0 })
    T('C32', 'Une facture à 0 est refusée', 'aucun paiement', String(rien.paiementsCharges.length), rien.paiementsCharges.length === 0)
  }
  // la démo montre des exemples : mois dernier payé, ce mois le loyer, une alerte à venir
  const demo = etatDepart(), auj = new Date()
  const dm = M.chargesDuMois(demo, M.moisDe(auj)), dp = M.chargesDuMois(demo, M.moisAvantCle(M.moisDe(auj)))
  T('C17', 'La démo : 4 charges, mois dernier tout payé, ce mois le loyer payé et une charge urgente', '4 / reste 0 / loyer payé / ≥1 urgente', `${dm.lignes.length} / ${dp.reste} / ${dm.lignes.find((l) => l.charge.nom === 'Loyer')?.paye} / ${M.chargesUrgentes(demo, auj.getTime()).length}`, dm.lignes.length === 4 && dp.reste === 0 && dm.lignes.find((l) => l.charge.nom === 'Loyer').paye && M.chargesUrgentes(demo, auj.getTime()).length >= 1)
}
// ---- Imprévus du mois : dépenses d'un seul mois, qui ne reviennent pas ----
{
  const MOIS = M.moisDe(LE0), AVANT = M.moisAvantCle(MOIS)
  const imp = (e, label, montant, mois) => run(e, { type: 'IMPREVU_AJOUTER', label, montant, ...(mois ? { mois } : {}) })
  let e = run(etatVide('Bar I'), { type: 'CHARGE_SAUVER', charge: { nom: 'Loyer', montant: 150000, jour: 5 } })
  T('I1', 'Un vrai bar démarre sans imprévu', '0', String(etatVide('x').imprevus.length), etatVide('x').imprevus.length === 0)
  e = imp(e, 'Plombier', 12000)
  const d = M.chargesDuMois(e, MOIS)
  T('I2', 'Un imprévu noté tombe dans le mois courant, avec son montant', '1 imprévu 12000, mois courant', `${d.imprevus.length} / ${d.totalImprevus} / ${e.imprevus[0]?.mois === MOIS}`, d.imprevus.length === 1 && d.totalImprevus === 12000 && e.imprevus[0].mois === MOIS)
  const refus = [imp(e, '  ', 5000), imp(e, 'Frigo', 0), imp(e, 'Frigo', -5), imp(e, 'Frigo', 5000, M.moisApresCle(MOIS)), imp(e, 'Frigo', 5000, 'pas-un-mois')]
  T('I3', 'Refusés : texte vide, montant 0 ou négatif, mois pas encore arrivé, mois faux', '5 refus, toujours 1 imprévu', refus.map((x) => x.imprevus.length).join(','), refus.every((x) => x.imprevus.length === 1 && x.toast?.ton === 'erreur'))
  const passe = imp(e, 'Panne de groupe', 40000, AVANT)
  T('I4', 'Un imprévu du mois dernier va dans le mois dernier, pas dans le mois courant', 'avant 40000, courant 12000', `${M.chargesDuMois(passe, AVANT).totalImprevus} / ${M.chargesDuMois(passe, MOIS).totalImprevus}`, M.chargesDuMois(passe, AVANT).totalImprevus === 40000 && M.chargesDuMois(passe, MOIS).totalImprevus === 12000)
  const t = M.chargesDuMois(e, MOIS)
  T('I5', '« tout » = charges + imprévus ; « total » reste les charges seules ; un imprévu ne crée aucune charge ni paiement', 'total 150000, tout 162000, 1 fiche, 0 paiement', `${t.total} / ${t.tout} / ${e.charges.length} / ${e.paiementsCharges.length}`, t.total === 150000 && t.tout === 162000 && e.charges.length === 1 && e.paiementsCharges.length === 0)
  const sans = run(e, { type: 'IMPREVU_ANNULER', id: e.imprevus[0].id, motif: '' })
  const annule = run(e, { type: 'IMPREVU_ANNULER', id: e.imprevus[0].id, motif: 'Erreur de saisie' })
  const ta = M.chargesDuMois(annule, MOIS)
  T('I6', 'Retirer un imprévu demande un motif, ne le compte plus, mais le garde barré dans l’historique avec une trace', 'refus sans motif ; 0 compté ; 1 gardé ; trace', `${M.chargesDuMois(sans, MOIS).imprevus.length} / ${ta.imprevus.length} / ${annule.imprevus.length} / ${annule.traces.at(-1)?.motif}`, M.chargesDuMois(sans, MOIS).imprevus.length === 1 && ta.imprevus.length === 0 && ta.tout === 150000 && annule.imprevus.length === 1 && !!annule.imprevus[0].annulee && annule.traces.at(-1)?.motif === 'Erreur de saisie')
  const encore = run(annule, { type: 'IMPREVU_ANNULER', id: e.imprevus[0].id, motif: 'Encore' })
  T('I7', 'Retirer deux fois ne change rien', 'même état', 'identique=' + (encore === annule), encore === annule)
  const rejoue = { type: 'IMPREVU_AJOUTER', label: 'Frigo', montant: 9000, opId: 'imp-x', le: LE0 + 5000, heure: '10:00' }
  const un = R(e, rejoue), deux = R(un, rejoue)
  T('I8', 'Recevoir deux fois le même geste (réseau) ne compte l’imprévu qu’une fois', '2 imprévus au total', String(deux.imprevus.length), deux.imprevus.length === 2)
  const relu = lireSauvegarde(exporterSauvegarde(e))
  T('I9', 'Une sauvegarde garde les imprévus', '1', String(relu?.etat?.imprevus?.length), relu?.etat?.imprevus?.length === 1)
  const vieux = JSON.parse(exporterSauvegarde(e)); delete vieux.etat.imprevus
  const rv = lireSauvegarde(JSON.stringify(vieux))
  T('I10', 'Une ancienne sauvegarde, sans imprévus, se relit avec une liste vide', '0', String(rv?.etat?.imprevus?.length), Array.isArray(rv?.etat?.imprevus) && rv.etat.imprevus.length === 0)
  const demo = etatDepart(), dm = M.chargesDuMois(demo, M.moisDe(Date.now())), dp = M.chargesDuMois(demo, M.moisAvantCle(M.moisDe(Date.now())))
  T('I11', 'La démo : un imprévu ce mois-ci (35 000), aucun le mois dernier', '1 / 35000 ; 0', `${dm.imprevus.length} / ${dm.totalImprevus} ; ${dp.imprevus.length}`, dm.imprevus.length === 1 && dm.totalImprevus === 35000 && dp.imprevus.length === 0)
  const base = run(etatVide('Bar I'), { type: 'CHARGE_SAUVER', charge: { nom: 'Loyer', montant: 150000, jour: 5 } })
  const mm = (x) => JSON.stringify(calculer(x).caisse ?? null)
  T('I12', 'Un imprévu ne bouge pas le tiroir', 'caisse identique avec et sans imprévu', String(mm(e) === mm(base)), mm(e) === mm(base))
}
// ---- Logo du bar ----
{
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  let e = etatVide('Bar L')
  T('L1', 'Un vrai bar démarre sans logo ; la démo aussi', 'vide', `"${e.logoBar}" / "${etatDepart().logoBar}"`, e.logoBar === '' && etatDepart().logoBar === '')
  e = run(e, { type: 'LOGO_BAR', logo: PNG })
  T('L2', 'Un logo (petite image) s’enregistre', 'logo gardé', String(e.logoBar === PNG), e.logoBar === PNG)
  const refus = [run(e, { type: 'LOGO_BAR', logo: 'http://exemple.com/x.png' }), run(e, { type: 'LOGO_BAR', logo: 'data:text/html;base64,PHNjcmlwdD4=' }), run(e, { type: 'LOGO_BAR', logo: 'data:image/svg+xml;base64,PHN2Zz4=' }), run(e, { type: 'LOGO_BAR', logo: 'data:image/png;base64,' + 'A'.repeat(130000) }), run(e, { type: 'LOGO_BAR', logo: 12 })]
  T('L3', 'Refusés : une adresse web, du HTML, du SVG (peut contenir du code), une image trop lourde, un nombre', '5 refus, logo inchangé', refus.map((x) => x.logoBar === PNG && x.toast?.ton === 'erreur').join(','), refus.every((x) => x.logoBar === PNG && x.toast?.ton === 'erreur'))
  const sans = run(e, { type: 'LOGO_BAR', logo: '' })
  T('L4', 'Retirer le logo : vide', 'vide', `"${sans.logoBar}"`, sans.logoBar === '')
  const relu = lireSauvegarde(exporterSauvegarde(e))
  T('L5', 'Une sauvegarde garde le logo', 'logo gardé', String(relu?.etat?.logoBar === PNG), relu?.etat?.logoBar === PNG)
  const vieux = JSON.parse(exporterSauvegarde(e)); delete vieux.etat.logoBar
  const rv = lireSauvegarde(JSON.stringify(vieux))
  T('L6', 'Une ancienne sauvegarde, sans logo, se relit sans logo', 'vide', `"${rv?.etat?.logoBar}"`, rv?.etat?.logoBar === '')
  const piege = JSON.parse(exporterSauvegarde(e)); piege.etat.logoBar = 'javascript:alert(1)'
  const rp = lireSauvegarde(JSON.stringify(piege))
  T('L7', 'Une sauvegarde piégée (logo qui n’est pas une image) est relue sans logo', 'vide', `"${rp?.etat?.logoBar}"`, rp?.etat?.logoBar === '')
}
// ---- Copie automatique : fréquences et échéances ----
{
  const h = (j, hh = 10) => new Date(2026, 5, j, hh, 0, 0).getTime()
  T('CA1', 'Jamais : jamais de copie due', 'false', String(M.copieDue('jamais', null, h(10))), M.copieDue('jamais', null, h(10)) === false)
  T('CA2', 'Première fois : copie due tout de suite', 'true', String(M.copieDue('semaine', null, h(10))), M.copieDue('semaine', null, h(10)) === true)
  T('CA3', 'Chaque jour : pas deux fois le même jour', 'false', String(M.copieDue('jour', h(10, 8), h(10, 23))), M.copieDue('jour', h(10, 8), h(10, 23)) === false)
  T('CA4', 'Chaque jour : due dès le lendemain, même 1 h plus tard', 'true', String(M.copieDue('jour', h(10, 23), h(11, 0))), M.copieDue('jour', h(10, 23), h(11, 0)) === true)
  T('CA5', 'Chaque semaine : pas due après 6 jours, due après 7', 'false puis true', `${M.copieDue('semaine', h(1), h(7))} puis ${M.copieDue('semaine', h(1), h(8))}`, M.copieDue('semaine', h(1), h(7)) === false && M.copieDue('semaine', h(1), h(8)) === true)
  T('CA6', 'Chaque mois : pas due après 29 jours, due après 30', 'false puis true', `${M.copieDue('mois', h(1), h(30))} puis ${M.copieDue('mois', h(1), h(31))}`, M.copieDue('mois', h(1), h(30)) === false && M.copieDue('mois', h(1), h(31)) === true)
  T('CA7', 'Une fréquence inconnue revient à « semaine »', 'semaine', M.frequenceValide('n’importe quoi'), M.frequenceValide('n’importe quoi') === 'semaine')
  T('CA8', 'Rappel de fichier : jamais = aucun rappel ; sinon selon la fréquence', 'false / true / false', `${M.rappelFichierDu('jamais', null, h(10))} / ${M.rappelFichierDu('jour', h(1), h(10))} / ${M.rappelFichierDu('semaine', h(8), h(10))}`, M.rappelFichierDu('jamais', null, h(10)) === false && M.rappelFichierDu('jour', h(1), h(10)) === true && M.rappelFichierDu('semaine', h(8), h(10)) === false)
}
}

// ---- Notifications : ce qui mérite de prévenir, et qui doit le voir ----
{
  const calc = (e) => calculer(e, LE0 + 5000)
  const detect = (a, b, seuil) => M.detecter({ avant: a, apres: b, calcAvant: calc(a), calcApres: calc(b), seuilDepense: seuil })
  // stock : 36 bouteilles de Béninoise (3 casiers), alerte sous 2 casiers = 24
  let e0 = run(bar(), { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 3 })
  const vendre = (e, n) => { e = run(e, { type: 'CHOISIR_SERVEUR', id: sid(e, 'Jean') }, { type: 'SET_QTE', id: 'beninoise', qte: n }, { type: 'PRISE' }); return e }
  const e1 = vendre(e0, 12)                       // reste 24 : pas encore sous le seuil
  T('N1a', 'Stock encore au seuil exact : pas de notification', '0', String(detect(e0, e1).length), detect(e0, e1).length === 0)
  const e2 = vendre(e1, 1)                        // reste 23 : sous le seuil
  const d2 = detect(e1, e2).filter((n) => n.type === 'stock_bas')
  T('N1b', 'Une boisson passe sous son seuil : une notification « stock critique »', '1, clé stock_bas:beninoise, titre avec le nom', JSON.stringify(d2.map((n) => [n.cle, n.titre])), d2.length === 1 && d2[0].cle === 'stock_bas:beninoise' && /Béninoise/.test(d2[0].titre) && d2[0].vers[0] === 'stock')
  const e3 = vendre(e2, 1)
  T('N1c', 'Déjà sous le seuil : pas de deuxième notification', '0', String(detect(e2, e3).filter((n) => n.type === 'stock_bas').length), detect(e2, e3).filter((n) => n.type === 'stock_bas').length === 0)
  T('N1d', 'Même état avant et après (ouverture de l’app) : rien', '0', String(detect(e2, e2).length), detect(e2, e2).length === 0)
  const e2b = run(e1, { type: 'COMMANDE_ENREGISTRER', fournisseurId: 'f1', lignes: { beninoise: 2 } })
  const e3b = vendre(e2b, 1)
  T('N1e', 'Commande déjà en route : pas de notification de stock', '0', String(detect(e2b, e3b).filter((n) => n.type === 'stock_bas').length), e2b.commandesF.length === 1 ? detect(e2b, e3b).filter((n) => n.type === 'stock_bas').length === 0 : true)
  // dépenses
  const dep = (e, montant, label = 'Groupe électrogène') => run(e, { type: 'AJOUTER_DEPENSE', label, montant })
  const b = bar()
  T('N2a', 'Dépense de 25 000 F : notifiée (seuil par défaut 20 000)', 'depense_elevee, 25 000', JSON.stringify(detect(b, dep(b, 25000)).map((n) => [n.type, n.montant])), detect(b, dep(b, 25000)).length === 1 && detect(b, dep(b, 25000))[0].montant === 25000)
  T('N2b', 'Dépense de 19 999 F : pas notifiée', '0', String(detect(b, dep(b, 19999)).length), detect(b, dep(b, 19999)).length === 0)
  T('N2c', 'Seuil à 0 : les dépenses ne sont jamais notifiées', '0', String(detect(b, dep(b, 90000), 0).length), detect(b, dep(b, 90000), 0).length === 0)
  T('N2d', 'Seuil réglé à 5 000 F : une dépense de 6 000 F est notifiée', '1', String(detect(b, dep(b, 6000), 5000).length), detect(b, dep(b, 6000), 5000).length === 1)
  const bd = dep(b, 30000)
  T('N2e', 'Annuler une dépense ne notifie rien', '0', String(detect(bd, run(bd, { type: 'SUPPRIMER_DEPENSE', id: bd.depenses[0].id, motif: 'erreur de saisie' })).length), detect(bd, run(bd, { type: 'SUPPRIMER_DEPENSE', id: bd.depenses[0].id, motif: 'erreur de saisie' })).length === 0)
  // tiroir
  const f = run(bar(), { type: 'CAISSE_FOND', montant: 50000 })
  const cJuste = run(f, { type: 'CAISSE_COMPTER', compte: 50000 }), cManque = run(f, { type: 'CAISSE_COMPTER', compte: 47000 }), cPlus = run(f, { type: 'CAISSE_COMPTER', compte: 51000 })
  T('N3a', 'Tiroir juste : pas de notification', '0', String(detect(f, cJuste).length), detect(f, cJuste).length === 0)
  const dm = detect(f, cManque)
  T('N3b', 'Il manque 3 000 F dans le tiroir : « écart de caisse »', 'ecart_caisse, montant -3000', JSON.stringify(dm.map((n) => [n.type, n.montant])), dm.length === 1 && dm[0].type === 'ecart_caisse' && dm[0].montant === -3000 && /^Tiroir : il manque 3\s000\sFCFA$/.test(dm[0].titre))
  T('N3c', 'Il y a 1 000 F de trop dans le tiroir : « écart de caisse » aussi', 'ecart_caisse', JSON.stringify(detect(f, cPlus).map((n) => n.type)), detect(f, cPlus).length === 1 && /^Tiroir : 1\s000\sFCFA de trop$/.test(detect(f, cPlus)[0].titre))
  const cDeux = run(cManque, { type: 'CAISSE_COMPTER', compte: 47000 })
  T('N3d', 'Recompter le tiroir : un nouveau comptage = une nouvelle clé', 'clés différentes', `${dm[0].cle} / ${detect(cManque, cDeux)[0]?.cle}`, detect(cManque, cDeux).length === 1 && detect(cManque, cDeux)[0].cle !== dm[0].cle)
  // comptage de stock
  const s0 = run(bar(), { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 3 })
  const sMoins = run(s0, { type: 'STOCK_COMPTER', id: 'castel', compte: 30 }), sPlus = run(s0, { type: 'STOCK_COMPTER', id: 'castel', compte: 40 }), sJuste = run(s0, { type: 'STOCK_COMPTER', id: 'castel', compte: 36 })
  const dsm = detect(s0, sMoins).filter((n) => n.type === 'ecart_stock')
  T('N4a', 'Comptage : il manque 6 Castel : « écart de stock »', 'ecart_stock, objet Castel, 6', JSON.stringify(dsm.map((n) => [n.objet, n.montant])), dsm.length === 1 && dsm[0].objet === 'Castel' && dsm[0].montant === 6)
  T('N4b', 'Comptage juste ou en plus : pas de notification d’écart', '0', `${detect(s0, sJuste).filter((n) => n.type === 'ecart_stock').length}/${detect(s0, sPlus).filter((n) => n.type === 'ecart_stock').length}`, detect(s0, sJuste).filter((n) => n.type === 'ecart_stock').length === 0 && detect(s0, sPlus).filter((n) => n.type === 'ecart_stock').length === 0)
  // qui reçoit quoi
  const tous = () => true, seulement = (...cles) => (c) => cles.includes(c)
  T('N5a', 'Le promoteur reçoit tous les types', 'true x8', Object.keys(M.TYPES_NOTIF).map((t) => M.peutRecevoir(t, () => false, true)).join(','), Object.keys(M.TYPES_NOTIF).every((t) => M.peutRecevoir(t, () => false, true)))
  const TOUS = Object.keys(M.TYPES_NOTIF)
  T('N5b', 'Un caissier (même avec les droits caisse, stock, bénéfice, tiroir) ne reçoit AUCUN type de notification', 'false x8', TOUS.map((t) => M.peutRecevoir(t, seulement('caisse', 'ardoise', 'momo', 'point', 'stock', 'benefice', 'tiroir'), false)).join(','), TOUS.every((t) => !M.peutRecevoir(t, seulement('caisse', 'ardoise', 'momo', 'point', 'stock', 'benefice', 'tiroir'), false)))
  T('N5c', 'Un gérant invité avec le droit « stock » ne reçoit pas le stock non plus', 'false', String(M.peutRecevoir('stock_bas', seulement('stock'), false)), M.peutRecevoir('stock_bas', seulement('stock'), false) === false)
  T('N5d', '« Quelqu’un a rejoint ton bar » : le promoteur seulement, même avec tous les droits', 'false pour un compte invité', String(M.peutRecevoir('invitation_acceptee', tous, false)), M.peutRecevoir('invitation_acceptee', tous, false) === false && M.peutRecevoir('invitation_acceptee', tous, true) === true)
  T('N5e', 'Un type inconnu n’est reçu par personne', 'false', String(M.peutRecevoir('pirate', tous, true)), M.peutRecevoir('pirate', tous, true) === false && M.texteNotif('pirate') === null)
  // paiements : remise d'un serveur et paiement MoMo
  const ep = payer(bar(), 'Jean', { beninoise: 4 }, 'especes')
  const er = run(ep, { type: 'REMISE', id: sid(ep, 'Jean'), montant: 2800 })
  const dr = detect(ep, er).filter((n) => n.type === 'remise_serveur')
  T('N7a', 'Un serveur remet 2 800 F en espèces : « remise_serveur » avec son nom et le montant', 'Jean, 2800', JSON.stringify(dr.map((n) => [n.objet, n.montant])), dr.length === 1 && dr[0].objet === 'Jean' && dr[0].montant === 2800 && /^Jean a remis 2\s800\sFCFA$/.test(dr[0].titre) && dr[0].vers[0] === 'equipe')
  const er2 = run(er, { type: 'REMISE', id: sid(er, 'Jean'), montant: 500 })
  T('N7b', 'Une deuxième remise = une nouvelle notification, avec une autre clé', '1, clés différentes', `${detect(er, er2).length}, ${detect(er, er2)[0]?.cle !== dr[0].cle}`, detect(er, er2).filter((n) => n.type === 'remise_serveur').length === 1 && detect(er, er2)[0].cle !== dr[0].cle)
  const ea = run(er, { type: 'ANNULER_REMISE', id: sid(er, 'Jean'), motif: 'erreur de saisie' })
  T('N7c', 'Annuler une remise ne notifie rien', '0', String(detect(er, ea).length), detect(er, ea).length === 0)
  const dpay = (x, y) => detect(x, y).filter((n) => n.type === 'paiement_serveur')
  const dp = dpay(bar(), ep)
  T('N7d', 'Prise de Jean encaissée en espèces (2 800 F) : « Jean a payé 2 800 FCFA », espèces, vers l’équipe', '1, Jean, 2800, equipe', JSON.stringify(dp.map((n) => [n.objet.split('|')[0], n.montant, n.vers[0]])), dp.length === 1 && dp[0].montant === 2800 && /^Jean a payé 2\s800\sFCFA en espèces$/.test(dp[0].titre) && dp[0].detail === '' && dp[0].vers[0] === 'equipe' && /^paiement:/.test(dp[0].cle))
  const em = payer(bar(), 'Mariam', { castel: 2 }, 'mtn', { reference: 'TX1' })
  const dm2 = dpay(bar(), em)
  // ---- L'ardoise : un client prend à crédit, un client rembourse ----
  {
    const dard = (x, y, t) => detect(x, y).filter((n) => n.type === t)
    const nettoie = (t) => String(t).replace(/[\u202f\u00a0]/g, ' ')
    const b0 = run(bar(), { type: 'CLIENT_SAUVER', client: { nom: 'Ama', limite: 0 } })
    const cid = b0.clients[0].id
    const b1 = run(b0, { type: 'ARDOISE_DETTE', clientId: cid, montant: 3000, note: 'Avant BarPoint' })
    const dd = dard(b0, b1, 'ardoise_prise')
    T('N9a', 'Une dette notée à la main sur l’ardoise d’Ama : « Ama prend sur ardoise », 3 000 F', '1, Ama, 3000', JSON.stringify(dd.map((n) => [n.objet, n.montant])), dd.length === 1 && dd[0].objet === 'Ama' && dd[0].montant === 3000 && /^Ama prend 3\s000\sFCFA sur ardoise$/.test(dd[0].titre) && dd[0].vers[0] === 'ardoise' && /^ardoise:/.test(dd[0].cle))
    const pe = prise(b0, 'Jean', { castel: 2 })
    const vs = run(pe, { type: 'ENCAISSER_COMMANDE', id: pe.journal[0].id, paiementId: 'ardoise', clientId: cid })
    T('N9b', 'Une vente mise sur l’ardoise prévient (une dette), mais pas comme un paiement de serveur', '1 ardoise_prise, 0 paiement_serveur', `${dard(pe, vs, 'ardoise_prise').length}, ${dard(pe, vs, 'paiement_serveur').length}`, dard(pe, vs, 'ardoise_prise').length === 1 && dard(pe, vs, 'paiement_serveur').length === 0 && dard(pe, vs, 'ardoise_prise')[0].montant === 1400)
    const r1 = run(b1, { type: 'ARDOISE_PAYER', clientId: cid, montant: 1000, moyen: 'especes' })
    const dr1 = dard(b1, r1, 'ardoise_remboursee')
    T('N9c', 'Ama rembourse 1 000 F en espèces : « Ama rembourse son ardoise », remis au caissier', '1, Ama|Espèces, 1000', JSON.stringify(dr1.map((n) => [n.objet, n.montant])), dr1.length === 1 && /^Ama paie 1\s000\sFCFA sur son ardoise$/.test(dr1[0].titre) && dr1[0].vers[0] === 'ardoise' && dr1[0].montant === 1000 && dr1[0].vers[0] === 'ardoise')
    const r2 = run(b1, { type: 'ARDOISE_PAYER', clientId: cid, montant: 2000, moyen: 'mtn', reference: 'A9' })
    const dr2 = dard(b1, r2, 'ardoise_remboursee')
    T('N9d', 'Ama rembourse 2 000 F par MoMo MTN : l’opérateur dans le texte, vers Mobile Money', '1, MTN MoMo, momo', JSON.stringify(dr2.map((n) => [n.objet, n.vers[0]])), dr2.length === 1 && /MTN MoMo/.test(dr2[0].objet) && /^Ama paie 2\s000\sFCFA sur son ardoise$/.test(dr2[0].titre) && dr2[0].vers[0] === 'momo')
    const an = run(r1, { type: 'ARDOISE_ANNULER', id: r1.ardoise[0].id, motif: 'erreur' })
    T('N9e', 'Annuler une ligne d’ardoise ne prévient pas, et rouvrir un bar qui a déjà de l’ardoise non plus', '0, 0', `${detect(r1, an).length}, ${detect(r1, r1).length}`, detect(r1, an).length === 0 && detect(r1, r1).length === 0)
    const deux = run(b1, { type: 'ARDOISE_PAYER', clientId: cid, montant: 500, moyen: 'especes' }, { type: 'ARDOISE_PAYER', clientId: cid, montant: 500, moyen: 'especes' })
    const cles = new Set(dard(b1, deux, 'ardoise_remboursee').map((n) => n.cle))
    T('N9f', 'Deux remboursements d’un coup : deux notifications avec deux clés différentes', '2, 2 clés', `${dard(b1, deux, 'ardoise_remboursee').length}, ${cles.size}`, dard(b1, deux, 'ardoise_remboursee').length === 2 && cles.size === 2)
    T('N9g', 'Seul le promoteur reçoit ces deux types (jamais un caissier, même avec le droit Ardoise)', 'true, false, false', `${M.peutRecevoir('ardoise_prise', () => true, true)}, ${M.peutRecevoir('ardoise_remboursee', () => true, false)}, ${M.peutRecevoir('ardoise_prise', () => true, false)}`, M.peutRecevoir('ardoise_prise', () => true, true) === true && M.peutRecevoir('ardoise_remboursee', () => true, false) === false && M.peutRecevoir('ardoise_prise', () => true, false) === false)
  }
  // ---- Phrases courtes : iOS coupe vers 30 caractères dans la bannière du haut ----
  {
    const exemples = [['stock_bas', 'Béninoise', '3'], ['ecart_stock', 'Béninoise', 3], ['depense_elevee', 'Gaz', 25000], ['ecart_caisse', '', -3000], ['invitation_acceptee', 'Mariam', 0],
      ['remise_serveur', 'Katia', 12500], ['paiement_serveur', 'Katia|Espèces|Table 3', 12500], ['paiement_serveur', 'Katia|MTN MoMo|', 12500], ['retour_boisson', 'Katia|1 Béninoise|Table 3', 700],
      ['ardoise_prise', 'Koffi', 12000], ['ardoise_remboursee', 'Koffi|Espèces', 5000]]
    const longs = exemples.map(([t, o, m]) => M.texteNotif(t, o, m)).filter((x) => x.titre.length > 38 || x.detail !== '').map((x) => x.titre)
    T('N10', 'Chaque notification tient en une phrase courte (38 caractères au plus, rien dans le détail)', 'aucune trop longue', longs.join(' | ') || 'aucune', longs.length === 0)
  }
  // ---- Changement d'équipe (RELEVE) : un seul tiroir, l'équipe qui part compte, l'écart est pour elle, l'équipe suivante repart du montant compté ----
  {
    const tiroir = (x) => detailCaisse(x).attendu
    let e0 = run(bar(), { type: 'CAISSE_FOND', montant: 10000 })
    e0 = payer(e0, 'Jean', { castel: 2 }); e0 = run(e0, { type: 'REMISE', id: sid(e0, 'Jean'), montant: calculer(e0).totalVendu })
    const a1 = tiroir(e0)
    T('E1', 'Avant tout changement d’équipe : le tiroir attendu est le fond plus ce que le serveur a remis', `10 000 + remis = ${a1}`, String(a1), a1 === 10000 + calculer(e0).totalVendu && (e0.releves || []).length === 0)
    const e1 = run(e0, { type: 'RELEVE', compte: a1 - 500, equipe: 'Équipe de nuit', heure: '22:00' })
    const r1 = e1.releves[0]
    T('E2', 'L’équipe qui part compte 500 F de moins : un changement noté, écart -500, la journée reste ouverte', 'releves=1, écart -500, pas clôturée', `releves=${e1.releves.length} écart=${r1?.ecart} cloture=${e1.cloture}`, e1.releves.length === 1 && r1.ecart === -500 && r1.compte === a1 - 500 && r1.attendu === a1 && r1.a === 'Équipe de nuit' && r1.de === '' && !e1.cloture)
    T('E3', 'L’équipe suivante repart du montant compté (le manque n’est pas pour elle)', `attendu = ${a1 - 500}`, String(tiroir(e1)), tiroir(e1) === a1 - 500 && detailCaisse(e1).ecartsNotes === -500)
    let e2 = payer(e1, 'Mariam', { castel: 2 }); e2 = run(e2, { type: 'REMISE', id: sid(e2, 'Mariam'), montant: calculer(e2).totalVendu - calculer(e1).totalVendu })
    const e3 = run(e2, { type: 'RELEVE', compte: tiroir(e2), equipe: 'Équipe de jour', heure: '06:00' })
    const sv = servicesDe(e3)
    T('E4', 'Deuxième changement : tiroir juste, « de » = l’équipe arrivée au premier, et chaque équipe garde sa part encaissée', 'écart 0, de=Équipe de nuit, parts = vendu1 puis le reste', `${e3.releves[1].ecart} ${e3.releves[1].de} ${sv.map((x) => x.part)}`, e3.releves[1].ecart === 0 && e3.releves[1].de === 'Équipe de nuit' && sv[0].part === calculer(e0).totalVendu && sv[1].part === calculer(e2).totalVendu - calculer(e0).totalVendu)
    const cc = run(e3, { type: 'CAISSE_COMPTER', compte: tiroir(e3) })
    T('E5', 'Un comptage du tiroir après un changement d’équipe se compare au montant ajusté (pas au cumul de la journée)', 'écart 0', String(cc.caisse.comptage.ecart), cc.caisse.comptage.ecart === 0)
    const sans = run(e0, { type: 'RELEVE', equipe: 'X' }), vide = run(e0, { type: 'RELEVE', compte: '', equipe: 'X' })
    T('E6', 'Sans montant compté, rien n’est noté (un tiroir vide compté « 0 » reste possible)', '0 changement, puis 1 avec 0', `${sans.releves.length} ${vide.releves.length} ${run(e0, { type: 'RELEVE', compte: 0 }).releves.length}`, sans.releves.length === 0 && vide.releves.length === 0 && run(e0, { type: 'RELEVE', compte: 0 }).releves.length === 1)
    const nm = run(e1, { type: 'RELEVE_ANNULER', motif: '' })
    const an = run(e1, { type: 'RELEVE_ANNULER', motif: 'Mauvais montant', heure: '22:05' })
    T('E7', 'Annuler le dernier changement : sans motif refusé ; avec motif la ligne reste (barrée), le tiroir redevient comme avant, une trace est écrite', 'refus ; attendu retrouvé ; trace', `${nm === e1 || nm.releves[0].annulee} ${tiroir(an)} ${an.releves[0].annulee?.motif} ${an.traces[0]?.objet}`, !nm.releves[0].annulee && tiroir(an) === a1 && an.releves.length === 1 && an.releves[0].annulee.motif === 'Mauvais montant' && an.traces[0].objet === 'changement d’équipe' && servicesDe(an)[0].part === 0)
    const clos = run(e1, { type: 'CLOTURER' })
    const tard = run(clos, { type: 'RELEVE', compte: 1 })
    T('E8', 'Une fois la journée clôturée, on ne change plus d’équipe ; la journée gardée contient les changements ; la nouvelle journée repart à zéro', 'refusé, gardé, remis à zéro', `${tard.releves.length} ${clos.soirees.at(-1).detail.releves.length} ${run(clos, { type: 'NOUVELLE_JOURNEE', fond: 5000 }).releves.length}`, tard.releves.length === 1 && clos.soirees.at(-1).detail.releves.length === 1 && run(clos, { type: 'NOUVELLE_JOURNEE', fond: 5000 }).releves.length === 0)
    const prevenus = detect(e0, e1).filter((n) => n.type === 'ecart_caisse')
    T('E9', 'Un écart au changement d’équipe prévient le promoteur comme un écart de caisse', '1 notification, -500', JSON.stringify(prevenus.map((n) => [n.type, n.montant])), prevenus.length === 1 && prevenus[0].montant === -500)
    const ancien = { ...e0 }; delete ancien.releves
    const dAnc = run(ancien, { type: 'RELEVE', compte: tiroir(ancien) })
    T('E10', 'Un bar dont la sauvegarde date d’avant cette fonction (pas de liste de changements) marche quand même', 'attendu calculé, 1 changement', `${tiroir(ancien)} ${dAnc.releves.length}`, tiroir(ancien) === a1 && dAnc.releves.length === 1)
    const ouvre = run(run(bar(), { type: 'CAISSE_FOND', montant: 100 }), { type: 'RELEVE', compte: 100 })
    T('E11', 'Un changement d’équipe est un geste réservé à qui a le droit « Le Point » (promoteur, gérant, caissier autorisé), jamais un serveur', 'droit point, pas serveur', `${DROIT_DU_GESTE.RELEVE} ${peutServeur('RELEVE')}`, DROIT_DU_GESTE.RELEVE === 'point' && DROIT_DU_GESTE.RELEVE_ANNULER === 'point' && !peutServeur('RELEVE') && ouvre.releves.length === 1)
  }
  T('N7e', 'Prise de Mariam payée en MoMo MTN (1 400 F) : « Mariam a payé », opérateur dans le détail, vers Mobile Money', '1, 1400, MTN MoMo, momo', JSON.stringify(dm2.map((n) => [n.montant, n.titre, n.vers[0]])), dm2.length === 1 && dm2[0].montant === 1400 && /^Mariam a payé 1\s400\sFCFA par MTN MoMo$/.test(dm2[0].titre) && dm2[0].vers[0] === 'momo')
  const em2 = run(em, { type: 'MOMO_STATUT', id: em.momo[0].id, statut: 'recu' })
  T('N7f', 'Vérifier le paiement MoMo ensuite ne renotifie pas', '0', String(dpay(em, em2).length), dpay(em, em2).length === 0)
  const ear0 = prise(bar(), 'Jean', { beninoise: 2 }), ear1 = run(ear0, { type: 'ENCAISSER_COMMANDE', id: ear0.journal[0].id, paiementId: 'ardoise', nouveauClient: 'Koffi' })
  T('N7g', 'Prise mise sur l’ardoise : pas de « paiement » (l’argent n’est pas remis)', '0', String(dpay(ear0, ear1).length), ear1.journal[0].statut === 'payee' && dpay(ear0, ear1).length === 0)
  const et0 = run(prise(prise(bar(), 'Jean', { beninoise: 1 }, 'Table 9'), 'Jean', { castel: 1 }, 'Table 9'), {})
  const et1 = run(et0, { type: 'ENCAISSER_TABLE', cle: 'table 9', paiementId: 'especes' })
  T('N7h', 'Une table de 2 prises payée d’un coup : une seule notification, avec le total (1 400 F) et la table', '1, 1400, Table 9 dans l’objet', JSON.stringify(dpay(et0, et1).map((n) => [n.montant, n.objet.split('|')[2]])), dpay(et0, et1).length === 1 && dpay(et0, et1)[0].montant === 1400 && dpay(et0, et1)[0].objet.split('|')[2] === 'Table 9')
  const droitCaissier = seulement('caisse', 'ardoise', 'momo', 'point'), droitStock = seulement('stock')
  T('N7i', 'Paiements et remises de serveurs : pas pour un invité (droit caisse ou stock), oui pour le promoteur', 'non non non non oui oui', ['paiement_serveur', 'remise_serveur'].map((t) => M.peutRecevoir(t, droitCaissier, false)).concat(['paiement_serveur', 'remise_serveur'].map((t) => M.peutRecevoir(t, droitStock, false))).concat(['paiement_serveur', 'remise_serveur'].map((t) => M.peutRecevoir(t, () => false, true))).map((x) => (x ? 'oui' : 'non')).join(' '), ['paiement_serveur', 'remise_serveur'].every((t) => !M.peutRecevoir(t, droitCaissier, false) && !M.peutRecevoir(t, droitStock, false) && M.peutRecevoir(t, () => false, true)))
  // le client rend une boisson qu'il n'a pas bue
  const dret = (x, y) => detect(x, y).filter((n) => n.type === 'retour_boisson')
  const rt0 = prise(bar(), 'Jean', { beninoise: 4 }, 'Table 3')
  const rt1 = run(rt0, { type: 'RETOUR_COMMANDE', id: rt0.journal[0].id, retours: { beninoise: 1 } })
  const dr1 = dret(rt0, rt1)
  T('N8a', 'Un client rend 1 Béninoise avant de payer : « Jean : le client rend 1 Béninoise », 700 F en moins, table dans le détail', '1, 700, Table 3 dans l’objet', JSON.stringify(dr1.map((n) => [n.montant, n.objet.split('|')[2]])), dr1.length === 1 && dr1[0].montant === 700 && dr1[0].titre === 'Jean : le client rend 1 Béninoise' && dr1[0].objet.split('|')[2] === 'Table 3' && dr1[0].vers[0] === 'caisse' && dr1[0].sensible === true, JSON.stringify(dr1.map((n) => n.titre)))
  const rt2 = run(rt1, { type: 'RETOUR_COMMANDE', id: rt1.journal[0].id, retours: { beninoise: 1 } })
  T('N8b', 'Un deuxième retour sur la même prise : une nouvelle notification, avec une autre clé', '1, clés différentes', `${dret(rt1, rt2).length}, ${dret(rt1, rt2)[0]?.cle !== dr1[0].cle}`, dret(rt1, rt2).length === 1 && dret(rt1, rt2)[0].cle !== dr1[0].cle)
  T('N8c', 'Rien ne bouge sur la prise : pas de nouvelle notification', '0', String(dret(rt2, rt2).length + dret(rt1, run(rt1, { type: 'SET_TABLE', table: 'x' })).length), dret(rt2, rt2).length === 0 && dret(rt1, run(rt1, { type: 'SET_TABLE', table: 'x' })).length === 0)
  const rt3 = run(rt0, { type: 'ENCAISSER_COMMANDE', id: rt0.journal[0].id, paiementId: 'especes', retours: { beninoise: 2 } })
  const dr3 = dret(rt0, rt3), dp3 = detect(rt0, rt3).filter((n) => n.type === 'paiement_serveur')
  T('N8d', 'Il rend 2 Béninoise au moment de payer : le retour (1 400 F) ET le paiement du reste (1 400 F) préviennent', 'retour 1400 + paiement 1400', `${dr3.map((n) => n.montant)} + ${dp3.map((n) => n.montant)}`, dr3.length === 1 && dr3[0].montant === 1400 && /2 Béninoise/.test(dr3[0].titre) && dp3.length === 1 && dp3[0].montant === 1400)
  const rt4 = run(rt0, { type: 'ENCAISSER_COMMANDE', id: rt0.journal[0].id, paiementId: 'especes', retours: { beninoise: 4 } })
  T('N8e', 'Il rend tout : la prise est annulée, le retour prévient mais aucun paiement', 'retour 2800, 0 paiement', `${dret(rt0, rt4).map((n) => n.montant)}, ${detect(rt0, rt4).filter((n) => n.type === 'paiement_serveur').length}`, rt4.journal[0].statut === 'annulee' && dret(rt0, rt4).length === 1 && dret(rt0, rt4)[0].montant === 2800 && detect(rt0, rt4).filter((n) => n.type === 'paiement_serveur').length === 0)
  const rt5 = prise(bar(), 'Jean', { beninoise: 3, castel: 2 }, 'Terrasse')
  const rt6 = run(rt5, { type: 'RETOUR_COMMANDE', id: rt5.journal[0].id, retours: { beninoise: 1, castel: 1 } })
  T('N8f', 'Deux boissons rendues d’un coup : une seule notification qui les nomme (60 caractères maximum pour le téléphone)', '1, Béninoise et Castel, objet ≤ 60', `${dret(rt5, rt6).length}, ${dret(rt5, rt6)[0]?.titre}, ${dret(rt5, rt6)[0]?.objet.length}`, dret(rt5, rt6).length === 1 && /Béninoise/.test(dret(rt5, rt6)[0].titre) && /Castel/.test(dret(rt5, rt6)[0].titre) && dret(rt5, rt6)[0].objet.length <= 60 && dret(rt5, rt6)[0].montant === 1400)
  const rt7 = run(rt0, { type: 'ANNULER_COMMANDE', id: rt0.journal[0].id, motif: 'erreur' })
  T('N8g', 'Annuler une prise entière (erreur de saisie) n’est pas « un client rend » : pas de notification de retour', '0', String(dret(rt0, rt7).length), dret(rt0, rt7).length === 0)
  T('N8h', 'Boisson rendue : pas pour un caissier (droit caisse) ni pour un droit « stock » ; oui pour le promoteur', 'non non oui', [M.peutRecevoir('retour_boisson', droitCaissier, false), M.peutRecevoir('retour_boisson', droitStock, false), M.peutRecevoir('retour_boisson', () => false, true)].map((x) => (x ? 'oui' : 'non')).join(' '), !M.peutRecevoir('retour_boisson', droitCaissier, false) && !M.peutRecevoir('retour_boisson', droitStock, false) && M.peutRecevoir('retour_boisson', () => false, true))
  // le bar gardé dans le téléphone : à proposer seulement s'il contient quelque chose
  const rl0 = M.resumeBarLocal(bar())
  T('LB1', 'Bar créé mais jamais utilisé : « aucune donnée »', 'false', String(rl0.aDesDonnees), rl0.aDesDonnees === false && rl0.prises === 0 && rl0.derniere === null)
  const rl1 = M.resumeBarLocal(prise(prise(bar(), 'Jean', { beninoise: 2 }), 'Mariam', { castel: 1 }))
  T('LB2', 'Deux prises notées : des données, 2 prises, une date de dernière activité', 'true, 2, date', `${rl1.aDesDonnees}, ${rl1.prises}, ${rl1.derniere !== null}`, rl1.aDesDonnees === true && rl1.prises === 2 && typeof rl1.derniere === 'number')
  const rl2 = M.resumeBarLocal(run(bar(), { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 2000, heure: '21:00' }))
  T('LB3', 'Une seule dépense : des données', 'true, 1 dépense', `${rl2.aDesDonnees}, ${rl2.depenses}`, rl2.aDesDonnees === true && rl2.depenses === 1)
  T('LB4', 'État absent ou abîmé : pas de plantage, « aucune donnée »', 'false, false', `${M.resumeBarLocal(null).aDesDonnees}, ${M.resumeBarLocal({ journal: 'x' }).aDesDonnees}`, M.resumeBarLocal(null).aDesDonnees === false && M.resumeBarLocal({ journal: 'x' }).aDesDonnees === false)
  // liste : doublons rapprochés
  const n1 = { cle: 'stock_bas:castel', type: 'stock_bas', titre: 'x', detail: 'y', vers: ['stock'], sensible: false }
  const l1 = M.ajouterNotifs([], [n1, n1], 1000)
  const l2 = M.ajouterNotifs(l1.liste, [n1], 1000 + 3600 * 1000)
  const l3 = M.ajouterNotifs(l2.liste, [n1], 1000 + 13 * 3600 * 1000)
  T('N6a', 'Même nouvelle : une seule fois en 12 h, de nouveau après', '1, 1, 2', `${l1.liste.length}, ${l2.liste.length}, ${l3.liste.length}`, l1.liste.length === 1 && l2.liste.length === 1 && l3.liste.length === 2 && l3.ajoutees.length === 1)
  const beaucoup = M.ajouterNotifs([], Array.from({ length: 80 }, (_, i) => ({ ...n1, cle: 'k' + i })), 5)
  T('N6b', 'La liste garde au plus 50 notifications, les plus récentes d’abord', '50', String(beaucoup.liste.length), beaucoup.liste.length === 50)
}
// ---- Ventes par heure : aucune plage d'heures imposée (bar de jour, de nuit, 24 h/24) ----
{
  const { serieVentesParHeure: SV } = M
  const ouvert = (h) => ({ ...bar(), ouvertLe: new Date(2026, 11, 1, h, 0).getTime() })
  const vendre = (e, heure, lignes = { beninoise: 1 }, extra = {}) => { e = prise(e, 'Jean', lignes); return run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes', heure, ...extra }) }
  const somme = (s) => s.reduce((t, x) => t + x.v, 0)
  // bar de jour : ouvert à 10 h, ventes à 12 h 30 et 14 h 10
  let j = vendre(vendre(ouvert(10), '12:30', { beninoise: 2 }), '14:10', { beninoise: 1 })
  let s = SV(j)
  T('V1', 'Bar de jour : la courbe commence à l’heure d’ouverture, pas à 19 h', 'premier 10h, 1 400 à 12h, 700 à 14h, total 2 100', `${s[0].l} ${s.find((x) => x.l === '12h')?.v} ${s.find((x) => x.l === '14h')?.v} ${somme(s)}`, s[0].l === '10h' && s.find((x) => x.l === '12h').v === 1400 && s.find((x) => x.l === '14h').v === 700 && somme(s) === 2100 && !s.some((x) => x.l === '19h' && x.v > 0))
  // bar de nuit : ouvert à 21 h, ventes à 22 h et 02 h : la série passe minuit dans le bon ordre
  j = vendre(vendre(ouvert(21), '22:15'), '02:05', { beninoise: 2 })
  s = SV(j)
  T('V2', 'Bar de nuit : la série passe minuit (21h, 22h, 23h, 00h, 01h, 02h)', 'labels dans l’ordre, 700 à 22h, 1 400 à 02h', `${s.map((x) => x.l).join(',')}`, s.map((x) => x.l).join(',') === '21h,22h,23h,00h,01h,02h' && s[1].v === 700 && s[5].v === 1400)
  // 24 h/24 : ventes toute la journée, jamais plus de 8 barres, rien ne se perd
  let g = ouvert(8)
  for (const h of ['08:10', '11:00', '15:30', '19:45', '23:50', '03:20', '07:40']) g = vendre(g, h, { beninoise: 1 })
  s = SV(g)
  T('V3', 'Bar ouvert 24 h/24 : au plus 8 barres, le total est conservé', '≤ 8 barres, total 4 900, commence à 08h', `${s.length} barres, ${somme(s)}, ${s[0].l}`, s.length <= 8 && somme(s) === 4900 && s[0].l === '08h')
  // ce qui ne compte pas : vente annulée, vente sur ardoise, prise pas encore payée
  let k = vendre(ouvert(10), '12:00', { beninoise: 2 })
  const idVente = k.journal[0].id
  k = run(k, { type: 'ANNULER_VENTE', id: idVente, motif: 'erreur' })
  k = prise(k, 'Jean', { beninoise: 1 })
  T('V4', 'Une vente annulée et une prise non payée ne comptent pas', 'total 0', String(somme(SV(k))), somme(SV(k)) === 0)
  // pas d'heure d'ouverture connue (ancienne sauvegarde) : on commence après la plus longue pause
  let a = vendre(vendre(bar(), '23:30'), '01:10')
  s = SV({ ...a, ouvertLe: null })
  T('V5', 'Sans heure d’ouverture connue : la série commence à 23h et finit à 01h', 'premier 23h, 700 à 23h, 700 à 01h', `${s.map((x) => `${x.l}:${x.v}`).join(' ')}`, s[0].l === '23h' && s[0].v === 700 && s.find((x) => x.l === '01h').v === 700)
  const demo = etatDepart()
  T('V6', 'La démonstration garde ses barres d’exemple', 'même tableau que etat.courbe', `${SV(demo) === demo.courbe}`, SV(demo) === demo.courbe)
}
// ---- Encaisser en espèces : l'argent va dans le tiroir tout de suite (le serveur ne doit plus rien remettre) ----
{
  const ligne = (e, who) => calculer(e).lignes.find((l) => l.id === sid(e, who))
  const enc = (e, who, lignes, extra = {}) => { e = prise(e, who, lignes); return run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes', ...extra }) }
  const att = (e) => detailCaisse(e).attendu
  const base0 = att(bar())
  let e1 = enc(bar(), 'Jean', { beninoise: 3 }, { tiroir: true }) // 2 100
  T('TI1', 'Espèces encaissées par le caissier : rien à remettre, l’argent est dans le tiroir', 'doit 0, direct 2100, vendu 2100, tiroir +2100, à récupérer 0', `${ligne(e1, 'Jean').doit}, ${ligne(e1, 'Jean').direct}, ${ligne(e1, 'Jean').vendu}, ${att(e1) - base0}, ${calculer(e1).especesARecevoir}`, ligne(e1, 'Jean').doit === 0 && ligne(e1, 'Jean').direct === 2100 && ligne(e1, 'Jean').vendu === 2100 && att(e1) - base0 === 2100 && calculer(e1).especesARecevoir === 0)
  let e2 = enc(bar(), 'Jean', { beninoise: 3 })
  T('TI2', 'Un geste d’avant (sans la marque « tiroir ») garde l’ancien fonctionnement : le serveur doit remettre', 'doit 2100, direct 0, tiroir inchangé', `${ligne(e2, 'Jean').doit}, ${ligne(e2, 'Jean').direct}, ${att(e2) - base0}`, ligne(e2, 'Jean').doit === 2100 && ligne(e2, 'Jean').direct === 0 && att(e2) - base0 === 0)
  let e3 = enc(bar(), 'Jean', { castel: 2 }, { tiroir: true, paiementId: 'mtn', reference: 'TX1' })
  T('TI3', 'Mobile Money : la marque « tiroir » ne change rien (pas d’espèces)', 'direct 0, momo 1400, tiroir inchangé', `${ligne(e3, 'Jean').direct}, ${ligne(e3, 'Jean').momo}, ${att(e3) - base0}`, ligne(e3, 'Jean').direct === 0 && ligne(e3, 'Jean').momo === 1400 && att(e3) - base0 === 0)
  // ardoise : jamais d'argent dans le tiroir
  let e4 = prise(bar(), 'Jean', { beninoise: 2 })
  e4 = run(e4, { type: 'ENCAISSER_COMMANDE', id: e4.journal[0].id, paiementId: 'ardoise', nouveauClient: 'Koffi', tiroir: true })
  T('TI4', 'Mise sur l’ardoise : rien dans le tiroir, rien à remettre', 'direct 0, tiroir inchangé', `${ligne(e4, 'Jean').direct}, ${att(e4) - base0}`, ligne(e4, 'Jean').direct === 0 && att(e4) - base0 === 0)
  // annuler la vente : le tiroir revient comme avant
  let e5 = run(e1, { type: 'ANNULER_VENTE', id: e1.journal[0].id, motif: 'erreur' })
  T('TI5', 'Vente annulée : l’argent du tiroir repart, le serveur ne doit rien', 'direct 0, tiroir inchangé, doit 0', `${ligne(e5, 'Jean').direct}, ${att(e5) - base0}, ${ligne(e5, 'Jean').doit}`, ligne(e5, 'Jean').direct === 0 && att(e5) - base0 === 0 && ligne(e5, 'Jean').doit === 0)
  // mélange : une vieille dette de 2 100 + une vente au tiroir de 700 : « A payé » ne réclame que la dette
  let e6 = enc(enc(bar(), 'Jean', { beninoise: 3 }), 'Jean', { beninoise: 1 }, { tiroir: true })
  const avantRem = ligne(e6, 'Jean').doit
  e6 = run(e6, { type: 'REMISE', id: sid(e6, 'Jean'), montant: 2100 })
  T('TI6', 'Une dette d’avant (2 100) et une vente au tiroir (700) : le serveur ne doit que 2 100, et le compte est bon après sa remise', 'doit 2100 puis 0, tiroir +2800', `${avantRem} puis ${ligne(e6, 'Jean').doit}, ${att(e6) - base0}`, avantRem === 2100 && ligne(e6, 'Jean').doit === 0 && att(e6) - base0 === 2800)
  // toute la table d'un coup
  let e7 = prise(prise(bar(), 'Jean', { beninoise: 1 }, 'T9'), 'Mariam', { beninoise: 2 }, 'T9')
  e7 = run(e7, { type: 'ENCAISSER_TABLE', cle: M.cleTable ? M.cleTable('T9') : 't9', paiementId: 'especes', tiroir: true })
  T('TI7', 'Table payée d’un coup en espèces : les deux serveurs ne doivent rien, 2 100 dans le tiroir', 'doit 0 et 0, tiroir +2100', `${ligne(e7, 'Jean').doit}, ${ligne(e7, 'Mariam').doit}, ${att(e7) - base0}`, ligne(e7, 'Jean').doit === 0 && ligne(e7, 'Mariam').doit === 0 && att(e7) - base0 === 2100)
}
// ---- Le prénom du compte ----
{
  const pp = M.prenomPropre
  T('PR1', 'Prénom : espaces enlevés, première lettre en majuscule', 'Céline | Awa | Jean pierre', `${pp('  céline ')} | ${pp('awa')} | ${pp('jean   pierre')}`, pp('  céline ') === 'Céline' && pp('awa') === 'Awa' && pp('jean   pierre') === 'Jean pierre' && pp('émile') === 'Émile')
  T('PR2', 'Prénom : vide, absent ou trop long', '"" | "" | 20 caractères', `${JSON.stringify(pp(''))} | ${JSON.stringify(pp(undefined))} | ${pp('x'.repeat(50)).length}`, pp('') === '' && pp(undefined) === '' && pp(null) === '' && pp('x'.repeat(50)).length === 20)
}
// ---- Plusieurs caissiers : « Caissier 1 », « Caissier 2 »... ----
{
  const pi = M.prochainIntitule
  T('CX1', 'Aucun caissier : on propose « Caissier 1 »', 'Caissier 1', pi('Caissier', []), pi('Caissier', []) === 'Caissier 1' && pi('Caissier', ['Gérant', 'Autre']) === 'Caissier 1')
  T('CX2', 'Un « Caissier » sans numéro compte pour le 1 : le suivant est « Caissier 2 »', 'Caissier 2', pi('Caissier', ['Caissier']), pi('Caissier', ['Caissier']) === 'Caissier 2')
  T('CX3', 'On prend le plus grand numéro + 1, majuscules et espaces ignorés, autres postes ignorés', 'Caissier 4', pi('Caissier', ['Caissier 1', ' caissier  3 ', 'Caissière 9', 'Gérant 7']), pi('Caissier', ['Caissier 1', ' caissier  3 ', 'Caissière 9', 'Gérant 7']) === 'Caissier 4')
  T('CX4', 'Valeurs absentes ou abîmées : pas de plantage', 'Caissier 1', pi('Caissier', [null, undefined, 5]), pi('Caissier', [null, undefined, 5]) === 'Caissier 1')
}
// ---- Le mot de bienvenue de l'accueil ----
{
  const sa = M.salutation
  const d = (jour, h, m = 0) => new Date(2026, 11, jour, h, m) // 9 déc. 2026 = mercredi
  T('SA1', 'Un jour de semaine : Bonjour de 0 h à 11 h 59, Bon après-midi de 12 h à 17 h 59, Bonsoir de 18 h à 23 h 59', 'Bonjour / Bonjour / Bon après-midi / Bon après-midi / Bonsoir / Bonsoir', [sa(d(9, 0, 0)), sa(d(9, 11, 59)), sa(d(9, 12, 0)), sa(d(9, 17, 59)), sa(d(9, 18, 0)), sa(d(9, 23, 59))].join(' / '),
    sa(d(9, 0, 0)) === 'Bonjour' && sa(d(9, 11, 59)) === 'Bonjour' && sa(d(9, 12, 0)) === 'Bon après-midi' && sa(d(9, 17, 59)) === 'Bon après-midi' && sa(d(9, 18, 0)) === 'Bonsoir' && sa(d(9, 23, 59)) === 'Bonsoir')
  T('SA2', 'Le vendredi, toute la journée : Bon vendredi (de 0 h à 23 h 59)', 'Bon vendredi x4', [sa(d(11, 0, 0)), sa(d(11, 9)), sa(d(11, 15)), sa(d(11, 23, 59))].join(' / '), [d(11, 0, 0), d(11, 9), d(11, 15), d(11, 23, 59)].every((x) => sa(x) === 'Bon vendredi'))
  T('SA3', 'Samedi et dimanche, toute la journée : Bon week-end', 'Bon week-end x6', [sa(d(12, 0, 0)), sa(d(12, 14)), sa(d(12, 23, 59)), sa(d(13, 0, 0)), sa(d(13, 10)), sa(d(13, 23, 59))].join(' / '), [d(12, 0, 0), d(12, 14), d(12, 23, 59), d(13, 0, 0), d(13, 10), d(13, 23, 59)].every((x) => sa(x) === 'Bon week-end'))
  T('SA4', 'Lundi à 0 h : on repart sur Bonjour (ni vendredi ni week-end)', 'Bonjour / Bon après-midi (lundi 14 h)', `${sa(d(14, 0, 0))} / ${sa(d(14, 14))}`, sa(d(14, 0, 0)) === 'Bonjour' && sa(d(14, 14)) === 'Bon après-midi')
  T('SA5', 'Jeudi soir : Bonsoir (le vendredi ne commence qu’à minuit)', 'Bonsoir / Bon vendredi (minuit)', `${sa(d(10, 22))} / ${sa(d(11, 0, 0))}`, sa(d(10, 22)) === 'Bonsoir' && sa(d(11, 0, 0)) === 'Bon vendredi')
}
// ---- Plusieurs caissiers : chacun ses serveurs, chacun ne voit que son argent ----
{
  const { vueCaisse, estRestreint, plusieursCaisses, serveursSansCaissier, vendable } = M
  const AWA = 'compte-awa', KOF = 'compte-kofi'
  const aff = (e, who, c, nom) => run(e, { type: 'AFFECTER_CAISSIER', id: sid(e, who), caissier: c, caissierNom: nom })
  const enc = (e, who, lignes, pai = 'especes') => { e = prise(e, who, lignes); return run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: pai, tiroir: true }) }
  // Jean est à Awa, Mariam à Kofi. Jean : 3 bières en espèces (2 100) ; Mariam : 2 bières en MoMo (1 400) + une prise encore ouverte (1 bière)
  let e = aff(aff(bar(), 'Jean', AWA, 'Caissier 1 · Awa'), 'Mariam', KOF, 'Caissier 2 · Kofi')
  e = enc(e, 'Jean', { beninoise: 3 })
  e = enc(e, 'Mariam', { beninoise: 2 }, 'mtn')
  e = prise(e, 'Mariam', { beninoise: 1 })
  const va = vueCaisse(e, AWA), vk = vueCaisse(e, KOF)
  const ca = calculer(va), ck = calculer(vk), cg = calculer(e)

  const sansCle = run(etatVide('x'), { type: 'AJOUTER_SERVEUR', nom: 'Solo', role: 'serveur' }).serveurs[0]
  const avecCle = run(etatVide('x'), { type: 'AJOUTER_SERVEUR', nom: 'Duo', role: 'serveur', caissier: AWA, caissierNom: ' Caissier 1 · Awa ' }).serveurs[0]
  T('MC1', 'Un serveur ajouté sans caissier reste exactement comme avant ; avec un caissier il le porte', 'Solo : { id, nom, role } ; Duo : caissier + nom', `${JSON.stringify(Object.keys(sansCle))} / ${avecCle.caissier} ${avecCle.caissierNom}`, JSON.stringify(Object.keys(sansCle)) === JSON.stringify(['id', 'nom', 'role']) && avecCle.caissier === AWA && avecCle.caissierNom === 'Caissier 1 · Awa')

  const detache = aff(e, 'Jean', '', '')
  const inconnu = R(e, { ...H, type: 'AFFECTER_CAISSIER', opId: 'inconnu1', le: LE0, id: 'nexiste-pas', caissier: AWA })
  T('MC2', 'Attribuer, changer, retirer un caissier ; un serveur inconnu est refusé sans rien changer', 'Jean retiré : plus de caissier ; inconnu : serveurs inchangés + message', `${JSON.stringify(detache.serveurs.find((x) => x.nom === 'Jean'))} / ${inconnu.toast?.ton}`, !('caissier' in detache.serveurs.find((x) => x.nom === 'Jean')) && !('caissierNom' in detache.serveurs.find((x) => x.nom === 'Jean')) && inconnu.serveurs === e.serveurs && inconnu.toast?.ton === 'erreur' && plusieursCaisses(e) && !plusieursCaisses(bar()))

  T('MC3', 'Awa voit tous les serveurs, mais seulement les prises et les ventes de Jean (les siennes)', 'serveurs [Jean, Mariam], prises 1, ventes de Mariam à 0', `${va.serveurs.map((x) => x.nom)} / ${va.journal.length} / ${JSON.stringify(va.ventes[sid(e, 'Mariam')])}`, va.serveurs.length === 2 && va.journal.length === 1 && va.journal[0].serveur === 'Jean' && va.ventes[sid(e, 'Mariam')].espece === 0 && va.ventes[sid(e, 'Mariam')].momo === 0 && Object.keys(va.ventes[sid(e, 'Mariam')].qte).length === 0)
  T('MC4', 'Les chiffres d’Awa sont ceux de Jean seul, ceux de Kofi ceux de Mariam seule', 'Awa : vendu 2100 espèces 2100 momo 0 ; Kofi : vendu 1400 momo 1400 à encaisser 700', `Awa ${ca.totalVendu}/${calculer(va).lignesVente[0].espece}/${ca.momoRecu} ; Kofi ${ck.totalVendu}/${ck.momoRecu}/${ck.totalAEncaisser}`, ca.totalVendu === 2100 && ca.lignesVente[0].espece === 2100 && ca.momoRecu === 0 && ck.totalVendu === 1400 && ck.momoRecu === 1400 && ck.totalAEncaisser === 700)
  T('MC5', 'Les caisses se partagent le bar sans trou ni doublon : la somme des caissiers = le total du bar', 'vendu 2100 + 1400 = 3500 ; à encaisser 0 + 700', `${ca.totalVendu + ck.totalVendu} = ${cg.totalVendu} ; ${ca.totalAEncaisser + ck.totalAEncaisser} = ${cg.totalAEncaisser}`, ca.totalVendu + ck.totalVendu === cg.totalVendu && ca.totalAEncaisser + ck.totalAEncaisser === cg.totalAEncaisser && ca.momoRecu + ck.momoRecu === cg.momoRecu)
  T('MC6', 'Le stock reste juste pour chaque caissier : même reste, même quantité vendable que dans le bar', `reste ${resteDe(e, 'beninoise')} / vendable ${vendable(e, e.produits.find((x) => x.id === 'beninoise'))}`, `${resteDe(va, 'beninoise')} ${resteDe(vk, 'beninoise')} / ${vendable(va, va.produits.find((x) => x.id === 'beninoise'))}`, resteDe(va, 'beninoise') === resteDe(e, 'beninoise') && resteDe(vk, 'beninoise') === resteDe(e, 'beninoise') && vendable(va, va.produits.find((x) => x.id === 'beninoise')) === vendable(e, e.produits.find((x) => x.id === 'beninoise')))
  const stockAwa = calculer(va).stocks.find((x) => x.id === 'beninoise'), stockBar = cg.stocks.find((x) => x.id === 'beninoise')
  T('MC7', 'L’alerte de stock bas d’un caissier est la même que celle du bar', `reste ${stockBar.reste} niveau ${stockBar.niveau}`, `reste ${stockAwa.reste} niveau ${stockAwa.niveau}`, stockAwa.reste === stockBar.reste && stockAwa.niveau === stockBar.niveau)

  const vue = JSON.stringify([va.journal, va.momo])
  T('MC8', 'Rien des prises de Mariam ni de Kofi dans ce qu’Awa reçoit (prises, Mobile Money, quantités, argent)', 'aucune prise ni MoMo de Mariam, rien de 1400', `prises:${va.journal.map((x) => x.serveur)} momo:${va.momo.length} Mariam:${JSON.stringify(va.ventes[sid(e, 'Mariam')])}`, !vue.includes('Mariam') && !vue.includes('Kofi') && va.momo.length === 0 && vk.momo.length === 1 && va.ventes[sid(e, 'Mariam')].momo === 0)
  const avant = JSON.stringify(e); vueCaisse(e, AWA)
  T('MC9', 'La vue ne modifie jamais le vrai état du bar', 'état identique avant / après', `${avant === JSON.stringify(e)}`, avant === JSON.stringify(e) && e.serveurs.length === 2 && e.journal.length === 3)

  const sans = vueCaisse(e, 'compte-sans-serveur'), inconnuVue = vueCaisse(e, '-')
  const nonAttr = vueCaisse(run(bar()), '-')
  T('MC10', 'Un nouveau caissier voit tous les serveurs mais aucune prise ni aucun chiffre ; un compte inconnu ne voit rien du tout (pas tous)', '2 serveurs, 0 prise, 0 FCFA ; inconnu : 0 serveur', `${sans.serveurs.length}/${sans.journal.length}/${calculer(sans).totalVendu} ${inconnuVue.serveurs.length} ${nonAttr.serveurs.length}`, sans.serveurs.length === 2 && sans.journal.length === 0 && calculer(sans).totalVendu === 0 && inconnuVue.serveurs.length === 0 && inconnuVue.journal.length === 0 && nonAttr.serveurs.length === 0)

  const sansCaissier = serveursSansCaissier(run(bar(), { type: 'AJOUTER_SERVEUR', nom: 'Fatou', role: 'serveuse', caissier: AWA }))
  T('MC11', 'On repère les serveurs qui n’ont pas encore de caissier', 'Jean et Mariam (pas Fatou)', sansCaissier.map((x) => x.nom).join(' / '), sansCaissier.map((x) => x.nom).join('/') === 'Jean/Mariam')

  // Serveurs communs : chaque caissier voit tous les serveurs, mais seulement SES prises et SON argent
  {
    const A = 'compte-awa2', B = 'compte-kofi2'
    const pr = (e, who, l, table, c, nom) => prise(e, who, l, table, { caisse: c, caisseNom: nom })
    const enc = (e, k, id, pai = 'especes') => run(e, { type: 'ENCAISSER_COMMANDE', id, paiementId: pai, tiroir: true, caisse: k, caisseNom: k === A ? 'Caissier 1 · Awa' : 'Caissier 2 · Kofi' })
    // Awa et Kofi prennent chacun une commande pour LE MÊME serveur (Jean), à la même table
    let q = bar()
    q = pr(q, 'Jean', { beninoise: 3 }, 'T4', A, 'Caissier 1 · Awa') // 2 100
    q = pr(q, 'Jean', { beninoise: 2 }, 'T4', B, 'Caissier 2 · Kofi') // 1 400
    const vA = vueCaisse(q, A), vB = vueCaisse(q, B)
    T('MB1', 'Deux caissiers prennent une commande pour le même serveur : chacun ne voit que la sienne', 'Awa : 1 prise (2100) ; Kofi : 1 prise (1400) ; Jean toujours dans les deux listes', `${vA.journal.map((x) => x.total)} / ${vB.journal.map((x) => x.total)} / ${vA.serveurs.length} ${vB.serveurs.length}`, vA.journal.length === 1 && vA.journal[0].total === 2100 && vB.journal.length === 1 && vB.journal[0].total === 1400 && vA.serveurs.some((x) => x.nom === 'Jean') && vB.serveurs.some((x) => x.nom === 'Jean'))
    const lj = (v) => v.ventes[sid(q, 'Jean')]
    T('MB2', 'Les quantités de Jean sont séparées : 3 pour Awa, 2 pour Kofi, 5 pour le bar', '3 / 2 / 5', `${lj(vA).qte.beninoise} / ${lj(vB).qte.beninoise} / ${q.ventes[sid(q, 'Jean')].qte.beninoise}`, lj(vA).qte.beninoise === 3 && lj(vB).qte.beninoise === 2 && q.ventes[sid(q, 'Jean')].qte.beninoise === 5)
    // Awa encaisse sa table : seule SA prise est encaissée (celle de Kofi, même table, reste ouverte)
    const t = run(q, { type: 'ENCAISSER_TABLE', cle: 't4', paiementId: 'especes', tiroir: true, caisse: A, caisseNom: 'Caissier 1 · Awa' })
    const ouv = t.journal.filter((x) => x.statut === 'ouverte'), pay = t.journal.filter((x) => x.statut === 'payee')
    T('MB3', 'Awa encaisse « T4 » : seule sa prise est encaissée ; celle de Kofi, à la même table, reste ouverte', 'payée 2100 ; ouverte 1400', `payée ${pay.map((x) => x.total)} ; ouverte ${ouv.map((x) => x.total)}`, pay.length === 1 && pay[0].total === 2100 && ouv.length === 1 && ouv[0].total === 1400)
    // l'argent entre dans la caisse de celui qui encaisse
    const k1 = enc(q, A, q.journal.find((x) => x.total === 2100).id), k2 = enc(k1, B, q.journal.find((x) => x.total === 1400).id)
    const cA = calculer(vueCaisse(k2, A)), cB = calculer(vueCaisse(k2, B)), cT = calculer(k2)
    T('MB4', 'Chaque caissier a dans SA caisse l’argent qu’il a encaissé ; le bar a la somme', 'Awa 2100 ; Kofi 1400 ; gérant 0 ; bar 3500', `${cA.caisse.attendu} / ${cB.caisse.attendu} / ${detailCaisse(k2, '').attendu} / ${cT.caisseTotale}`, cA.caisse.attendu === 2100 && cB.caisse.attendu === 1400 && detailCaisse(k2, '').attendu === 0 && cT.caisseTotale === 3500)
    T('MB5', 'Les chiffres de vente de chacun sont les siens ; ensemble ils font ceux du bar', 'Awa 2100 ; Kofi 1400 ; bar 3500', `${cA.totalVendu} / ${cB.totalVendu} / ${cT.totalVendu}`, cA.totalVendu === 2100 && cB.totalVendu === 1400 && cT.totalVendu === 3500 && cA.totalVendu + cB.totalVendu === cT.totalVendu)
    // une prise de personne (téléphone d'un serveur, promoteur) : tous les caissiers la voient tant qu'elle est ouverte ; le premier qui l'encaisse la prend
    let lp = prise(bar(), 'Mariam', { beninoise: 2 })
    T('MB6', 'Une prise de personne est visible de tous les caissiers tant qu’elle est ouverte', 'Awa 1 ; Kofi 1', `${vueCaisse(lp, A).journal.length} / ${vueCaisse(lp, B).journal.length}`, vueCaisse(lp, A).journal.length === 1 && vueCaisse(lp, B).journal.length === 1)
    lp = enc(lp, A, lp.journal[0].id)
    T('MB7', 'Une fois encaissée par Awa, elle est à Awa : Kofi ne la voit plus et ses chiffres ne bougent pas', 'Awa 1 prise, 1400 ; Kofi 0 prise, 0', `${vueCaisse(lp, A).journal.length} ${calculer(vueCaisse(lp, A)).totalVendu} / ${vueCaisse(lp, B).journal.length} ${calculer(vueCaisse(lp, B)).totalVendu}`, vueCaisse(lp, A).journal.length === 1 && calculer(vueCaisse(lp, A)).totalVendu === 1400 && vueCaisse(lp, B).journal.length === 0 && calculer(vueCaisse(lp, B)).totalVendu === 0)
    // le recalcul à partir des prises donne EXACTEMENT les chiffres du réducteur, même après retour, annulation, MoMo introuvable et ardoise
    let z = bar()
    z = pr(z, 'Jean', { beninoise: 4 }, 'a', A, 'Caissier 1 · Awa'); const idA1 = z.journal[0].id
    z = run(z, { type: 'RETOUR_COMMANDE', id: idA1, retours: { beninoise: 1 } })
    z = enc(z, A, idA1, 'mtn')
    z = run(z, { type: 'MOMO_STATUT', id: z.momo[0].id, statut: 'introuvable' })
    z = pr(z, 'Jean', { beninoise: 2 }, 'b', A, 'Caissier 1 · Awa'); const idA2 = z.journal[0].id
    z = enc(z, A, idA2)
    z = run(z, { type: 'ANNULER_VENTE', id: idA2, motif: 'Erreur' })
    z = pr(z, 'Jean', { beninoise: 1 }, 'c', A, 'Caissier 1 · Awa'); z = enc(z, A, z.journal[0].id)
    const tousMiens = M.ventesDe(z, () => false) // (aucune visible : tout est recalculé à zéro, sert de témoin)
    const toutRecalcule = M.ventesDe({ ...z, journal: z.journal.map((x) => ({ ...x, serveurId: x.serveurId })) }, (j) => j.proprio === A)
    const fa = (o) => `${o.espece}/${o.momo}/${o.ardoise || 0}/${JSON.stringify(o.qte)}`
    const jeanId = sid(z, 'Jean')
    // on force le recalcul (en faisant croire qu’une prise d’un autre existe) pour comparer avec le réducteur
    const forcer = { ...z, journal: [...z.journal, { id: 'x', serveurId: jeanId, proprio: B, statut: 'annulee', lignes: {}, total: 0 }] }
    const recalc = M.ventesDe(forcer, (j) => j.proprio === A)[jeanId]
    T('MB8', 'Le recalcul des chiffres d’un serveur à partir des prises donne exactement ceux du réducteur (retour, annulation, MoMo introuvable)', fa(z.ventes[jeanId]), fa(recalc), fa(recalc) === fa(z.ventes[jeanId]) && Object.keys(tousMiens).length === 2 && !!toutRecalcule)
  }

  // La carte (boissons, plats) et ce qu'on peut vendre sont les mêmes pour un caissier restreint que pour le promoteur
  {
    const A = 'compte-awa3', B = 'compte-kofi3'
    let q = bar()
    q = prise(q, 'Jean', { beninoise: 3 }, 'x', { caisse: B, caisseNom: 'Caissier 2 · Kofi' }) // Kofi a déjà sorti 3 bières
    const vA = vueCaisse(q, A)
    const noms = (e) => calculer(e).produits.map((x) => `${x.id}:${x.categorie}`).join(',')
    const vend = (e) => e.produits.map((x) => `${x.id}=${vendable(e, x)}`).join(',')
    // le point d'un caissier, vu par le promoteur
    let w = bar()
    w = prise(w, 'Jean', { beninoise: 3 }, 'T1', { caisse: A, caisseNom: 'Caissier 1 · Awa' })
    w = run(w, { type: 'ENCAISSER_COMMANDE', id: w.journal[0].id, paiementId: 'especes', tiroir: true, caisse: A, caisseNom: 'Caissier 1 · Awa' })
    w = prise(w, 'Mariam', { beninoise: 2 }, 'T2', { caisse: A, caisseNom: 'Caissier 1 · Awa' })
    const w2 = prise(w, 'Jean', { beninoise: 1 }, 'T3', { caisse: B, caisseNom: 'Caissier 2 · Kofi' })
    const bA = M.bilanDuCaissier(w2, A), bB = M.bilanDuCaissier(w2, B)
    T('MB12', 'Le point d’un caissier : ce qu’il a encaissé et ce qui lui reste à encaisser, sans rien de l’autre', 'Awa : encaissé 2100 (1 payée, 1 ouverte 1400) ; Kofi : encaissé 0, à encaisser 700', `Awa ${bA.encaisse}/${bA.payees.length}/${bA.ouvertes.length}/${bA.aEncaisser} ; Kofi ${bB.encaisse}/${bB.aEncaisser}`, bA.encaisse === 2100 && bA.especes === 2100 && bA.payees.length === 1 && bA.ouvertes.length === 1 && bA.aEncaisser === 1400 && bB.encaisse === 0 && bB.aEncaisser === 700)
    // un gérant (sans caisse à lui) : ses prises sont signées, son point existe, et son argent reste dans la caisse du gérant
    const G = 'compte-gerant1'
    let g = bar()
    g = prise(g, 'Jean', { beninoise: 3 }, 'T1', { par: G, caisseNom: 'Gérant · Celine' })
    g = run(g, { type: 'ENCAISSER_COMMANDE', id: g.journal[0].id, paiementId: 'especes', tiroir: true, par: G, caisseNom: 'Gérant · Celine' })
    g = prise(g, 'Mariam', { beninoise: 2 }, 'T2', { par: G, caisseNom: 'Gérant · Celine' })
    const bG = M.bilanDuCaissier(g, G), bVide = M.bilanDuCaissier(g, 'compte-sans-activite')
    T('MB13', 'Un gérant peut faire des prises : son point existe (encaissé, à encaisser), son argent reste dans la caisse du gérant, un compte sans activité a un point à zéro', 'Gérant : encaissé 2100, à encaisser 1400, caisse du gérant 2100 ; compte vide 0/0', `${bG.encaisse}/${bG.aEncaisser}/${M.detailCaisse(g, '').direct}/${bVide.encaisse}/${bVide.aEncaisser}/${bG.payees.length}`, bG.encaisse === 2100 && bG.aEncaisser === 1400 && M.detailCaisse(g, '').direct === 2100 && bVide.encaisse === 0 && bVide.aEncaisser === 0 && g.journal.every((x) => !x.proprio) && !M.plusieursCaisses(g))
    // la démo : « Effacer la démo » ne laisse rien de ce qu'on y a fait, et ne touche jamais un vrai bar
    const dm = run({ ...etatDepart(), intro: false }, { type: 'AJOUTER_SERVEUR', nom: 'Zoé', role: 'serveuse' })
    const efface = run(dm, { type: 'EFFACER_DEMO' })
    const vrai = run(bar(), { type: 'EFFACER_DEMO' })
    T('MB14', 'Effacer la démo remet une démo neuve sur la page d’accueil (rien de ce qu’on y a fait) et ne touche jamais un vrai bar', 'serveur Zoé disparu, intro true ; vrai bar : même état', `Zoé:${efface.serveurs.some((x) => x.nom === 'Zoé')} intro:${efface.intro} reel:${efface.reel} ; vrai:${vrai.serveurs.length}/${vrai.reel}`, dm.serveurs.some((x) => x.nom === 'Zoé') && !efface.serveurs.some((x) => x.nom === 'Zoé') && efface.intro === true && efface.reel === false && vrai.reel === true && vrai.serveurs.length === 2)
    T('MB9', 'La carte entière (boissons, plats, toutes les catégories) est visible par un caissier restreint, comme par le promoteur', noms(q), noms(vA), noms(q) === noms(vA) && calculer(vA).produits.length > 0)
    T('MB10', 'Ce qu’il reste à vendre de chaque produit est le même pour lui que pour le bar (le stock sorti par les autres est compté)', vend(q), vend(vA), vend(q) === vend(vA))
  }

  {
    const { ecranAutorise } = await import('./src/droitsEcrans.js')
    const caissier = (c) => ['caisse', 'ardoise', 'momo', 'point'].includes(c), sansRien = () => false
    T('MB11', 'La carte (boissons, plats) s’ouvre avec le droit de caisse ; la modifier (promotions) et le stock restent réservés', 'carte oui ; promotions non ; stock non ; sans droit non', `${ecranAutorise('produits', caissier, false)} ${ecranAutorise('promotions', caissier, false)} ${ecranAutorise('stock', caissier, false)} ${ecranAutorise('produits', sansRien, false)}`, ecranAutorise('produits', caissier, false) && !ecranAutorise('promotions', caissier, false) && !ecranAutorise('stock', caissier, false) && !ecranAutorise('produits', sansRien, false))
  }

  const acces = (o) => ({ role: 'utilisateur', actif: true, droits: ['caisse', 'sa_caisse'], ...o })
  T('MC12', 'Seul un compte invité actif avec le droit « sa_caisse » est restreint', 'oui / non (promoteur) / non (sans le droit) / non (suspendu) / non (inconnu)', [estRestreint(acces()), estRestreint({ role: 'gerant', droits: [] }), estRestreint(acces({ droits: ['caisse'] })), estRestreint(acces({ actif: false })), estRestreint(null)].join(' / '), estRestreint(acces()) && !estRestreint({ role: 'gerant', droits: ['sa_caisse'] }) && !estRestreint(acces({ droits: ['caisse'] })) && !estRestreint(acces({ actif: false })) && !estRestreint(null))
  T('MC13', 'Le geste d’attribution demande le droit « équipe » et n’est pas un geste de serveur', 'droit equipe ; pas pour un serveur', `${DROIT_DU_GESTE.AFFECTER_CAISSIER} / ${peutServeur('AFFECTER_CAISSIER')}`, DROIT_DU_GESTE.AFFECTER_CAISSIER === 'equipe' && !peutServeur('AFFECTER_CAISSIER'))
  // le même geste reçu deux fois ne fait rien de plus
  const b0 = bar()
  const g = { ...H, type: 'AFFECTER_CAISSIER', opId: 'dbl1', le: LE0, id: sid(b0, 'Jean'), caissier: AWA, caissierNom: 'x' }
  const u1 = R(b0, g); const u2 = R(u1, g)
  T('MC14', 'Rejouer le même geste d’attribution ne change rien', 'identique', `${u2 === u1}`, u2 === u1)
}
// ---- Plusieurs caissiers : une caisse par caissier, clôturée par lui ----
{
  const { vueCaisse, caissesDe } = M
  const AWA = 'compte-awa', KOF = 'compte-kofi'
  const aff = (e, who, c, nom) => run(e, { type: 'AFFECTER_CAISSIER', id: sid(e, who), caissier: c, caissierNom: nom })
  const enc = (e, who, lignes, pai = 'especes') => { e = prise(e, who, lignes); return run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: pai, tiroir: true }) }
  const att = (e, k) => detailCaisse(e, k).attendu
  // Jean (Awa) encaissé 2 100 ; Mariam (Kofi) encaissé 1 400 ; fond d'Awa 5 000 ; apport de 1 000 chez Kofi ; dépense du bar 300 (caisse principale)
  let e = aff(aff(bar(), 'Jean', AWA, 'Caissier 1 · Awa'), 'Mariam', KOF, 'Caissier 2 · Kofi')
  e = enc(e, 'Jean', { beninoise: 3 }); e = enc(e, 'Mariam', { beninoise: 2 })
  e = run(e, { type: 'CAISSE_FOND', caisse: AWA, montant: 5000 }, { type: 'CAISSE_MOUVEMENT', caisse: KOF, sens: 'apport', montant: 1000, motif: 'Monnaie', heure: '21:30' })
  e = run(e, { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 300, heure: '21:40', caisse: true })

  const tJ = e.journal.find((j) => j.serveurId === sid(e, 'Jean')), tM = e.journal.find((j) => j.serveurId === sid(e, 'Mariam'))
  const sansCaissier = enc(bar(), 'Jean', { beninoise: 1 }).journal[0]
  T('CC1', 'L’espèces encaissée porte la caisse du caissier du serveur ; sans caissier, aucune marque (comme avant)', 'Jean : caisse Awa ; Mariam : Kofi ; sans caissier : pas de clé', `${tJ.caisse} / ${tM.caisse} / ${'caisse' in sansCaissier}`, tJ.caisse === AWA && tM.caisse === KOF && tJ.tiroir === true && !('caisse' in sansCaissier) && sansCaissier.tiroir === true)
  T('CC2', 'Chaque caisse ne compte que ce qui est à elle : Awa 5 000 + 2 100, Kofi 1 000 + 1 400, principale = dépense seule', 'Awa 7100 / Kofi 2400 / principale -300', `${att(e, AWA)} / ${att(e, KOF)} / ${att(e, '')}`, att(e, AWA) === 7100 && att(e, KOF) === 2400 && att(e, '') === -300)
  T('CC3', 'Le total des caisses = le tiroir de tout le bar', '7100 + 2400 − 300 = 9200', `${caissesDe(e).map((c) => c.d.attendu).join(' + ')} = ${caissesDe(e).reduce((t, c) => t + c.d.attendu, 0)}`, caissesDe(e).reduce((t, c) => t + c.d.attendu, 0) === 9200 && caissesDe(e).length === 3 && caissesDe(e)[0].cle === '')
  const sans = enc(bar(), 'Jean', { beninoise: 3 }); const sans2 = run(sans, { type: 'CAISSE_FOND', montant: 500 })
  T('CC4', 'Un bar sans caissier reste exactement comme avant : une seule caisse, tout dedans', 'attendu 2100 + 500 ; une seule caisse', `${att(sans2, '')} / ${caissesDe(sans2).length} / ${'caissesC' in sans2 ? Object.keys(sans2.caissesC).length : '-'}`, att(sans2, '') === 2600 && detailCaisse(sans2).attendu === 2600 && caissesDe(sans2).length === 1 && Object.keys(sans2.caissesC).length === 0)

  const ca = run(e, { type: 'CAISSE_COMPTER', caisse: AWA, compte: 7000 })
  T('CC5', 'Compter la caisse d’Awa compare à SA caisse (7 100), et ne touche pas celle des autres', 'comptage Awa : 7000, attendu 7100, écart -100 ; Kofi et principale sans comptage', `${JSON.stringify(ca.caissesC[AWA].comptage)} / ${ca.caissesC[KOF]?.comptage ?? null} / ${ca.caisse.comptage}`, ca.caissesC[AWA].comptage.attendu === 7100 && ca.caissesC[AWA].comptage.ecart === -100 && !ca.caissesC[KOF].comptage && !ca.caisse.comptage)

  const sansCompte = R(e, { ...H, type: 'CAISSE_CLOTURER', opId: 'cc6a', le: LE0, caisse: AWA })
  const cl = run(e, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7100, heure: '23:00' })
  T('CC6', 'Clôturer sa caisse : il faut compter ; ensuite la caisse est marquée clôturée avec le compte et l’écart, et une trace est gardée', 'sans compte : refusé ; avec : cloture {7100, écart 0} + trace', `${sansCompte.toast?.ton} / ${JSON.stringify(cl.caissesC[AWA].cloture)} / ${cl.traces[0]?.objet}`, sansCompte.caissesC[AWA]?.cloture == null && cl.caissesC[AWA].cloture.compte === 7100 && cl.caissesC[AWA].cloture.ecart === 0 && cl.caissesC[AWA].comptage.compte === 7100 && cl.traces[0].objet === 'clôture de caisse' && !cl.caissesC[KOF].cloture && !cl.caisse.cloture)
  const refus = (st, g) => { const r = R(st, { ...H, opId: `ref${++N}`, le: LE0 + N * 1000, ...g }); return r.toast?.ton === 'erreur' && /clôturée/.test(r.toast.texte) && JSON.stringify({ ...r, toast: 0, seqToast: 0 }) === JSON.stringify({ ...st, toast: 0, seqToast: 0 }) }
  const ouvJ = prise(cl, 'Jean', { beninoise: 1 }) // la prise elle-même est refusée : on construit un ticket ouvert avant la clôture à part
  const avantCl = prise(e, 'Jean', { beninoise: 1 }); const clAvec = run(avantCl, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7100, heure: '23:00' })
  T('CC7', 'Caisse clôturée : plus de prise, d’encaissement, de remise ni de mouvement pour les serveurs d’Awa', 'tout refusé sans rien changer', [refus(cl, { type: 'PRISE', panier: { beninoise: 1 }, serveurId: sid(cl, 'Jean'), table: '' }), refus(clAvec, { type: 'ENCAISSER_COMMANDE', id: avantCl.journal[0].id, paiementId: 'especes', tiroir: true }), refus(cl, { type: 'REMISE', id: sid(cl, 'Jean'), montant: 500 }), refus(cl, { type: 'CAISSE_MOUVEMENT', caisse: AWA, sens: 'sortie', montant: 100, motif: 'Autre' }), refus(cl, { type: 'CAISSE_FOND', caisse: AWA, montant: 1 }), refus(cl, { type: 'CAISSE_COMPTER', caisse: AWA, compte: 1 }), refus(cl, { type: 'ANNULER_VENTE', id: tJ.id, motif: 'x' })].join('/'), [refus(cl, { type: 'PRISE', panier: { beninoise: 1 }, serveurId: sid(cl, 'Jean'), table: '' }), refus(clAvec, { type: 'ENCAISSER_COMMANDE', id: avantCl.journal[0].id, paiementId: 'especes', tiroir: true }), refus(cl, { type: 'REMISE', id: sid(cl, 'Jean'), montant: 500 }), refus(cl, { type: 'CAISSE_MOUVEMENT', caisse: AWA, sens: 'sortie', montant: 100, motif: 'Autre' }), refus(cl, { type: 'CAISSE_FOND', caisse: AWA, montant: 1 }), refus(cl, { type: 'CAISSE_COMPTER', caisse: AWA, compte: 1 }), refus(cl, { type: 'ANNULER_VENTE', id: tJ.id, motif: 'x' })].every(Boolean))
  const kOk = enc(cl, 'Mariam', { beninoise: 1 }); const pOk = run(cl, { type: 'CAISSE_MOUVEMENT', sens: 'sortie', montant: 50, motif: 'Achat', heure: '23:10' })
  T('CC8', 'La clôture d’Awa ne bloque ni Kofi ni la caisse principale', 'Kofi encaisse ; la principale reçoit un mouvement', `${att(kOk, KOF)} / ${att(pOk, '')}`, att(kOk, KOF) === 2400 + 700 && att(pOk, '') === -350)

  const re = run(cl, { type: 'CAISSE_ROUVRIR', caisse: AWA, heure: '23:20' })
  const re2 = run(re, { type: 'CAISSE_MOUVEMENT', caisse: AWA, sens: 'sortie', montant: 100, motif: 'Achat', heure: '23:25' })
  T('CC9', 'Le promoteur peut rouvrir une caisse : elle retravaille, et la réouverture est tracée', 'cloture retirée ; mouvement accepté ; trace « caisse rouverte »', `${re.caissesC[AWA].cloture} / ${att(re2, AWA)} / ${re.traces[0].objet}`, re.caissesC[AWA].cloture === null && att(re2, AWA) === 7000 && re.traces[0].objet === 'caisse rouverte')
  const dejaRouv = R(re, { ...H, type: 'CAISSE_ROUVRIR', opId: 'cc9b', le: LE0, caisse: AWA })
  T('CC10', 'Rouvrir une caisse qui n’est pas clôturée ne fait rien', 'message, état inchangé', `${dejaRouv.toast?.ton}`, dejaRouv.caissesC[AWA].cloture === null && dejaRouv.traces.length === re.traces.length)

  const v = vueCaisse(e, AWA), cv = calculer(v)
  T('CC11', 'Dans sa vue, Awa voit SA caisse : le même chiffre, sans la dépense du bar', 'attendu 7100, dépenses 0', `${cv.caisse.attendu} / ${cv.caisse.depenses} / ${cv.totalDepenses}`, cv.caisse.attendu === 7100 && cv.caisse.depenses === 0 && cv.totalDepenses === 0 && cv.caisseTotale === 7100)
  T('CC12', 'Dans sa vue, la caisse clôturée se voit (et sans compte connu, aucune caisse)', 'cloture 7100 ; compte inconnu : 0', `${vueCaisse(cl, AWA).caisse.cloture?.compte} / ${calculer(vueCaisse(cl, '-')).caisse.attendu}`, vueCaisse(cl, AWA).caisse.cloture.compte === 7100 && calculer(vueCaisse(cl, '-')).caisse.attendu === 0)

  const nj = run(cl, { type: 'CLOTURER' }, { type: 'NOUVELLE_JOURNEE', fond: 0 })
  T('CC13', 'Nouvelle journée : chaque caisse repart de ce qui a été compté, rouverte ; la caisse du soir est gardée dans la journée passée', 'Awa fond 7100, Kofi fond 2400, plus de clôture ; journée gardée avec les caisses', `${nj.caissesC[AWA].fond} / ${nj.caissesC[KOF].fond} / ${nj.caissesC[AWA].cloture} / ${nj.soirees[0].detail.caissesC[AWA].cloture?.compte}`, nj.caissesC[AWA].fond === 7100 && nj.caissesC[KOF].fond === 2400 && nj.caissesC[AWA].cloture === null && nj.caissesC[AWA].mouvements.length === 0 && nj.soirees[0].detail.caissesC[AWA].cloture.compte === 7100 && att(nj, AWA) === 7100)
  const g = { ...H, type: 'CAISSE_CLOTURER', opId: 'dblcl', le: LE0, caisse: AWA, compte: 7100 }
  const u1 = R(e, g), u2 = R(u1, g)
  T('CC14', 'Clôturer deux fois le même geste ne fait rien de plus', 'identique', `${u2 === u1}`, u2 === u1)
  T('CC15', 'Les gestes de clôture de caisse sont classés : droit « tiroir » pour clôturer, « paramètres » pour rouvrir (promoteur)', 'tiroir / parametres', `${DROIT_DU_GESTE.CAISSE_CLOTURER} / ${DROIT_DU_GESTE.CAISSE_ROUVRIR}`, DROIT_DU_GESTE.CAISSE_CLOTURER === 'tiroir' && DROIT_DU_GESTE.CAISSE_ROUVRIR === 'parametres' && !peutServeur('CAISSE_CLOTURER') && !peutServeur('CAISSE_ROUVRIR'))
  const avantJSON = JSON.stringify(e); vueCaisse(e, AWA)
  T('CC16', 'Une vieille sauvegarde sans caisses de caissiers continue de marcher', 'attendu inchangé', `${att(sans2, '')}`, (() => { const vieux = JSON.parse(JSON.stringify(sans2)); delete vieux.caissesC; return detailCaisse(vieux).attendu === 2600 && caissesDe(vieux).length === 1 && avantJSON === JSON.stringify(e) })())
  // ---- Notifications des caisses de caissiers ----
  const dn = (a, b) => M.detecter({ avant: a, apres: b, calcAvant: calculer(a, LE0 + 5000), calcApres: calculer(b, LE0 + 5000), seuilDepense: 20000 })
  const clManque = run(e, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7000, heure: '23:00' })
  const nManque = dn(e, clManque)
  T('NC1', 'Awa clôture avec 100 F de moins : le promoteur reçoit UNE notification « Awa clôture : il manque 100 FCFA » (pas en plus un écart de caisse)', '1 caisse_cloturee, -100', JSON.stringify(nManque.map((n) => [n.type, n.montant, n.titre])), nManque.length === 1 && nManque[0].type === 'caisse_cloturee' && nManque[0].montant === -100 && /^Awa clôture : il manque 100\sFCFA$/.test(nManque[0].titre) && nManque[0].titre.length <= 38)
  const nVue = dn(vueCaisse(e, AWA), vueCaisse(clManque, AWA))
  T('NC2', 'Le téléphone d’Awa (vue restreinte) et celui du promoteur disent la même chose avec la MÊME clé : la base n’envoie pas deux fois', 'même type, même clé', `${nVue.map((n) => n.cle)} / ${nManque.map((n) => n.cle)}`, nVue.length === 1 && nVue[0].type === 'caisse_cloturee' && nVue[0].cle === nManque[0].cle && nVue[0].objet === 'Awa')
  const nBon = dn(e, run(e, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7100, heure: '23:00' }))
  T('NC3', 'Clôture avec le compte juste : « Awa a clôturé sa caisse » quand même (le promoteur sait que c’est fait)', 'caisse_cloturee, 0', JSON.stringify(nBon.map((n) => [n.type, n.montant, n.titre])), nBon.length === 1 && nBon[0].type === 'caisse_cloturee' && nBon[0].montant === 0 && nBon[0].titre === 'Awa a clôturé sa caisse')
  const nPlus = dn(e, run(e, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7300, heure: '23:00' }))
  T('NC4', 'Clôture avec 200 F de trop : « de trop »', '200 de trop', nPlus.map((n) => n.titre).join(' '), nPlus.length === 1 && nPlus[0].montant === 200 && /de trop$/.test(nPlus[0].titre))
  const nCompte = dn(e, ca)
  T('NC5', 'Awa compte sa caisse (sans clôturer) et il manque 100 : « Caisse de Awa : il manque 100 FCFA »', 'ecart_caisse nommé', nCompte.map((n) => n.titre).join(' '), nCompte.length === 1 && nCompte[0].type === 'ecart_caisse' && /^Caisse de Awa : il manque 100\sFCFA$/.test(nCompte[0].titre))
  const gerant = dn(e, run(e, { type: 'CAISSE_COMPTER', compte: 100 }))
  T('NC6', 'Le tiroir du gérant garde sa phrase d’avant : « Tiroir : … »', 'Tiroir :', gerant.map((n) => n.titre).join(' '), gerant.length === 1 && /^Tiroir : /.test(gerant[0].titre) && gerant[0].cle.split(':').length === 2)
  const rouv = dn(clManque, run(clManque, { type: 'CAISSE_ROUVRIR', caisse: AWA, motif: 'Erreur de comptage' }))
  T('NC7', 'Rouvrir une caisse ne prévient personne (c’est le promoteur qui l’a fait)', '0', String(rouv.length), rouv.length === 0)
  const rec = dn(clManque, run(run(clManque, { type: 'CAISSE_ROUVRIR', caisse: AWA, motif: 'Erreur' }), { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7100, heure: '23:30' }))
  T('NC8', 'Awa clôture, on rouvre, elle clôture à nouveau : une nouvelle notification (autre clé)', '1 notification, clé différente', `${rec.length} ${rec[0]?.cle !== nManque[0].cle}`, rec.length === 1 && rec[0].cle !== nManque[0].cle)
  T('NC9', 'Seul le promoteur reçoit « caisse clôturée » (jamais un caissier)', 'true, false', `${M.peutRecevoir('caisse_cloturee', () => true, true)}, ${M.peutRecevoir('caisse_cloturee', () => true, false)}`, M.peutRecevoir('caisse_cloturee', () => true, true) && !M.peutRecevoir('caisse_cloturee', () => true, false))
  const longs = [['caisse_cloturee', 'Awa', -100000], ['caisse_cloturee', 'Awa', 0], ['caisse_cloturee', 'Awa', 25000], ['ecart_caisse', 'Awa', -3000]].map(([t, o, m]) => M.texteNotif(t, o, m).titre).filter((x) => x.length > 38)
  T('NC10', 'Les nouvelles phrases restent courtes (38 caractères au plus)', 'aucune trop longue', longs.join(' | ') || 'aucune', longs.length === 0)
  // ---- Après coup : l'historique et les rapports par caisse ----
  const j1 = run(clManque, { type: 'CLOTURER', heure: '23:30' })
  const cj = M.caissesDuJour(j1.soirees.at(-1).detail)
  const cAwa = cj.find((x) => x.cle === AWA), cKof = cj.find((x) => x.cle === KOF)
  T('CJ1', 'La journée gardée détaille chaque caisse : gérant, Awa (encaissé 2 100, attendu 7 100, compté 7 000, il manque 100, clôturée), Kofi (encaissé 1 400, pas clôturée)', '3 lignes', JSON.stringify(cj.map((x) => [x.nom, x.encaisse, x.attendu, x.compte, x.ecart, x.cloturee])), cj.length === 3 && cj[0].cle === '' && cAwa.encaisse === 2100 && cAwa.attendu === 7100 && cAwa.compte === 7000 && cAwa.ecart === -100 && cAwa.cloturee && cKof.encaisse === 1400 && cKof.attendu === 2400 && cKof.compte === null && !cKof.cloturee)
  const unique = run(bar(), { type: 'CAISSE_FOND', montant: 1000 }, { type: 'CLOTURER' })
  T('CJ2', 'Un bar à une seule caisse : rien à détailler par caisse (l\'historique reste comme avant)', 'aucune ligne', String(M.caissesDuJour(unique.soirees.at(-1).detail).length), M.caissesDuJour(unique.soirees.at(-1).detail).length === 0 && M.caissesDuJour(undefined).length === 0)
  // deuxième journée : Awa vend encore 700 et clôture juste
  let j2 = run(j1, { type: 'NOUVELLE_JOURNEE', fond: 0 })
  j2 = enc(j2, 'Jean', { beninoise: 1 })
  j2 = run(j2, { type: 'CAISSE_CLOTURER', caisse: AWA, compte: 7700, heure: '23:00' }, { type: 'CLOTURER', heure: '23:40' })
  const bc = M.bilanCaissiers(j2.soirees), bA = bc.find((x) => x.cle === AWA), bK = bc.find((x) => x.cle === KOF)
  T('CJ3', 'Sur deux journées : Awa a encaissé 2 800, un seul écart de -100, toujours clôturée ; Kofi 1 400, jamais clôturé', 'Awa 2 jours / 2800 / -100 / 1 écart / 0 non clôturée ; Kofi 2 jours / 1400 / 2 non clôturées', JSON.stringify([bA, bK]), bc.length === 2 && bA.jours === 2 && bA.encaisse === 2800 && bA.ecart === -100 && bA.nbEcarts === 1 && bA.pasCloturee === 0 && bK.jours === 2 && bK.encaisse === 1400 && bK.pasCloturee === 2 && bK.ecart === 0)
  T('CJ4', 'Sans journée gardée ou avec un bar à une caisse : aucune ligne de caissier', 'vide', `${M.bilanCaissiers([]).length} ${M.bilanCaissiers(unique.soirees).length} ${M.bilanCaissiers(undefined).length}`, M.bilanCaissiers([]).length === 0 && M.bilanCaissiers(unique.soirees).length === 0 && M.bilanCaissiers(undefined).length === 0)
  T('CJ5', 'Un caissier restreint ne voit pas les journées passées du bar (elles montrent les serveurs des autres)', 'soirees vides, archive vide', `${vueCaisse(j2, AWA).soirees.length} ${vueCaisse(j2, AWA).archive.length}`, j2.soirees.length === 2 && vueCaisse(j2, AWA).soirees.length === 0 && vueCaisse(j2, AWA).archive.length === 0)
}

// ---- Console du fondateur : classer et filtrer les bars ----
{
  const NOW = new Date('2026-12-10T12:00:00Z').getTime(), J = 86400000
  const il = (jours) => new Date(NOW - jours * J).toISOString()
  const bar = (o) => ({ id: o.nom, type: 'Bar', statut: 'actif', plan: 'essentiel', essai_fin: null, promoteur_email: `${o.nom.toLowerCase()}@x.test`, nb_comptes: 2, nb_invitations: 0, gestes_7j: 10, cree_le: il(60), derniere_activite: il(0), ...o })
  const L = [
    bar({ nom: 'Calme' }),
    bar({ nom: 'Silencieux', derniere_activite: il(9) }),
    bar({ nom: 'EssaiFini', statut: 'essai', essai_fin: il(2), cree_le: il(32) }),
    bar({ nom: 'EssaiBientot', statut: 'essai', essai_fin: new Date(NOW + 2 * J).toISOString(), cree_le: il(28) }),
    bar({ nom: 'EssaiLoin', statut: 'essai', essai_fin: new Date(NOW + 20 * J).toISOString(), cree_le: il(10) }),
    bar({ nom: 'Suspendu', statut: 'suspendu', derniere_activite: il(30) }),
    bar({ nom: 'Resilie', statut: 'resilie', derniere_activite: il(90), plan: 'premium' }),
    bar({ nom: 'SansRien', derniere_activite: null, cree_le: il(5), nb_comptes: 1 }),
    bar({ nom: 'ToutNeuf', derniere_activite: null, cree_le: il(1), statut: 'essai', essai_fin: new Date(NOW + 29 * J).toISOString() }),
    bar({ nom: 'Étoile', plan: 'premium', cree_le: il(3) }),
  ]
  const noms = (l) => l.map((b) => b.nom).join(',')
  const F = (o) => M.filtrerBars(L, o, NOW)
  const surv = L.filter((b) => M.aSurveiller(b, NOW)).map((b) => b.nom).sort().join(',')
  T('AP1', 'À surveiller : un bar silencieux depuis 9 jours, un essai terminé, un essai qui finit dans 2 jours, un bar sans aucun geste 5 jours après sa création', 'EssaiBientot,EssaiFini,SansRien,Silencieux', surv, surv === 'EssaiBientot,EssaiFini,SansRien,Silencieux')
  const calmes = ['Calme', 'EssaiLoin', 'ToutNeuf', 'Suspendu', 'Resilie']
  const dits = calmes.filter((n) => M.aSurveiller(L.find((b) => b.nom === n), NOW)).join(',') || 'aucun'
  T('AP2', 'Pas à surveiller : un bar calme, un essai loin de sa fin, un bar tout neuf sans geste (1 jour), et jamais un bar déjà suspendu ou résilié', 'aucun', dits, dits === 'aucun')
  const r = (i) => M.raisonsDeSurveillance(L[i], NOW).join()
  T('AP3', 'Les raisons sont dites : essai terminé, essai bientôt fini, aucune activité', 'essai_fini ; essai_bientot ; inactif', `${r(2)} ; ${r(3)} ; ${r(1)}`, r(2) === 'essai_fini' && r(3) === 'essai_bientot' && r(1) === 'inactif')
  const c = M.compteurs(L, NOW)
  T('AP4', 'Les compteurs du haut : 10 bars dont 4 actifs, 4 en essai, 1 suspendu, 1 résilié ; 17 comptes (résiliés exclus) ; 3 nés ce mois ; 4 à surveiller', 'total 10, actifs 4, essai 4, suspendus 1, résiliés 1, comptes 17, nouveaux 3, à surveiller 4', JSON.stringify(c), c.total === 10 && c.actifs === 4 && c.essai === 4 && c.suspendus === 1 && c.resilies === 1 && c.comptes === 17 && c.nouveauxCeMois === 3 && c.aSurveiller === 4)
  const nouveaux = M.compteurs([bar({ nom: 'A', cree_le: '2026-12-02T10:00:00Z' }), bar({ nom: 'B', cree_le: '2026-11-29T10:00:00Z' })], NOW).nouveauxCeMois
  T('AP5', 'Nouveaux ce mois : seulement ceux créés depuis le 1er du mois', '1', String(nouveaux), nouveaux === 1)
  const a6 = [noms(F({ statut: 'suspendu' })), F({ statut: 'essai' }).length, F({ statut: 'surveiller' }).length].join(' ; ')
  T('AP6', 'Filtre par statut et filtre « à surveiller »', 'Suspendu ; 4 ; 4', a6, a6 === 'Suspendu ; 4 ; 4')
  const a7 = [noms(F({ recherche: 'etoile' })), noms(F({ recherche: 'ÉTOILE@X' }))].join(' ; ')
  T('AP7', 'Recherche sans tenir compte des accents ni des majuscules (nom ou e-mail) ; plus de filtre par plan : un seul abonnement', 'Étoile ; Étoile', a7, a7 === 'Étoile ; Étoile' && noms(F({ plan: 'premium' })) === noms(F({})))
  const a8 = [F({ tri: 'recentes' })[0].nom, F({ tri: 'inactifs' })[0].nom, F({ tri: 'nom' })[0].nom].join(' ; ')
  T('AP8', 'Tris : plus récents d’abord, plus silencieux d’abord, nom A à Z', 'ToutNeuf ; SansRien ; Calme', a8, a8 === 'ToutNeuf ; SansRien ; Calme')
  const avant = JSON.stringify(L); F({ tri: 'nom' }); M.compteurs(L, NOW)
  T('AP9', 'Filtrer et trier ne modifient pas la liste d’origine', 'identique', String(JSON.stringify(L) === avant), JSON.stringify(L) === avant)
  const csv = M.bonsEnCsv([bar({ nom: '=CMD("x")', promoteur_email: 'a@b.test', type: 'Bar; "Resto"' }), bar({ nom: 'Normal' })])
  const lignes = csv.replace('﻿', '').trim().split('\r\n')
  const ok10 = lignes.length === 3 && lignes[1].includes("'=CMD") && !lignes[1].startsWith('=') && lignes[1].includes('"Bar; ""Resto"""') && !/vente|caisse|benefice|bénéfice|FCFA|plan/i.test(lignes[0]) && csv.startsWith('﻿')
  T('AP10', 'Export CSV : BOM, en-tête, guillemets doublés, une formule (=…) est neutralisée, aucune colonne d’argent', '3 lignes, formule neutralisée, guillemets doublés', `${lignes.length} lignes ; ${lignes[1].slice(0, 40)}`, ok10)
  const j = `${M.joursDEssai(L[3], NOW)} ; ${M.joursDEssai(L[2], NOW)} ; ${M.joursDEssai(L[0], NOW)}`
  T('AP12', 'Seul un bar suspendu peut être supprimé (actif, en essai, résilié : non)', 'Suspendu seul', L.filter((b) => M.peutSupprimer(b)).map((b) => b.nom).join(','), L.filter((b) => M.peutSupprimer(b)).map((b) => b.nom).join(',') === 'Suspendu')
  T('AP13', 'Sélection : on coche actifs, essais et suspendus mais jamais un résilié ; seuls actifs et essais se suspendent', 'cochables 9 ; suspendables 8', `cochables ${L.filter((b) => M.peutCocher(b)).length} ; suspendables ${L.filter((b) => M.peutSuspendre(b)).length}`, L.filter((b) => M.peutCocher(b)).length === 9 && L.filter((b) => M.peutSuspendre(b)).length === 8 && !M.peutCocher(L.find((b) => b.nom === 'Resilie')) && !M.peutSuspendre(L.find((b) => b.nom === 'Suspendu')))
  T('AP11', 'Jours d’essai : 2 jours restants, -2 si dépassé, rien sans fin d’essai', '2 ; -2 ; null', j, j === '2 ; -2 ; null')
  const enService = F({ statut: 'enservice' }), neufs = F({ statut: 'nouveaux' }), parComptes = F({ statut: 'enservice', tri: 'comptes' })
  const a14 = [enService.length, enService.some((b) => b.statut === 'resilie'), enService.reduce((s, b) => s + b.nb_comptes, 0), neufs.length, neufs.map((b) => b.nom).sort().join(','), parComptes[parComptes.length - 1].nom, parComptes[0].nom].join(' ; ')
  T('AP14', 'Les cartes du haut ouvrent la bonne liste : « en service » = 9 bars sans le résilié (17 comptes), « nouveaux » = 3 créés ce mois, tri « plus de comptes » : le moins fourni en dernier', '9 ; false ; 17 ; 3 ; SansRien,ToutNeuf,Étoile ; SansRien ; ToutNeuf', a14,
    enService.length === c.total - c.resilies && enService.every((b) => b.statut !== 'resilie') && enService.reduce((s, b) => s + b.nb_comptes, 0) === c.comptes && neufs.length === c.nouveauxCeMois && a14 === '9 ; false ; 17 ; 3 ; SansRien,ToutNeuf,Étoile ; SansRien ; ToutNeuf')
}


// ---- Abonnement : un mois gratuit, puis renouveler ----
{
  const NOW = new Date('2026-12-10T12:00:00Z').getTime(), J = 86400000
  const dans = (ms) => new Date(NOW + ms).toISOString()
  const e = (statut, essaiFin) => M.etatAcces({ statut, essaiFin }, NOW)
  const a1 = [e('essai', dans(10 * J)), e('essai', dans(-60000)), e('essai', null), e('actif', dans(-5 * J)), e('suspendu', dans(10 * J)), e('resilie', null)].map((x) => `${x.etat}${x.jours !== null ? ':' + x.jours : ''}`).join(' ; ')
  T('AB1', 'Accès : essai en cours (10 j), essai fini il y a 1 minute, essai sans date, abonné avec vieille date, suspendu, résilié', 'essai:10 ; essai_termine:0 ; ok ; ok ; suspendu ; resilie', a1, a1 === 'essai:10 ; essai_termine:0 ; ok ; ok ; suspendu ; resilie')
  const a2 = [M.joursRestants(dans(1000), NOW), M.joursRestants(dans(J), NOW), M.joursRestants(dans(J + 1000), NOW), M.joursRestants(dans(-2 * J), NOW), M.joursRestants(null, NOW)].map(String).join(' ; ')
  T('AB2', 'Jours restants arrondis vers le haut : 1 seconde = 1 jour, 24 h = 1 jour, 24 h et 1 s = 2 jours, dépassé = négatif, sans date = rien', '1 ; 1 ; 2 ; -2 ; null', a2, a2 === '1 ; 1 ; 2 ; -2 ; null')
  const r = (j, d) => { const x = M.rappelAMontrer(j, d); return x ? x.seuil : '-' }
  const a3 = [r(8, []), r(7, []), r(5, [7]), r(5, []), r(3, [7]), r(3, []), r(2, [7, 3]), r(1, [7]), r(0, []), r(null, [])].join(' ')
  T('AB3', 'Rappels : rien à 8 j ; « 7 » à 7 j ; rien à 5 j si le 7 est déjà vu ; « 3 » à 3 j ; rien après les deux ; « 3 » à 1 j ; rien à la fin', '- 7 - 7 3 3 - 3 - -', a3, a3 === '- 7 - 7 3 3 - 3 - -')
  const x = M.rappelAMontrer(2, [])
  T('AB4', 'Ouvrir l’app pour la 1re fois à 2 jours de la fin : on montre « 3 » une fois, et on retient aussi « 7 » (pas de rappel périmé ensuite)', 'seuil 3, retient 7 et 3', `seuil ${x.seuil}, retient ${x.marquer}`, x.seuil === 3 && x.marquer.join() === '7,3' && M.rappelAMontrer(2, x.marquer) === null)
  const t = [M.texteRappel(7), M.texteRappel(1), M.texteRenouveler(M.numeroLisible('2290196159994')), M.numeroLisible('0196159994')].join(' | ')
  T('AB5', 'Les textes : « finit dans 7 jours », « dans 1 jour » (singulier), numéro lisible +229 01 96 15 99 94', 'Ta période gratuite finit dans 7 jours. | … dans 1 jour. | Pour renouveler ton accès, contacte le +229 01 96 15 99 94. | +0196159994', t, t === 'Ta période gratuite finit dans 7 jours. | Ta période gratuite finit dans 1 jour. | Pour renouveler ton accès, contacte le +229 01 96 15 99 94. | +0196159994')
}

// ---- Abonnement payé : 1, 3, 6, 12 mois ----
{
  const NOW = new Date('2026-12-10T12:00:00Z').getTime(), J = 86400000
  const dans = (ms) => new Date(NOW + ms).toISOString()
  const e = (o) => M.etatAcces(o, NOW)
  const a = [e({ statut: 'actif', abonnementFin: dans(40 * J) }), e({ statut: 'actif', abonnementFin: dans(-60000) }), e({ statut: 'actif', abonnementFin: null }), e({ statut: 'actif', essaiFin: dans(-9 * J) }), e({ statut: 'essai', essaiFin: dans(5 * J), abonnementFin: dans(-9 * J) })]
    .map((x) => `${x.etat}${x.jours !== null ? ':' + x.jours : ''}`).join(' ; ')
  T('AA1', 'Accès d’un abonné : en cours (40 j), fini il y a 1 minute, sans date de fin, vieille date d’essai ignorée ; l’essai ignore une vieille date d’abonnement', 'abonnement:40 ; abonnement_termine:0 ; ok ; ok ; essai:5', a, a === 'abonnement:40 ; abonnement_termine:0 ; ok ; ok ; essai:5')
  const t = [M.texteRappel(7, 'abonnement'), M.texteRappel(1, 'abonnement'), M.texteRappel(3), M.titreFin('abonnement_termine'), M.titreFin('essai_termine'), M.accesTermine('abonnement_termine'), M.accesTermine('abonnement'), M.accesAvecFin('abonnement')].join(' | ')
  T('AA2', 'Textes : « Ton abonnement finit dans 7 jours », « dans 1 jour », « Ta période gratuite… » pour l’essai, titres du mur', 'Ton abonnement finit dans 7 jours. | Ton abonnement finit dans 1 jour. | Ta période gratuite finit dans 3 jours. | Ton abonnement est terminé | Ta période gratuite est terminée | true | false | true', t,
    t === 'Ton abonnement finit dans 7 jours. | Ton abonnement finit dans 1 jour. | Ta période gratuite finit dans 3 jours. | Ton abonnement est terminé | Ta période gratuite est terminée | true | false | true')
  const b = (o) => ({ statut: 'actif', plan: 'essentiel', nom: 'x', ...o })
  const raisons = (o) => M.raisonsDeSurveillance(b({ derniere_activite: dans(0), ...o }), NOW).join(',') || '-'
  const r = [raisons({ abonnement_fin: dans(-J) }), raisons({ abonnement_fin: dans(5 * J) }), raisons({ abonnement_fin: dans(30 * J) }), raisons({ abonnement_fin: null }), raisons({ statut: 'suspendu', abonnement_fin: dans(-J) })].join(' ; ')
  T('AA3', 'Console : « abonnement terminé », « bientôt fini » (≤ 7 j), rien si loin ou sans date, rien pour un bar suspendu', 'abonnement_fini ; abonnement_bientot ; - ; - ; -', r, r === 'abonnement_fini ; abonnement_bientot ; - ; - ; -')
  const f = (o, n) => { const x = M.finAbonnementPrevue(o, n, NOW); return x ? x.toISOString().slice(0, 10) : null }
  const p = [f(b({ abonnement_fin: dans(10 * J) }), 3), f(b({ abonnement_fin: dans(-5 * J) }), 3), f({ statut: 'essai', essai_fin: dans(5 * J) }, 1), f({ statut: 'essai', essai_fin: dans(-5 * J) }, 12), f({ statut: 'suspendu' }, 1), f(b({}), 0)].map(String).join(' ; ')
  T('AA4', 'Date prévue : à partir de la fin en cours (abonnement ou essai) si elle n’est pas passée, sinon d’aujourd’hui ; 0 = pas de fin', '2027-03-20 ; 2027-03-10 ; 2027-01-15 ; 2027-12-10 ; 2027-01-10 ; null', p, p === '2027-03-20 ; 2027-03-10 ; 2027-01-15 ; 2027-12-10 ; 2027-01-10 ; null')
  const fin31 = M.finAbonnementPrevue(b({}), 1, new Date('2027-01-31T12:00:00Z').getTime()).toISOString().slice(0, 10)
  T('AA5', 'Fin de mois : 31 janvier + 1 mois = 28 février (comme la base), pas le 3 mars', '2027-02-28', fin31, fin31 === '2027-02-28')
  const rea = [M.statutDeReactivation({ abonnement_fin: dans(J), essai_fin: dans(J) }), M.statutDeReactivation({ essai_fin: dans(J) }), M.statutDeReactivation({ essai_fin: null, abonnement_fin: null })].join(',')
  T('AA6', 'Réactiver un bar suspendu : abonné → actif ; en période gratuite → essai (pas d’accès sans fin par erreur) ; rien de connu → actif', 'actif,essai,actif', rea, rea === 'actif,essai,actif')
  T('AA7', 'Les durées proposées : 1, 3, 6, 12 mois', '1,3,6,12', M.DUREES_ABONNEMENT.join(','), M.DUREES_ABONNEMENT.join(',') === '1,3,6,12')
  const L = (o) => M.libelleAcces(o, NOW)
  const lib = [L({ statut: 'actif', abonnementMois: 3 }), L({ statut: 'actif', abonnementMois: 12 }), L({ statut: 'actif', abonnementMois: 1 }), L({ statut: 'actif', abonnementMois: 0 }), L({ statut: 'actif' }), L({ statut: 'actif', abonnementMois: 7 }), L({ statut: 'essai', essaiFin: dans(12 * J) }), L({ statut: 'essai', essaiFin: dans(1 * J) }), L({ statut: 'suspendu' })].map(String).join(' ; ')
  T('AA8', 'Écran d’accueil du bar : « Actif · 3 mois », « Actif · à vie », « Actif » si la durée est inconnue, « Essai · N jours restants », rien si suspendu', 'Actif · 3 mois ; Actif · 12 mois ; Actif · 1 mois ; Actif · à vie ; Actif ; Actif ; Essai · 12 jours restants ; Essai · 1 jour restant ; null', lib,
    lib === 'Actif · 3 mois ; Actif · 12 mois ; Actif · 1 mois ; Actif · à vie ; Actif ; Actif ; Essai · 12 jours restants ; Essai · 1 jour restant ; null')
  const sd = [{ statut: 'actif', abonnement_mois: 6 }, { statut: 'actif', abonnement_mois: 0 }, { statut: 'actif' }, { statut: 'essai', abonnement_mois: 6 }, { statut: 'suspendu', abonnement_mois: 3 }].map(M.statutAvecDuree).join(' ; ')
  T('AA9', 'Console : « Actif · 6 mois », « Actif · à vie », « Actif » sans durée connue ; la durée ne s’affiche que pour un bar actif', 'Actif · 6 mois ; Actif · à vie ; Actif ; En essai ; Suspendu', sd, sd === 'Actif · 6 mois ; Actif · à vie ; Actif ; En essai ; Suspendu')
}

// ---- Console : les doublons ----
{
  const bars = [
    { id: 'a', nom: 'A', statut: 'essai', doublons: ['email', 'reseau'] },
    { id: 'b', nom: 'B', statut: 'essai', doublons: ['reseau'] },
    { id: 'c', nom: 'C', statut: 'actif', doublons: ['nom'] },
    { id: 'd', nom: 'D', statut: 'essai', doublons: ['appareil', 'bidon'] },
    { id: 'e', nom: 'E', statut: 'essai' },
    { id: 'f', nom: 'F', statut: 'essai', doublons: null },
  ]
  const forts = bars.filter(M.aDoublonFort).map((b) => b.id).join('')
  T('AD1c', 'Doublon fort = même e-mail ou même téléphone ; le réseau et le nom ne sont que des indices ; une raison inconnue est ignorée', 'a, d', forts, forts === 'ad')
  const d = M.doublonsDe(bars[3]).join(',') + ' | ' + M.doublonsDe(bars[4]).length + ' | ' + M.doublonsDe(bars[5]).length
  T('AD2c', 'Les raisons lisibles (« bidon » écartée), et zéro raison quand la base n’a rien envoyé', 'appareil | 0 | 0', d, d === 'appareil | 0 | 0')
  const f = M.filtrerBars(bars, { statut: 'doublons' }).map((b) => b.id).sort().join('')
  const n = M.compteurs(bars).doublons
  T('AD3c', 'Le filtre « Doublons » et le compteur ne comptent que les cas forts, jamais un simple réseau commun', 'ad ; 2', `${f} ; ${n}`, f === 'ad' && n === 2)
  T('AD4c', 'Les noms affichés', 'Même e-mail, Même téléphone, Même réseau, Même nom', Object.values(M.NOM_DOUBLON).join(', '), Object.values(M.NOM_DOUBLON).join(', ') === 'Même e-mail, Même téléphone, Même réseau, Même nom')
}

// ---------- Compte avec un numéro de téléphone ----------
{
  const L = (pays, saisie) => M.lireTelephone(pays, saisie)
  const c = (pays, saisie) => { const r = L(pays, saisie); return r.ok ? r.complet : r.erreur }
  const cas = [c('229', '01 97 20 19 09'), c('229', '0197201909'), c('229', '97 20 19 09'), c('229', '+229 01 97 20 19 09'), c('229', '00229 0197201909'), c('229', '0197-20-19-09')]
  T('TEL1', 'Un numéro béninois s’écrit de plusieurs façons mais donne toujours le même identifiant (un ancien numéro à 8 chiffres reçoit son 01)', '6 fois 2290197201909', cas.join(' | '), cas.every((x) => x === '2290197201909'))
  const mauvais = [c('229', ''), c('229', '97 20 19'), c('229', '02 97 20 19 09'), c('229', '01 97 20 19 099'), c('229', '+228 90 12 34 56')]
  T('TEL2', 'Un numéro béninois faux est refusé avec la bonne raison (vide, trop court, sans 01, trop long, autre pays)', 'vide | format_benin x3 | pays', mauvais.join(' | '), mauvais.join(' | ') === 'vide | format_benin | format_benin | format_benin | pays')
  const autres = [c('228', '90 12 34 56'), c('234', '0803 123 4567'), c('234', '803 123 4567'), c('225', '07 12 34 56 78'), c('33', '06 12 34 56 78')]
  T('TEL3', 'Autres pays : le 0 du début est enlevé (Nigeria, France), gardé en Côte d’Ivoire où il fait partie du numéro', '22890123456 | 2348031234567 x2 | 225071234567 8 | 33612345678', autres.join(' | '), autres.join(' | ') === '22890123456 | 2348031234567 | 2348031234567 | 2250712345678 | 33612345678')
  const e = M.emailDeTelephone('2290197201909')
  T('TEL4', 'L’identifiant interne d’un numéro est reconnu comme tel, jamais une vraie adresse e-mail', 'vrai | faux | faux', `${M.estEmailTelephone(e)} | ${M.estEmailTelephone('jean@gmail.com')} | ${M.estEmailTelephone('2290197201909@gmail.com')}`, e === '2290197201909@tel.barpoint.invalid' && M.estEmailTelephone(e) && !M.estEmailTelephone('jean@gmail.com') && !M.estEmailTelephone('2290197201909@gmail.com'))
  T('TEL5', 'Un numéro s’affiche lisiblement, une adresse e-mail reste telle quelle', '+229 01 97 20 19 09 | jean@gmail.com | +228 90 12 34 56', `${M.identifiantLisible(e)} | ${M.identifiantLisible('jean@gmail.com')} | ${M.identifiantLisible(M.emailDeTelephone('22890123456'))}`, M.identifiantLisible(e) === '+229 01 97 20 19 09' && M.identifiantLisible('jean@gmail.com') === 'jean@gmail.com' && M.identifiantLisible(M.emailDeTelephone('22890123456')) === '+228 90 12 34 56')
}

// ---------- Code de création donné par le fondateur ----------
{
  const bons = ['1a2b-3c4d-5e6f', ' 1A2B3C4D5E6F ', '1A2B 3C4D 5E6F'].map(M.codeOuverture)
  T('CODE1', 'Un code de création s’écrit comme on veut (minuscules, tirets, espaces) : on retrouve les 12 caractères en majuscules', '1A2B3C4D5E6F ×3', bons.join(' | '), bons.every((x) => x === '1A2B3C4D5E6F'))
  const faux = ['', null, undefined, '12345', '1A2B-3C4D-5E6', '1A2B-3C4D-5E6F-7'].map(M.codeOuverture)
  T('CODE2', 'Un code trop court, trop long ou vide est refusé', '"" ×6', JSON.stringify(faux), faux.every((x) => x === ''))
  T('CODE3', 'Un code se montre par groupes de 4', '1A2B-3C4D-5E6F', M.codeLisible('1a2b3c4d5e6f'), M.codeLisible('1a2b3c4d5e6f') === '1A2B-3C4D-5E6F' && M.codeLisible('') === '')
}

// ---------- Carte vide : un bar neuf démarre sans produit, un bar d'avant garde sa carte ----------
{
  const neuf = etatVide('Neuf', { carteVide: true }), ancien = etatVide('Ancien'), defaut = etatVide('Defaut', {})
  T('CV-D1', 'Un bar neuf démarre sans aucun produit ni stock ; sans option, le départ reste la carte d’exemple (les bars d’avant ne changent pas)', 'neuf 0/0 ; ancien > 0 ; défaut = ancien', `${neuf.produits.length}/${Object.keys(neuf.stock).length} ; ${ancien.produits.length} ; ${defaut.produits.length === ancien.produits.length}`,
    neuf.produits.length === 0 && Object.keys(neuf.stock).length === 0 && ancien.produits.length > 0 && defaut.produits.length === ancien.produits.length && neuf.reel === true && neuf.serveurs.length === 0)
  const ajout = { type: 'PRODUIT_SAUVER', heure: '10:00', opId: 'op-cv-1', le: 1, produit: { nom: 'Bière 65cl', prix: 700, categorie: 'Bières', suivi: true, recu: 12, seuil: 3, taille: 1 } }
  const e1 = R(neuf, ajout), e2 = R(e1, ajout)
  const p = e1.produits[0]
  T('CV-D2', 'Le promoteur ajoute son premier produit : il est seul sur la carte, avec son stock ; rejouer le même geste ne le double pas', '1 produit, stock 12, rejoué : 1', `${e1.produits.length} produit, stock ${e1.stock[p?.id]?.recu}, rejoué : ${e2.produits.length}`, e1.produits.length === 1 && e1.stock[p.id]?.recu === 12 && e2.produits.length === 1)
  const v = run(neuf, { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' }, ajout)
  const pid = v.produits[0].id
  const vendu = prise(v, 'Jean', { [pid]: 1 })
  T('CV-D3', 'Sur une carte vide : ajouter un produit et un serveur, puis vendre : la vente est notée et le stock baisse d’une unité', '1 vente de 700, reste 11', `${vendu.journal.length} vente de ${vendu.journal[0]?.total ?? vendu.journal[0]?.montant ?? '?'}, reste ${resteDe(vendu, pid)}`, vendu.journal.length === 1 && resteDe(vendu, pid) === 11)
}

// ---------- Jus au verre ET au litre : un seul stock (en verres), deux boutons de vente ----------
{
  const jus = (recu = 20, extra = {}) => {
    let e = run(etatVide('Neuf', { carteVide: true }), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
    return run(e, { type: 'PRODUIT_SAUVER', produit: { nom: 'Jus de gingembre', prix: 500, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 4, prixLitre: 1800, recu, seuil: 1, max: 6, achat: 1000, ...extra } })
  }
  const gens = (e) => ({ v: e.produits.find((p) => p.nom === 'Jus de gingembre (verre)'), l: e.produits.find((p) => p.nom === 'Jus de gingembre (litre)') })
  const jean = (e) => e.serveurs[0].id
  // une prise directe, sans réassortir en douce : on veut voir le refus quand le stock manque
  const prendre = (e, panier) => run(e, { type: 'PRISE', serveurId: jean(e), panier })
  let e = jus()
  let { v, l } = gens(e)
  T('JU1', 'Créer un jus en bidon : deux produits (verre et litre) liés, le stock est compté en verres sur le verre, 5 litres = 20 verres', 'verre 500 stock 20 taille 4 ; litre 1800 lié, sans stock à lui, même achat', `${v?.nom}/${v?.prix}/stock ${e.stock[v?.id]?.recu}/taille ${v?.taille} ; ${l?.nom}/${l?.prix}/lié ${l?.lieA === v?.id}/stockId ${l?.stockId}/achat ${l?.achat}`,
    !!v && !!l && v.prix === 500 && e.stock[v.id].recu === 20 && v.taille === 4 && v.unite === 'litre' && l.prix === 1800 && l.lieA === v.id && !l.stockId && l.achat === 1000 && e.produits.length === 2)
  e = prendre(e, { [l.id]: 1 })
  T('JU2', 'Vendre 1 litre retire 4 verres du stock', 'reste 16', `${resteDe(e, v.id)}`, resteDe(e, v.id) === 16)
  e = prendre(e, { [v.id]: 3 })
  const st = calculer(e).stocks
  T('JU3', 'Puis 3 verres : le stock est le même pour les deux, et l’écran Stock ne montre qu’une ligne (le jus), pas deux', 'reste 13, vendu 7, 1 seule ligne de stock', `reste ${resteDe(e, v.id)}, vendu ${st[0]?.vendu}, ${st.length} ligne(s)`, resteDe(e, v.id) === 13 && st.length === 1 && st[0].vendu === 7 && st[0].reste === 13)
  // plus assez pour un litre
  let p = jus(8) // 8 verres = 2 litres
  ;({ v, l } = gens(p))
  p = run(p, { type: 'CHOISIR_SERVEUR', id: jean(p) }, { type: 'SET_QTE', id: v.id, qte: 6 }, { type: 'SET_QTE', id: l.id, qte: 1 })
  T('JU4', 'Avec 6 verres déjà dans la commande (reste 2 verres), ajouter un litre est refusé : un litre en demande 4', 'litre refusé (absent de la commande), 6 verres gardés', `panier ${JSON.stringify(p.panier)}`, p.panier[l.id] === undefined && p.panier[v.id] === 6 && p.toast?.ton === 'erreur')
  p = jus(8); p = run(p, { type: 'CHOISIR_SERVEUR', id: jean(p) })
  ;({ v, l } = gens(p))
  p = run(p, { type: 'SET_QTE', id: l.id, qte: 2 }, { type: 'SET_QTE', id: v.id, qte: 1 })
  T('JU5', 'Avec 2 litres dans la commande (tout le stock), ajouter un verre est refusé', 'verre refusé, 2 litres gardés', `panier ${JSON.stringify(p.panier)}`, p.panier[v.id] === undefined && p.panier[l.id] === 2)
  const e8 = jus(8); ;({ v, l } = gens(e8))
  const refus = prendre(e8, { [v.id]: 6, [l.id]: 1 })
  T('JU6', 'Une prise envoyée directement avec trop de verres et de litres mélangés est refusée en entier, rien n’est noté', '0 vente, stock 8', `${refus.journal.length} vente, stock ${resteDe(refus, v.id)}`, refus.journal.length === 0 && resteDe(refus, v.id) === 8)
  // argent et marchandises
  let c = jus(); ;({ v, l } = gens(c))
  c = prendre(c, { [l.id]: 1, [v.id]: 2 })
  c = run(c, { type: 'ENCAISSER_COMMANDE', id: c.journal[0].id, paiementId: 'especes' })
  const cal = calculer(c)
  T('JU7', 'Encaisser 1 litre (1800) + 2 verres (1000) : 2800 FCFA, coût des marchandises 1000 + 2 x 250 = 1500', 'espèces 2800, coût 1500, bénéfice 1300', `espèces ${c.ventes[jean(c)].espece}, coût ${cal.coutMarchandises}, bénéfice ${cal.benefice}`, c.ventes[jean(c)].espece === 2800 && cal.coutMarchandises === 1500 && cal.benefice === 1300)
  // annuler la vente rend les verres
  let a = jus(); ;({ v, l } = gens(a))
  a = prendre(a, { [l.id]: 2 })
  const avant = resteDe(a, v.id)
  a = run(a, { type: 'ANNULER_COMMANDE', id: a.journal[0].id, motif: 'erreur' })
  T('JU8', 'Annuler une commande de 2 litres rend 8 verres au stock', 'avant 12, après 20', `${avant} puis ${resteDe(a, v.id)}`, avant === 12 && resteDe(a, v.id) === 20)
  // comptage
  let k = jus(); ;({ v, l } = gens(k))
  k = prendre(k, { [l.id]: 1 })
  k = run(k, { type: 'STOCK_COMPTER', id: v.id, compte: 15 })
  T('JU9', 'Compter le stock après la vente d’un litre : l’app attendait 16 verres, l’écart est -1', 'théorique 16, écart -1', `${k.inventaire.lignes[v.id].theorique}, ${k.inventaire.lignes[v.id].ecart}`, k.inventaire.lignes[v.id].theorique === 16 && k.inventaire.lignes[v.id].ecart === -1)
  // retirer / remettre
  let r = jus(); ;({ v, l } = gens(r))
  r = run(r, { type: 'CHOISIR_SERVEUR', id: jean(r) }, { type: 'SET_QTE', id: l.id, qte: 1 }, { type: 'PRODUIT_ACTIF', id: v.id, actif: false })
  const retiree = r.produits.map((x) => x.actif)
  r = run(r, { type: 'PRODUIT_ACTIF', id: v.id, actif: true })
  T('JU10', 'Retirer le jus de la carte retire le verre ET le litre (et vide le litre de la commande) ; le remettre remet les deux', 'retiré : false,false, commande vide ; remis : true,true', `retiré ${retiree}, panier ${JSON.stringify(Object.keys(r.panier))} ; remis ${r.produits.map((x) => x.actif)}`, retiree.every((x) => x === false) && Object.keys(r.panier).length === 0 && r.produits.every((x) => x.actif))
  // modifier : prix du litre enlevé puis remis, nombre de verres verrouillé, nom pas doublé
  let m = jus(); ;({ v, l } = gens(m))
  const f0 = { id: v.id, nom: 'Jus de gingembre', prix: 600, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 6, recu: 20, seuil: 1, max: 6, achat: 1200 }
  m = run(m, { type: 'PRODUIT_SAUVER', produit: { ...f0, prixLitre: 0 } })
  ;({ v, l } = gens(m))
  T('JU11', 'Modifier le jus : le prix du verre et l’achat changent, le nombre de verres par litre reste 4 (verrouillé), le prix du litre vidé retire le litre de la carte', 'verre 600, taille 4, litre inactif', `verre ${v.prix}, taille ${v.taille}, litre actif ${l.actif}`, v.prix === 600 && v.taille === 4 && l.actif === false)
  m = run(m, { type: 'PRODUIT_ACTIF', id: v.id, actif: false }, { type: 'PRODUIT_ACTIF', id: v.id, actif: true })
  ;({ v, l } = gens(m))
  T('JU12', 'Remettre le jus sur la carte ne ramène pas un litre dont on avait enlevé le prix', 'verre actif, litre inactif', `verre ${v.actif}, litre ${l.actif}`, v.actif === true && l.actif === false)
  m = run(m, { type: 'PRODUIT_SAUVER', produit: { ...f0, prixLitre: 2200 } })
  ;({ v, l } = gens(m))
  T('JU13', 'Réécrire un prix au litre remet le même produit litre sur la carte (pas de doublon), au nouveau prix et au nouvel achat', '2 produits, litre actif 2200, achat 1200', `${m.produits.length} produits, litre ${l.actif}/${l.prix}/${l.achat}`, m.produits.length === 2 && l.actif && l.prix === 2200 && l.achat === 1200)
  // l'écran Stock renvoie le nom complet : il ne doit pas devenir « (verre) (verre) »
  m = run(m, { type: 'PRODUIT_SAUVER', produit: { id: v.id, nom: v.nom, categorie: v.categorie, prix: v.prix, art: v.art, suivi: true, taille: 12, recu: 20, seuil: 2, max: 8 } })
  ;({ v, l } = gens(m))
  T('JU14', 'Régler les alertes depuis l’écran Stock ne change ni le nom, ni le litre, ni les 4 verres par litre', 'nom inchangé, taille 4, litre actif 2200, alerte 2', `${v.nom}, taille ${v.taille}, litre ${l.actif}/${l.prix}, seuil ${v.seuil}`, v.nom === 'Jus de gingembre (verre)' && v.taille === 4 && l.actif && l.prix === 2200 && v.seuil === 2)
  // sans prix au litre dès le départ : un seul produit
  const seul = jus(20, { prixLitre: 0 })
  T('JU15', 'Sans prix au litre, le jus ne se vend qu’au verre : un seul produit sur la carte', '1 produit', `${seul.produits.length}`, seul.produits.length === 1 && !seul.produits.some((x) => x.lieA))
  // rejouer le même geste ne double rien
  const dbl = { type: 'PRODUIT_SAUVER', opId: 'op-ju-dbl', le: 5, heure: '10:00', produit: { nom: 'Jus', prix: 500, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 4, prixLitre: 1800, recu: 8, seuil: 1, max: 6, achat: 1000 } }
  const d2 = R(R(etatVide('Neuf', { carteVide: true }), dbl), dbl)
  T('JU16', 'Rejouer le même geste (réseau, double envoi) ne crée ni deuxième verre ni deuxième litre', '2 produits, stock 8', `${d2.produits.length} produits, stock ${Object.values(d2.stock).map((s) => s.recu)}`, d2.produits.length === 2 && Object.values(d2.stock)[0].recu === 8)
  // un jus du même nom que sa propre marque : deux jus différents ne se mélangent pas
  let deux = jus()
  deux = run(deux, { type: 'PRODUIT_SAUVER', produit: { nom: 'Jus d’ananas', prix: 500, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 3, prixLitre: 1500, recu: 9, seuil: 1, max: 6, achat: 900 } })
  const an = deux.produits.find((x) => x.nom === 'Jus d’ananas (litre)'), anv = deux.produits.find((x) => x.nom === 'Jus d’ananas (verre)')
  deux = prendre(deux, { [an.id]: 1 })
  T('JU17', 'Deux jus différents (un à 4 verres le litre, l’autre à 3) ont chacun leur stock : un litre d’ananas retire 3 verres d’ananas et rien au gingembre', 'ananas 6, gingembre 20', `ananas ${resteDe(deux, anv.id)}, gingembre ${resteDe(deux, gens(deux).v.id)}`, resteDe(deux, anv.id) === 6 && resteDe(deux, gens(deux).v.id) === 20)
  // eau : plusieurs marques, chacune son stock, en packs
  let w = run(etatVide('Neuf', { carteVide: true }), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
  w = run(w, { type: 'PRODUIT_SAUVER', produit: { nom: 'Eau Possotomé 1,5 L', prix: 600, categorie: 'Eau', art: 'bouteille', etiquette: '#2a68c9', suivi: true, taille: 6, recu: 12, seuil: 1, max: 4, achat: 2400 } },
    { type: 'PRODUIT_SAUVER', produit: { nom: 'Eau Fifa 0,5 L', prix: 300, categorie: 'Eau', art: 'bouteille', etiquette: '#2a68c9', suivi: true, taille: 12, recu: 24, seuil: 1, max: 4, achat: 2400 } })
  const poss = w.produits.find((x) => x.nom.startsWith('Eau Possotomé')), fifa = w.produits.find((x) => x.nom.startsWith('Eau Fifa'))
  w = prendre(w, { [poss.id]: 2 })
  T('JU18', 'L’eau : chaque marque est un produit à elle, avec son prix, son pack (6 ou 12) et son stock', 'Possotomé 10/12, Fifa 24/24, catégorie Eau', `${resteDe(w, poss.id)}/${w.stock[poss.id].recu}, ${resteDe(w, fifa.id)}/${w.stock[fifa.id].recu}, ${poss.categorie}`, resteDe(w, poss.id) === 10 && resteDe(w, fifa.id) === 24 && poss.categorie === 'Eau')
  T('JU19', 'Les mots du stock : « litres » et « verres » pour le jus en bidon, « casiers » et « bouteilles » pour les autres', '3 litres + 2 verres | 2 casiers + 3 bouteilles', `${casiersEtBouteilles(14, 4, 'litre')} | ${casiersEtBouteilles(27, 12)}`, casiersEtBouteilles(14, 4, 'litre') === '3 litres + 2 verres' && casiersEtBouteilles(27, 12) === '2 casiers + 3 bouteilles')
}

// ---------- Whisky, vin, liqueur : la bouteille entière ET la dose, un seul stock (en doses) ----------
{
  const wk = (extra = {}) => {
    let e = run(etatVide('Neuf', { carteVide: true }), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
    return run(e, { type: 'PRODUIT_SAUVER', produit: { nom: 'Johnnie Walker Black', prix: 2000, categorie: 'Whisky', art: 'bouteille', etiquette: '#e0a23b', suivi: true, unite: 'bouteille', taille: 17, prixLitre: 25000, recu: 51, seuil: 1, max: 6, achat: 17000, ...extra } })
  }
  const gens = (e) => ({ d: e.produits.find((p) => p.nom === 'Johnnie Walker Black (dose)'), b: e.produits.find((p) => p.nom === 'Johnnie Walker Black (bouteille)') })
  const jean = (e) => e.serveurs[0].id
  const prendre = (e, panier) => run(e, { type: 'PRISE', serveurId: jean(e), panier })
  let e = wk(); let { d, b } = gens(e)
  T('DO1', 'Créer un whisky avec dose et bouteille : deux produits liés, le stock est compté en doses (3 bouteilles de 17 doses = 51)', 'dose 2000 stock 51 taille 17 ; bouteille 25000 liée, sans stock, achat 17000', `${d?.prix}/stock ${e.stock[d?.id]?.recu}/taille ${d?.taille}/${d?.unite} ; ${b?.prix}/lié ${b?.lieA === d?.id}/stockId ${b?.stockId}/achat ${b?.achat}`,
    !!d && !!b && d.prix === 2000 && e.stock[d.id].recu === 51 && d.taille === 17 && d.unite === 'bouteille' && b.prix === 25000 && b.lieA === d.id && !b.stockId && b.achat === 17000 && e.produits.length === 2)
  e = prendre(e, { [b.id]: 1 }); e = prendre(e, { [d.id]: 5 })
  const st = calculer(e).stocks
  T('DO2', 'Vendre 1 bouteille puis 5 doses : il reste 51 - 17 - 5 = 29 doses, en une seule ligne de stock', 'reste 29, vendu 22, 1 ligne', `reste ${resteDe(e, d.id)}, vendu ${st[0]?.vendu}, ${st.length} ligne(s)`, resteDe(e, d.id) === 29 && st.length === 1 && st[0].vendu === 22)
  const w2 = wk({ recu: 20 }); ;({ d, b } = gens(w2))
  const mel = prendre(w2, { [d.id]: 5, [b.id]: 1 })
  T('DO3', 'Avec 20 doses, une prise de 5 doses + 1 bouteille (22 doses) est refusée en entier', '0 vente, 20 doses', `${mel.journal.length} vente, ${resteDe(mel, d.id)} doses`, mel.journal.length === 0 && resteDe(mel, d.id) === 20)
  let c = wk(); ;({ d, b } = gens(c))
  c = prendre(c, { [b.id]: 1, [d.id]: 2 })
  c = run(c, { type: 'ENCAISSER_COMMANDE', id: c.journal[0].id, paiementId: 'especes' })
  const cal = calculer(c)
  T('DO4', 'Encaisser 1 bouteille (25 000) + 2 doses (4 000) : 29 000 FCFA ; coût 17 000 + 2 x 1 000 = 19 000 ; bénéfice 10 000', 'espèces 29000, coût 19000, bénéfice 10000', `espèces ${c.ventes[jean(c)].espece}, coût ${cal.coutMarchandises}, bénéfice ${cal.benefice}`, c.ventes[jean(c)].espece === 29000 && cal.coutMarchandises === 19000 && cal.benefice === 10000)
  const tailles = [wk({ taille: 100 }), wk({ taille: 1 }), wk({ taille: undefined })].map((x) => gens(x).d.taille)
  T('DO5', 'Doses par bouteille : plafonné à 40, au moins 2, 12 si rien n’est écrit', '40 / 2 / 12', tailles.join(' / '), tailles.join('/') === '40/2/12')
  T('DO6', 'Les mots du stock pour l’alcool : « bouteilles » et « doses »', '2 bouteilles + 6 doses', casiersEtBouteilles(40, 17, 'bouteille'), casiersEtBouteilles(40, 17, 'bouteille') === '2 bouteilles + 6 doses')
  let m = wk(); ;({ d, b } = gens(m))
  m = run(m, { type: 'PRODUIT_SAUVER', produit: { id: d.id, nom: d.nom, categorie: d.categorie, prix: 2500, art: d.art, suivi: true, taille: 12, recu: 51, seuil: 2, max: 8 } })
  ;({ d, b } = gens(m))
  T('DO7', 'Régler les alertes depuis l’écran Stock : le nom, le mode, les 17 doses et la bouteille à 25 000 restent', 'nom gardé, taille 17, bouteille 25000, dose 2500', `${d.nom}, ${d.taille}, ${b.prix}, ${d.prix}`, d.nom === 'Johnnie Walker Black (dose)' && d.taille === 17 && b.actif && b.prix === 25000 && d.prix === 2500)
  m = run(m, { type: 'PRODUIT_ACTIF', id: d.id, actif: false })
  T('DO8', 'Retirer le whisky de la carte retire la dose et la bouteille', 'les deux inactifs', gens(m).d.actif + ',' + gens(m).b.actif, gens(m).d.actif === false && gens(m).b.actif === false)
  // un jus (litre) et un whisky (bouteille) dans le même bar ne se mélangent pas
  let mix = wk()
  mix = run(mix, { type: 'PRODUIT_SAUVER', produit: { nom: 'Jus de gingembre', prix: 500, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 4, prixLitre: 1800, recu: 20, seuil: 1, max: 6, achat: 1000 } })
  const jv = mix.produits.find((p) => p.nom === 'Jus de gingembre (verre)'), jl = mix.produits.find((p) => p.nom === 'Jus de gingembre (litre)')
  mix = prendre(mix, { [jl.id]: 1 })
  T('DO9', 'Dans le même bar, 1 litre de jus retire 4 verres de jus et rien au whisky', 'jus 16, whisky 51', `jus ${resteDe(mix, jv.id)}, whisky ${resteDe(mix, gens(mix).d.id)}`, resteDe(mix, jv.id) === 16 && resteDe(mix, gens(mix).d.id) === 51)
}

// ---------- Fiche d'un produit existant : on ajoute du stock sans l'effacer ----------
{
  let e = run(etatVide('Neuf', { carteVide: true }), { type: 'PRODUIT_SAUVER', produit: { nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 36, seuil: 2, max: 6, achat: 6000 } })
  const id = e.produits[0].id
  e = run(e, { type: 'AJOUTER_CASIERS', id, casiers: 2 })
  T('AJ1', 'Ajouter 2 casiers de 12 à un stock de 36 : le stock passe à 60', '60', `${e.stock[id].recu}`, e.stock[id].recu === 60)
  const sans = run(e, { type: 'PRODUIT_SAUVER', produit: { id, nom: 'Béninoise 65cl', prix: 750, categorie: 'Bières', suivi: true, taille: 12, seuil: 2, max: 6, achat: 6000 } })
  T('AJ2', 'Enregistrer la fiche sans toucher au stock (aucune quantité envoyée) : le stock reste 60, aucun mouvement de correction', 'stock 60, nom changé, 0 correction', `${sans.stock[id].recu}, ${sans.produits[0].nom}, ${sans.mouvements.filter((m) => m.correction).length} correction(s)`, sans.stock[id].recu === 60 && sans.produits[0].nom === 'Béninoise 65cl' && sans.mouvements.filter((m) => m.correction).length === 0)
  const corr = run(e, { type: 'PRODUIT_SAUVER', produit: { id, nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 48, seuil: 2, max: 6 } })
  T('AJ3', 'Corriger volontairement le stock reçu (écrit 48) : le stock devient 48 avec un mouvement de correction', '48, 1 correction', `${corr.stock[id].recu}, ${corr.mouvements.filter((m) => m.correction).length}`, corr.stock[id].recu === 48 && corr.mouvements.filter((m) => m.correction).length === 1)
  // un whisky en bouteille + dose : ajouter 2 bouteilles ajoute 2 x 17 doses
  let w = run(etatVide('Neuf', { carteVide: true }), { type: 'PRODUIT_SAUVER', produit: { nom: 'Hennessy', prix: 2000, categorie: 'Whisky', art: 'bouteille', suivi: true, unite: 'bouteille', taille: 17, prixLitre: 25000, recu: 17, seuil: 1, max: 6, achat: 17000 } })
  const d = w.produits.find((x) => x.nom === 'Hennessy (dose)')
  w = run(w, { type: 'AJOUTER_CASIERS', id: d.id, casiers: 2 })
  T('AJ4', 'Whisky en bouteille + dose : ajouter 2 bouteilles ajoute 34 doses (17 + 34 = 51)', '51', `${w.stock[d.id].recu}`, w.stock[d.id].recu === 51)
}

// ---------- Notification au promoteur à chaque approvisionnement ----------
{
  const dn = (a, b) => M.detecter({ avant: a, apres: b, calcAvant: calculer(a, LE0 + 5000), calcApres: calculer(b, LE0 + 5000), seuilDepense: 20000 })
  const appro = (l) => l.filter((n) => n.type === 'approvisionnement')
  let e = run(etatVide('Neuf', { carteVide: true }), { type: 'PRODUIT_SAUVER', produit: { nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 12, seuil: 2, max: 6, achat: 6000 } })
  const id = e.produits[0].id
  const creation = dn(etatVide('Neuf', { carteVide: true }), e)
  T('NA1', 'Créer un produit avec son stock de départ ne déclenche pas de notification d’approvisionnement', '0', `${appro(creation).length}`, appro(creation).length === 0)
  const e2 = run(e, { type: 'AJOUTER_CASIERS', id, casiers: 2, plus: 8 })
  const n2 = appro(dn(e, e2))
  T('NA2', '2 casiers et 8 bouteilles arrivent : UNE notification, « Stock reçu : Béninoise, 2 casiers + 8 bouteilles », qui mène à Stock', '1 notif, texte exact, vers stock', JSON.stringify(n2.map((n) => [n.titre, n.vers])), n2.length === 1 && n2[0].titre === 'Stock reçu : Béninoise, 2 casiers + 8 bouteilles' && n2[0].vers[0] === 'stock' && e2.stock[id].recu === 12 + 32)
  const a1 = appro(dn(e, e2))[0], a2 = appro(dn(e, e2))[0]
  T('NA3', 'La même arrivée donne toujours la même clé (la base n’envoie pas deux fois)', 'clés égales', `${a1.cle} / ${a2.cle}`, a1.cle === a2.cle)
  const encore = run(e2, { type: 'AJOUTER_CASIERS', id, casiers: 1 })
  const n3 = appro(dn(e2, encore))
  T('NA4', 'Une deuxième arrivée plus tard : une nouvelle notification, avec une autre clé', '1 notif, clé différente', `${n3.length}, ${n3[0]?.cle !== a1.cle}`, n3.length === 1 && n3[0].cle !== a1.cle && n3[0].titre === 'Stock reçu : Béninoise, 1 casier')
  const corr = run(e, { type: 'PRODUIT_SAUVER', produit: { id, nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 30, seuil: 2, max: 6 } })
  const cnt = run(e, { type: 'STOCK_COMPTER', id, compte: 20 })
  T('NA5', 'Une correction du stock reçu ou un comptage n’est pas un approvisionnement', '0 et 0', `${appro(dn(e, corr)).length} et ${appro(dn(e, cnt)).length}`, appro(dn(e, corr)).length === 0 && appro(dn(e, cnt)).length === 0)
  // une commande reçue de plusieurs produits = une seule notification
  let c = run(e, { type: 'PRODUIT_SAUVER', produit: { nom: 'Castel', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 12, seuil: 2, max: 6, achat: 6600 } })
  const idC = c.produits.find((p) => p.nom === 'Castel').id
  c = run(c, { type: 'COMMANDE_ENREGISTRER', lignes: { [id]: 2, [idC]: 1 } })
  const cmd = c.commandesF[0].id
  const recue = run(c, { type: 'COMMANDE_RECUE', id: cmd })
  const nr = appro(dn(c, recue))
  T('NA6', 'Une commande de 2 produits reçue : UNE seule notification « Stock reçu : 2 produits »', '1 notif', JSON.stringify(nr.map((n) => n.titre)), nr.length === 1 && nr[0].titre === 'Stock reçu : 2 produits')
  const un = run(c, { type: 'COMMANDE_ANNULER', id: cmd })
  T('NA7', 'Annuler une commande n’apporte pas de stock : pas de notification', '0', `${appro(dn(c, un)).length}`, appro(dn(c, un)).length === 0)
  // un jus en bidon : le texte parle de litres (le promoteur lit « litres », pas « casiers »)
  let j = run(etatVide('Neuf', { carteVide: true }), { type: 'PRODUIT_SAUVER', produit: { nom: 'Jus de gingembre', prix: 500, categorie: 'Boissons', art: 'jus', suivi: true, unite: 'litre', taille: 4, prixLitre: 1800, recu: 8, seuil: 1, max: 6, achat: 1000 } })
  const idJ = j.produits.find((p) => p.nom === 'Jus de gingembre (verre)').id
  const j2 = run(j, { type: 'AJOUTER_CASIERS', id: idJ, casiers: 3, plus: 2 })
  const nj = appro(dn(j, j2))
  T('NA8', 'Jus en bidon : 3 litres et 2 verres arrivent : « Stock reçu : Jus de gingembre, 3 litres + 2 verres »', 'texte en litres', JSON.stringify(nj.map((n) => n.titre)), nj.length === 1 && nj[0].titre === 'Stock reçu : Jus de gingembre, 3 litres + 2 verres')
  T('NA9', 'Qui reçoit : le promoteur seulement, comme toutes les notifications', 'promoteur oui, invité non', `${M.peutRecevoir('approvisionnement', () => true, true)} / ${M.peutRecevoir('approvisionnement', () => true, false)}`, M.peutRecevoir('approvisionnement', () => true, true) === true && M.peutRecevoir('approvisionnement', () => true, false) === false)
  T('NA10', 'Ajouter 2 casiers et 8 bouteilles au stock : message « 2 casiers et 8 bouteilles ajoutés. »', 'message exact', e2.toast?.texte, e2.toast?.texte === '2 casiers et 8 bouteilles ajoutés.')
  // une commande passée au fournisseur : le promoteur est prévenu tout de suite (la livraison est dite plus tard par « Stock reçu »)
  const cmdN = (l) => l.filter((n) => n.type === 'commande_passee')
  const c1 = run(e, { type: 'COMMANDE_ENREGISTRER', lignes: { [id]: 5 } })
  const n1 = cmdN(dn(e, c1))
  T('NCM1', 'Commander 5 casiers de Béninoise : « Commande : Béninoise, 5 casiers »', 'texte exact', JSON.stringify(n1.map((n) => n.titre)), n1.length === 1 && n1[0].titre === 'Commande : Béninoise, 5 casiers')
  const ca = run(e, { type: 'PRODUIT_SAUVER', produit: { nom: 'Castel', prix: 700, categorie: 'Bières', suivi: true, taille: 12, recu: 12, seuil: 2, max: 6, achat: 6600 } })
  const nc2 = cmdN(dn(ca, run(ca, { type: 'COMMANDE_ENREGISTRER', lignes: { [id]: 2, [ca.produits.find((p) => p.nom === 'Castel').id]: 1 } })))
  T('NCM2', 'Une commande de 2 produits chez le même fournisseur : « Commande : 2 produits »', '1 notif', JSON.stringify(nc2.map((n) => n.titre)), nc2.length === 1 && nc2[0].titre === 'Commande : 2 produits')
  T('NCM3', 'Commander n\u2019apporte pas de stock : aucune notification « Stock reçu » à ce moment', '0', `${appro(dn(e, c1)).length}`, appro(dn(e, c1)).length === 0)
  T('NCM4', 'Annuler la commande ne prévient pas, et recevoir ensuite prévient (« Stock reçu »)', '0 commande, 1 stock reçu', `${cmdN(dn(c1, run(c1, { type: 'COMMANDE_ANNULER', id: c1.commandesF[0].id }))).length}, ${appro(dn(c1, run(c1, { type: 'COMMANDE_RECUE', id: c1.commandesF[0].id }))).length}`, cmdN(dn(c1, run(c1, { type: 'COMMANDE_ANNULER', id: c1.commandesF[0].id }))).length === 0 && appro(dn(c1, run(c1, { type: 'COMMANDE_RECUE', id: c1.commandesF[0].id }))).length === 1)
  T('NCM5', 'Même commande = même clé ; promoteur seulement', 'clé stable, promoteur oui, invité non', `${n1[0]?.cle} ${M.peutRecevoir('commande_passee', () => true, true)} ${M.peutRecevoir('commande_passee', () => true, false)}`, n1[0]?.cle === `commande_passee:${c1.commandesF[0].id}` && M.peutRecevoir('commande_passee', () => true, true) === true && M.peutRecevoir('commande_passee', () => true, false) === false)
}

console.log('\nRÉSUMÉ', res.filter((r) => r.ok).length, 'conformes /', res.length)
import { writeFileSync } from 'node:fs'; writeFileSync('tests-result.json', JSON.stringify(res, null, 1))
