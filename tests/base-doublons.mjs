// Un seul mois gratuit par personne : l'e-mail « réel », l'appareil, et les indices faibles (réseau, nom). Sur un vrai PostgreSQL local.
// La règle est douce (la fin d'essai du nouveau bar est celle de l'ancien), réversible, et ne fait JAMAIS échouer la création d'un bar.
import { readFileSync } from 'node:fs'
import { pool, admin, req, T, bilan, randomUUID, code, donnerCode } from './base-lib.mjs'

const MIG = readFileSync(`${process.env.MIGRATIONS}/20261226000000_anti_doublons.sql`, 'utf8')
const MIG2 = readFileSync(`${process.env.MIGRATIONS}/20261226000100_anti_doublons_sans_tests.sql`, 'utf8')
const SAUVEGARDE = MIG.match(/insert into public\.bar_empreinte \(etablissement_id, email_h, nom_norm, fin_essai, cree_le\)[\s\S]*?on conflict do nothing;/)[0]

const compte = async (email) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, email]); return id }
const F = await compte('fondateur-doublons@exemple.test'); await admin('insert into public.plateforme_admin (utilisateur) values ($1)', [F])
const uniq = () => randomUUID().slice(0, 8)
const IP = (ip) => ({ 'cf-connecting-ip': ip })
// Un vrai « création de bar » depuis l'app : la fonction publique, comme le téléphone (avec ou sans en-têtes réseau)
const creer = async (uid, nom, entetes = null) => {
  await donnerCode(uid)
  const r = await req(uid, 'select public.creer_etablissement($1, $2) as id', [nom, ''], 'authenticated', entetes)
  if (r.error) throw new Error(`création refusée : ${r.error.message}`)
  return r.rows[0].id
}
const bar = async (id) => (await admin('select statut, essai_fin, cree_le from public.etablissement where id = $1', [id])).rows[0]
const emp = async (id) => (await admin('select * from public.bar_empreinte where etablissement_id = $1', [id])).rows[0]
const geste = (uid, eid) => req(uid, "insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, 'depense_ajoutee', $3, now())", [randomUUID(), eid, JSON.stringify({ id: randomUUID(), libelle: 'x', montant: 100, categorie: 'autre', par: 'x', mode: 'Espèces' })])
const jours = (b) => Math.round((new Date(b.essai_fin) - Date.now()) / 86400000)
const fixer = (id, statut, fin) => admin('update public.etablissement set statut = $2, essai_fin = $3 where id = $1', [id, statut, fin])
const passe = new Date(Date.now() - 5 * 86400000).toISOString()
const dans = (j) => new Date(Date.now() + j * 86400000).toISOString()

// ---------- Les normalisations ----------
{
  const n = async (sql, ...a) => (await admin(sql, a)).rows[0].v
  const e = async (x) => n('select public.email_normalise($1) v', x)
  const g1 = await e('Jean.Dupont@Gmail.com'), g2 = await e('jeandupont+promo2@googlemail.com'), g3 = await e('j.e.a.n.dupont+x@gmail.com')
  T('D1', 'Gmail : les points, le « + » et « googlemail » ne changent pas la boîte', 'jeandupont@gmail.com × 3', `${g1} ${g2} ${g3}`, g1 === 'jeandupont@gmail.com' && g1 === g2 && g1 === g3)
  const o1 = await e('Awa.Koffi+bar@yahoo.fr'), o2 = await e('awa.koffi@yahoo.fr')
  T('D2', 'Autre fournisseur : le « + » est ignoré, les points comptent (ils comptent vraiment chez eux)', 'awa.koffi@yahoo.fr ; identique', `${o1} ; ${o2}`, o1 === 'awa.koffi@yahoo.fr' && o2 === 'awa.koffi@yahoo.fr')
  const nul = [await e(''), await e('pas-un-mail'), await e('@gmail.com'), await e(null)]
  T('D3', 'Une adresse invalide ne donne rien (jamais de plantage)', '4 × null', nul.map(String).join(','), nul.every((x) => x === null))
  const a = await n("select public.nom_normalise($1) v", "  Le Pâtissier d'Élite ! "), b = await n("select public.nom_normalise($1) v", 'LE PATISSIER DELITE'), c = await n("select public.nom_normalise($1) v", 'Bar')
  T('D4', 'Le nom d’un bar se compare sans accents ni ponctuation ; un nom trop court ne compte pas', 'lepatissierdelite ; pareil ; null', `${a} ; ${b} ; ${c}`, a === 'lepatissierdelite' && a === b && c === null)
}

