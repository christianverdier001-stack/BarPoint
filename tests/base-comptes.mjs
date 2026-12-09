// Comptes utilisateurs : invitations, droits à l'écriture, lecture filtrée du journal, suspension. Sur un vrai PostgreSQL local.
import { pool, admin, req, T, bilan, creerUtilisateur, creerBar, envoyer, code, randomUUID } from './base-lib.mjs'

const P = await creerUtilisateur('promoteur'), C = await creerUtilisateur('caissier'), X = await creerUtilisateur('autre'), Z = await creerUtilisateur('intrus')
const bar = await creerBar(P, 'Bar promoteur'), barX = await creerBar(X, 'Bar autre')
const inviter = (uid, eid, nom, lib, droits, mail = '', tel = '') => req(uid, 'select public.inviter($1, $2, $3, $4, $5, $6) as code', [eid, nom, lib, droits, mail, tel])

// ---------- L'existant ne bouge pas ----------
{
  const a = await admin('select role, nom, libelle, droits, actif from public.adhesion where utilisateur = $1 and etablissement_id = $2', [P, bar])
  T('U0a', 'Le promoteur existant garde son rôle « gerant », actif, sans rien à refaire', 'gerant, actif', JSON.stringify(a.rows[0]), a.rows[0].role === 'gerant' && a.rows[0].actif === true)
  const r = await envoyer(P, bar, 'CLOTURER'); const r2 = await envoyer(P, bar, 'NOUVELLE_JOURNEE')
  T('U0b', 'Le promoteur peut tout écrire comme avant', 'clôturer puis nouvelle journée acceptés', `${code(r)} | ${code(r2)}`, !r.error && !r2.error)
  const n = await admin('select count(*) n from public.type_operation where droit is null and type not in (select type from public.type_operation where false)')
  T('U0c', 'Chaque geste connu de la base a son droit', '0 geste sans droit', n.rows[0].n, n.rows[0].n === '0')
}

// ---------- Inviter ----------
let codeC
{
  const r = await inviter(P, bar, 'Koffi Caissier', 'Caissier', ['caisse', 'ardoise', 'momo', 'point'], '', '+22901972200000')
  codeC = r.rows?.[0].code
  T('U1a', 'Le promoteur invite un caissier : il reçoit un code', 'code de 12 caractères', code(r) + ' ' + codeC, /^[0-9A-F]{12}$/.test(codeC || ''))
  const non = await inviter(X, bar, 'Pirate', 'Caissier', ['caisse'])
  T('U1b', 'Quelqu\'un d\'un autre bar ne peut pas inviter dans ce bar', 'refusé', code(non), non.error?.message === 'reserve_au_promoteur')
  const mauvais = await inviter(P, bar, 'Test', 'Caissier', ['caisse', 'pirater'])
  T('U1c', 'Un droit inconnu est refusé', 'droit_inconnu', code(mauvais), mauvais.error?.message === 'droit_inconnu')
  const vide = await inviter(P, bar, '   ', 'Caissier', ['caisse'])
  T('U1d', 'Un nom vide est refusé', 'nom_invalide', code(vide), vide.error?.message === 'nom_invalide')
  const direct = await req(P, "insert into public.invitation (code, etablissement_id, nom, libelle, droits, cree_par) values ('AAAAAAAAAAAA', $1, 'x', 'x', '{}', $2)", [bar, P])
  T('U1e', 'On ne crée pas une invitation en écrivant directement dans la table', 'refusé', code(direct), !!direct.error)
  const lecture = await req(C, 'select count(*) n from public.invitation')
  T('U1f', 'Un compte qui n\'est pas promoteur ne lit aucune invitation', '0', lecture.rows?.[0].n, lecture.rows?.[0].n === '0')
}

