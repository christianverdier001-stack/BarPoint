// Notifications push : abonnements des téléphones, qui doit recevoir quoi, pas de doublon. Sur un vrai PostgreSQL local.
import { pool, admin, req, T, bilan, creerUtilisateur, creerBar, code } from './base-lib.mjs'

const P = await creerUtilisateur('promoteur'), G = await creerUtilisateur('gerant'), C = await creerUtilisateur('caissier'), S = await creerUtilisateur('suspendu'), X = await creerUtilisateur('autre')
const bar = await creerBar(P, 'Bar notifs'), barX = await creerBar(X, 'Bar autre')
const membre = (uid, droits, actif = true) => admin("insert into public.adhesion (utilisateur, etablissement_id, role, droits, actif, libelle, nom) values ($1, $2, 'utilisateur', $3, $4, 'x', 'x')", [uid, bar, droits, actif])
await membre(G, ['caisse', 'stock', 'benefice', 'tiroir'])
await membre(C, ['caisse', 'ardoise', 'momo', 'point'])
await membre(S, ['caisse', 'stock', 'benefice', 'tiroir'], false)

const ep = (nom) => `https://push.exemple.test/${nom}-${'x'.repeat(30)}`
const cle = 'k'.repeat(24), auth = 'a'.repeat(16)
const inscrire = (uid, eid, nom) => req(uid, 'select public.enregistrer_appareil_push($1, $2, $3, $4)', [eid, ep(nom), cle, auth])
const dest = (uid, eid, type, k) => req(uid, 'select endpoint from public.destinataires_push($1, $2, $3)', [eid, type, k])
const destx = (uid, eid, type, k, exclure) => req(uid, 'select endpoint from public.destinataires_push($1, $2, $3, $4)', [eid, type, k, exclure])
const noms = (r) => (r.rows || []).map((x) => x.endpoint.split('/').pop().split('-')[0]).sort().join(',')

// ---------- Abonnements ----------
{
  for (const [u, n] of [[P, 'P'], [G, 'G'], [C, 'C']]) { const r = await inscrire(u, bar, n); if (r.error) console.log('inscription', n, code(r)) }
  const n = await admin('select count(*) n from public.appareil_push where etablissement_id = $1', [bar])
  T('W1a', 'Le promoteur, le gérant et le caissier enregistrent leur téléphone', '3 abonnements', n.rows[0].n, n.rows[0].n === '3')
  const nonMembre = await inscrire(X, bar, 'X')
  T('W1b', 'Quelqu\'un d\'un autre bar ne peut pas s\'abonner à ce bar', 'pas_membre', code(nonMembre), nonMembre.error?.message === 'pas_membre')
  const suspendu = await inscrire(S, bar, 'S')
  T('W1c', 'Un accès suspendu ne peut pas s\'abonner', 'pas_membre', code(suspendu), suspendu.error?.message === 'pas_membre')
  const anon = await req(null, 'select public.enregistrer_appareil_push($1, $2, $3, $4)', [bar, ep('A'), cle, auth])
  T('W1d', 'Sans compte : refusé', 'refusé', code(anon), !!anon.error)
  const http = await req(P, 'select public.enregistrer_appareil_push($1, $2, $3, $4)', [bar, 'http://pirate.test/' + 'x'.repeat(30), cle, auth])
  T('W1e', 'Une adresse qui n\'est pas en https est refusée', 'refusé', code(http), !!http.error)
  const lecture = await req(P, 'select * from public.appareil_push')
  T('W1f', 'Personne ne lit la table des abonnements directement, pas même le promoteur', 'refusé', code(lecture), !!lecture.error)
  const ecriture = await req(P, "delete from public.appareil_push")
  T('W1g', 'Personne ne la modifie directement non plus', 'refusé', code(ecriture), !!ecriture.error)
  const encore = await inscrire(P, bar, 'P')
  const n2 = await admin('select count(*) n from public.appareil_push where utilisateur = $1', [P])
  T('W1h', 'S\'abonner deux fois avec le même téléphone ne fait qu\'un abonnement', '1', n2.rows[0].n, !encore.error && n2.rows[0].n === '1')
  for (let i = 0; i < 10; i++) await inscrire(G, bar, 'G' + i)
  const trop = await inscrire(G, bar, 'Gtrop')
  T('W1i', 'Au plus 10 téléphones par personne et par bar', 'trop_d_appareils', code(trop), trop.error?.message === 'trop_d_appareils')
  await admin("delete from public.appareil_push where endpoint ~ '/G[0-9]+-'")
}