// ---------- Ce qu'on garde à la création ----------
let A, ea
{
  const ua = await compte(`Jean.Dupont.${uniq()}@gmail.com`)
  const eaId = await creer(ua, 'Chez Jean', IP('41.74.1.2'))
  ea = await emp(eaId)
  const plein = JSON.stringify(ea)
  T('D5', 'Chaque bar créé laisse une empreinte : e-mail haché, réseau haché, nom, fin d’essai', 'hachés (64 caractères), nom normalisé', `email_h=${ea?.email_h?.length} ip_h=${ea?.ip_h?.length} nom=${ea?.nom_norm}`,
    ea && ea.email_h?.length === 64 && ea.ip_h?.length === 64 && ea.nom_norm === 'chezjean' && !!ea.fin_essai)
  T('D6', 'Rien de lisible : ni l’adresse IP ni l’e-mail ne sont écrits tels quels', 'absents', plein.includes('41.74.1.2') || /jean/i.test(plein.replace('chezjean', '')) ? 'trouvés' : 'absents', !plein.includes('41.74.1.2') && !/dupont/i.test(plein))
  const sans = await emp(await creer(await compte(`sans-reseau-${uniq()}@exemple.test`), 'Sans réseau connu'))
  T('D7', 'Sans en-tête réseau, on garde le reste et on n’invente rien', 'ip_h null, e-mail présent', `ip_h=${sans.ip_h} email=${!!sans.email_h}`, sans.ip_h === null && !!sans.email_h)
  A = { uid: ua, eid: eaId }
}

// ---------- La règle douce : même e-mail réel ----------
{
  const tag = uniq()
  const u1 = await compte(`marie.louise${tag}@gmail.com`)
  const b1 = await creer(u1, `Premier bar ${tag}`)
  await fixer(b1, 'essai', passe) // son mois est fini depuis 5 jours
  const u2 = await compte(`marielouise${tag}+nouveau@gmail.com`) // même boîte, autre écriture
  const b2 = await creer(u2, `Deuxième bar ${tag}x`)
  const x2 = await bar(b2)
  T('D8', 'Même boîte Gmail sous une autre écriture, ancien essai fini : le nouveau bar est déjà à « essai terminé » (pas de deuxième mois)', 'fin d’essai passée', x2.essai_fin, new Date(x2.essai_fin) < new Date())
  const g = await geste(u2, b2)
  T('D9', 'La base refuse ses gestes avec le même motif que l’essai fini (ils restent dans le téléphone)', 'essai_termine (55000)', code(g), g.error?.message === 'essai_termine' && g.error?.code === '55000')
  const j = (await admin("select detail from public.journal_plateforme where etablissement_id = $1 and action = 'doublon'", [b2])).rows
  T('D10', 'La décision est écrite dans le journal de la plateforme', '1 ligne « doublon »', String(j.length), j.length === 1)

  // l'ancien essai tourne encore : le nouveau bar finit le même jour, pas 30 jours plus tard
  const t3 = uniq()
  const u3 = await compte(`paul.k${t3}@gmail.com`), b3 = await creer(u3, `Bar de Paul ${t3}`)
  await fixer(b3, 'essai', dans(10))
  const u4 = await compte(`paulk${t3}+2@gmail.com`), b4 = await creer(u4, `Autre bar de Paul ${t3}`)
  const x4 = await bar(b4)
  T('D11', 'Ancien essai encore en cours (10 jours) : le nouveau bar finit le même jour, il ne gagne pas 30 jours', '≈ 10 jours', `${jours(x4)} jours`, jours(x4) >= 9 && jours(x4) <= 10)

  // un client qui paie (« actif ») : un nouveau bar a droit à son mois normal
  const t5 = uniq()
  const u5 = await compte(`client.paye${t5}@gmail.com`), b5 = await creer(u5, `Bar client ${t5}`)
  await fixer(b5, 'actif', null)
  await admin('update public.bar_empreinte set fin_essai = $2 where etablissement_id = $1', [b5, passe]) // son vieux essai est fini depuis longtemps : s'il comptait, le nouveau bar serait bloqué
  const u6 = await compte(`clientpaye${t5}+bis@gmail.com`), b6 = await creer(u6, `Bar client deux ${t5}`)
  const x6 = await bar(b6)
  T('D12', 'La même personne est déjà cliente (« actif ») : son nouveau bar a un mois normal', '≈ 30 jours', `${jours(x6)} jours`, jours(x6) >= 29 && jours(x6) <= 30)

  // l'ancien bar a un essai LONG (le fondateur l'a prolongé de 60 jours) : le nouveau bar ne gagne rien, mais n'est pas rallongé non plus
  const t6 = uniq()
  const u7 = await compte(`long.essai${t6}@gmail.com`), b7 = await creer(u7, `Bar longue durée ${t6}`)
  await fixer(b7, 'essai', dans(60))
  const u8 = await compte(`longessai${t6}+2@gmail.com`), b8 = await creer(u8, `Bar longue durée deux ${t6}`)
  const x8 = await bar(b8)
  T('D12b', 'L’ancien bar a 60 jours : le nouveau garde ses 30 jours, la règle ne rallonge jamais', '≈ 30 jours', `${jours(x8)} jours`, jours(x8) >= 29 && jours(x8) <= 30)

  // le fondateur reste maître : il prolonge et ça tient
  await req(F, `select public.admin_prolonger_essai('${b2}', 15)`)
  const apres = await bar(b2)
  T('D13', 'Le fondateur peut prolonger un bar signalé : la règle ne s’applique qu’à la création, elle ne revient pas toute seule', '≈ 15 jours', `${jours(apres)} jours`, jours(apres) >= 14 && jours(apres) <= 15)
}

