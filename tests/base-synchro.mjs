// La file d'attente (src/donnees/synchro.js) contre le vrai PostgreSQL local, avec un client simulé qu'on peut couper.
// F6 : réseau coupé pendant un encaissement, rétabli -> « en attente » puis « confirmé », sans doublon.
// F7 : clôture avec des opérations en attente -> refusée (ici : la file le dit ; l'écran qui l'applique est testé dans le navigateur).
// Aussi : réponse perdue APRÈS l'enregistrement, rechargement de la page, ordre, refus, connexion expirée, erreurs passagères, stockage plein.
import { admin, T, bilan, creerUtilisateur, creerBar as creerBarDepart, randomUUID } from './base-lib.mjs'
import { clientSimule } from './base-client-simule.mjs'
import * as M from './store.bundle.mjs'
import { jouer } from './fuzz.mjs'

const pause = (ms = 5) => new Promise((r) => setTimeout(r, ms))
const calme = async (s) => { for (let i = 0; i < 400; i++) { if (!s.etat().enCours) { await pause(); if (!s.etat().enCours) return } else await pause() } throw new Error('la file ne se calme pas') }
const memoire = () => { const m = new Map(); let plein = false; return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (plein) throw new Error('quota'); m.set(k, v) }, removeItem: (k) => m.delete(k), m, remplir: (b) => { plein = b } } }
// minuteur sous contrôle : on décide quand le « nouvel essai » a lieu
const horloge = () => { const h = { fns: [], delais: [] }; h.planifier = (fn, ms) => { h.fns.push(fn); h.delais.push(ms); return h.fns.length }; h.annuler = () => {}; h.passer = async () => { const fn = h.fns.shift(); if (fn) await fn() }; return h }
// la base enregistre, puis la réponse se perd en chemin
function avecReponsePerdue(client) {
  const regle = { actif: false }
  const w = { simulation: client.simulation, rpc: client.rpc.bind(client), from(t) { const b = client.from(t); if (t !== 'operation') return b; const ins = b.insert.bind(b); b.insert = async (l) => { const r = await ins(l); if (regle.actif) throw new TypeError('Failed to fetch'); return r }; return b } }
  return { client: w, regle }
}
const compte = async (bar) => Number((await admin('select count(*) n from public.operation where etablissement_id = $1', [bar])).rows[0].n)
const ordre = async (bar) => (await admin('select id from public.operation where etablissement_id = $1 order by seq', [bar])).rows.map((r) => r.id)