// ---------- Qui reçoit quoi ----------
{
  const stock = await dest(C, bar, 'stock_bas', 'stock_bas:castel')
  T('W2a', 'Le caissier signale un stock critique : seul le promoteur est prévenu (même si le gérant a le droit stock)', 'P', noms(stock), noms(stock) === 'P')
  const dep = await dest(G, bar, 'depense_elevee', 'depense:1')
  T('W2b', 'Le gérant signale une dépense élevée : seul le promoteur est prévenu, pas le gérant lui-même (même avec le droit bénéfice)', 'P', noms(dep), noms(dep) === 'P')
  const tir = await dest(P, bar, 'ecart_caisse', 'ecart_caisse:1')
  T('W2c', 'Le promoteur signale un écart de caisse : il est prévenu lui-même, pas le gérant (même avec le droit tiroir)', 'P', noms(tir), noms(tir) === 'P')
  const inv = await dest(C, bar, 'invitation_acceptee', 'invitation:1')
  T('W2d', 'Invitation acceptée : le promoteur seulement, même si le gérant a beaucoup de droits', 'P', noms(inv), noms(inv) === 'P')
  const clo = await dest(C, bar, 'caisse_cloturee', 'caisse_cloturee:1')
  T('W2n', 'Un caissier signale « j\u2019ai clôturé ma caisse » : seul le promoteur est prévenu (jamais le gérant ni le caissier)', 'P', noms(clo), noms(clo) === 'P')
  const ecs = await dest(P, bar, 'ecart_stock', 'ecart_stock:1')
  T('W2e', 'Écart de stock : le promoteur seulement', 'P', noms(ecs), noms(ecs) === 'P')
  const rem = await dest(P, bar, 'remise_serveur', 'remise:1')
  T('W2f', 'Remise d\'un serveur signalée par le promoteur : lui-même seulement, ni le gérant ni le caissier (droit caisse)', 'P', noms(rem), noms(rem) === 'P')
  const pa1 = await dest(P, bar, 'paiement_serveur', 'paiement:1')
  T('W2g', 'Prise encaissée, signalée par le promoteur : lui-même seulement', 'P', noms(pa1), noms(pa1) === 'P')
  const pa2 = await dest(C, bar, 'paiement_serveur', 'paiement:2')
  const rb = await dest(P, bar, 'retour_boisson', 'retour:1')
  T('W2i', 'Une boisson rendue, signalée par le promoteur : lui-même seulement', 'P', noms(rb), noms(rb) === 'P')
  // plusieurs téléphones avec le MÊME compte : tous reçoivent, y compris celui qui a fait le geste
  await req(P, 'select public.enregistrer_appareil_push($1, $2, $3, $4)', [bar, ep('P2'), cle, auth]) // 2e téléphone du promoteur
  const m1 = await dest(P, bar, 'remise_serveur', 'meme:1')
  T('W2j', 'Le promoteur signale depuis son téléphone : ses DEUX téléphones (P et P2) reçoivent, le gérant et le caissier jamais', 'P,P2', noms(m1), noms(m1) === 'P,P2')
  const m3 = await dest(P, bar, 'depense_elevee', 'meme:3')
  T('W2l', 'Dépense élevée : les deux téléphones du promoteur, pas celui du gérant', 'P,P2', noms(m3), noms(m3) === 'P,P2')
  const avecAncien = await destx(P, bar, 'remise_serveur', 'meme:4', ep('P'))
  T('W2k', 'Une ancienne version de l\u2019app qui donne encore son adresse (p_exclure) : ignorée, les deux téléphones du promoteur reçoivent quand même', 'P,P2', noms(avecAncien), noms(avecAncien) === 'P,P2')
  await admin('delete from public.appareil_push where endpoint = $1', [ep('P2')]) // le 2e téléphone ne sert qu\'à ces trois essais
  T('W2h', 'Prise encaissée par le caissier : seul le promoteur est prévenu, jamais le caissier ni le gérant', 'P', noms(pa2), noms(pa2) === 'P')
}

