// L'adaptateur depotSupabase, avec un client simulé branché sur le vrai PostgreSQL local.
// F3 (recharger la page), F4 (autre téléphone), F5/F10 (doublons), pagination au-delà de 1000, refus, coupure puis renvoi sans doublon.
// NON testé : la vraie bibliothèque supabase-js, le vrai réseau, la vraie authentification.
import { pool, req, admin, T, bilan, creerUtilisateur, ajouterMembre, randomUUID, donnerCode } from './base-lib.mjs'
import { clientSimule } from './base-client-simule.mjs'
import * as M from './store.bundle.mjs'

const stable = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((c) => [c, v[c]])) : v))
const memeEtat = (a, b) => stable(M.sansEcran(a)) === stable(M.sansEcran(b))
let N = 0
const LE0 = Date.UTC(2026, 11, 3, 20, 0)
// un geste de l'appareil : appliqué tout de suite en local, puis envoyé s'il doit être gardé
async function faire(depot, e, geste) {
  const act = { heure: '21:00', opId: randomUUID(), le: LE0 + ++N * 1000, ...geste }
  const { apres, operation } = depot.appliquer(e, act)
  const envoi = operation ? await depot.envoyer(operation) : null
  return { etat: apres, envoi, operation }
}
const suite = async (depot, e, gestes) => { const envois = []; for (const g of gestes) { const r = await faire(depot, e, typeof g === 'function' ? g(e) : g); e = r.etat; if (r.envoi) envois.push(r.envoi.statut) } return { etat: e, envois } }

const A = await creerUtilisateur('gerant'), S = await creerUtilisateur('serveur'), X = await creerUtilisateur('autre')
const client1 = clientSimule(A)
await donnerCode(A)
const barId = await M.creerDepotSupabase({ client: client1, etablissementId: 'x' }).creerEtablissement('Chez Maman', 'Bar-Restau')
await admin('update public.etablissement set carte_vide = false where id = $1', [barId]) // ces tests jouent avec la carte d'exemple (la carte vide a son propre fichier : base-carte-vide)
await ajouterMembre(S, barId, 'serveur')

// ---------- un bar neuf, puis une journée jouée sur le téléphone 1 ----------
const tel1 = M.creerDepotSupabase({ client: client1, etablissementId: barId })
let { etat: e1 } = await tel1.charger()
T('A0', 'Bar neuf relu depuis la base', 'état vide au nom du bar, 0 opération', `nom=${e1.nomBar} serveurs=${e1.serveurs.length}`, e1.nomBar === 'Chez Maman' && e1.serveurs.length === 0 && e1.reel === true)

const soiree = await suite(tel1, e1, [
  { type: 'AJOUTER_SERVEUR', nom: 'Jean', role: 'serveur' },
  { type: 'CAISSE_FOND', montant: 50000 },
  { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 3 },
  (e) => ({ type: 'CHOISIR_SERVEUR', id: e.serveurs[0].id }),
  { type: 'SET_QTE', id: 'beninoise', qte: 4 },
  { type: 'SET_TABLE', table: 'Table 5' },
  { type: 'PRISE' },
  (e) => ({ type: 'ENCAISSER_COMMANDE', id: e.journal[0].id, paiementId: 'especes' }),
  { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 2000, caisse: true },
  (e) => ({ type: 'CHOISIR_SERVEUR', id: e.serveurs[0].id }),
  { type: 'SET_QTE', id: 'beninoise', qte: 2 },        // brouillon : jamais envoyé
])
e1 = soiree.etat
T('A1', 'Une journée jouée : seuls les gestes qui comptent partent à la base', '7 envoyés (serveur, fond de caisse, casiers, prise, encaissement, dépense) + 0 pour les gestes d’écran', `${soiree.envois.length} envoyés : ${soiree.envois.join(',')}`, soiree.envois.length === 6 && soiree.envois.every((s) => s === 'enregistree'))
const brut = Number((await admin('select count(*) n from public.operation where etablissement_id = $1', [barId])).rows[0].n)
T('A1b', 'La base contient exactement ces opérations', '6 lignes', `${brut} lignes`, brut === 6)

