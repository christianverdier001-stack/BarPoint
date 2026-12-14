// Console du fondateur : accès réservé, suspension d'un bar refusée par la base, journal qui ne se modifie pas, aucun montant qui sort.
// Sur un vrai PostgreSQL local.
import { readFileSync } from 'node:fs'
import { pool, admin, req, T, bilan, creerUtilisateur, creerBar, ajouterMembre, envoyer, code, randomUUID, donnerCode } from './base-lib.mjs'

const MIG_FONDATEUR = readFileSync(`${process.env.MIGRATIONS}/20261223000100_fondateur_initial.sql`, 'utf8')
const P = await creerUtilisateur('promoteur'), C = await creerUtilisateur('caissier'), X = await creerUtilisateur('autre'), Z = await creerUtilisateur('intrus')
const bar = await creerBar(P, 'Bar promoteur'), barX = await creerBar(X, 'Bar autre')
await ajouterMembre(C, bar, 'utilisateur')
const F = randomUUID()
const rpc = (uid, fn, args = '') => req(uid, `select * from public.${fn}(${args})`)

// ---------- Avant toute désignation : personne n'est fondateur ----------
{
  const n = (await admin('select count(*) n from public.plateforme_admin')).rows[0].n
  T('AD1', 'La migration ne désigne personne tant que le compte fondateur n’existe pas (elle ne casse rien)', '0 fondateur', n, n === '0')
  const f = await req(P, 'select public.est_fondateur() as f')
  T('AD2', 'Un promoteur n’est pas fondateur', 'false', String(f.rows?.[0].f), f.rows?.[0].f === false)
}

// ---------- La désignation par la migration : le compte avec la bonne adresse, personne d'autre ----------
{
  await admin("insert into auth.users (id, email) values ($1, 'BarPoiint@Gmail.com')", [F])
  await admin(MIG_FONDATEUR)
  await admin(MIG_FONDATEUR) // rejouée : rien de plus
  const l = (await admin('select utilisateur from public.plateforme_admin')).rows.map((r) => r.utilisateur)
  T('AD3', 'La migration désigne le compte de l’adresse du fondateur (casse sans importance), une seule fois, et personne d’autre', '1 ligne : F', `${l.length}`, l.length === 1 && l[0] === F)
  const f = await req(F, 'select public.est_fondateur() as f')
  T('AD4', 'Le fondateur est reconnu', 'true', String(f.rows?.[0].f), f.rows?.[0].f === true)
}

// ---------- L'accès : réservé au fondateur, côté base ----------
{
  const fns = [['admin_bars'], ['admin_invitations'], ['admin_journal', '50'], ['admin_changer_statut', `'${bar}', 'suspendu', ''`], ['admin_changer_plan', `'${bar}', 'premium'`], ['admin_prolonger_essai', `'${bar}', 10`]]
  const refus = []
  for (const uid of [P, C, X, Z]) for (const [fn, a] of fns) { const r = await rpc(uid, fn, a); if (r.error?.message !== 'pas_fondateur') refus.push(`${fn}:${code(r)}`) }
  T('AD5', 'Promoteur, caissier ou inconnu : chaque fonction d’administration répond « pas_fondateur »', 'aucune exception', refus.join(' | ') || 'aucune', refus.length === 0)
  const anon = []
  for (const [fn, a] of [...fns, ['est_fondateur']]) { const r = await req(null, `select * from public.${fn}(${a || ''})`); if (!r.error) anon.push(fn) }
  T('AD6', 'Sans compte connecté, aucune de ces fonctions n’est appelable', 'toutes refusées', anon.join(',') || 'toutes refusées', anon.length === 0)
  const garde = await req(P, 'select public.exiger_fondateur()')
  T('AD7', 'La garde interne n’est pas appelable de l’extérieur', 'permission refusée', code(garde), !!garde.error && /permission denied/.test(garde.error.message))
}

// ---------- Les tables sont fermées ----------
{
  const lecture = [], ecriture = []
  for (const t of ['plateforme_admin', 'journal_plateforme']) {
    for (const uid of [P, F]) { const r = await req(uid, `select count(*) from public.${t}`); if (!r.error) lecture.push(`${t}:${uid === F ? 'fondateur' : 'promoteur'}`) }
  }
  const ins = await req(P, 'insert into public.plateforme_admin (utilisateur) values ($1)', [P]); if (!ins.error) ecriture.push('promoteur s’ajoute fondateur')
  const ins2 = await req(F, 'insert into public.plateforme_admin (utilisateur) values ($1)', [P]); if (!ins2.error) ecriture.push('le fondateur écrit directement')
  const st = await req(P, "update public.etablissement set statut = 'actif', plan = 'premium' where id = $1", [bar]); if (!st.error) ecriture.push('le promoteur change son statut ou son plan')
  const st2 = await req(F, "update public.etablissement set statut = 'actif' where id = $1", [bar]); if (!st2.error) ecriture.push('le fondateur change le statut sans passer par la fonction')
  T('AD8', 'Aucun compte (même le fondateur) ne lit ou n’écrit ces tables directement ; un promoteur ne touche ni à son statut ni à son plan', 'tout refusé', `${lecture.join(',')} ${ecriture.join(',')}`.trim() || 'tout refusé', lecture.length === 0 && ecriture.length === 0)
}

