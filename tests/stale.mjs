// L'écart de fin de service ne doit plus être un chiffre figé.
import * as M from './store.bundle.mjs'
const R = M.reducteur
let N = 0
const run = (e, ...a) => a.reduce((s, x) => { N++; return R(s, { heure: '23:00', opId: `s${N}`, le: Date.UTC(2026, 11, 1, 22, 0) + N * 1000, ...x }) }, e)
const verif = (nom, attendu, observe, ok) => { console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}\n      attendu : ${attendu}\n      observé : ${observe}`); if (!ok) process.exitCode = 1 }
let e = run(M.etatVide('T'), { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' }); const s = e.serveurs[0].id
e = run(e, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 1 }) // pas de stock, pas de vente
e = run(e, { type: 'CHOISIR_SERVEUR', id: s }, { type: 'SET_QTE', id: 'beninoise', qte: 10 }, { type: 'PRISE' })
e = run(e, { type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes' }, { type: 'REMISE', id: s, montant: 6000 }, { type: 'FIN_SERVICE', id: s })
verif('Fin de service : l’écart est calculé en direct', 'écart -1000 (7000 vendus, 6000 remis) et champ « fin » gardé avec heure', `écart ${M.calculer(e).lignes[0].ecart}, fin=${JSON.stringify(e.ventes[s].fin)}`, M.calculer(e).lignes[0].ecart === -1000 && !!e.ventes[s].fin?.heure)
e = run(e, { type: 'REMISE', id: s, montant: 1000 })
verif('Remise de rattrapage après la fin de service', 'écart 0', `écart ${M.calculer(e).lignes[0].ecart}`, M.calculer(e).lignes[0].ecart === 0)