// ---------- F3 : recharger la page en pleine journée ----------
{
  const neuf = M.creerDepotSupabase({ client: client1, etablissementId: barId })
  const { etat, nbOperations } = await neuf.charger()
  T('F3', 'Recharger la page en pleine journée', 'même état (hors brouillon d’écran), 6 opérations, aucune en double', `identique=${memeEtat(e1, etat)} opérations=${nbOperations} brouillon perdu=${JSON.stringify(etat.panier)}`, memeEtat(e1, etat) && nbOperations === 6 && Object.keys(etat.panier).length === 0 && Object.keys(e1.panier).length === 1)
  T('F3b', 'La vente relue est complète (ticket payé, tiroir, stock)', '1 ticket payé 2 800 FCFA ; tiroir = 50 000 - 2 000 = 48 000 (les espèces du serveur n’y entrent qu’à sa remise) ; stock béninoise 32', `ticket=${etat.journal[0].statut}/${etat.journal[0].total} tiroir=${M.detailCaisse(etat).attendu} stock=${M.resteDe(etat, 'beninoise')}`, etat.journal.length === 1 && etat.journal[0].statut === 'payee' && etat.journal[0].total === 2800 && M.detailCaisse(etat).attendu === 48000 && M.resteDe(etat, 'beninoise') === 32)
}

// ---------- F4 : un autre téléphone, même compte ----------
{
  const tel2 = M.creerDepotSupabase({ client: clientSimule(A), etablissementId: barId })
  const { etat } = await tel2.charger()
  T('F4', 'Ouvrir sur un autre téléphone avec le même compte', 'même état que le téléphone 1', `identique=${memeEtat(e1, etat)}`, memeEtat(e1, etat))
  // le téléphone 2 joue à son tour, le téléphone 1 se remet à jour
  const r = await faire(tel2, etat, { type: 'AJOUTER_DEPENSE', label: 'Gaz', montant: 1500, caisse: true })
  const maj = await tel1.charger()
  T('F4b', 'Ce que fait le téléphone 2 apparaît sur le téléphone 1 au rechargement', '2 dépenses vues', `statut=${r.envoi.statut} dépenses=${maj.etat.depenses.length}`, r.envoi.statut === 'enregistree' && maj.etat.depenses.length === 2)
  e1 = maj.etat
}

// ---------- F5 / F10 par l'adaptateur : même opération depuis deux téléphones ----------
{
  const tel2 = M.creerDepotSupabase({ client: clientSimule(A), etablissementId: barId })
  const act = { heure: '22:00', opId: randomUUID(), le: LE0 + 99999, type: 'AJOUTER_DEPENSE', label: 'Sel', montant: 700, caisse: false }
  const { apres, operation } = tel1.appliquer(e1, act)
  const [r1, r2, r3] = await Promise.all([tel1.envoyer(operation), tel2.envoyer(operation), tel1.envoyer(operation)])
  const statuts = [r1.statut, r2.statut, r3.statut].sort()
  const n = Number((await admin('select count(*) n from public.operation where id = $1', [act.opId])).rows[0].n)
  T('F5b', 'La même opération envoyée 3 fois (2 téléphones + un renvoi)', '1 « enregistree », 2 « deja_enregistree », 1 ligne', `${statuts.join(',')} lignes=${n}`, statuts.join(',') === 'deja_enregistree,deja_enregistree,enregistree' && n === 1)
  e1 = apres
}