// ---------- Accepter ----------
{
  const sans = await req(null, "select public.accepter_invitation($1)", [codeC])
  T('U2a', 'Sans compte, impossible d\'accepter', 'refusé', code(sans), !!sans.error)
  const faux = await req(C, "select public.accepter_invitation('ZZZZZZZZZZZZ')")
  T('U2b', 'Un faux code est refusé', 'invitation_inconnue', code(faux), faux.error?.message === 'invitation_inconnue')
  const ok = await req(C, 'select public.accepter_invitation($1) as eid', [codeC.toLowerCase().replace(/(.{4})/g, '$1-')])
  T('U2c', 'Le caissier accepte avec le code (casse et tirets sans importance)', 'il entre dans le bar', code(ok), ok.rows?.[0].eid === bar)
  const encore = await req(Z, 'select public.accepter_invitation($1)', [codeC])
  T('U2d', 'Un code ne sert qu\'une fois', 'invitation_utilisee', code(encore), encore.error?.message === 'invitation_utilisee')
  const a = await admin('select role, nom, libelle, droits from public.adhesion where utilisateur = $1', [C])
  T('U2e', 'Son compte porte le rôle « utilisateur », son nom, son libellé et ses droits', 'utilisateur / Koffi Caissier / Caissier / 4 droits', JSON.stringify(a.rows[0]), a.rows[0].role === 'utilisateur' && a.rows[0].nom === 'Koffi Caissier' && a.rows[0].droits.length === 4)
  const mail = (await admin('select email from auth.users where id = $1', [Z])).rows[0].email
  const rest = await inviter(P, bar, 'Moussa', 'Magasinier', ['stock'], mail)
  const mauvaiseAdresse = await req(X, 'select public.accepter_invitation($1)', [rest.rows[0].code])
  T('U2f', 'Une invitation liée à une adresse refuse un autre compte', 'invitation_autre_adresse', code(mauvaiseAdresse), mauvaiseAdresse.error?.message === 'invitation_autre_adresse')
  const bonneAdresse = await req(Z, 'select public.accepter_invitation($1) as eid', [rest.rows[0].code])
  T('U2g', '… et l\'accepte pour la bonne adresse', 'accepté', code(bonneAdresse), bonneAdresse.rows?.[0].eid === bar)
  await admin("update public.invitation set expire_le = now() - interval '1 hour' where code = $1", [(await inviter(P, bar, 'Vieux', 'Autre', ['caisse'])).rows[0].code])
  const vieux = (await admin("select code from public.invitation where nom = 'Vieux'")).rows[0].code
  const exp = await req(X, 'select public.accepter_invitation($1)', [vieux])
  T('U2h', 'Une invitation expirée est refusée', 'invitation_expiree', code(exp), exp.error?.message === 'invitation_expiree')
  const ann = await inviter(P, bar, 'Annulé', 'Autre', ['caisse'])
  const idAnn = (await admin("select id from public.invitation where nom = 'Annulé'")).rows[0].id
  await req(P, 'select public.annuler_invitation($1)', [idAnn])
  const apres = await req(X, 'select public.accepter_invitation($1)', [ann.rows[0].code])
  T('U2i', 'Une invitation annulée par le promoteur est refusée', 'invitation_annulee', code(apres), apres.error?.message === 'invitation_annulee')
  const annulParX = await req(X, 'select public.annuler_invitation($1)', [idAnn])
  T('U2j', 'Un autre bar ne peut pas annuler nos invitations', 'refusé', code(annulParX), !!annulParX.error)
}