const A = await creerUtilisateur('gerantSynchro')
const cA = clientSimule(A)
// bars de départ créés directement (la limite de 5 bars par compte est testée à part, dans base-durcissement)
const creerBar = (nom) => creerBarDepart(A, nom)
const nouvelleFile = (bar, { client = cA, stockage = memoire(), cle = `file-${bar}`, hor = horloge(), envoyerSur } = {}) => {
  const depot = M.creerDepotSupabase({ client, etablissementId: bar })
  const evts = []
  const sync = M.creerSynchro({ envoyer: envoyerSur || ((op) => depot.envoyer(op)), stockage, cle, planifier: hor.planifier, annuler: hor.annuler, surChangement: (e) => evts.push(e) })
  return { sync, stockage, cle, hor, evts, depot }
}
const LE0 = Date.UTC(2026, 11, 4, 20, 0)
let N = 0
const geste = (e, g) => { const a = { heure: '21:00', opId: randomUUID(), le: LE0 + ++N * 1000, ...g }; const apres = M.reducteur(e, a); return { etat: apres, op: M.versOperation(e, apres, a) } }
const cinqOps = () => { let e = M.etatVide('Synchro'); const ops = []; for (const g of [{ type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' }, { type: 'CAISSE_FOND', montant: 50000 }, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 3 }, { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 2000, caisse: true }, { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 1500, caisse: false }]) { const r = geste(e, g); e = r.etat; if (r.op) ops.push(r.op) } return ops }

// ---------- S1 : ordre et file vide ----------
{
  const bar = await creerBar('S1'); const f = nouvelleFile(bar); const ops = cinqOps()
  for (const o of ops) f.sync.ajouter(o)
  await calme(f.sync)
  const e = f.sync.etat()
  T('S1', 'Cinq opérations ajoutées d’un coup partent dans l’ordre, la file se vide', '5 lignes dans la base, même ordre, file vide, rien hors ligne', `${await compte(bar)} lignes, ordre ${JSON.stringify((await ordre(bar)).join()) === JSON.stringify(ops.map((o) => o.id).join())}, en attente=${e.nbEnAttente}, hors ligne=${e.horsLigne}`, (await compte(bar)) === 5 && (await ordre(bar)).join() === ops.map((o) => o.id).join() && e.nbEnAttente === 0 && !e.horsLigne)
}

// ---------- S2 / F6 : réseau coupé avant l'envoi, puis rétabli ----------
{
  const bar = await creerBar('S2'); const f = nouvelleFile(bar); const [o1, o2] = cinqOps()
  cA.simulation.coupure = true
  f.sync.ajouter(o1); await calme(f.sync)
  const pendant = f.sync.etat(); const nbPendant = await compte(bar)
  const delai1 = f.hor.delais[0]
  const ecrit = JSON.parse(f.stockage.getItem(f.cle)).file.map((x) => x.id)
  cA.simulation.coupure = false
  await f.hor.passer(); await calme(f.sync)
  const apres = f.sync.etat()
  T('S2', 'F6 : coupure pendant l’encaissement, puis réseau rétabli', 'en attente et gardée sur le téléphone, puis confirmée, une seule ligne', `pendant : en attente=${pendant.nbEnAttente} hors ligne=${pendant.horsLigne} base=${nbPendant} stockage=${ecrit.length} ; après : en attente=${apres.nbEnAttente} hors ligne=${apres.horsLigne} base=${await compte(bar)}`, pendant.nbEnAttente === 1 && pendant.horsLigne && nbPendant === 0 && ecrit.length === 1 && ecrit[0] === o1.id && apres.nbEnAttente === 0 && !apres.horsLigne && (await compte(bar)) === 1 && delai1 === 2000)
  // un nouvel essai ne part qu'une fois, délais croissants
  cA.simulation.coupure = true
  f.sync.ajouter(o2); await calme(f.sync); await f.hor.passer(); await calme(f.sync); await f.hor.passer(); await calme(f.sync)
  cA.simulation.coupure = false
  T('S2b', 'Les nouveaux essais s’espacent (2 s, 4 s, 8 s...) et s’arrêtent à 60 s', 'délais croissants', JSON.stringify(f.hor.delais.slice(1)), f.hor.delais.slice(1).length >= 3 && f.hor.delais[1] === 2000 && f.hor.delais[2] === 4000 && f.hor.delais[3] === 8000)
  await f.sync.reprendre(); await calme(f.sync)
  T('S2c', 'À l’appel de « reprendre » (retour du réseau), tout part', 'file vide, 2 lignes', `en attente=${f.sync.etat().nbEnAttente}, base=${await compte(bar)}`, f.sync.etat().nbEnAttente === 0 && (await compte(bar)) === 2)
}

// ---------- S3 : la base a enregistré, mais la réponse s'est perdue ----------
{
  const bar = await creerBar('S3'); const { client, regle } = avecReponsePerdue(cA); const f = nouvelleFile(bar, { client }); const [o1] = cinqOps()
  regle.actif = true
  f.sync.ajouter(o1); await calme(f.sync)
  const entre = { enAttente: f.sync.etat().nbEnAttente, base: await compte(bar) }
  regle.actif = false
  await f.hor.passer(); await calme(f.sync)
  T('S3', 'Réponse perdue après l’enregistrement : le renvoi ne crée pas de doublon', 'la ligne est en base une seule fois, la file se vide', `avant renvoi : en attente=${entre.enAttente} base=${entre.base} ; après : en attente=${f.sync.etat().nbEnAttente} base=${await compte(bar)}`, entre.enAttente === 1 && entre.base === 1 && f.sync.etat().nbEnAttente === 0 && (await compte(bar)) === 1)
}

// ---------- S4 : la page est fermée avec des opérations en attente, puis rouverte ----------
{
  const bar = await creerBar('S4'); const stockage = memoire(); const ops = cinqOps()
  const f1 = nouvelleFile(bar, { stockage }); cA.simulation.coupure = true
  for (const o of ops.slice(0, 3)) f1.sync.ajouter(o)
  await calme(f1.sync); f1.sync.arreter() // « on ferme la page » : plus aucun minuteur
  cA.simulation.coupure = false
  const f2 = nouvelleFile(bar, { stockage }) // « on rouvre la page » : même stockage, nouvelle file
  const relues = f2.sync.etat().nbEnAttente
  f2.sync.ajouter(ops[3])
  await calme(f2.sync)
  T('S4', 'Page fermée avec des opérations en attente, puis rouverte : rien n’est perdu', '3 relues dans le téléphone, puis toutes envoyées dans l’ordre', `relues=${relues}, base=${await compte(bar)}, ordre ok=${(await ordre(bar)).join() === ops.slice(0, 4).map((o) => o.id).join()}, en attente=${f2.sync.etat().nbEnAttente}`, relues === 3 && (await compte(bar)) === 4 && (await ordre(bar)).join() === ops.slice(0, 4).map((o) => o.id).join() && f2.sync.etat().nbEnAttente === 0)
  // même ouverture alors que tout est déjà parti : aucune ligne en trop
  const f3 = nouvelleFile(bar, { stockage }); await f3.sync.reprendre(); await calme(f3.sync)
  T('S4b', 'Rouvrir quand tout est parti n’ajoute rien', 'toujours 4 lignes', `${await compte(bar)}`, (await compte(bar)) === 4)
}

// ---------- S5 / F7 : clôturer avec des opérations en attente ----------
{
  const bar = await creerBar('S5'); const f = nouvelleFile(bar); const [o1] = cinqOps()
  const avant = f.sync.peutCloturer()
  cA.simulation.coupure = true; f.sync.ajouter(o1); await calme(f.sync)
  const pendant = f.sync.peutCloturer()
  cA.simulation.coupure = false; await f.sync.reprendre(); await calme(f.sync)
  const apres = f.sync.peutCloturer()
  T('S5', 'F7 : la clôture est refusée tant que des opérations attendent, avec un message', 'ok / refusé avec message / ok', `${avant.ok} / ${pendant.ok} « ${pendant.raison} » / ${apres.ok}`, avant.ok && !pendant.ok && /attend/.test(pendant.raison || '') && apres.ok)
}

// ---------- S6 : la base refuse ----------
{
  let choix = null
  for (let seed = 7001; seed <= 7012 && !choix; seed++) { // graines à part : les identifiants des autres tests de la même base ne doivent pas se retrouver ici
    const { trace } = jouer(seed, { trace: [], nom: 'R' })
    const i = trace.findIndex((x) => x.type === 'CLOTURER' && x.attendu === 'accepte')
    if (i < 0) continue
    const j = trace.findIndex((x, n) => n > i && x.attendu !== 'accepte'); const k = trace.findIndex((x, n) => n > i && x.attendu === 'accepte')
    if (j > i && k > j) choix = { avant: trace.slice(0, i + 1).filter((x) => x.attendu === 'accepte'), refuse: trace[j], suite: trace[k] }
  }
  const bar = await creerBar('S6')
  const telephone2 = M.creerDepotSupabase({ client: cA, etablissementId: bar })
  const vus = new Set()
  for (const x of choix.avant.filter((y) => !vus.has(y.op.id) && vus.add(y.op.id))) { const r = await telephone2.envoyer(x.op); if (r.statut !== 'enregistree') throw new Error(`préparation : ${r.statut} ${r.raison}`) }
  const f = nouvelleFile(bar)
  f.sync.ajouter(choix.refuse.op); f.sync.ajouter(choix.suite.op); await calme(f.sync)
  const e = f.sync.etat()
  T('S6', 'La base refuse (journée clôturée ailleurs) : l’opération sort de la file avec sa raison, la suivante part', `refus « soiree_cloturee » pour ${choix.refuse.type}, suivante (${choix.suite.type}) enregistrée, file vide`, `refus=${JSON.stringify(e.refus.map((r) => [r.type, r.raison]))}, en attente=${e.nbEnAttente}, base=${await compte(bar)} (préparation ${choix.avant.length} + 1)`, e.refus.length === 1 && e.refus[0].raison === 'soiree_cloturee' && e.refus[0].type === choix.refuse.type && e.nbEnAttente === 0 && (await compte(bar)) === choix.avant.length + 1 && !e.horsLigne)
}

// ---------- S7 : la connexion a expiré ----------
{
  const bar = await creerBar('S7'); let mode = 'expire'; const [o1] = cinqOps(); const f0 = nouvelleFile(bar)
  const f = nouvelleFile(bar, { envoyerSur: (op) => (mode === 'expire' ? Promise.resolve({ statut: 'refusee', raison: 'JWT expired', code: 'PGRST301', texte: 'x' }) : f0.depot.envoyer(op)) })
  f.sync.ajouter(o1); await calme(f.sync)
  const e1 = f.sync.etat()
  mode = 'ok'; await f.sync.reprendre(); await calme(f.sync)
  T('S7', 'Connexion expirée : l’opération n’est PAS jetée, la file demande de se reconnecter, puis envoie', 'connexion requise, rien perdu, puis 1 ligne', `connexion requise=${e1.connexionRequise} en attente=${e1.nbEnAttente} refus=${e1.refus.length} ; après : en attente=${f.sync.etat().nbEnAttente} base=${await compte(bar)}`, e1.connexionRequise && e1.nbEnAttente === 1 && e1.refus.length === 0 && f.sync.etat().nbEnAttente === 0 && (await compte(bar)) === 1)
}

// ---------- S8 : erreur passagère de la base (délai dépassé) ----------
{
  const bar = await creerBar('S8'); let n = 0; const [o1] = cinqOps(); const f0 = nouvelleFile(bar)
  const f = nouvelleFile(bar, { envoyerSur: (op) => (n++ < 2 ? Promise.resolve({ statut: 'refusee', raison: 'canceling statement due to statement timeout', code: '57014', texte: 'x' }) : f0.depot.envoyer(op)) })
  f.sync.ajouter(o1); await calme(f.sync); await f.hor.passer(); await calme(f.sync); await f.hor.passer(); await calme(f.sync)
  T('S8', 'Erreur passagère (57014) : réessayée, jamais jetée', '2 échecs puis succès, aucun refus enregistré', `tentatives=${n}, refus=${f.sync.etat().refus.length}, en attente=${f.sync.etat().nbEnAttente}, base=${await compte(bar)}`, n === 3 && f.sync.etat().refus.length === 0 && f.sync.etat().nbEnAttente === 0 && (await compte(bar)) === 1)
}

// ---------- S9 : le téléphone n'a plus de place ----------
{
  const bar = await creerBar('S9'); const st = memoire(); const f = nouvelleFile(bar, { stockage: st }); const ops = cinqOps()
  st.remplir(true); f.sync.ajouter(ops[0]); await calme(f.sync)
  const e = f.sync.etat()
  T('S9', 'Stockage du téléphone plein : l’envoi continue et on le sait', 'stockageOk=false, mais la ligne part quand même', `stockageOk=${e.stockageOk}, base=${await compte(bar)}`, e.stockageOk === false && (await compte(bar)) === 1)
}

// ---------- S10 : contenu du stockage abîmé ----------
{
  const bar = await creerBar('S10'); const st = memoire(); st.setItem(`file-${bar}`, '{pas du json')
  const f = nouvelleFile(bar, { stockage: st })
  T('S10', 'Stockage abîmé : file vide, copie de l’abîmé gardée à côté', 'file vide, copie présente', `en attente=${f.sync.etat().nbEnAttente}, copie=${st.getItem(`file-${bar}-abimee`)}`, f.sync.etat().nbEnAttente === 0 && st.getItem(`file-${bar}-abimee`) === '{pas du json')
}

// ---------- S11 : une opération ajoutée deux fois (double appui) n'est qu'une opération ----------
{
  const bar = await creerBar('S11'); const f = nouvelleFile(bar); const [o1] = cinqOps()
  cA.simulation.coupure = true; f.sync.ajouter(o1); f.sync.ajouter(o1); await calme(f.sync)
  const n = f.sync.etat().nbEnAttente
  cA.simulation.coupure = false; await f.sync.reprendre(); await calme(f.sync)
  T('S11', 'Même opération ajoutée deux fois : une seule dans la file, une seule dans la base', '1 puis 1', `${n} puis ${await compte(bar)}`, n === 1 && (await compte(bar)) === 1)
}

// ---------- S12 : requête partie SANS compte (session perdue) : « permission denied for table operation » ----------
{
  const bar = await creerBar('S12'); let mode = 'visiteur'; const [o1, o2] = cinqOps(); const f0 = nouvelleFile(bar)
  const f = nouvelleFile(bar, { envoyerSur: (op) => (mode === 'visiteur' ? Promise.resolve({ statut: 'refusee', raison: 'permission denied for table operation', code: '42501', texte: 'x' }) : f0.depot.envoyer(op)) })
  f.sync.ajouter(o1); f.sync.ajouter(o2); await calme(f.sync)
  const e1 = f.sync.etat()
  mode = 'ok'; await f.sync.reprendre(); await calme(f.sync)
  T('S12', 'Requête envoyée sans compte connecté (« permission denied for table operation ») : rien n\u2019est jeté, on demande de se reconnecter, puis tout part dans l\u2019ordre', 'connexion requise, 2 en attente, 0 refus, puis 2 lignes', `connexion requise=${e1.connexionRequise} en attente=${e1.nbEnAttente} refus=${e1.refus.length} ; ensuite en attente=${f.sync.etat().nbEnAttente} base=${await compte(bar)}`, e1.connexionRequise && e1.nbEnAttente === 2 && e1.refus.length === 0 && f.sync.etat().nbEnAttente === 0 && (await compte(bar)) === 2)
}

// ---------- S13 : un vrai refus de droit (code de la base) reste un refus ----------
{
  const bar = await creerBar('S13'); const [o1, o2] = cinqOps(); const f0 = nouvelleFile(bar)
  const f = nouvelleFile(bar, { envoyerSur: (op) => (op.id === o1.id ? Promise.resolve({ statut: 'refusee', raison: 'droit_manquant', code: '42501', texte: 'Tu n\u2019as pas le droit' }) : f0.depot.envoyer(op)) })
  f.sync.ajouter(o1); f.sync.ajouter(o2); await calme(f.sync)
  const e = f.sync.etat()
  T('S13', 'Un vrai refus de droit (« droit_manquant ») sort de la file avec sa raison, la suivante part (pas confondu avec « pas connecté »)', '1 refus, connexion non requise, la suivante enregistrée', `refus=${e.refus.map((r) => r.raison)} connexion requise=${e.connexionRequise} base=${await compte(bar)}`, e.refus.length === 1 && e.refus[0].raison === 'droit_manquant' && !e.connexionRequise && (await compte(bar)) === 1)
}

// ---------- S14 : le message d'un refus « sans compte » parle comme un bar, pas comme une base de données ----------
{
  const m = M.raisonLisible('permission denied for table operation'), v = M.raisonLisible('droit_manquant'), a = M.raisonLisible('truc_inconnu')
  T('S14', 'Refus « permission denied for table operation » : message clair (action à refaire) ; un vrai refus garde son message ; un inconnu reste lisible', 'clair / droit / générique', `${m.slice(0, 40)}… / ${v.slice(0, 25)}… / ${a}`, /Refais-la/.test(m) && !/permission denied/.test(m) && /pas le droit/.test(v) && a === 'La base a refusé : truc_inconnu')
}

// ---------- S15 : bar suspendu par BarPoint : les gestes restent dans le téléphone, puis partent à la réactivation ----------
{
  const bar = await creerBar('S15'); const f = nouvelleFile(bar); const [o1, o2, o3] = cinqOps()
  await admin("update public.etablissement set statut = 'suspendu' where id = $1", [bar])
  f.sync.ajouter(o1); f.sync.ajouter(o2); f.sync.ajouter(o3); await calme(f.sync)
  const pendant = f.sync.etat(); const nbPendant = await compte(bar)
  const gardees = JSON.parse(f.stockage.getItem(f.cle)).file.map((x) => x.id)
  await admin("update public.etablissement set statut = 'actif' where id = $1", [bar])
  await f.hor.passer(); await calme(f.sync)
  const apres = f.sync.etat()
  T('S15', 'Bar suspendu : 3 gestes tapés restent en attente sur le téléphone (aucun jeté, aucun refus affiché), puis partent dans l’ordre dès la réactivation', 'pendant : 3 en attente, 0 refus, 0 en base, 3 gardées ; après : 0 en attente, 3 en base, même ordre', `pendant : ${pendant.nbEnAttente} en attente, ${pendant.refus.length} refus, ${nbPendant} en base, ${gardees.length} gardées ; après : ${apres.nbEnAttente} en attente, ${await compte(bar)} en base, ordre ok=${(await ordre(bar)).join() === [o1, o2, o3].map((o) => o.id).join()}`, pendant.nbEnAttente === 3 && pendant.refus.length === 0 && nbPendant === 0 && gardees.length === 3 && apres.nbEnAttente === 0 && (await compte(bar)) === 3 && (await ordre(bar)).join() === [o1, o2, o3].map((o) => o.id).join())
}

process.exit(bilan('base-synchro') ? 0 : 1)