// ---------- Même appareil ----------
{
  const t = uniq(), appareil = `app-${randomUUID()}`
  const u1 = await compte(`premier${t}@exemple.test`), b1 = await creer(u1, `Bar téléphone ${t}`)
  await req(u1, 'select public.enregistrer_appareil($1, $2)', [b1, appareil])
  await fixer(b1, 'essai', passe)
  const u2 = await compte(`totalement.autre${t}@exemple.test`), b2 = await creer(u2, `Un autre nom ${t}zz`)
  const avant = await bar(b2)
  T('D14', 'Avant de connaître l’appareil, un bar avec un autre e-mail et un autre nom a son mois normal', '≈ 30 jours', `${jours(avant)} jours`, jours(avant) >= 29)
  const r = await req(u2, 'select public.enregistrer_appareil($1, $2)', [b2, appareil])
  const apres = await bar(b2)
  T('D15', 'Quand l’app envoie le même identifiant d’appareil, le bar reprend la fin d’essai de l’ancien (déjà finie)', 'fin d’essai passée', `${code(r)} ; ${apres.essai_fin}`, !r.error && new Date(apres.essai_fin) < new Date())

  // ce qui est refusé en silence : pas le gérant, mauvais format, bar trop ancien, deuxième envoi
  const t2 = uniq(), uA = await compte(`gerant${t2}@exemple.test`), bA = await creer(uA, `Bar test appareil ${t2}`), intrus = await compte(`intrus${t2}@exemple.test`)
  await req(intrus, 'select public.enregistrer_appareil($1, $2)', [bA, `app-${randomUUID()}`])
  await req(uA, 'select public.enregistrer_appareil($1, $2)', [bA, 'trop court'])
  await req(uA, 'select public.enregistrer_appareil($1, $2)', [bA, "app-12345678901234567'; drop table x; --"])
  const rien = (await emp(bA)).appareil
  T('D16', 'Un autre compte, un identifiant trop court ou piégé : rien n’est enregistré', 'null', String(rien), rien === null)
  await admin("update public.etablissement set cree_le = now() - interval '3 days' where id = $1", [bA])
  await req(uA, 'select public.enregistrer_appareil($1, $2)', [bA, `app-${randomUUID()}`])
  const vieux = (await emp(bA)).appareil
  T('D17', 'Plus d’un jour après la création, l’appareil ne s’enregistre plus (on ne s’en sert pas pour accuser un bar ancien)', 'null', String(vieux), vieux === null)
  const t3 = uniq(), uB = await compte(`b${t3}@exemple.test`), bB = await creer(uB, `Bar unique envoi ${t3}`)
  const id1 = `app-${randomUUID()}`
  await req(uB, 'select public.enregistrer_appareil($1, $2)', [bB, id1]); await req(uB, 'select public.enregistrer_appareil($1, $2)', [bB, `app-${randomUUID()}`])
  T('D18', 'L’appareil ne s’écrit qu’une fois par bar (le deuxième envoi est ignoré)', id1, (await emp(bB)).appareil, (await emp(bB)).appareil === id1)
  const anon = await req(null, 'select public.enregistrer_appareil($1, $2)', [bB, `app-${randomUUID()}`])
  T('D19', 'Sans compte connecté, la fonction est refusée', 'refusée', code(anon), !!anon.error)
}

