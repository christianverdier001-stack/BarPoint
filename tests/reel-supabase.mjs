// TEST RÉEL contre le vrai projet Supabase : vraie bibliothèque supabase-js, vraie authentification, vraies règles d'accès.
// Il crée des comptes et des bars de TEST dans la vraie base (noms « test-barpoint-... »). Le journal ne peut pas être effacé :
// ces lignes restent, à supprimer à la main dans Supabase (Authentication > Users). Seule la clé PUBLIQUE est utilisée, jamais la clé secrète.
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { T, bilan } from './base-lib.mjs'
import * as M from './store.bundle.mjs'
import { jouer } from './fuzz.mjs'

const URL = process.env.SUPABASE_URL || 'https://pjugenjfdrsdnwdflcch.supabase.co'
const CLE = process.env.SUPABASE_KEY || 'proxy-injected'   // l'environnement remplace l'en-tête « apikey » par la vraie clé publique
const stable = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((c) => [c, v[c]])) : v))
// sans compte connecté, supabase-js envoie aussi la clé dans « Authorization » : on retire cette copie bidon, on garde « apikey »
const sansBearerBidon = (input, init = {}) => { const h = new Headers(init.headers); if (h.get('Authorization') === `Bearer ${CLE}`) h.delete('Authorization'); return fetch(input, { ...init, headers: h }) }
const nouveauClient = () => createClient(URL, CLE, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: sansBearerBidon } })

// 0. Sécurité : on ne crée aucun compte si la confirmation par e-mail est active (elle enverrait de vrais mails)
const reglages = await (await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: CLE } })).json()
if (!reglages.mailer_autoconfirm) {
  console.log('ARRÊT : « Confirm email » est encore activé dans Supabase (Authentication, Providers, Email). Aucun compte créé, aucun mail envoyé.')
  process.exit(2)
}

const suffixe = Date.now().toString(36)
const mdp = `${randomUUID()}Aa1!`
async function inscrire(role) {
  const c = nouveauClient()
  for (const domaine of ['example.com', 'mailinator.com']) {
    const email = `test-barpoint-${role}-${suffixe}@${domaine}`
    const r = await c.auth.signUp({ email, password: mdp })
    if (!r.error && r.data.session) return { c, email, id: r.data.user.id }
    console.log(`   inscription ${email} : ${r.error ? r.error.message : 'pas de session'}`)
  }
  return null
}

// 1. Un visiteur sans compte
const anon = nouveauClient()
const lect = await anon.from('operation').select('id').limit(1)
T('R1', 'Sans compte : lecture du journal refusée', 'erreur 42501', `${lect.error?.code} ${lect.error?.message}`, lect.error?.code === '42501')
const ecr = await anon.from('operation').insert({ id: randomUUID(), etablissement_id: randomUUID(), type: 'REMISE', charge: {}, saisi_le: new Date().toISOString() })
T('R2', 'Sans compte : écriture refusée', 'erreur, rien écrit', `${ecr.error?.code} ${ecr.error?.message}`, !!ecr.error)

// 2. Le gérant s'inscrit, crée un bar
const G = await inscrire('gerant')
T('R3', 'Inscription d’un compte (vraie authentification)', 'une session valide', G ? G.email : 'impossible', !!G)
if (!G) { bilan('reel-supabase'); process.exit(1) }
const depotG0 = M.creerDepotSupabase({ client: G.c, etablissementId: 'x' })
// ouvrir un bar demande un code d'ouverture du fondateur : donne-le dans CODE_OUVERTURE (un code de test, voir tests/codes-reel.mjs)
if (process.env.CODE_OUVERTURE) await G.c.rpc('utiliser_code_ouverture', { p_code: process.env.CODE_OUVERTURE })
const barId = await depotG0.creerEtablissement(`test-barpoint-${suffixe}`, 'Test')
T('R4', 'Le gérant crée un bar (fonction creer_etablissement)', 'un identifiant de bar', String(barId), typeof barId === 'string' && barId.length === 36)
const tel = M.creerDepotSupabase({ client: G.c, etablissementId: barId })
const neuf = await tel.charger()
T('R5', 'Bar neuf relu', 'état vide au nom du bar, 0 opération', `nom=${neuf.etat.nomBar} ops=${neuf.nbOperations}`, neuf.etat.nomBar === `test-barpoint-${suffixe}` && neuf.nbOperations === 0)