// ---------- Ce que le fondateur voit : des compteurs, jamais l'argent ----------
let lignes
{
  await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 5 })
  await envoyer(P, bar, 'CAISSE_FOND', { montant: 98765 })
  const inv = await req(P, "select public.inviter($1, 'Koffi', 'Caissier', array['caisse'], '', '') as code", [bar])
  const r = await rpc(F, 'admin_bars')
  lignes = r.rows || []
  const miens = lignes.filter((x) => x.id === bar || x.id === barX) // la base peut contenir les bars d'autres suites
  const b = lignes.find((x) => x.id === bar)
  T('AD9', 'La liste montre tous les bars, avec comptes, invitations en attente, dernière activité et gestes des 7 jours', '2 bars ; comptes 2 ; 1 invitation ; 2 gestes', `${miens.length} bars ; ${b?.nb_comptes} comptes ; ${b?.nb_invitations} invit ; ${b?.gestes_7j} gestes`, miens.length === 2 && lignes.length >= 2 && b.nb_comptes === 2 && b.nb_invitations === 1 && b.gestes_7j === 2 && !!b.derniere_activite)
  const cols = Object.keys(b || {}).sort().join(',')
  const attendues = 'abonnement_fin,abonnement_mois,cree_le,derniere_activite,essai_fin,gestes_7j,id,nb_comptes,nb_invitations,nom,plan,promoteur_email,statut,statut_le,type'
  T('AD10', 'Aucune colonne ne porte d’argent : ni ventes, ni caisse, ni journal (la caisse à 98 765 n’apparaît nulle part)', attendues, cols, cols === attendues && !JSON.stringify(lignes).includes('98765'))
  const iv = await rpc(F, 'admin_invitations')
  iv.rows = (iv.rows || []).filter((x) => x.bar_id === bar)
  const ivCols = Object.keys(iv.rows?.[0] || {}).sort().join(',')
  T('AD11', 'Les invitations sont listées SANS leur code (le code donne l’accès à un bar)', 'pas de colonne code', ivCols, iv.rows?.length === 1 && !ivCols.split(',').includes('code') && iv.rows[0].etat === 'en_attente' && !JSON.stringify(iv.rows).includes(inv.rows[0].code))
}

// ---------- Nouveau bar : un essai de 30 jours ----------
{
  await donnerCode(Z)
  const neuf = await req(Z, "select public.creer_etablissement('Bar neuf', 'Bar') as id")
  const l = (await admin('select statut, plan, essai_fin from public.etablissement where id = $1', [neuf.rows[0].id])).rows[0]
  const jours = Math.round((new Date(l.essai_fin) - Date.now()) / 86400000)
  T('AD12', 'Un bar créé aujourd’hui commence en essai (30 jours), plan essentiel', 'essai / essentiel / ~30 j', `${l.statut} / ${l.plan} / ${jours} j`, l.statut === 'essai' && l.plan === 'essentiel' && jours >= 29 && jours <= 30)
  const ancien = (await admin('select statut from public.etablissement where id = $1', [bar])).rows[0].statut
  T('AD12b', 'Un bar de test inséré directement prend le défaut « essai » (les bars RÉELS déjà en service, eux, passent « actif » à la migration : à vérifier sur la vraie base)', 'essai', ancien, ancien === 'essai')
}