// ---------- Les indices faibles ne changent rien tout seuls ----------
{
  const t = uniq(), ip = `197.${Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 200)}.7`
  const u1 = await compte(`reseau1${t}@exemple.test`), b1 = await creer(u1, `Le Grand Bar ${t}`, IP(ip))
  await fixer(b1, 'essai', passe)
  const u2 = await compte(`reseau2${t}@exemple.test`), b2 = await creer(u2, `Autre enseigne ${t}q`, IP(ip))
  const u3 = await compte(`reseau3${t}@exemple.test`), b3 = await creer(u3, `LE GRAND BAR ${t}`)
  const x2 = await bar(b2), x3 = await bar(b3)
  T('D20', 'Même réseau seulement, ou même nom seulement : le nouveau bar garde son mois (beaucoup de gens partagent la même adresse)', '≈ 30 jours ×2', `${jours(x2)} ; ${jours(x3)}`, jours(x2) >= 29 && jours(x3) >= 29)
  const l = (await req(F, 'select * from public.admin_doublons()')).rows
  const de = (id) => l.find((x) => x.etablissement_id === id)
  T('D21', 'Mais le fondateur les voit : « même réseau » sur le deuxième bar, « même nom » sur le troisième', 'reseau ; nom', `${de(b2)?.raisons} ; ${de(b3)?.raisons}`, de(b2)?.raisons.join() === 'reseau' && de(b3)?.raisons.join() === 'nom')
  T('D22', 'On ne sort de la base que des identifiants de bars, des raisons et un nombre : jamais d’e-mail, d’adresse ni d’identifiant d’appareil', 'etablissement_id, raisons, lies', Object.keys(l[0] || {}).join(','), Object.keys(l[0] || {}).join(',') === 'etablissement_id,raisons,lies')
  const non = []
  for (const uid of [u1, u2]) { const r = await req(uid, 'select * from public.admin_doublons()'); if (r.error?.message !== 'pas_fondateur') non.push(code(r)) }
  const a = await req(null, 'select * from public.admin_doublons()'); if (!a.error) non.push('anon')
  T('D23', 'Seul le fondateur lit les doublons', 'promoteurs et anonymes refusés', non.join(' | ') || 'refusés', non.length === 0)
}

// ---------- Les verrous ----------
{
  const t = uniq(), u = await compte(`verrou${t}@exemple.test`), b = await creer(u, `Bar verrou ${t}`)
  const lect = []
  for (const tb of ['bar_empreinte', 'plateforme_secret']) { const r = await req(u, `select count(*) from public.${tb}`); if (!r.error) lect.push(tb) }
  const ecr = await req(u, 'update public.bar_empreinte set appareil = null'); if (!ecr.error) lect.push('écriture')
  for (const f of ["empreinte_hachee('x')", `appliquer_limite_essai('${b}')`, "email_normalise('a@b.c')", 'ip_client()']) { const r = await req(u, `select public.${f}`); if (!r.error) lect.push(f) }
  T('D24', 'Un compte ne lit ni n’écrit la mémoire, le sel ni les fonctions internes', 'tout refusé', lect.join(',') || 'tout refusé', lect.length === 0)
  const anon = await req(null, 'select count(*) from public.bar_empreinte'); 
  T('D25', 'Sans compte non plus', 'refusé', code(anon), !!anon.error)
}

// ---------- Ne casse jamais la création d'un bar ----------
{
  await admin('alter table public.bar_empreinte rename to bar_empreinte_cassee')
  let ok = false, msg = ''
  try { const t = uniq(); const id = await creer(await compte(`casse${t}@exemple.test`), `Bar malgré tout ${t}`); ok = !!(await bar(id)) } catch (e) { msg = e.message }
  await admin('alter table public.bar_empreinte_cassee rename to bar_empreinte')
  T('D26', 'Même si la mémoire anti-doublons est cassée, le bar se crée (jamais un client bloqué à cause de ça)', 'bar créé', ok ? 'bar créé' : msg, ok)
}