// 3. Une vraie journée simulée, envoyée par le réseau
const { trace } = jouer(3, { trace: [], nom: 'Test' })
const extrait = trace.slice(0, 120)
const faux = [], mauvais = []; const envoyees = []
const t0 = Date.now()
for (const x of extrait) {
  const r = await tel.envoyer(x.op)
  if (x.attendu === 'accepte') { if (r.statut !== 'enregistree') faux.push(`${x.type}: ${r.statut} ${r.raison || ''}`); else envoyees.push(x.op) }
  else if (!(r.statut === 'refusee' && r.raison === 'soiree_cloturee')) mauvais.push(`${x.type}: ${r.statut} ${r.raison || ''}`)
}
const ms = Math.round((Date.now() - t0) / extrait.length)
const refus = extrait.filter((x) => x.attendu !== 'accepte').length
T('R6', `${extrait.length} gestes envoyés au vrai projet`, 'acceptés sauf ceux d’une journée clôturée, refusés pour la bonne raison', `${envoyees.length} acceptés, ${refus} refus attendus, ${faux.length} faux refus, ${mauvais.length} mauvais refus ${[...faux, ...mauvais].slice(0, 2).join(' ; ')} (≈ ${ms} ms par geste depuis ce serveur)`, faux.length === 0 && mauvais.length === 0 && envoyees.length > 20)

// 4. Relire le journal : mêmes lignes, même ordre, même contenu
const lues = []
for (let d = 0; ; d += 1000) {
  const p = await G.c.from('operation').select('id, type, charge, saisi_le, seq').eq('etablissement_id', barId).order('seq', { ascending: true }).range(d, d + 999)
  if (p.error) throw new Error(p.error.message)
  lues.push(...p.data); if (p.data.length < 1000) break
}
const memesIds = lues.length === envoyees.length && lues.every((l, i) => l.id === envoyees[i].id && l.type === envoyees[i].type)
const memeContenu = memesIds && lues.every((l, i) => stable(l.charge) === stable(envoyees[i].charge) && Date.parse(l.saisi_le) === Date.parse(envoyees[i].saisi_le))
const croissant = lues.every((l, i) => i === 0 || Number(l.seq) > Number(lues[i - 1].seq))
T('R7', 'Relire le journal : mêmes lignes, même ordre, même contenu', 'identiques (identifiants, types, charges, heures)', `${lues.length} lignes lues pour ${envoyees.length} envoyées, ordre=${memesIds}, contenu=${memeContenu}, seq croissante=${croissant}`, memesIds && memeContenu && croissant)
const rechargee = await tel.charger()
const attendu = M.rejouer(M.etatVide(`test-barpoint-${suffixe}`), envoyees.map((o) => ({ id: o.id, type: o.type, charge: o.charge, saisi_le: o.saisi_le })))
T('R8', 'Recharger la page : l’état reconstruit est le bon', 'identique à l’état attendu', `${rechargee.nbOperations} opérations rejouées`, stable(M.sansEcran(rechargee.etat)) === stable(M.sansEcran(attendu)))

