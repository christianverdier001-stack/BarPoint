// Comptes avec un numéro de téléphone (sans SMS) : ajouter une vraie adresse e-mail, savoir qu'un numéro en a une, mot de passe remis par le fondateur,
// comptes de test nettoyés. Sur un vrai PostgreSQL local.
import { pool, admin, req, T, bilan, creerBar, randomUUID } from './base-lib.mjs'

const tel = async (chiffres) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, `${chiffres}@tel.barpoint.invalid`]); await admin("insert into auth.identities (user_id, provider, provider_id, identity_data) values ($1, 'email', $2, $3)", [id, `${chiffres}@tel.barpoint.invalid`, JSON.stringify({ sub: id, email: `${chiffres}@tel.barpoint.invalid` })]); return id }
const mail = async (adresse) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, adresse]); return id }
const msg = (r) => r.error?.message || ''
const U = await tel('2290197201909')
const E = await mail('Awa.Promo@Exemple.test')

// ---------- Ajouter une vraie adresse e-mail ----------
{
  const r = await req(U, 'select public.lier_email($1)', ['  Kofi.Bar@Exemple.TEST '])
  const u = (await admin('select email, raw_user_meta_data m from auth.users where id = $1', [U])).rows[0]
  const i = (await admin("select provider_id, identity_data from auth.identities where user_id = $1 and provider = 'email'", [U])).rows[0]
  const l = (await admin('select telephone from public.compte_telephone where utilisateur = $1', [U])).rows.map((x) => x.telephone)
  T('TP1', 'Un compte « numéro » reçoit une vraie adresse e-mail : elle devient l’adresse du compte (en minuscules), le numéro est gardé à part', 'email kofi.bar@exemple.test ; numéro 2290197201909 gardé', `${u.email} ; ${u.m?.telephone} ; ${l}`,
    !r.error && u.email === 'kofi.bar@exemple.test' && u.m?.telephone === '2290197201909' && i.provider_id === 'kofi.bar@exemple.test' && i.identity_data.email === 'kofi.bar@exemple.test' && l.join() === '2290197201909')
  const encore = await req(U, 'select public.lier_email($1)', ['autre@exemple.test'])
  T('TP2', 'Un compte qui a déjà une vraie adresse ne peut pas la remplacer par cette voie', 'compte_avec_email', msg(encore), /compte_avec_email/.test(msg(encore)))
  const parEmail = await req(E, 'select public.lier_email($1)', ['x@exemple.test'])
  T('TP3', 'Un compte créé avec une adresse e-mail n’est pas concerné', 'compte_avec_email', msg(parEmail), /compte_avec_email/.test(msg(parEmail)))
}

// ---------- Les adresses refusées ----------
{
  const V = await tel('2290197201910')
  const cas = []
  for (const a of ['pas-une-adresse', 'a@b', 'a b@exemple.test', '', '2290197201910@tel.barpoint.invalid', 'x@tel.barpoint.invalid']) cas.push(msg(await req(V, 'select public.lier_email($1)', [a])).replace(/^.*?(email_invalide).*$/s, '$1'))
  T('TP4', 'Une adresse mal écrite, vide, ou qui est elle-même une adresse « numéro » est refusée', '6 fois email_invalide', cas.join(' | '), cas.every((x) => x === 'email_invalide'))
  const pris = await req(V, 'select public.lier_email($1)', ['AWA.promo@exemple.test'])
  T('TP5', 'Une adresse déjà prise par un autre compte est refusée (même avec des majuscules)', 'email_deja_utilise', msg(pris), /email_deja_utilise/.test(msg(pris)))
  const u = (await admin('select email from auth.users where id = $1', [V])).rows[0].email
  T('TP6', 'Un refus ne change rien au compte', '2290197201910@tel.barpoint.invalid', u, u === '2290197201910@tel.barpoint.invalid')
  const anon = await req(null, 'select public.lier_email($1)', ['x@exemple.test'], 'anon')
  T('TP7', 'Sans être connecté, on ne peut pas lier une adresse', 'refus', msg(anon).slice(0, 60), !!anon.error)
}

// ---------- « Ce numéro est lié à une adresse e-mail » ----------
{
  const a = await req(null, 'select public.telephone_a_email($1) as r', ['+229 01 97 20 19 09'], 'anon')
  const b = await req(null, 'select public.telephone_a_email($1) as r', ['2290197201910'], 'anon')
  const c = await req(null, 'select public.telephone_a_email($1) as r', [null], 'anon')
  T('TP8', 'Un numéro dont le compte a reçu une adresse est reconnu (écrit comme on veut) ; un autre numéro, ou rien, non ; la réponse n’est jamais l’adresse', 'true | false | false', `${a.rows?.[0].r} | ${b.rows?.[0].r} | ${c.rows?.[0].r}`, a.rows?.[0].r === true && b.rows?.[0].r === false && c.rows?.[0].r === false)
  const lu = await req(U, 'select * from public.compte_telephone')
  T('TP9', 'La table des numéros liés n’est lisible par personne (ni par le compte lui-même)', 'refus', msg(lu).slice(0, 60), !!lu.error)
}