// ---------- Suspendre : la base refuse les nouveaux gestes, la lecture reste ----------
{
  await admin("update public.etablissement set statut = 'actif' where id in ($1, $2)", [bar, barX])
  const avant = await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  const s = await rpc(F, 'admin_changer_statut', `'${bar}', 'suspendu', 'Abonnement impayé'`)
  const promo = await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  const caissier = await envoyer(C, bar, 'PRISE', { heure: '20:00', panier: {}, serveurId: 'x' })
  T('AD13', 'Bar suspendu : le promoteur ET le caissier sont refusés avec « bar_suspendu » (code de la famille « réessayer plus tard »)', '55000:bar_suspendu ×2', `${code(promo)} | ${code(caissier)}`, !avant.error && !s.error && promo.error?.message === 'bar_suspendu' && promo.error.code === '55000' && caissier.error?.message === 'bar_suspendu')
  const lu = await req(P, 'select count(*) n from public.operation where etablissement_id = $1', [bar])
  T('AD14', 'Bar suspendu : le promoteur relit toujours son journal (rien ne s’efface)', 'lecture possible, gestes gardés', `${lu.rows?.[0].n}`, Number(lu.rows?.[0].n) >= 3)
  const autre = await envoyer(X, barX, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  T('AD15', 'Les autres bars ne sont pas touchés', 'accepté', code(autre), !autre.error)
  const etranger = await envoyer(Z, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  T('AD16', 'Un étranger qui essaie d’écrire dans le bar suspendu n’apprend pas qu’il est suspendu', 'pas « bar_suspendu »', code(etranger), !!etranger.error && etranger.error.message !== 'bar_suspendu')
  const nb = (await admin('select count(*) n from public.operation where etablissement_id = $1', [bar])).rows[0].n
  const react = await rpc(F, 'admin_changer_statut', `'${bar}', 'actif', 'Payé'`)
  const apres = await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  const nb2 = (await admin('select count(*) n from public.operation where etablissement_id = $1', [bar])).rows[0].n
  T('AD17', 'Réactivé : le promoteur écrit de nouveau, et les gestes refusés pendant la suspension n’ont rien laissé', 'accepté ; +1 geste', `${code(apres)} ; ${nb} -> ${nb2}`, !react.error && !apres.error && Number(nb2) === Number(nb) + 1)
  await rpc(F, 'admin_changer_statut', `'${bar}', 'resilie', ''`)
  const res = await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  T('AD18', 'Résilié : même refus qu’une suspension', 'bar_suspendu', code(res), res.error?.message === 'bar_suspendu')
  await rpc(F, 'admin_changer_statut', `'${bar}', 'essai', ''`)
  const ess = await envoyer(P, bar, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 1 })
  const e = (await admin('select statut, essai_fin from public.etablissement where id = $1', [bar])).rows[0]
  T('AD19', 'En essai : le bar travaille ; repasser en essai redonne 30 jours si la fin d’essai était dépassée ou absente', 'accepté ; fin d’essai dans le futur', `${code(ess)} ; ${e.essai_fin}`, !ess.error && e.statut === 'essai' && new Date(e.essai_fin) > new Date())
}

// ---------- Les décisions sont refusées si elles sont fausses ----------
{
  const bad = []
  for (const [fn, a] of [['admin_changer_statut', `'${bar}', 'banni', ''`], ['admin_changer_statut', `'${bar}', null, ''`], ['admin_changer_plan', `'${bar}', 'gold'`], ['admin_prolonger_essai', `'${bar}', 0`], ['admin_prolonger_essai', `'${bar}', 366`], ['admin_changer_statut', `'${randomUUID()}', 'actif', ''`]]) {
    const r = await rpc(F, fn, a); if (!r.error) bad.push(`${fn}(${a})`)
  }
  T('AD20', 'Statut ou plan inconnu, durée hors limites, bar inexistant : tout est refusé', 'six refus', bad.join(' | ') || 'six refus', bad.length === 0)
  const avant = (await admin('select essai_fin from public.etablissement where id = $1', [bar])).rows[0].essai_fin
  await rpc(F, 'admin_prolonger_essai', `'${bar}', 14`)
  const apres = (await admin('select essai_fin from public.etablissement where id = $1', [bar])).rows[0].essai_fin
  const jours = Math.round((new Date(apres) - new Date(avant)) / 86400000)
  T('AD21', 'Prolonger un essai de 14 jours ajoute 14 jours à la fin d’essai', '+14 j', `+${jours} j`, jours === 14)
  await rpc(F, 'admin_changer_plan', `'${bar}', 'premium'`)
  const p = (await admin('select plan from public.etablissement where id = $1', [bar])).rows[0].plan
  T('AD22', 'Le fondateur change le plan', 'premium', p, p === 'premium')
}

// ---------- Le journal ----------
{
  const nb0 = (await admin('select count(*) n from public.journal_plateforme')).rows[0].n
  await rpc(F, 'admin_changer_plan', `'${bar}', 'premium'`)          // déjà premium : rien
  await rpc(F, 'admin_changer_statut', `'${bar}', 'essai', 'encore'`) // déjà en essai : rien
  const nb1 = (await admin('select count(*) n from public.journal_plateforme')).rows[0].n
  T('AD23', 'Un changement qui ne change rien n’écrit rien dans le journal', 'même nombre de lignes', `${nb0} -> ${nb1}`, nb0 === nb1)
  const j = await rpc(F, 'admin_journal', '200')
  const actions = new Set((j.rows || []).map((x) => x.action))
  T('AD24', 'Le journal d’activité mêle les décisions du fondateur, les bars créés et les comptes arrivés dans un bar', 'statut, plan, essai, bar_cree', [...actions].join(','), ['statut', 'plan', 'essai', 'bar_cree'].every((a) => actions.has(a)))
  const motif = (j.rows || []).find((x) => x.action === 'statut' && /Abonnement impayé/.test(x.detail))
  T('AD25', 'La décision garde l’ancien et le nouveau statut, et le motif', '« actif → suspendu : Abonnement impayé »', motif?.detail, /actif → suspendu : Abonnement impayé/.test(motif?.detail || ''))
  const maj = await admin("update public.journal_plateforme set detail = 'effacé'").catch((e) => ({ error: e }))
  const sup = await admin('delete from public.journal_plateforme').catch((e) => ({ error: e }))
  T('AD26', 'Le journal de la plateforme ne se modifie pas et ne s’efface pas, même pour l’administrateur de la base', 'immuable ×2', `${maj.error?.message} | ${sup.error?.message}`, maj.error?.message === 'immuable' && sup.error?.message === 'immuable')
  const lim = await rpc(F, 'admin_journal', '1')
  T('AD27', 'La limite du journal est respectée (au moins 1)', '1 ligne', String(lim.rows?.length), lim.rows?.length === 1)
}

// ---------- Supprimer un bar : seulement le fondateur, seulement un bar suspendu ----------
{
  const P2 = await creerUtilisateur('promoteur2'), C2 = await creerUtilisateur('caissier2')
  const cible = await creerBar(P2, 'Bar à supprimer'), temoin = await creerBar(X, 'Bar témoin')
  await ajouterMembre(C2, cible, 'utilisateur')
  await envoyer(P2, cible, 'AJOUTER_CASIERS', { id: 'beninoise', casiers: 5 })
  await envoyer(P2, cible, 'CAISSE_FOND', { montant: 4321 })
  await envoyer(X, temoin, 'CAISSE_FOND', { montant: 1111 })
  await req(P2, "select public.inviter($1, 'Awa', 'Serveuse', array['caisse'], '', '')", [cible])
  await admin("insert into public.appareil_push (utilisateur, etablissement_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.exemple.test/abcdefghijklmnopqrstuvwxyz', 'p256dh-bidon-0123456789', 'auth-bidon-0123456789')", [P2, cible])
  await admin("insert into public.notification_envoyee (etablissement_id, cle) values ($1, 'cle-test')", [cible])
  const compte = async (eid) => ({
    bar: Number((await admin('select count(*) n from public.etablissement where id = $1', [eid])).rows[0].n),
    gestes: Number((await admin('select count(*) n from public.operation where etablissement_id = $1', [eid])).rows[0].n),
    membres: Number((await admin('select count(*) n from public.adhesion where etablissement_id = $1', [eid])).rows[0].n),
    invitations: Number((await admin('select count(*) n from public.invitation where etablissement_id = $1', [eid])).rows[0].n),
    appareils: Number((await admin('select count(*) n from public.appareil_push where etablissement_id = $1', [eid])).rows[0].n),
    etat: Number((await admin('select count(*) n from public.etat_soiree where etablissement_id = $1', [eid])).rows[0].n),
  })
  const avantT = JSON.stringify(await compte(temoin)), avantC = await compte(cible)

  const refus = []
  for (const uid of [P2, C2, X, Z]) { const r = await rpc(uid, 'admin_supprimer_bar', `'${cible}'`); if (r.error?.message !== 'pas_fondateur') refus.push(code(r)) }
  const anon = await req(null, 'select public.admin_supprimer_bar($1)', [cible])
  T('AD28', 'Même le promoteur du bar ne peut pas le supprimer : seule la garde fondateur répond, et sans compte la fonction n’est pas appelable', 'pas_fondateur ×4, anonyme refusé', `${refus.join('|') || 'pas_fondateur ×4'} ; anonyme : ${anon.error ? 'refusé' : 'ACCEPTÉ'}`, refus.length === 0 && !!anon.error)

  const non = []
  for (const st of ['essai', 'actif', 'resilie']) {
    await admin('update public.etablissement set statut = $2 where id = $1', [cible, st])
    const r = await rpc(F, 'admin_supprimer_bar', `'${cible}'`)
    if (r.error?.message !== 'bar_non_suspendu') non.push(`${st}:${code(r)}`)
  }
  const encore = await compte(cible)
  T('AD29', 'Un bar en essai, actif ou résilié ne se supprime pas (« bar_non_suspendu »), et rien n’est touché', 'refusé ×3, tout intact', `${non.join('|') || 'refusé ×3'} ; intact=${JSON.stringify(encore) === JSON.stringify(avantC)}`, non.length === 0 && JSON.stringify(encore) === JSON.stringify(avantC))

  const inconnu = await rpc(F, 'admin_supprimer_bar', `'${randomUUID()}'`)
  T('AD30', 'Un bar qui n’existe pas : « bar_inconnu »', 'bar_inconnu', inconnu.error?.message, inconnu.error?.message === 'bar_inconnu')

  await admin("update public.etablissement set statut = 'suspendu' where id = $1", [cible])
  const ok1 = await rpc(F, 'admin_supprimer_bar', `'${cible}'`)
  const apres = await compte(cible)
  T('AD31', 'Un bar suspendu est supprimé avec tout ce qui lui appartient : fiche, gestes, liens des comptes, invitations, appareils, état de la journée', 'tout à 0', `${code(ok1)} ; ${JSON.stringify(apres)}`, !ok1.error && Object.values(apres).every((n) => n === 0) && avantC.gestes === 2 && avantC.membres === 2 && avantC.invitations === 1 && avantC.appareils === 1)
  const restes = (await admin('select count(*) n from public.notification_envoyee where etablissement_id = $1', [cible])).rows[0].n
  const comptes = (await admin('select count(*) n from auth.users where id = any($1)', [[P2, C2]])).rows[0].n
  T('AD32', 'Les personnes gardent leur compte (elles pourront créer un autre bar) ; les notifications du bar sont parties aussi', '2 comptes ; 0 notification', `${comptes} comptes ; ${restes} notification`, comptes === '2' && restes === '0')
  T('AD33', 'Un autre bar n’est pas touché', 'identique', String(JSON.stringify(await compte(temoin)) === avantT), JSON.stringify(await compte(temoin)) === avantT)

  const j = await rpc(F, 'admin_journal', '200')
  const ligne = (j.rows || []).find((x) => x.action === 'supprime' && x.nom_bar === 'Bar à supprimer')
  T('AD34', 'La suppression reste écrite dans le journal de la plateforme, avec le nom du bar et ce qui est parti', '« 2 gestes, 2 comptes »', ligne?.detail, ligne?.detail === '2 gestes, 2 comptes')

  const verrous = (await admin("select tgname, tgenabled from pg_trigger where tgname in ('operation_immuable', 'etablissement_sans_suppression', 'adhesion_sans_suppression') order by 1")).rows
  const sup1 = await admin("delete from public.operation where etablissement_id = $1", [temoin]).catch((e) => ({ error: e }))
  const sup2 = await admin("delete from public.etablissement where id = $1", [temoin]).catch((e) => ({ error: e }))
  T('AD35', 'Les verrous sont tous remis : le journal et les bars des autres restent impossibles à effacer', '3 verrous actifs, 2 refus', `${verrous.map((v) => v.tgname + '=' + v.tgenabled).join(',')} ; ${sup1.error?.message} / ${sup2.error?.message}`, verrous.length === 3 && verrous.every((v) => v.tgenabled === 'O') && sup1.error?.message === 'immuable' && sup2.error?.message === 'immuable')

  const encore2 = await rpc(F, 'admin_supprimer_bar', `'${cible}'`)
  T('AD36', 'Supprimer deux fois : la seconde répond « bar_inconnu »', 'bar_inconnu', encore2.error?.message, encore2.error?.message === 'bar_inconnu')
}

// ---------- Fin de l'essai gratuit : un bar en essai dont la date est passée n'enregistre plus ----------
{
  const MIG_ANCIENS = readFileSync(`${process.env.MIGRATIONS}/20261225000100_essai_bars_existants.sql`, 'utf8')
  const PE = await creerUtilisateur('promoteurEssai'), CE = await creerUtilisateur('caissierEssai'), XE = await creerUtilisateur('etrangerEssai')
  const b = await creerBar(PE, 'Bar essai'); await ajouterMembre(CE, b, 'utilisateur')
  const geste = (uid, montant) => envoyer(uid, b, 'CAISSE_FOND', { montant })
  const fixer = (statut, fin) => admin('update public.etablissement set statut = $2, essai_fin = $3 where id = $1', [b, statut, fin])

  await fixer('essai', new Date(Date.now() + 5 * 86400000).toISOString())
  const avant = await geste(PE, 1000)
  await fixer('essai', new Date(Date.now() - 60000).toISOString())
  const p = await geste(PE, 2000), c = await geste(CE, 3000), etr = await geste(XE, 4000)
  T('AD37', 'Essai en cours : les gestes passent ; essai terminé : le promoteur ET le caissier sont refusés (« essai_termine », code 55000)', 'accepté ; refusé ×2', `${code(avant)} ; ${code(p)} | ${code(c)}`, !avant.error && p.error?.code === '55000' && /essai_termine/.test(p.error.message) && c.error?.code === '55000' && /essai_termine/.test(c.error.message))
  T('AD38', 'Un étranger n’apprend pas que l’essai est terminé (refus habituel, sans « essai_termine »)', 'refus sans la raison', code(etr), !!etr.error && !/essai_termine/.test(etr.error.message))
  const lecture = await req(PE, 'select statut, essai_fin from public.etablissement where id = $1', [b])
  T('AD39', 'La lecture reste possible, avec le statut et la date de fin (l’app les affiche)', 'statut essai + date passée', `${lecture.rows?.[0]?.statut} ${lecture.rows?.[0]?.essai_fin?.toISOString?.().slice(0, 10)}`, lecture.rows?.[0]?.statut === 'essai' && new Date(lecture.rows[0].essai_fin) < new Date())
  const rien = await geste(PE, 2000).then((r) => r.error?.code)
  await fixer('essai', null)
  const sansDate = await geste(PE, 5000)
  T('AD40', 'Un essai sans date de fin n’expire jamais', 'accepté', code(sansDate), !sansDate.error)
  await fixer('actif', new Date(Date.now() - 86400000).toISOString())
  const abonne = await geste(PE, 6000)
  T('AD41', 'Un bar « actif » (abonné) n’expire jamais, même avec une vieille date d’essai', 'accepté', code(abonne), !abonne.error)
  await fixer('essai', new Date(Date.now() - 86400000).toISOString())
  const bloque = await geste(PE, 7000)
  await rpc(F, 'admin_prolonger_essai', `'${b}', 7`)
  const apresProlongation = await geste(PE, 7000)
  T('AD42', 'Le fondateur prolonge l’essai de 7 jours : le bar enregistre de nouveau', 'refusé puis accepté', `${bloque.error?.code} puis ${code(apresProlongation)}`, bloque.error?.code === '55000' && !apresProlongation.error && rien === '55000')
  await fixer('essai', new Date(Date.now() - 86400000).toISOString())
  await rpc(F, 'admin_changer_statut', `'${b}', 'actif', 'a payé'`)
  const paye = await geste(PE, 8000)
  T('AD43', 'Le fondateur passe le bar en « actif » (il a payé) : le bar enregistre de nouveau', 'accepté', code(paye), !paye.error)

  // les bars qui existaient déjà : un mois à partir de leur création
  const A1 = await creerBar(PE, 'Ancien récent'), A2 = await creerBar(PE, 'Ancien décidé'), A3 = await creerBar(PE, 'Ancien suspendu'), A4 = await creerBar(PE, 'Ancien avec date')
  await admin("update public.etablissement set statut = 'actif', essai_fin = null, cree_le = now() - interval '10 days' where id = any($1)", [[A1, A2]])
  await admin("update public.etablissement set statut = 'suspendu', essai_fin = null where id = $1", [A3])
  await admin("update public.etablissement set statut = 'actif', essai_fin = '2031-01-01' where id = $1", [A4])
  await rpc(F, 'admin_changer_statut', `'${A2}', 'suspendu', 'x'`); await rpc(F, 'admin_changer_statut', `'${A2}', 'actif', 'rétabli à la main'`)
  await admin(MIG_ANCIENS); await admin(MIG_ANCIENS) // rejouée : sans effet
  const ligne = async (id) => (await admin('select statut, essai_fin, cree_le from public.etablissement where id = $1', [id])).rows[0]
  const [l1, l2, l3, l4] = [await ligne(A1), await ligne(A2), await ligne(A3), await ligne(A4)]
  const jours = Math.round((new Date(l1.essai_fin) - new Date(l1.cree_le)) / 86400000)
  T('AD44', 'Un ancien bar « actif » sans date passe en essai : fin = création + 30 jours (donc dans 20 jours s’il a 10 jours)', 'essai, +30 j depuis la création', `${l1.statut}, +${jours} j`, l1.statut === 'essai' && jours === 30 && new Date(l1.essai_fin) > new Date())
  T('AD45', 'La migration ne touche pas un bar dont le statut a été décidé à la main, un bar suspendu, ni un bar qui a déjà une date', 'actif ; suspendu ; actif', `${l2.statut} ; ${l3.statut} ; ${l4.statut}`, l2.statut === 'actif' && l2.essai_fin === null && l3.statut === 'suspendu' && l4.statut === 'actif')
}

// ---------- Abonnement payé : 1, 3, 6 ou 12 mois, renouvelable ----------
{
  const PA = await creerUtilisateur('promoteurAbo'), CA = await creerUtilisateur('caissierAbo'), XA = await creerUtilisateur('etrangerAbo')
  const b = await creerBar(PA, 'Bar abonné'); await ajouterMembre(CA, b, 'utilisateur')
  const geste = (uid, montant = 1000) => envoyer(uid, b, 'CAISSE_FOND', { montant })
  const ligne = async () => (await admin('select statut, essai_fin, abonnement_fin from public.etablissement where id = $1', [b])).rows[0]
  const mois = (d, n) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x }
  const proche = (a, bb, tolMs = 5000) => Math.abs(new Date(a) - new Date(bb)) < tolMs
  const act = (m, note = '') => rpc(F, 'admin_activer_abonnement', `'${b}', ${m}, '${note}'`)

  // pendant l'essai (5 jours restants) : les mois commencent à la fin de l'essai
  const finEssai = new Date(Date.now() + 5 * 86400000)
  await admin("update public.etablissement set statut = 'essai', essai_fin = $2 where id = $1", [b, finEssai.toISOString()])
  const r1 = await act(3, 'MoMo 15000')
  const l1 = await ligne()
  T('AD46', 'Payer 3 mois pendant l’essai : le bar passe « actif » et l’abonnement va jusqu’à la fin de l’essai + 3 mois (aucun jour perdu)', `actif, ${mois(finEssai, 3).toISOString()}`, `${l1.statut}, ${l1.abonnement_fin?.toISOString()}`, !r1.error && l1.statut === 'actif' && proche(l1.abonnement_fin, mois(finEssai, 3)))

  // renouveler pendant que l'abonnement court : les mois s'ajoutent à la fin
  await act(1)
  const l2 = await ligne()
  T('AD47', 'Renouveler avant la fin : le mois s’ajoute à la fin de l’abonnement (4 mois au total depuis la fin de l’essai)', mois(finEssai, 4).toISOString(), l2.abonnement_fin?.toISOString(), proche(l2.abonnement_fin, mois(finEssai, 4)))

  // 12 mois, 6 mois : les durées permises ; le reste est refusé
  await admin("update public.etablissement set abonnement_fin = now() - interval '2 days' where id = $1", [b])
  await act(6); const l3 = await ligne()
  T('AD48', 'Abonnement déjà fini : les mois comptent à partir de maintenant (pas de la vieille date)', mois(new Date(), 6).toISOString(), l3.abonnement_fin?.toISOString(), proche(l3.abonnement_fin, mois(new Date(), 6), 60000))
  const refus = []
  for (const m of [2, 5, 13, -1, 24]) { const r = await act(m); if (r.error?.message !== 'duree_invalide') refus.push(`${m}:${code(r)}`) }
  const nul = await rpc(F, 'admin_activer_abonnement', `'${b}', null, ''`)
  T('AD49', 'Seules les durées 1, 3, 6, 12 (et 0 = offert) sont acceptées', 'toutes les autres refusées', refus.join(' | ') + (nul.error?.message === 'duree_invalide' ? '' : ' | null accepté') || 'refusées', refus.length === 0 && nul.error?.message === 'duree_invalide')

  // la fin d'abonnement bloque, comme la fin d'essai
  await admin("update public.etablissement set abonnement_fin = now() + interval '3 days' where id = $1", [b])
  const ok1 = await geste(PA)
  await admin("update public.etablissement set abonnement_fin = now() - interval '1 minute' where id = $1", [b])
  const p = await geste(PA), c = await geste(CA), e = await geste(XA)
  T('AD50', 'Abonnement en cours : les gestes passent ; abonnement terminé : le promoteur ET le caissier sont refusés (« abonnement_termine », 55000)', 'accepté ; refusé ×2', `${code(ok1)} ; ${code(p)} | ${code(c)}`,
    !ok1.error && p.error?.message === 'abonnement_termine' && p.error.code === '55000' && c.error?.message === 'abonnement_termine')
  T('AD51', 'Un étranger n’apprend pas la raison (refus habituel)', 'pas « abonnement_termine »', code(e), !!e.error && e.error.message !== 'abonnement_termine')
  const lect = await req(PA, 'select statut, abonnement_fin from public.etablissement where id = $1', [b])
  T('AD52', 'Le bar peut toujours LIRE sa date de fin (l’écran en a besoin)', '1 ligne', lect.error ? code(lect) : String(lect.rows.length), !lect.error && lect.rows.length === 1)

  // renouveler débloque tout de suite
  await act(1, 'renouvelé')
  const apres = await geste(PA, 7000)
  T('AD53', 'Après le renouvellement, le bar enregistre de nouveau (et les gestes en attente dans le téléphone peuvent partir)', 'accepté', code(apres), !apres.error)

  // sans date : jamais d'expiration ; 0 = offert
  await act(0, 'ami du fondateur')
  const l4 = await ligne(); const sansFin = await geste(PA, 8000)
  T('AD54', '0 = accès offert : « actif » sans date de fin, n’expire jamais', 'actif, null, accepté', `${l4.statut}, ${l4.abonnement_fin}, ${code(sansFin)}`, l4.statut === 'actif' && l4.abonnement_fin === null && !sansFin.error)
  await admin("update public.etablissement set statut = 'actif', abonnement_fin = null where id = $1", [b])
  const ancien = await geste(PA, 9000)
  T('AD55', 'Un bar « actif » qui existait avant (sans date) n’est pas touché', 'accepté', code(ancien), !ancien.error)

  // un bar suspendu qu'on active est remis en service ; la décision est dans le journal
  await rpc(F, 'admin_changer_statut', `'${b}', 'suspendu', 'x'`)
  await act(1, 'a payé après relance')
  const l5 = await ligne()
  const j = (await admin("select detail from public.journal_plateforme where etablissement_id = $1 and action = 'abonnement' order by id", [b])).rows.map((x) => x.detail)
  T('AD56', 'Activer un bar suspendu le remet « actif » ; chaque activation est dans le journal avec sa note et sa date de fin', 'actif ; journal avec « +1 mois » et la note', `${l5.statut} ; ${j[j.length - 1]}`, l5.statut === 'actif' && /^\+1 mois, jusqu'au \d\d\/\d\d\/\d{4} : a payé après relance$/.test(j[j.length - 1]) && j.length === 6)

  // droits
  const non = []
  for (const uid of [PA, CA, XA]) { const r = await rpc(uid, 'admin_activer_abonnement', `'${b}', 1, ''`); if (r.error?.message !== 'pas_fondateur') non.push(code(r)) }
  const anon = await req(null, `select public.admin_activer_abonnement('${b}', 1, '')`)
  const inconnu = await rpc(F, 'admin_activer_abonnement', `'${randomUUID()}', 1, ''`)
  // la durée choisie est gardée (pour l'afficher à côté de « Actif »)
  await act(12); const m12 = (await admin('select abonnement_mois from public.etablissement where id = $1', [b])).rows[0].abonnement_mois
  const lc = await req(CA, 'select abonnement_mois from public.etablissement where id = $1', [b])
  const ladm = (await rpc(F, 'admin_bars')).rows.find((x) => x.id === b)
  T('AD62', 'Activer 12 mois : la durée « 12 » est gardée, la console la voit, un caissier du bar peut la lire (l’écran d’accueil en a besoin)', '12 ; 12 ; 12', `${m12} ; ${ladm?.abonnement_mois} ; ${lc.rows?.[0]?.abonnement_mois}`, m12 === 12 && ladm?.abonnement_mois === 12 && lc.rows?.[0]?.abonnement_mois === 12)
  await act(0); const m0 = (await admin('select abonnement_mois, abonnement_fin from public.etablissement where id = $1', [b])).rows[0]
  T('AD63', '« Offrir sans fin » garde 0 (à vie) et supprime la date de fin', '0 ; pas de date', `${m0.abonnement_mois} ; ${m0.abonnement_fin}`, m0.abonnement_mois === 0 && m0.abonnement_fin === null)
  const mauvais = await admin('update public.etablissement set abonnement_mois = 7 where id = $1', [b]).then(() => 'accepté', () => 'refusé')
  T('AD64', 'La base refuse une durée inventée (7 mois)', 'refusé', mauvais, mauvais === 'refusé')

  // le nom du bar : renommer dans les paramètres (geste NOM_BAR) met aussi à jour le nom gardé dans la base (console, invitations)
  const avantNom = (await admin('select nom from public.etablissement where id = $1', [b])).rows[0].nom
  const rn = await envoyer(PA, b, 'NOM_BAR', { nom: '  Chez Tata Carine  ' })
  const apresNom = (await admin('select nom from public.etablissement where id = $1', [b])).rows[0].nom
  const consoleNom = (await rpc(F, 'admin_bars')).rows.find((x) => x.id === b)?.nom
  T('AD65', 'Renommer le bar dans les paramètres met à jour son nom dans la base : la console voit le nouveau nom', 'ancien nom changé ; « Chez Tata Carine » partout', `${avantNom} -> ${apresNom} ; console ${consoleNom} ; ${code(rn)}`, apresNom === 'Chez Tata Carine' && consoleNom === 'Chez Tata Carine' && avantNom !== apresNom)

  T('AD57', 'Seul le fondateur active un abonnement ; un bar inconnu est refusé', 'promoteur, caissier, inconnu, anonyme refusés ; bar_inconnu', `${non.join(' | ') || 'refusés'} ; ${anon.error ? 'anon refusé' : 'anon accepté'} ; ${code(inconnu)}`, non.length === 0 && !!anon.error && inconnu.error?.message === 'bar_inconnu')
}

// ---------- Nettoyage des bars de test par le fondateur ----------
{
  const t1 = await creerUtilisateur('test-barpoint-n1'), vrai = await creerUtilisateur('vrai-client')
  // les adresses de test ont une forme précise : on les fabrique à la main
  const compte = async (email) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, email]); return id }
  const a = await compte(`test-barpoint-nett-${randomUUID().slice(0, 6)}@gmail.com`), b = await compte(`test-barpoint-nett-${randomUUID().slice(0, 6)}@example.com`)
  const m = await compte(`test-barpoint-nett-${randomUUID().slice(0, 6)}@gmail.com`), v = await compte(`vrai.client.${randomUUID().slice(0, 6)}@gmail.com`)
  const bA = await creerBar(a, 'Test A nettoyage'), bB = await creerBar(b, 'Test B nettoyage'), bV = await creerBar(v, 'Vrai bar nettoyage'), bM = await creerBar(m, 'Test avec un vrai membre')
  await ajouterMembre(v, bM, 'utilisateur') // un vrai compte est membre : ce bar ne doit pas partir
  await envoyer(a, bA, 'CAISSE_FOND', { montant: 1000 })
  await req(a, "select public.inviter($1, 'Koffi', 'Caissier', array['caisse'], '', '')", [bA])
  const refus = []
  for (const uid of [a, v]) { const r = await rpc(uid, 'admin_nettoyer_tests'); if (r.error?.message !== 'pas_fondateur') refus.push(code(r)) }
  const an = await req(null, 'select * from public.admin_nettoyer_tests()'); if (!an.error) refus.push('anon')
  T('AD58', 'Seul le fondateur nettoie : un promoteur, un compte de test et un anonyme sont refusés', 'pas_fondateur ×2 + anon refusé', refus.join(' | ') || 'refusés', refus.length === 0)
  const avantJ = Number((await admin("select count(*) n from public.journal_plateforme")).rows[0].n)
  const r = await rpc(F, 'admin_nettoyer_tests')
  const reste = (await admin('select nom from public.etablissement where id = any($1) order by nom', [[bA, bB, bV, bM]])).rows.map((x) => x.nom).join(', ')
  T('AD59', 'Les bars 100 % test partent (même avec une invitation et des gestes) ; un vrai bar et un bar de test qui a un vrai membre restent', 'Test avec un vrai membre, Vrai bar nettoyage', reste, !r.error && reste === 'Test avec un vrai membre, Vrai bar nettoyage')
  const cp = (await admin('select email from auth.users where id = any($1)', [[a, b, m, v]])).rows.map((x) => x.email.replace(/-[0-9a-f]{6}@/, '@').replace(/\.[0-9a-f]{6}@/, '@')).sort().join(', ')
  T('AD60', 'Les comptes de test sans bar partent ; le compte de test lié à un bar gardé et le vrai compte restent', 'test-barpoint-nett@gmail.com, vrai.client@gmail.com', cp, cp === 'test-barpoint-nett@gmail.com, vrai.client@gmail.com')
  const verrous = (await admin("select count(*) n from pg_trigger where tgname in ('operation_immuable','etablissement_sans_suppression','adhesion_sans_suppression') and tgenabled = 'O'")).rows[0].n
  const apresJ = Number((await admin("select count(*) n from public.journal_plateforme")).rows[0].n)
  T('AD61', 'Les verrous du journal sont remis ; le journal de la plateforme garde toutes ses lignes ; rejouer ne supprime plus rien', '3 verrous ; journal intact ; 0', `${verrous} ; ${apresJ === avantJ ? 'intact' : 'modifié'} ; ${(await rpc(F, 'admin_nettoyer_tests')).rows?.[0]?.bars_supprimes}`, verrous === '3' && apresJ === avantJ && (await rpc(F, 'admin_nettoyer_tests')).rows?.[0]?.bars_supprimes === 0)
}

const ok = bilan('base-admin'); await pool.end(); process.exit(ok ? 0 : 1)