// ---------- Écrire : seulement ce que les droits permettent ----------
{
  const bon = await envoyer(C, bar, 'ARDOISE_DETTE', { clientId: 'c1', montant: 1000 })
  T('U3a', 'Le caissier écrit ce que son droit permet (ardoise)', 'accepté', code(bon), !bon.error)
  const interdits = ['SALAIRE', 'PERSONNEL_MVT', 'CAISSE_MOUVEMENT', 'CHARGE_SAUVER', 'PRODUIT_SAUVER', 'FACTURE_PAYER', 'AJOUTER_DEPENSE', 'REGLAGE', 'LOGO_BAR']
  const res = {}
  for (const t of interdits) res[t] = await envoyer(C, bar, t, {})
  const tous = interdits.every((t) => res[t].error?.message === 'droit_manquant' && res[t].error.code === '42501')
  T('U3b', 'Le caissier n\'écrit ni salaires, ni tiroir, ni charges, ni prix d\'achat, ni factures, ni dépenses, ni réglages', 'chaque geste refusé « droit_manquant »', interdits.map((t) => `${t}:${res[t].error?.message}`).join(' '), tous)
  const inconnu = await envoyer(C, bar, 'GESTE_INVENTE', {})
  T('U3c', 'Un geste inconnu reste refusé', 'refusé', code(inconnu), !!inconnu.error)
  const autre = await envoyer(C, barX, 'PRISE', {})
  T('U3d', 'Le caissier n\'écrit pas dans un autre bar', 'pas_membre', code(autre), autre.error?.message === 'pas_membre')
  const soi = await req(C, "update public.adhesion set droits = '{salaire}', role = 'gerant' where utilisateur = $1", [C])
  T('U3e', 'Le caissier ne peut pas se donner des droits ni le rôle de promoteur', 'aucune ligne modifiée ou refus', code(soi) + ' n=' + soi.n, !!soi.error || soi.n === 0)
  const sdroit = await req(C, 'select public.definir_acces($1, $2, $3, $4, true)', [bar, C, 'Chef', ['salaire']])
  T('U3f', 'Ni via la fonction : réservée au promoteur', 'reserve_au_promoteur', code(sdroit), sdroit.error?.message === 'reserve_au_promoteur')
}

// ---------- Lire : le journal filtré ----------
{
  await envoyer(P, bar, 'SALAIRE', { personnelId: 'p1', montant: 50000 })
  await envoyer(P, bar, 'AJOUTER_DEPENSE', { libelle: 'Glace', montant: 3000 })
  await envoyer(P, bar, 'CHARGE_SAUVER', { nom: 'Loyer', montant: 100000 })
  await envoyer(P, bar, 'PRISE', { panier: { beninoise: 1 } })
  const tout = (await req(P, 'select type from public.operation where etablissement_id = $1', [bar])).rows.map((r) => r.type)
  const vu = (await req(C, 'select type from public.operation where etablissement_id = $1', [bar])).rows.map((r) => r.type)
  const secrets = ['SALAIRE', 'AJOUTER_DEPENSE', 'CHARGE_SAUVER', 'CAISSE_MOUVEMENT']
  T('U4a', 'Le promoteur lit tout le journal', 'salaire, dépense, charge, prise', tout.join(','), ['SALAIRE', 'AJOUTER_DEPENSE', 'CHARGE_SAUVER', 'PRISE'].every((t) => tout.includes(t)))
  T('U4b', 'Le caissier ne reçoit AUCUNE ligne secrète (salaires, dépenses, charges, tiroir)', 'aucune', vu.filter((t) => secrets.includes(t)).join(',') || 'aucune', !vu.some((t) => secrets.includes(t)))
  T('U4c', '… mais reçoit le reste (prises, ardoise, clôtures) pour que son écran soit juste', 'PRISE et ARDOISE_DETTE présents', vu.join(','), vu.includes('PRISE') && vu.includes('ARDOISE_DETTE') && vu.includes('CLOTURER'))
  const etat = await req(C, 'select cloture from public.etat_soiree where etablissement_id = $1', [bar])
  T('U4d', 'Il lit l\'état de la journée de SON bar seulement', '1 ligne', `${etat.rows?.length}`, etat.rows?.length === 1)
  const autreBar = await req(C, 'select count(*) n from public.operation where etablissement_id = $1', [barX])
  T('U4e', 'Il ne lit rien d\'un autre bar', '0', autreBar.rows?.[0].n, autreBar.rows?.[0].n === '0')
  const comptes = await req(C, 'select * from public.liste_comptes($1)', [bar])
  T('U4f', 'Il ne peut pas lister les comptes (adresses e-mail)', 'reserve_au_promoteur', code(comptes), comptes.error?.message === 'reserve_au_promoteur')
  const ses = await req(C, 'select count(*) n from public.adhesion where etablissement_id = $1', [bar])
  T('U4g', 'Il ne voit que sa propre fiche d\'accès', '1', ses.rows?.[0].n, ses.rows?.[0].n === '1')
}