// ---------- Un invité n'est jamais destinataire, même abonné, même avec tous les droits ----------
{
  await admin("update public.adhesion set droits = array['caisse','stock','benefice','tiroir','momo','ardoise','point'] where utilisateur = $1 and etablissement_id = $2", [C, bar])
  const types = ['stock_bas', 'approvisionnement', 'commande_passee', 'ecart_stock', 'depense_elevee', 'ecart_caisse', 'caisse_cloturee', 'invitation_acceptee', 'remise_serveur', 'paiement_serveur', 'retour_boisson', 'ardoise_prise', 'ardoise_remboursee']
  const vus = new Set()
  for (const [i, t] of types.entries()) { const r = await dest(P, bar, t, `seul:${i}`); for (const n of noms(r).split(',')) vus.add(n) }
  T('W2m', 'Les 13 types, le caissier abonné avec TOUS les droits et le gérant abonné : seul le promoteur reçoit (jamais C ni G)', 'P', [...vus].sort().join(','), vus.size === 1 && vus.has('P'))
  await admin("update public.adhesion set droits = array['caisse','ardoise','momo','point'] where utilisateur = $1 and etablissement_id = $2", [C, bar])
}

// ---------- Pas de doublon ----------
{
  const k = 'stock_bas:beaufort'
  const a = await dest(C, bar, 'stock_bas', k), b = await dest(G, bar, 'stock_bas', k)
  T('W3a', 'Deux téléphones signalent la même nouvelle : la première part, la seconde ne renvoie rien', '1 puis 0', `${a.rows?.length} puis ${b.rows?.length}`, a.rows?.length === 1 && b.rows?.length === 0)
  const autre = await dest(C, bar, 'stock_bas', 'stock_bas:castel2')
  T('W3b', 'Une autre nouvelle part normalement', '1', String(autre.rows?.length), autre.rows?.length === 1)
  await admin("update public.notification_envoyee set envoye_le = now() - interval '13 hours' where cle = $1", [k])
  const apres = await dest(C, bar, 'stock_bas', k)
  T('W3c', 'La même nouvelle, 13 h plus tard, part de nouveau', '1', String(apres.rows?.length), apres.rows?.length === 1)
  const lignes = await admin('select count(*) n from public.notification_envoyee where etablissement_id = $1 and cle = $2', [bar, k])
  T('W3d', 'Une seule ligne gardée par nouvelle (l\'ancienne est remplacée)', '1', lignes.rows[0].n, lignes.rows[0].n === '1')
}

// ---------- Qui a le droit de demander ----------
{
  const hors = await dest(X, bar, 'stock_bas', 'pirate:1')
  T('W4a', 'Quelqu\'un d\'un autre bar ne peut pas demander la liste', 'pas_membre', code(hors), hors.error?.message === 'pas_membre')
  const susp = await dest(S, bar, 'stock_bas', 'pirate:2')
  T('W4b', 'Un accès suspendu ne peut pas demander la liste', 'pas_membre', code(susp), susp.error?.message === 'pas_membre')
  const anon = await dest(null, bar, 'stock_bas', 'pirate:3')
  T('W4c', 'Sans compte : refusé', 'refusé', code(anon), !!anon.error)
  const inconnu = await dest(P, bar, 'pirate', 'pirate:4')
  T('W4d', 'Un type inconnu est refusé', 'type_inconnu', code(inconnu), inconnu.error?.message === 'type_inconnu')
  const vide = await dest(P, bar, 'stock_bas', '')
  T('W4e', 'Une clé vide est refusée', 'cle_invalide', code(vide), vide.error?.message === 'cle_invalide')
  const longue = await dest(P, bar, 'stock_bas', 'x'.repeat(130))
  T('W4f', 'Une clé trop longue est refusée', 'cle_invalide', code(longue), longue.error?.message === 'cle_invalide')
  // le suspendu, même abonné avant sa suspension, ne reçoit rien
  await admin("insert into public.appareil_push (utilisateur, etablissement_id, endpoint, p256dh, auth) values ($1, $2, $3, $4, $5)", [S, bar, ep('S'), cle, auth])
  const r = await dest(P, bar, 'stock_bas', 'stock_bas:apres-suspension')
  T('W4g', 'Un accès suspendu ne reçoit plus rien', 'pas S', noms(r), !noms(r).split(',').includes('S'))
}