// 5. Renvoyer, modifier, effacer
const redo = await tel.envoyer(envoyees[0])
const apres = await G.c.from('operation').select('id', { count: 'exact', head: true }).eq('etablissement_id', barId)
T('R9', 'Renvoyer une opération déjà enregistrée', 'deja_enregistree, aucune ligne en plus', `${redo.statut}, ${apres.count} lignes`, redo.statut === 'deja_enregistree' && apres.count === envoyees.length)
const maj = await G.c.from('operation').update({ type: 'REMISE' }).eq('id', envoyees[0].id)
const sup = await G.c.from('operation').delete().eq('id', envoyees[0].id)
const verif = await G.c.from('operation').select('type').eq('id', envoyees[0].id).maybeSingle()
T('R10', 'Même le gérant ne peut ni modifier ni effacer le journal', 'deux refus, ligne intacte', `modifier=${maj.error?.code || 'pas d’erreur'} effacer=${sup.error?.code || 'pas d’erreur'} type=${verif.data?.type}`, !!maj.error && !!sup.error && verif.data?.type === envoyees[0].type)

// 6. Un autre compte, qui n'est membre d'aucun bar
const X = await inscrire('autre')
T('R11', 'Deuxième compte inscrit', 'une session valide', X ? X.email : 'impossible', !!X)
if (X) {
  const lx = await X.c.from('operation').select('id').eq('etablissement_id', barId)
  const bx = await X.c.from('etablissement').select('id').eq('id', barId).maybeSingle()
  const ex = await X.c.from('operation').insert({ id: randomUUID(), etablissement_id: barId, type: 'AJOUTER_SERVEUR', charge: { nom: 'Intrus' }, saisi_le: new Date().toISOString() })
  const telX = M.creerDepotSupabase({ client: X.c, etablissementId: barId })
  let ouvre = 'ouvert'; try { await telX.charger() } catch (e) { ouvre = e.message }
  const total = await G.c.from('operation').select('id', { count: 'exact', head: true }).eq('etablissement_id', barId)
  T('R12', 'Un compte étranger ne voit rien du bar d’un autre', '0 ligne lue, bar invisible, écriture refusée, ouverture refusée', `lu=${lx.data?.length}, bar=${bx.data ? 'VISIBLE' : 'invisible'}, écriture=${ex.error?.message || 'ACCEPTÉE'}, ouverture=${ouvre}`, lx.data?.length === 0 && !bx.data && !!ex.error && ouvre === 'bar_introuvable' && total.count === envoyees.length)
}

// 7. Plus de 1 000 lignes : la lecture page par page, contre la vraie limite du serveur
const GB = await inscrire('gros')   // un compte = un bar : le gros bar a son propre compte
const barB = await M.creerDepotSupabase({ client: GB.c, etablissementId: 'x' }).creerEtablissement(`test-barpoint-gros-${suffixe}`, 'Test')
const modeles = envoyees.filter((o) => !['CLOTURER', 'NOUVELLE_JOURNEE', 'CORRECTION_OUVRIR', 'CORRECTION_FERMER'].includes(o.type)).slice(0, 10)
const lot = Array.from({ length: 1150 }, (_, i) => { const m = modeles[i % modeles.length]; return { id: randomUUID(), etablissement_id: barB, type: m.type, charge: m.charge, saisi_le: new Date(Date.UTC(2026, 11, 4, 20, 0, 0) + i * 1000).toISOString() } })
const ins = await GB.c.from('operation').insert(lot)
const telB = M.creerDepotSupabase({ client: GB.c, etablissementId: barB })
let gros = null; try { gros = await telB.charger() } catch (e) { gros = { erreur: e.message } }
T('R13', '1 150 opérations relues page par page, aucune perdue', '1 150 opérations, 2 pages', ins.error ? `insertion refusée : ${ins.error.message}` : gros.erreur ? gros.erreur : `${gros.nbOperations} opérations, ${gros.pages} pages`, !ins.error && gros.nbOperations === 1150 && gros.pages === 2)

console.log(`\nÀ supprimer à la main dans Supabase (Authentication, Users) : ${[G?.email, X?.email, GB?.email].filter(Boolean).join(', ')}`)
console.log(`Bars de test créés : ${barId}, ${barB}`)
process.exit(bilan('reel-supabase') ? 0 : 1)