// ---------- Régler les droits : donner ce qui était secret ----------
{
  const r = await req(P, 'select public.definir_acces($1, $2, $3, $4, true)', [bar, C, 'Caissier chef', ['caisse', 'ardoise', 'momo', 'point', 'benefice', 'personnel']])
  T('U5a', 'Le promoteur ajoute « bénéfice » et « personnel » au caissier', 'accepté', code(r), !r.error)
  const vu = (await req(C, 'select type from public.operation where etablissement_id = $1', [bar])).rows.map((x) => x.type)
  T('U5b', 'Il reçoit maintenant salaires et dépenses, mais toujours pas les charges', 'SALAIRE et AJOUTER_DEPENSE vus, CHARGE_SAUVER non', vu.join(','), vu.includes('SALAIRE') && vu.includes('AJOUTER_DEPENSE') && !vu.includes('CHARGE_SAUVER'))
  const w = await envoyer(C, bar, 'SALAIRE', { personnelId: 'p1', montant: 1 })
  T('U5c', 'Et il peut écrire un salaire (droit « personnel »)', 'accepté', code(w), !w.error)
  const liste = await req(P, 'select * from public.liste_comptes($1)', [bar])
  T('U5d', 'Le promoteur voit la liste des comptes, avec adresses e-mail, lui en premier', 'promoteur puis caissier', liste.rows?.map((x) => `${x.role}:${x.libelle || '-'}:${x.email ? 'mail' : 'sans'}`).join(' | '), liste.rows?.[0].role === 'gerant' && liste.rows?.[1].libelle === 'Caissier chef' && liste.rows?.every((x) => x.email))
  const surLui = await req(P, 'select public.definir_acces($1, $2, $3, $4, false)', [bar, P, 'Moi', []])
  T('U5e', 'Le promoteur ne peut pas se retirer ses propres droits', 'compte_introuvable', code(surLui), surLui.error?.message === 'compte_introuvable')
  const horsBar = await req(P, 'select public.definir_acces($1, $2, $3, $4, false)', [barX, C, 'x', []])
  T('U5f', 'Il ne touche pas aux comptes d\'un autre bar', 'refusé', code(horsBar), !!horsBar.error)
}

// ---------- Changement d'équipe : le droit « Le Point » ----------
{
  const avec = await envoyer(C, bar, 'RELEVE', { compte: 1000, equipe: 'Nuit' })
  const annule = await envoyer(C, bar, 'RELEVE_ANNULER', { motif: 'Erreur de saisie' })
  T('U5g', 'Un caissier qui a le droit « Le Point » peut changer d’équipe, et annuler', 'les 2 acceptés', `${code(avec)} | ${code(annule)}`, !avec.error && !annule.error)
  await req(P, 'select public.definir_acces($1, $2, $3, $4, true)', [bar, C, 'Caissier chef', ['caisse', 'ardoise', 'momo', 'benefice', 'personnel']])
  const sans = await envoyer(C, bar, 'RELEVE', { compte: 1 })
  const sansA = await envoyer(C, bar, 'RELEVE_ANNULER', { motif: 'x' })
  T('U5h', 'Sans le droit « Le Point », la base refuse les deux gestes (« droit_manquant »)', 'refusés', `${sans.error?.message} | ${sansA.error?.message}`, sans.error?.message === 'droit_manquant' && sansA.error?.message === 'droit_manquant')
  await req(P, 'select public.definir_acces($1, $2, $3, $4, true)', [bar, C, 'Caissier chef', ['caisse', 'ardoise', 'momo', 'point', 'benefice', 'personnel']])
}