// ---------- Oublier / retirer ----------
{
  const autreBar = await creerBar(X, 'Autre bar 2')
  await req(X, 'select public.enregistrer_appareil_push($1, $2, $3, $4)', [autreBar, ep('Xautre'), cle, auth])
  await req(C, 'select public.oublier_appareils_push($1)', [[ep('Xautre')]])
  const reste = await admin('select count(*) n from public.appareil_push where endpoint = $1', [ep('Xautre')])
  T('W5a', 'Un membre d\'un autre bar ne peut pas faire oublier l\'abonnement de quelqu\'un d\'autre', '1 reste', reste.rows[0].n, reste.rows[0].n === '1')
  await req(P, 'select public.oublier_appareils_push($1)', [[ep('C')]])
  const c1 = await admin('select count(*) n from public.appareil_push where endpoint = $1', [ep('C')])
  T('W5b', 'Un abonnement mort est oublié par un membre du même bar', '0', c1.rows[0].n, c1.rows[0].n === '0')
  await req(G, 'select public.retirer_appareil_push($1, null)', [ep('P')])
  const p1 = await admin('select count(*) n from public.appareil_push where endpoint = $1', [ep('P')])
  T('W5c', 'On ne retire pas le téléphone d\'un autre', '1 reste', p1.rows[0].n, p1.rows[0].n === '1')
  await req(P, 'select public.retirer_appareil_push($1, $2)', [ep('P'), bar])
  const p2 = await admin('select count(*) n from public.appareil_push where endpoint = $1', [ep('P')])
  T('W5d', 'On retire son propre téléphone', '0', p2.rows[0].n, p2.rows[0].n === '0')
  const fk = await admin("select count(*) n from pg_constraint where conrelid = 'public.appareil_push'::regclass and contype = 'f' and confdeltype = 'c'")
  T('W5e', 'Les abonnements disparaissent avec le bar ou le compte (le nettoyage des données de test continue de marcher)', '2 liens en cascade', fk.rows[0].n, fk.rows[0].n === '2')
}
// ---------- Test de bout en bout : seulement MES téléphones de ce bar ----------
{
  const dt = (uid, eid) => req(uid, 'select endpoint from public.destinataires_test($1)', [eid])
  await inscrire(G, bar, 'G'); await inscrire(G, bar, 'G2')
  const mien = await dt(G, bar)
  T('W6a', 'Le test rend tous MES téléphones inscrits (ici les 2 du gérant G et G2), et aucun autre (ni le promoteur ni le caissier)', 'G,G2', noms(mien), noms(mien) === 'G,G2')
  const autrui = await dt(X, barX)
  T('W6b', 'Quelqu\'un qui n\'a inscrit aucun téléphone : liste vide', 'vide', noms(autrui) || 'vide', !autrui.error && (autrui.rows || []).length === 0)
  const etranger = await dt(X, bar)
  T('W6c', 'Pas membre du bar : refusé', 'pas_membre', code(etranger), etranger.error?.message === 'pas_membre')
  const sans = await req(null, 'select endpoint from public.destinataires_test($1)', [bar])
  T('W6d', 'Sans compte : refusé', 'refusé', code(sans), !!sans.error)
  await req(G, 'select public.retirer_appareil_push($1, $2)', [ep('G'), bar]); await req(G, 'select public.retirer_appareil_push($1, $2)', [ep('G2'), bar])
}
await pool.end()
process.exit(bilan('notifications') ? 0 : 1)
