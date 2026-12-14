// Codes d'ouverture donnés par le fondateur : sans code réservé, impossible de créer un bar. Sur un vrai PostgreSQL local.
import { pool, admin, req, T, bilan, randomUUID, code } from './base-lib.mjs'

const compte = async (nom) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, `${nom}-${id.slice(0, 6)}@exemple.test`]); return id }
const msg = (r) => r.error?.message || ''
const F = await compte('fondateur'); await admin('insert into public.plateforme_admin (utilisateur) values ($1)', [F])
const creerCode = async (note = '') => (await req(F, 'select public.admin_creer_code_ouverture($1) as c', [note])).rows[0].c
const valide = async (c) => (await req(null, 'select public.code_ouverture_valide($1) as v', [c])).rows[0].v
const U = await compte('promo1'), V = await compte('promo2'), W = await compte('promo3')

// ---------- Sans code : pas de bar ----------
{
  const r = await req(U, "select public.creer_etablissement('Bar sans code', '')")
  T('CO1', 'Sans code d’ouverture, créer un bar est refusé', 'code_requis', msg(r), /code_requis/.test(msg(r)))
}
// ---------- Un bon code ----------
const c1 = await creerCode('Awa, Chez Maman')
{
  T('CO2', 'Un code créé par le fondateur est valable (12 caractères), même écrit en minuscules avec des tirets, et ne dit rien d’autre que oui ou non', 'true / true', `${c1.length} car. ${await valide(c1.toLowerCase().replace(/(.{4})/g, '$1-'))}`, /^[0-9A-F]{12}$/.test(c1) && (await valide(c1)) === true && (await valide(c1.toLowerCase().replace(/(.{4})/g, '$1-'))) === true)
  const faux = [await valide('ABCDEF123456'), await valide(''), await valide(null)]
  T('CO3', 'Un code inconnu ou vide n’est pas valable', 'false ×3', faux.join(' '), faux.every((x) => x === false))
  const anon = await req(null, 'select public.utiliser_code_ouverture($1)', [c1])
  T('CO4', 'Réserver un code demande d’être connecté', 'refus', msg(anon).slice(0, 40), !!anon.error)
  const inconnu = await req(U, 'select public.utiliser_code_ouverture($1)', ['ABCDEF123456'])
  T('CO5', 'Un code inconnu est refusé', 'code_inconnu', msg(inconnu), /code_inconnu/.test(msg(inconnu)))
  const ok = await req(U, 'select public.utiliser_code_ouverture($1)', [c1])
  const l = (await admin('select utilise_par, utilise_le from public.code_ouverture where code = $1', [c1])).rows[0]
  T('CO6', 'Avec le bon code, il est réservé à la personne (et plus valable pour les autres)', 'réservé à U, valide = false', `${l.utilise_par === U} ${await valide(c1)}`, !ok.error && l.utilise_par === U && !!l.utilise_le && (await valide(c1)) === false)
  const autre = await req(V, 'select public.utiliser_code_ouverture($1)', [c1])
  T('CO7', 'Un code déjà réservé ne sert pas à une autre personne', 'code_utilise', msg(autre), /code_utilise/.test(msg(autre)))
  const bar = await req(U, "select public.creer_etablissement('  Chez Maman  ', 'Bar') as id")
  const apres = (await admin("select etablissement_id from public.code_ouverture where code = $1", [c1])).rows[0]
  T('CO8', 'Avec son code, la personne crée son bar ; le code est lié à ce bar', 'bar créé, code lié', `${code(bar)} ${apres.etablissement_id === bar.rows?.[0]?.id}`, !bar.error && apres.etablissement_id === bar.rows[0].id)
  const deux = await req(U, "select public.creer_etablissement('Deuxième', '')")
  T('CO9', 'Le même compte ne crée pas un deuxième bar avec le même code (un compte = un bar)', 'un_seul_bar', msg(deux), /un_seul_bar/.test(msg(deux)))
}
// ---------- Annuler, expirer ----------
{
  const ca = await creerCode('à annuler'), ce = await creerCode('trop vieux')
  await admin("update public.code_ouverture set expire_le = now() - interval '1 minute' where code = $1", [ce])
  T('CO10', 'Un code expiré n’est plus valable', 'false', String(await valide(ce)), (await valide(ce)) === false)
  const exp = await req(V, 'select public.utiliser_code_ouverture($1)', [ce])
  T('CO11', 'Réserver un code expiré est refusé', 'code_expire', msg(exp), /code_expire/.test(msg(exp)))
  const nonF = await req(V, 'select public.admin_annuler_code_ouverture($1)', [ca])
  const an = await req(F, 'select public.admin_annuler_code_ouverture($1)', [ca])
  T('CO12', 'Le fondateur annule un code libre ; un autre compte ne peut pas', 'refus pour V, annulé pour F', `${msg(nonF).slice(0, 20)} / ${code(an)}`, !!nonF.error && !an.error && (await valide(ca)) === false)
  const apresAn = await req(V, 'select public.utiliser_code_ouverture($1)', [ca])
  T('CO13', 'Un code annulé ne peut plus être réservé', 'code_annule', msg(apresAn), /code_annule/.test(msg(apresAn)))
  const dejaUtilise = await req(F, 'select public.admin_annuler_code_ouverture($1)', [c1])
  T('CO14', 'Un code déjà utilisé ne s’annule pas', 'code_utilise', msg(dejaUtilise), /code_utilise/.test(msg(dejaUtilise)))
}
// ---------- Ne pas gaspiller un deuxième code ----------
{
  const a = await creerCode('a'), b = await creerCode('b')
  await req(V, 'select public.utiliser_code_ouverture($1)', [a])
  await req(V, 'select public.utiliser_code_ouverture($1)', [b])
  const lb = (await admin('select utilise_par from public.code_ouverture where code = $1', [b])).rows[0]
  T('CO15', 'Une personne qui a déjà un code réservé ne « brûle » pas un deuxième code', 'le 2e code reste libre', String(lb.utilise_par), lb.utilise_par === null && (await valide(b)) === true)
  const fonce = await Promise.all([1, 2, 3, 4].map(() => req(W, 'select public.utiliser_code_ouverture($1)', [b])))
  const pris = (await admin('select utilise_par from public.code_ouverture where code = $1', [b])).rows[0]
  T('CO16', 'Plusieurs demandes en même temps pour un même code : une seule personne l’obtient', 'W seulement', String(pris.utilise_par === W), pris.utilise_par === W && fonce.filter((x) => !x.error).length >= 1)
}
// ---------- La console ----------
{
  const nonF = await Promise.all([req(V, 'select public.admin_creer_code_ouverture($1)', ['x']), req(V, 'select * from public.admin_codes_ouverture()'), req(null, 'select public.admin_creer_code_ouverture($1)', ['x'])])
  T('CO17', 'Créer, lister, annuler : réservé au fondateur', 'refus ×3', nonF.map((x) => msg(x).slice(0, 18)).join(' | '), nonF.every((x) => !!x.error))
  const lu = await req(U, 'select * from public.code_ouverture')
  T('CO18', 'La table des codes n’est lisible par personne', 'refus', msg(lu).slice(0, 40), !!lu.error)
  await creerCode('encore libre')
  const liste = await req(F, 'select * from public.admin_codes_ouverture()')
  const par = Object.fromEntries(liste.rows.map((x) => [x.code, x]))
  T('CO19', 'La liste du fondateur dit l’état de chaque code, la note, qui l’a pris et le nom du bar', 'bar_cree / utilise / annule / expire / libre', [par[c1]?.etat, liste.rows.map((x) => x.etat).join(',')].join(' | '),
    par[c1]?.etat === 'bar_cree' && par[c1].note === 'Awa, Chez Maman' && par[c1].bar === 'Chez Maman' && /@exemple\.test$/.test(par[c1].utilise_par) && ['utilise', 'annule', 'expire', 'libre'].every((e) => liste.rows.some((x) => x.etat === e)))
}
// ---------- Nettoyage des tests ----------
{
  const ct = await creerCode('test-barpoint-essai'), cv = await creerCode('vrai code')
  const r = await req(F, 'select * from public.admin_nettoyer_tests()')
  const reste = (await admin("select code from public.code_ouverture where code = any($1)", [[ct, cv]])).rows.map((x) => x.code)
  T('CO20', 'Le nettoyage des tests supprime les codes « test-barpoint… », jamais les vrais codes', 'seul le vrai reste', `${reste.length} reste ${reste[0] === cv}`, !r.error && reste.length === 1 && reste[0] === cv, msg(r))
}
// ---------- Anciens bars ----------
{
  const eid = randomUUID(); const X = await compte('ancien')
  await admin("insert into public.etablissement (id, nom, type, cree_par) values ($1, 'Vieux bar', 'Bar', $2)", [eid, X]); await admin("insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, 'gerant')", [X, eid])
  const lu = await req(X, 'select nom from public.etablissement')
  T('CO21', 'Les bars ouverts avant les codes continuent de fonctionner sans code', 'Vieux bar visible', JSON.stringify(lu.rows), lu.rows.length === 1)
}
const ok = bilan('base-codes')
await pool.end()
process.exit(ok ? 0 : 1)