// ---------- Refus : le gérant garde la main, le serveur non ----------
{
  const telS = M.creerDepotSupabase({ client: clientSimule(S), etablissementId: barId })
  const r = await telS.envoyer({ id: randomUUID(), type: 'CLOTURER', charge: { heure: '23:00' }, saisi_le: new Date().toISOString() })
  T('A2', 'Un compte serveur envoie « clôturer » par l’adaptateur', 'refusee, raison « reserve_au_gerant », texte lisible', `${r.statut} ${r.raison} « ${r.texte} »`, r.statut === 'refusee' && r.raison === 'reserve_au_gerant' && /réservée au gérant/.test(r.texte))
  const lecture = await telS.charger().then(() => 'LU', (e) => e.message)
  T('A2b', 'Un compte serveur ne peut pas ouvrir le bar (V1) : erreur claire, pas un bar vide', 'lecture_reservee_au_gerant', lecture, lecture === 'lecture_reservee_au_gerant')
  const telX = M.creerDepotSupabase({ client: clientSimule(X), etablissementId: barId })
  const lectureX = await telX.charger().then(() => 'LU', (e) => e.message)
  const envoiX = await telX.envoyer({ id: randomUUID(), type: 'AJOUTER_DEPENSE', charge: {}, saisi_le: new Date().toISOString() })
  T('A2c', 'Un compte qui n’est pas membre ne lit rien et n’écrit rien', 'bar_introuvable ; refusee pas_membre', `${lectureX} ; ${envoiX.statut} ${envoiX.raison}`, lectureX === 'bar_introuvable' && envoiX.statut === 'refusee' && envoiX.raison === 'pas_membre')
}

// ---------- Coupure de réseau puis renvoi : jamais de doublon (ce n'est PAS la file d'attente de la phase 3) ----------
{
  const c = clientSimule(A); const tel = M.creerDepotSupabase({ client: c, etablissementId: barId })
  const act = { heure: '22:30', opId: randomUUID(), le: LE0 + 150000, type: 'AJOUTER_DEPENSE', label: 'Citron', montant: 300, caisse: false }
  const { operation } = tel.appliquer(e1, act)
  c.simulation.coupure = true
  const coupe = await tel.envoyer(operation)
  c.simulation.coupure = false
  const aucune = Number((await admin('select count(*) n from public.operation where id = $1', [act.opId])).rows[0].n)
  const renvoi = await tel.envoyer(operation)
  const renvoi2 = await tel.envoyer(operation)
  const n = Number((await admin('select count(*) n from public.operation where id = $1', [act.opId])).rows[0].n)
  T('A3', 'Réseau coupé pendant l’envoi, puis rétabli, même ligne renvoyée', 'injoignable ; 0 ligne ; renvoi « enregistree » ; re-renvoi « deja_enregistree » ; 1 ligne', `${coupe.statut} ; ${aucune} ; ${renvoi.statut} ; ${renvoi2.statut} ; ${n}`, coupe.statut === 'injoignable' && aucune === 0 && renvoi.statut === 'enregistree' && renvoi2.statut === 'deja_enregistree' && n === 1)
  const lectureCoupee = await (async () => { c.simulation.coupure = true; try { return await tel.charger().then(() => 'LU', (e) => e.message) } finally { c.simulation.coupure = false } })()
  T('A3b', 'Lecture pendant une coupure : une erreur claire, pas un état vide', 'erreur (pas d’état inventé)', lectureCoupee, lectureCoupee !== 'LU')
}

// ---------- Deux téléphones, une clôture : le retardataire est refusé, puis se remet d'accord ----------
{
  const t1 = M.creerDepotSupabase({ client: clientSimule(A), etablissementId: barId })
  const t2 = M.creerDepotSupabase({ client: clientSimule(A), etablissementId: barId })
  let { etat: a } = await t1.charger(); let { etat: b } = await t2.charger()
  const cl = await faire(t1, a, { type: 'CLOTURER' })
  a = cl.etat
  const retard = await faire(t2, b, { type: 'AJOUTER_DEPENSE', label: 'Trop tard', montant: 500, caisse: true })   // t2 ne sait pas encore
  T('F8l', 'Téléphone 2 note une dépense après que le téléphone 1 a clôturé', 'clôture acceptée ; la dépense est acceptée en local puis REFUSÉE par la base « soiree_cloturee » avec un texte lisible', `${cl.envoi.statut} ; local=${retard.etat.depenses.length} dépenses ; base=${retard.envoi.statut}/${retard.envoi.raison} « ${retard.envoi.texte} »`, cl.envoi.statut === 'enregistree' && retard.envoi.statut === 'refusee' && retard.envoi.raison === 'soiree_cloturee' && /clôturée/.test(retard.envoi.texte))
  const maj = await t2.charger()
  T('F8m', 'Après le refus, recharger depuis la base remet le téléphone 2 d’accord (la dépense refusée disparaît)', 'état clôturé, sans la dépense', `clôturée=${maj.etat.cloture} dépenses=${maj.etat.depenses.length} identique au tél. 1=${memeEtat(a, maj.etat)}`, maj.etat.cloture === true && memeEtat(a, maj.etat) && !maj.etat.depenses.some((d) => d.label === 'Trop tard'))
}

