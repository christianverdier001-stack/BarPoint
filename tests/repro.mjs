// Deux cas qui posaient problème dans la version d'avant : on les rejoue pour montrer ce qui se passe maintenant.
import * as M from './store.bundle.mjs'
const R = M.reducteur
let N = 0
const run = (e, ...a) => a.reduce((s, x) => { N++; return R(s, { heure: '21:00', opId: `r${N}`, le: Date.UTC(2026, 11, 1, 20, 0) + N * 1000, ...x }) }, e)
const verif = (nom, attendu, observe, ok) => { console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}\n      attendu : ${attendu}\n      observé : ${observe}`); if (!ok) process.exitCode = 1 }
let e = run(M.etatVide('T'), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
const sid = e.serveurs[0].id
e = run(e, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 }) // pas de stock, pas de vente
e = run(e, { type: 'CHOISIR_SERVEUR', id: sid }, { type: 'SET_QTE', id: 'beninoise', qte: 2 }, { type: 'PRISE' })
const tid = e.journal[0].id
e = run(e, { type: 'ENCAISSER_COMMANDE', id: tid, paiementId: 'ardoise', nouveauClient: 'Koffi' })
const cid = e.clients[0].id
e = run(e, { type: 'ARDOISE_PAYER', clientId: cid, montant: 1000, moyen: 'especes' })
verif('Cas 1a, avant annulation', 'Koffi doit 400, tiroir attendu 1000', `Koffi doit ${M.duClient(e, cid)}, tiroir attendu ${M.detailCaisse(e).attendu}`, M.duClient(e, cid) === 400 && M.detailCaisse(e).attendu === 1000)
e = run(e, { type: 'ANNULER_VENTE', id: tid, motif: 'Vente notée par erreur' })
const c = M.calculer(e)
verif('Cas 1b, après annulation de la vente', 'avoir de 1000 affiché (Koffi à -1000), tiroir toujours 1000, 3 lignes d’ardoise gardées', `Koffi ${M.duClient(e, cid)}, avoir ${c.avoirTotal}, tiroir ${M.detailCaisse(e).attendu}, lignes ${e.ardoise.length}`, M.duClient(e, cid) === -1000 && c.avoirTotal === 1000 && M.detailCaisse(e).attendu === 1000 && e.ardoise.length === 3)
// même geste envoyé deux fois (nouvel essai réseau, double appui)
let a = run(M.etatVide('T'), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' })
const s2 = a.serveurs[0].id
a = run(a, { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 1 }) // pas de stock, pas de vente
a = run(a, { type: 'CHOISIR_SERVEUR', id: s2 }, { type: 'SET_QTE', id: 'castel', qte: 1 })
const prise = { heure: '21:00', type: 'PRISE', opId: 'envoi-1', le: 1 }
const p1 = R(a, prise), p2 = R(p1, prise)
verif('Cas 2, la même prise envoyée deux fois (même identifiant)', '1 ticket', `${p2.journal.length} ticket(s)`, p2.journal.length === 1)
// deux gestes DIFFÉRENTS (deux vraies prises) restent bien deux
const b1 = run(a, { type: 'PRISE' }, { type: 'CHOISIR_SERVEUR', id: s2 }, { type: 'SET_QTE', id: 'castel', qte: 1 }, { type: 'PRISE' })
verif('Cas 2bis, deux vraies prises différentes', '2 tickets', `${b1.journal.length} ticket(s)`, b1.journal.length === 2)