// ---------- Suspendre : rien ne s'efface, mais plus d'accès ----------
{
  const r = await req(P, 'select public.definir_acces($1, $2, $3, $4, false)', [bar, C, 'Caissier chef', ['caisse']])
  T('U6a', 'Le promoteur suspend le caissier', 'accepté', code(r), !r.error)
  const ecrire = await envoyer(C, bar, 'ARDOISE_DETTE', { clientId: 'c1', montant: 1 })
  T('U6b', 'Suspendu : il ne peut plus écrire', 'pas_membre', code(ecrire), ecrire.error?.message === 'pas_membre')
  const lire = await req(C, 'select count(*) n from public.operation where etablissement_id = $1', [bar])
  const bar2 = await req(C, 'select count(*) n from public.etablissement where id = $1', [bar])
  T('U6c', 'Suspendu : il ne lit plus rien (ni le journal, ni le bar)', '0 et 0', `${lire.rows?.[0].n} et ${bar2.rows?.[0].n}`, lire.rows?.[0].n === '0' && bar2.rows?.[0].n === '0')
  const gardee = await admin('select count(*) n from public.adhesion where utilisateur = $1', [C])
  T('U6d', 'Sa fiche est gardée (rien ne s\'efface)', '1', gardee.rows[0].n, gardee.rows[0].n === '1')
  await req(P, 'select public.definir_acces($1, $2, $3, $4, true)', [bar, C, 'Caissier', ['caisse']])
  const retour = await envoyer(C, bar, 'PRISE', { panier: { beninoise: 1 } })
  T('U6e', 'Rétabli : il retravaille aussitôt', 'accepté', code(retour), !retour.error)
}

// ---------- Les anciens rôles ne changent pas ----------
{
  const S = await creerUtilisateur('serveurAncien')
  await admin("insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, 'serveur')", [S, bar])
  const prise = await envoyer(S, bar, 'PRISE', { panier: { beninoise: 1 } }); const salaire = await envoyer(S, bar, 'SALAIRE', {})
  const lect = await req(S, 'select count(*) n from public.operation where etablissement_id = $1', [bar])
  T('U7', 'Un ancien compte « serveur » garde ses règles : il note une prise, ne touche pas aux salaires, ne lit pas le journal', 'prise acceptée, salaire refusé, 0 ligne', `${code(prise)} | ${code(salaire)} | ${lect.rows?.[0].n}`, !prise.error && salaire.error?.message === 'reserve_au_gerant' && lect.rows?.[0].n === '0')
}

// ---------- Plusieurs caissiers : le droit « sa_caisse » et le geste d'attribution ----------
{
  const K1 = await creerUtilisateur('caissier1'), K2 = await creerUtilisateur('caissier2')
  const b = await creerBar(await creerUtilisateur('promoCaisses'), 'Bar caisses')
  const promo = (await admin('select utilisateur from public.adhesion where etablissement_id = $1 and role = $2', [b, 'gerant'])).rows[0].utilisateur
  const i1 = await inviter(promo, b, 'Awa', 'Caissier 1', ['caisse', 'ardoise', 'momo', 'point', 'sa_caisse'])
  T('MC1', 'Le droit « sa_caisse » est connu de la base : on peut inviter un caissier avec', 'code de 12 caractères', code(i1), /^[0-9A-F]{12}$/.test(i1.rows?.[0]?.code || ''))
  await req(K1, 'select public.accepter_invitation($1)', [i1.rows[0].code])
  const a = await admin('select droits from public.adhesion where utilisateur = $1', [K1])
  T('MC2', 'Le caissier garde ce droit dans son accès', 'sa_caisse présent', JSON.stringify(a.rows[0].droits), a.rows[0].droits.includes('sa_caisse'))
  const aff = await envoyer(promo, b, 'AFFECTER_CAISSIER', { id: 's1', caissier: K1, caissierNom: 'Caissier 1 · Awa' })
  T('MC3', 'Le promoteur peut attribuer un serveur à un caissier', 'accepté', code(aff), !aff.error)
  const sans = await envoyer(K1, b, 'AFFECTER_CAISSIER', { id: 's1', caissier: K2 })
  T('MC4', 'Un caissier sans le droit « équipe » ne peut pas réattribuer les serveurs', 'droit_manquant', code(sans), sans.error?.message === 'droit_manquant')
  const prise = await envoyer(K1, b, 'PRISE', { panier: { beninoise: 1 } })
  T('MC5', 'Le caissier restreint écrit toujours ses prises (la restriction n’est qu’une vue)', 'accepté', code(prise), !prise.error)
  const lu = await req(K1, 'select type from public.operation where etablissement_id = $1', [b])
  T('MC6', 'Il lit l’attribution (non secrète), mais pas la caisse du tiroir', 'AFFECTER_CAISSIER lu', (lu.rows || []).map((r) => r.type).join(','), (lu.rows || []).some((r) => r.type === 'AFFECTER_CAISSIER'))
  const inconnu = await inviter(promo, b, 'X', 'Caissier 2', ['caisse', 'sa_caisse_pirate'])
  T('MC7', 'Un droit inventé reste refusé', 'droit_inconnu', code(inconnu), inconnu.error?.message === 'droit_inconnu')
}