// ---------- Le fondateur remet un mot de passe provisoire ----------
{
  const F = await mail('fondateur-test@exemple.test'); await admin('insert into public.plateforme_admin (utilisateur) values ($1)', [F])
  const P = await tel('2290197201920'); const bar = await creerBar(P, 'Bar du numéro')
  const autre = await mail('intrus@exemple.test')
  const non = await req(autre, 'select public.admin_remettre_mot_de_passe($1, $2)', [bar, 'Provisoire-123'])
  T('TP10', 'Seul le fondateur peut remettre un mot de passe', 'refus', msg(non).slice(0, 60), !!non.error)
  const court = await req(F, 'select public.admin_remettre_mot_de_passe($1, $2)', [bar, '123'])
  T('TP11', 'Un mot de passe trop court est refusé', 'mot_de_passe_invalide', msg(court), /mot_de_passe_invalide/.test(msg(court)))
  const ok = await req(F, 'select public.admin_remettre_mot_de_passe($1, $2)', [bar, 'Provisoire-123'])
  const verif = (await admin("select encrypted_password = extensions.crypt('Provisoire-123', encrypted_password) as bon from auth.users where id = $1", [P])).rows[0].bon
  const j = (await admin("select action, detail, acteur from public.journal_plateforme where etablissement_id = $1 and action = 'mot_de_passe'", [bar])).rows
  const jamais = JSON.stringify(j).includes('Provisoire-123')
  T('TP12', 'Le fondateur remet un mot de passe au promoteur du bar : il est enregistré (haché), la remise est écrite au journal, sans jamais écrire le mot de passe', 'ok ; mot de passe vérifié ; 1 ligne de journal sans le mot de passe', `${!ok.error} ; ${verif} ; ${j.length} ligne(s) ; mot de passe dans le journal : ${jamais}`, !ok.error && verif && j.length === 1 && j[0].acteur === F && !jamais)
  const inconnu = await req(F, 'select public.admin_remettre_mot_de_passe($1, $2)', [randomUUID(), 'Provisoire-123'])
  T('TP13', 'Un bar inconnu est refusé', 'bar_introuvable', msg(inconnu), /bar_introuvable/.test(msg(inconnu)))
}

// ---------- Règle « un mois gratuit » et nettoyage des tests ----------
{
  const T1 = await tel('2290100123456'), R1 = await tel('2290197999001')
  const bt = await creerBar(T1, 'Bar test numéro'), br = await creerBar(R1, 'Bar vrai numéro')
  const e = (await admin('select etablissement_id from public.bar_empreinte where etablissement_id = any($1)', [[bt, br]])).rows.map((x) => x.etablissement_id)
  T('TP14', 'Un bar d’un numéro de TEST (2290100…) n’entre pas dans la mémoire « un mois gratuit » ; celui d’un vrai numéro y entre', 'seulement le vrai', e.map((x) => (x === br ? 'vrai' : 'test')).join(','), e.length === 1 && e[0] === br)
  const F = (await admin('select utilisateur from public.plateforme_admin limit 1')).rows[0].utilisateur
  const n = await req(F, 'select * from public.admin_nettoyer_tests()')
  const reste = (await admin('select (select count(*) from public.etablissement where id = any($1)) bars, (select count(*) from auth.users where id = any($2)) comptes', [[bt, br], [T1, R1]])).rows[0]
  T('TP15', 'Le nettoyage des tests emporte le bar et le compte d’un numéro de test, jamais ceux d’un vrai numéro', 'reste : 1 bar, 1 compte (le vrai)', `reste : ${reste.bars} bar, ${reste.comptes} compte`, !n.error && reste.bars === '1' && reste.comptes === '1')
}

// ---------- Se tromper d'adresse : retour au numéro ----------
{
  const avant = await admin('select email from auth.users where id = $1', [U])
  const r = await req(U, 'select public.delier_email()')
  const u = (await admin('select email, raw_user_meta_data m from auth.users where id = $1', [U])).rows[0]
  const i = (await admin("select provider_id, identity_data from auth.identities where user_id = $1 and provider = 'email'", [U])).rows[0]
  const l = (await admin('select 1 from public.compte_telephone where utilisateur = $1', [U])).rowCount
  const lie = (await req(null, 'select public.telephone_a_email($1) as v', ['2290197201909'])).rows?.[0]?.v
  T('TP16', 'Se tromper d’adresse : le compte retrouve son numéro comme adresse (le numéro redevient libre côté « lié »)', 'numéro@tel.barpoint.invalid, plus lié', `${avant.rows[0].email} -> ${u.email} ; ${i?.provider_id} ; lié ${l} ; ${lie}`,
    !r.error && u.email === '2290197201909@tel.barpoint.invalid' && i.provider_id === u.email && l === 0 && u.m?.telephone === undefined && lie === false)
  const encore = await req(U, 'select public.delier_email()')
  const parEmail = await req(E, 'select public.delier_email()')
  const anon = await req(null, 'select public.delier_email()')
  T('TP17', 'Revenir au numéro n’est possible que pour un compte « numéro » dont l’adresse a été ajoutée, et connecté', 'non_lie ×2 et refus', `${msg(encore)} | ${msg(parEmail)} | ${msg(anon).slice(0, 30)}`, /non_lie/.test(msg(encore)) && /non_lie/.test(msg(parEmail)) && !!anon.error)
  const rel = await req(U, 'select public.lier_email($1)', ['bonne.adresse@exemple.test'])
  const u2 = (await admin('select email from auth.users where id = $1', [U])).rows[0]
  T('TP18', 'Après un retour au numéro, on peut ajouter la bonne adresse', 'bonne.adresse@exemple.test', u2.email, !rel.error && u2.email === 'bonne.adresse@exemple.test')
  const intrus = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [intrus, '2290197201909@tel.barpoint.invalid'])
  const pris = await req(U, 'select public.delier_email()')
  const u3 = (await admin('select email from auth.users where id = $1', [U])).rows[0]
  T('TP19', 'Si quelqu’un d’autre a pris le numéro entre-temps, le retour est refusé et rien ne change', 'numero_pris', `${msg(pris)} ; ${u3.email}`, /numero_pris/.test(msg(pris)) && u3.email === 'bonne.adresse@exemple.test')
  await admin('delete from auth.users where id = $1', [intrus])
}

const ok = bilan('base-telephone')
await pool.end()
process.exit(ok ? 0 : 1)