// ---------- Le statut du bar décidé par BarPoint (essai, actif, suspendu, résilié) ----------
{
  const lire = async (client) => M.creerDepotSupabase({ client, etablissementId: barId }).charger()
  const neuf = await lire(clientSimule(A))
  await admin("update public.etablissement set statut = 'suspendu' where id = $1", [barId])
  const susp = await lire(clientSimule(A))
  await admin("update public.etablissement set statut = 'actif' where id = $1", [barId])
  const actif = await lire(clientSimule(A))
  // une base pas encore à jour (colonne absente) ou en erreur : le bar s'ouvre quand même, statut inconnu
  const c2 = clientSimule(A); const from = c2.from.bind(c2)
  c2.from = (t) => { const b = from(t); if (t === 'etablissement') { const sel = b.select.bind(b); b.select = (cols) => { if (/^statut/.test(cols)) throw new Error('colonne absente'); return sel(cols) } } return b }
  const sans = await lire(c2)
  T('A5', 'Le statut du bar est lu avec le journal, et son absence n’empêche jamais d’ouvrir le bar', 'essai ; suspendu ; actif ; inconnu (null) avec le journal intact', `${neuf.statutBar} ; ${susp.statutBar} ; ${actif.statutBar} ; ${sans.statutBar}/${sans.nbOperations} opérations`, neuf.statutBar === 'essai' && Math.round((new Date(neuf.essaiFin) - Date.now()) / 86400000) === 30 && susp.statutBar === 'suspendu' && actif.statutBar === 'actif' && sans.statutBar === null && sans.nbOperations === neuf.nbOperations && susp.nbOperations === neuf.nbOperations)
}

// ---------- Un long journal : plus de 1000 lignes (limite de Supabase) ----------
{
  const A = await creerUtilisateur('gros')   // un compte = un bar : le gros bar a son propre compte
  await donnerCode(A)
  const bar2 = await M.creerDepotSupabase({ client: clientSimule(A), etablissementId: 'x' }).creerEtablissement('Gros bar', '')
  await admin('update public.etablissement set carte_vide = false where id = $1', [bar2])
  const ins = await req(A, "insert into public.operation (id, etablissement_id, type, charge, saisi_le) select gen_random_uuid(), $1, 'AJOUTER_CASIERS', jsonb_build_object('id', 'beninoise', 'casiers', 1, 'heure', '21:00'), now() from generate_series(1, 2350)", [bar2])
  const c = clientSimule(A)
  const tel = M.creerDepotSupabase({ client: c, etablissementId: bar2 })
  const { etat, nbOperations, pages } = await tel.charger()
  const sans = await c.from('operation').select('id').eq('etablissement_id', bar2).range(0, 5000)
  T('A4', 'Journal de 2 350 opérations : la limite de 1 000 lignes par requête ne fait rien perdre', '3 pages, 2 350 opérations, stock = 2 350 casiers (28 200 bouteilles)', `insertion=${ins.error ? ins.error.message : 'ok'} pages=${pages} opérations=${nbOperations} stock=${M.resteDe(etat, 'beninoise')} (une lecture naïve ne rend que ${sans.data.length} lignes)`, !ins.error && pages === 3 && nbOperations === 2350 && M.resteDe(etat, 'beninoise') === 2350 * 12 && sans.data.length === 1000)
}

await pool.end()
process.exit(bilan('base-adapter') ? 0 : 1)