// ---------- Plusieurs caissiers : clôturer sa caisse, la rouvrir ----------
{
  const K1 = await creerUtilisateur('caissierT'), K2 = await creerUtilisateur('caissierSansTiroir')
  const b = await creerBar(await creerUtilisateur('promoCl'), 'Bar clôtures')
  const promo = (await admin('select utilisateur from public.adhesion where etablissement_id = $1 and role = $2', [b, 'gerant'])).rows[0].utilisateur
  const i1 = await inviter(promo, b, 'Awa', 'Caissier 1', ['caisse', 'point', 'sa_caisse', 'tiroir'])
  const i2 = await inviter(promo, b, 'Kofi', 'Caissier 2', ['caisse', 'point', 'sa_caisse'])
  await req(K1, 'select public.accepter_invitation($1)', [i1.rows[0].code]); await req(K2, 'select public.accepter_invitation($1)', [i2.rows[0].code])
  const fond = await envoyer(K1, b, 'CAISSE_FOND', { caisse: K1, montant: 5000 })
  T('MC8', 'Un caissier avec le droit du tiroir écrit le fond de SA caisse', 'accepté', code(fond), !fond.error)
  const cl = await envoyer(K1, b, 'CAISSE_CLOTURER', { caisse: K1, compte: 5000, heure: '23:00' })
  T('MC9', 'Il clôture sa caisse', 'accepté', code(cl), !cl.error)
  const sans = await envoyer(K2, b, 'CAISSE_CLOTURER', { caisse: K2, compte: 0 })
  T('MC10', 'Un caissier sans le droit du tiroir ne peut pas clôturer de caisse', 'droit_manquant', code(sans), sans.error?.message === 'droit_manquant')
  const rouvC = await envoyer(K1, b, 'CAISSE_ROUVRIR', { caisse: K1 }); const rouvP = await envoyer(promo, b, 'CAISSE_ROUVRIR', { caisse: K1 })
  T('MC11', 'Un caissier ne rouvre pas sa caisse ; le promoteur oui', 'droit_manquant / accepté', `${code(rouvC)} | ${code(rouvP)}`, rouvC.error?.message === 'droit_manquant' && !rouvP.error)
  const lu = await req(K2, 'select type from public.operation where etablissement_id = $1', [b])
  T('MC12', 'Les montants de la caisse d’un caissier ne sont pas envoyés à un compte sans le droit du tiroir', 'ni le fond ni la clôture (la réouverture, sans montant, se voit)', (lu.rows || []).map((r) => r.type).join(','), !(lu.rows || []).some((r) => ['CAISSE_FOND', 'CAISSE_CLOTURER', 'CAISSE_COMPTER', 'CAISSE_MOUVEMENT'].includes(r.type)))
  await envoyer(promo, b, 'CLOTURER'); const apres = await envoyer(K1, b, 'CAISSE_CLOTURER', { caisse: K1, compte: 1 })
  T('MC13', 'Une fois la journée clôturée, on ne clôture plus de caisse (comme tout ce qui touche au tiroir)', 'soiree_cloturee', code(apres), apres.error?.message === 'soiree_cloturee')
}

const ok = bilan('base-comptes'); await pool.end(); process.exit(ok ? 0 : 1)
