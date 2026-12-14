// Durcissement de la base : validation du nom, limite de bars, nettoyage des données de test (et SEULEMENT d'elles).
import { admin, req, T, bilan, creerBar, envoyer, compter, code, randomUUID, donnerCode } from './base-lib.mjs'

// (chaque compte arrive avec un code d'ouverture déjà réservé : voir base-codes pour le code lui-même)
const utilisateur = async (email) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, email]); await donnerCode(id); return id }

// ---- H1 : le nom d'un bar ----
{
  const u = await utilisateur(`h1-${randomUUID().slice(0, 6)}@exemple.test`)
  const essai = (nom) => req(u, 'select public.creer_etablissement($1, $2)', [nom, '']).then(code)
  const [court, vide, long, bon] = [await essai('A'), await essai('    '), await essai('x'.repeat(81)), await essai('  Chez Maman  ')]
  T('H1', 'Nom de bar : 1 lettre, que des espaces, 81 caractères : refusés ; un nom correct : accepté', '3 refus « nom_invalide », 1 accepté', `${court} | ${vide} | ${long.slice(0, 30)} | ${bon}`, /nom_invalide/.test(court) && /nom_invalide/.test(vide) && /nom_invalide/.test(long) && bon === 'accepté')
  const nom = (await admin("select nom from public.etablissement where cree_par = $1", [u])).rows[0].nom
  T('H1b', 'Les espaces autour du nom sont retirés', '« Chez Maman »', `« ${nom} »`, nom === 'Chez Maman')
}
// ---- H2 : un compte = un bar (= un abonnement) ----
{
  const u = await utilisateur(`h2-${randomUUID().slice(0, 6)}@exemple.test`), autre = await utilisateur(`h2b-${randomUUID().slice(0, 6)}@exemple.test`)
  const r = []; for (let i = 1; i <= 3; i++) r.push(code(await req(u, 'select public.creer_etablissement($1, $2)', [`Bar ${i}`, ''])))
  T('H2', 'Un compte crée UN bar ; le 2e et le 3e sont refusés', 'accepté puis « un_seul_bar » ×2', r.map((x) => x.slice(0, 22)).join(' | '), r[0] === 'accepté' && /un_seul_bar/.test(r[1]) && /un_seul_bar/.test(r[2]))
  const ok = code(await req(autre, 'select public.creer_etablissement($1, $2)', ['Autre bar', '']))
  T('H2b', 'La limite est par compte : un autre compte n’est pas gêné', 'accepté', ok, ok === 'accepté')
  // créations simultanées : la limite tient même en parallèle
  const v = await utilisateur(`h2c-${randomUUID().slice(0, 6)}@exemple.test`)
  await Promise.all(Array.from({ length: 8 }, (_, i) => req(v, 'select public.creer_etablissement($1, $2)', [`Course ${i}`, ''])))
  const nb = Number((await admin("select count(*) n from public.adhesion where utilisateur = $1 and role = 'gerant'", [v])).rows[0].n)
  T('H2c', '8 créations en même temps : 1 seul bar', '1', String(nb), nb === 1)
  // un compte qui était déjà dans plusieurs bars (avant cette règle) les garde : on ne supprime rien, on n'en ajoute simplement plus
  const w = await utilisateur(`h2d-${randomUUID().slice(0, 6)}@exemple.test`)
  await creerBar(w, 'Ancien un'); await creerBar(w, 'Ancien deux')
  const avant = Number((await admin("select count(*) n from public.adhesion where utilisateur = $1 and role = 'gerant'", [w])).rows[0].n)
  const refus = code(await req(w, 'select public.creer_etablissement($1, $2)', ['Troisième', '']))
  const apres = Number((await admin("select count(*) n from public.adhesion where utilisateur = $1 and role = 'gerant'", [w])).rows[0].n)
  T('H2d', 'Un compte qui avait déjà 2 bars les garde, mais ne peut plus en créer', '2 puis refus, 2', `${avant}, ${refus.slice(0, 20)}, ${apres}`, avant === 2 && /un_seul_bar/.test(refus) && apres === 2)
}
// ---- H3 : la fonction de nettoyage n'est pas offerte à l'API ----
{
  const u = await utilisateur(`h3-${randomUUID().slice(0, 6)}@exemple.test`)
  const a = code(await req(u, 'select * from public.nettoyer_donnees_de_test()'))
  const b = code(await req(null, 'select * from public.nettoyer_donnees_de_test()'))
  T('H3', 'Un utilisateur connecté, ou anonyme, ne peut pas lancer le nettoyage', 'refusé (42501) dans les deux cas', `${a.slice(0, 40)} | ${b.slice(0, 40)}`, /^42501/.test(a) && /^42501/.test(b))
}
// ---- H4 : le nettoyage supprime les données de test, et seulement elles ----
{
  const s = randomUUID().slice(0, 6)
  const t1 = await utilisateur(`test-barpoint-ui-${s}@gmail.com`), t2 = await utilisateur(`test-barpoint-dbg-${s}@gmail.com`)
  const vrai = await utilisateur(`gerant-${s}@exemple.test`), vrai2 = await utilisateur(`maman-${s}@gmail.com`)
  const barT = await creerBar(t1, 'Bar de test'); const barT2 = await creerBar(t2, 'Autre bar de test')
  const barVrai = await creerBar(vrai, 'Vrai bar'); const barVrai2 = await creerBar(vrai2, 'Bar de maman')
  const barMixte = await creerBar(t1, 'Bar de test avec un vrai membre')
  await admin("insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, 'serveur')", [vrai, barMixte])
  for (const [u, b] of [[t1, barT], [t2, barT2], [vrai, barVrai], [vrai2, barVrai2], [t1, barMixte]]) { await envoyer(u, b, 'AJOUTER_SERVEUR', { nom: 'X', role: 'serveur' }); await envoyer(u, b, 'NOM_BAR', { nom: 'Y' }) }
  const avant = { vrai: await compter(barVrai), vrai2: await compter(barVrai2), mixte: await compter(barMixte) }
  const r = (await admin('select * from public.nettoyer_donnees_de_test()')).rows[0]
  const existe = async (id) => Number((await admin('select count(*) n from public.etablissement where id = $1', [id])).rows[0].n)
  const compte = async (id) => Number((await admin('select count(*) n from auth.users where id = $1', [id])).rows[0].n)
  T('H4a', 'Les bars de test (tous membres = comptes de test) disparaissent, avec leurs lignes', 'barT et barT2 supprimés, 0 ligne restante', `bars=${await existe(barT)}/${await existe(barT2)} lignes=${await compter(barT)}/${await compter(barT2)} (rendu : ${r.bars_supprimes} bars)`, (await existe(barT)) === 0 && (await existe(barT2)) === 0 && (await compter(barT)) === 0 && r.bars_supprimes >= 2)
  T('H4b', 'Les vrais bars sont intacts, avec toutes leurs lignes', `vrai=${avant.vrai}, vrai2=${avant.vrai2}`, `${await compter(barVrai)}, ${await compter(barVrai2)}`, (await existe(barVrai)) === 1 && (await existe(barVrai2)) === 1 && (await compter(barVrai)) === avant.vrai && (await compter(barVrai2)) === avant.vrai2)
  T('H4c', 'Un bar de test qui a un VRAI membre est conservé (avec ses lignes)', 'conservé', `bar=${await existe(barMixte)} lignes=${await compter(barMixte)}/${avant.mixte}`, (await existe(barMixte)) === 1 && (await compter(barMixte)) === avant.mixte)
  T('H4d', 'Comptes : le compte de test devenu inutile est supprimé ; celui qui garde un bar mixte reste ; les vrais comptes restent', 't2 supprimé, t1 resté, vrai et vrai2 restés', `t2=${await compte(t2)} t1=${await compte(t1)} vrai=${await compte(vrai)} vrai2=${await compte(vrai2)}`, (await compte(t2)) === 0 && (await compte(t1)) === 1 && (await compte(vrai)) === 1 && (await compte(vrai2)) === 1)
  const trig = (await admin("select tgname, tgenabled from pg_trigger where tgname in ('operation_immuable','etablissement_sans_suppression','adhesion_sans_suppression')")).rows
  T('H4e', 'Les verrous (journal immuable, pas de suppression) sont remis en place après le nettoyage', '3 verrous actifs', trig.map((x) => `${x.tgname}=${x.tgenabled}`).join(', '), trig.length === 3 && trig.every((x) => x.tgenabled === 'O'))
  const del = code(await req(vrai, 'delete from public.operation where etablissement_id = $1', [barVrai]))
  const del2 = await admin('delete from public.operation where etablissement_id = $1', [barVrai]).then(() => 'supprimé', (e) => e.message)
  T('H4f', 'Même après le nettoyage, le journal reste inviolable (utilisateur ET administrateur)', 'refusés « immuable »', `${del.slice(0, 40)} | ${del2.slice(0, 20)}`, /42501|immuable|permission/.test(del) && /immuable/.test(del2))
  const r2 = (await admin('select * from public.nettoyer_donnees_de_test()')).rows[0]
  T('H4g', 'Relancer le nettoyage ne casse rien (rien de plus à supprimer, sauf le compte du bar mixte si libéré)', 'bars=0', `bars=${r2.bars_supprimes} comptes=${r2.comptes_supprimes}`, r2.bars_supprimes === 0)
}
process.exit(bilan('base-durcissement') ? 0 : 1)