// ---------- Les anciens bars sont retenus, et un bar supprimé laisse sa trace ----------
{
  const t = uniq(), u = await compte(`ancien.bar${t}@gmail.com`), b = await creer(u, `Ancienne adresse ${t}`)
  await admin('delete from public.bar_empreinte where etablissement_id = $1', [b])
  await admin(SAUVEGARDE)
  const e = await emp(b)
  T('D27', 'La migration retient aussi les bars qui existaient déjà (e-mail normalisé, nom, fin d’essai), sans appareil ni réseau', 'ligne présente, appareil et réseau vides', `email=${!!e?.email_h} fin=${!!e?.fin_essai} app=${e?.appareil} ip=${e?.ip_h}`, !!e?.email_h && !!e?.fin_essai && e.appareil === null && e.ip_h === null)
  // la même boîte sous une autre écriture, avec un ancien essai fini
  await fixer(b, 'essai', passe); await admin('update public.bar_empreinte set fin_essai = $2 where etablissement_id = $1', [b, passe])
  await admin("update public.etablissement set statut = 'suspendu' where id = $1", [b])
  await req(F, `select public.admin_supprimer_bar('${b}')`)
  const reste = await emp(b)
  const u2 = await compte(`ancienbar${t}+neuf@gmail.com`), b2 = await creer(u2, `Retour ${t}zz`)
  const x2 = await bar(b2)
  T('D28', 'Le fondateur a supprimé l’ancien bar : sa trace reste, et la même personne ne retrouve pas un mois gratuit', 'trace gardée, fin d’essai passée', `trace=${!!reste} ; ${x2.essai_fin}`, !!reste && new Date(x2.essai_fin) < new Date())
}

// ---------- Rejouer la migration : la création d'un bar n'est pas touchée par l'ordre des choses ----------
{
  const t = uniq(), u = await compte(`simple${t}@exemple.test`), id = await creer(u, `Bar tout simple ${t}`)
  const x = await bar(id)
  T('D29', 'Un bar sans aucun lien avec un autre garde son mois complet', '≈ 30 jours, essai', `${x.statut}, ${jours(x)} j`, x.statut === 'essai' && jours(x) >= 29)
}

// ---------- Les comptes de test sont hors de la règle ----------
{
  const t = uniq(), appareil = `app-${randomUUID()}`
  const u1 = await compte(`test-barpoint-${t}a@gmail.com`), b1 = await creer(u1, `Bar de test un ${t}`, IP('41.74.9.9'))
  await req(u1, 'select public.enregistrer_appareil($1, $2)', [b1, appareil])
  await fixer(b1, 'essai', passe)
  const u2 = await compte(`test-barpoint-${t}b@gmail.com`), b2 = await creer(u2, `Bar de test deux ${t}`, IP('41.74.9.9'))
  await req(u2, 'select public.enregistrer_appareil($1, $2)', [b2, appareil])
  const x2 = await bar(b2)
  T('D30', 'Deux comptes de test (test-barpoint-…@gmail.com) sur le même appareil : aucune trace gardée, aucun plafond (les tests réels ne se bloquent pas entre eux)', 'pas d’empreinte ; ≈ 30 jours', `${(await emp(b1)) ? 'empreinte' : 'rien'} ; ${jours(x2)} j`, !(await emp(b1)) && !(await emp(b2)) && jours(x2) >= 29)
  // ce que la migration retire : une mémoire de bar de test déjà enregistrée (l'ancienne version du trigger les retenait)
  await admin('insert into public.bar_empreinte (etablissement_id, email_h, fin_essai) values ($1, $2, now())', [b1, 'h'])
  const vrai = await creer(await compte(`vrai.client${t}@exemple.test`), `Vrai bar ${t}q`)
  await admin(MIG2.slice(MIG2.indexOf('delete from public.bar_empreinte')))
  T('D31', 'La migration efface la mémoire des bars de test déjà enregistrés, pas celle des vrais bars', 'test effacé, vrai gardé', `${(await emp(b1)) ? 'test gardé' : 'test effacé'}, ${(await emp(vrai)) ? 'vrai gardé' : 'vrai effacé'}`, !(await emp(b1)) && !!(await emp(vrai)))
}

const ok = bilan('base-doublons'); await pool.end(); process.exit(ok ? 0 : 1)
