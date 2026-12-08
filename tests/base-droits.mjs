// F1, F2, F5, F8, F9, F10 : les règles de la base, vérifiées sur un vrai PostgreSQL (simulation de Supabase autour).
import { pool, admin, req, T, bilan, creerUtilisateur, creerBar, ajouterMembre, envoyer, compter, code, randomUUID } from './base-lib.mjs'

const A = await creerUtilisateur('gerantA'), B = await creerUtilisateur('gerantB'), S = await creerUtilisateur('serveurA')
const barA = await creerBar(A, 'Bar A'), barB = await creerBar(B, 'Bar B')
await ajouterMembre(S, barA, 'serveur')

// ---------- Création d'un bar ----------
{
  const r = await req(A, 'select role, etablissement_id from public.adhesion where utilisateur = $1', [A])
  T('B0a', 'Créer un bar : on en devient le gérant', 'une adhésion « gerant » sur le bar créé', JSON.stringify(r.rows.map((x) => x.role)), r.rows.length === 1 && r.rows[0].role === 'gerant' && r.rows[0].etablissement_id === barA)
  const anon = await req(null, "select public.creer_etablissement('Pirate', '')")
  T('B0b', 'Sans compte : impossible de créer un bar', 'refusé', code(anon), !!anon.error)
  const vide = await req(A, "select public.creer_etablissement('   ', '')")
  T('B0c', 'Nom de bar vide refusé', 'refusé', code(vide), !!vide.error)
  const direct = await req(A, "insert into public.etablissement (nom, cree_par) values ('Direct', $1)", [A])
  const direct2 = await req(A, 'insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, $3)', [A, barB, 'gerant'])
  T('B0d', 'On ne peut pas s’ajouter soi-même à un autre bar, ni créer un bar sans passer par la fonction', 'les 2 refusés', `${code(direct)} | ${code(direct2)}`, !!direct.error && !!direct2.error)
}

// ---------- F1 : un serveur ne peut pas faire ce qui est réservé au gérant, même en contournant l'écran ----------
{
  const interdits = ['CLOTURER', 'ANNULER_VENTE', 'PRODUIT_SAUVER', 'PERSONNEL_MVT', 'CAISSE_MOUVEMENT', 'SALAIRE', 'CORRECTION_OUVRIR', 'NOUVELLE_JOURNEE', 'RELEVE', 'RELEVE_ANNULER']
  const res = {}
  for (const t of interdits) res[t] = await envoyer(S, barA, t, { prix_achat: 5000 })
  const tous = interdits.every((t) => res[t].error?.message === 'reserve_au_gerant' && res[t].error.code === '42501')
  T('F1a', 'Un serveur envoie directement à la base clôture, annulation, prix d’achat, salaire, caisse...', 'chaque geste refusé « reserve_au_gerant » (403)', interdits.map((t) => `${t}:${res[t].error?.message ?? 'ACCEPTÉ'}`).join(' '), tous)
  const prise = await envoyer(S, barA, 'PRISE', { panier: { beninoise: 1 } })
  T('F1b', 'Un serveur peut noter une prise (son rôle)', 'accepté', code(prise), !prise.error)
  const lecture = await req(S, 'select count(*) n from public.operation where etablissement_id = $1', [barA])
  const lecture2 = await req(S, 'select count(*) n from public.etat_soiree')
  T('F1c', 'Un serveur ne lit rien du journal (prix d’achat, salaires, caisse y sont)', '0 ligne lue', `journal=${lecture.rows?.[0].n} état=${lecture2.rows?.[0].n}`, lecture.rows?.[0].n === '0' && lecture2.rows?.[0].n === '0')
  const inconnu = await envoyer(A, barA, 'GESTE_INVENTE', {})
  T('F1d', 'Un geste inconnu est refusé même pour le gérant', 'refusé « type_inconnu »', code(inconnu), inconnu.error?.message === 'type_inconnu' || inconnu.error?.code === '23503')
  const local = await envoyer(A, barA, 'SET_QTE', { id: 'beninoise', qte: 3 })
  T('F1e', 'Un geste d’écran (SET_QTE) n’a pas sa place dans le journal', 'refusé', code(local), !!local.error)
}

// ---------- F1 bis : pas de compte du tout ----------
{
  const w = await req(null, 'insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, $3, $4, now())', [randomUUID(), barA, 'PRISE', '{}'])
  const r = await req(null, 'select * from public.operation')
  const r2 = await req(null, 'select * from public.etablissement')
  T('F1f', 'Sans compte (clé publique seule) : ni écriture, ni lecture', 'tout refusé', `${code(w)} | ${code(r)} | ${code(r2)}`, !!w.error && !!r.error && !!r2.error)
  const sansBar = await req(randomUUID(), 'insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, $3, $4, now())', [randomUUID(), barA, 'PRISE', '{}'])
  T('F1g', 'Identifiant d’utilisateur qui n’est membre d’aucun bar : refusé', 'refusé (RLS ou « pas_membre »)', code(sansBar), !!sansBar.error)
}

// ---------- F2 : le bar A et le bar B sont étanches ----------
{
  await envoyer(B, barB, 'AJOUTER_SERVEUR', { nom: 'Secret' })
  const lus = await req(A, 'select count(*) n from public.operation where etablissement_id = $1', [barB])
  const lusTout = await req(A, 'select distinct etablissement_id from public.operation')
  const bars = await req(A, 'select id from public.etablissement')
  const adh = await req(A, 'select utilisateur from public.adhesion where etablissement_id = $1', [barB])
  const etat = await req(A, 'select * from public.etat_soiree where etablissement_id = $1', [barB])
  T('F2a', 'Le gérant A tente de lire le bar B (journal, bar, membres, état)', 'zéro ligne partout', `journal B=${lus.rows[0].n} ; bars vus=${bars.rows.length} ; membres B=${adh.rows.length} ; état B=${etat.rows.length}`, lus.rows[0].n === '0' && bars.rows.length === 1 && bars.rows[0].id === barA && adh.rows.length === 0 && etat.rows.length === 0 && lusTout.rows.every((x) => x.etablissement_id === barA))
  const avant = await compter(barB)
  const ecrit = await envoyer(A, barB, 'AJOUTER_SERVEUR', { nom: 'Intrus' })
  const apres = await compter(barB)
  T('F2b', 'Le gérant A tente d’écrire dans le bar B', 'refusé, rien écrit', `${code(ecrit)} ; avant=${avant} après=${apres}`, !!ecrit.error && avant === apres)
  const usurpe = await req(A, 'insert into public.operation (id, etablissement_id, type, charge, saisi_le, cree_par) values ($1, $2, $3, $4, now(), $5)', [randomUUID(), barA, 'AJOUTER_SERVEUR', '{}', B])
  const seq = await req(A, 'insert into public.operation (id, etablissement_id, type, charge, saisi_le, seq) values ($1, $2, $3, $4, now(), 1)', [randomUUID(), barA, 'AJOUTER_SERVEUR', '{}'])
  T('F2c', 'Le client ne peut pas choisir l’auteur (cree_par) ni le numéro d’ordre (seq)', 'les 2 refusés (droit de colonne)', `${code(usurpe)} | ${code(seq)}`, !!usurpe.error && !!seq.error)
  const maj = await req(A, 'update public.etat_soiree set cloture = true where etablissement_id = $1', [barA])
  const maj2 = await req(A, "update public.adhesion set role = 'gerant' where utilisateur = $1", [S])
  T('F2d', 'Le gérant ne peut pas bricoler l’état de la journée ni les rôles directement', 'refusés', `${code(maj)} | ${code(maj2)}`, !!maj.error && !!maj2.error)
  const ecritC = await req(A, "insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, 'AJOUTER_SERVEUR', '[]', now())", [randomUUID(), barA])
  T('F2e', 'Le contenu d’une opération doit être un objet (pas une liste ou un texte)', 'refusé (contrainte)', code(ecritC), !!ecritC.error)
}

// ---------- F5 et F10 : la même opération deux fois (réessai réseau, deux téléphones) ----------
{
  const id = randomUUID()
  const un = await envoyer(A, barA, 'AJOUTER_SERVEUR', { nom: 'Jean' }, id)
  const deux = await envoyer(A, barA, 'AJOUTER_SERVEUR', { nom: 'Jean' }, id)
  const n = await compter(barA, `and id = '${id}'`)
  T('F5', 'Envoyer deux fois le même identifiant', '1 seule ligne ; la 2e reçoit « deja_enregistree »', `1re=${code(un)} 2e=${code(deux)} lignes=${n}`, !un.error && deux.error?.message === 'deja_enregistree' && deux.error.code === '23505' && n === 1)
  const id2 = randomUUID()
  const reponses = await Promise.all(Array.from({ length: 8 }, () => envoyer(A, barA, 'AJOUTER_SERVEUR', { nom: 'Koffi' }, id2)))
  const acceptees = reponses.filter((r) => !r.error).length, doublons = reponses.filter((r) => r.error?.message === 'deja_enregistree').length
  const n2 = await compter(barA, `and id = '${id2}'`)
  T('F10', 'La même opération arrive en même temps de 8 téléphones', '1 seule en base, les 7 autres voient « deja_enregistree »', `acceptées=${acceptees} doublons=${doublons} autres=${8 - acceptees - doublons} lignes=${n2}`, acceptees === 1 && doublons === 7 && n2 === 1)
}

// ---------- F8 : une journée clôturée ne bouge plus (sauf correction ouverte par le gérant) ----------
{
  const bar = await creerBar(A, 'Bar F8')
  const ok = async (t, c) => code(await envoyer(A, bar, t, c))
  const pasOk = async (t, c, attendu = 'soiree_cloturee') => { const r = await envoyer(A, bar, t, c); return r.error?.message === attendu ? attendu : code(r) }
  await ok('AJOUTER_SERVEUR', { nom: 'Jean' })
  const avantCloture = [await ok('PRISE', { panier: { beninoise: 1 } }), await ok('AJOUTER_DEPENSE', { label: 'Glace', montant: 1000 })]
  T('F8a', 'Journée ouverte : prises et dépenses acceptées', '2 acceptés', avantCloture.join(' | '), avantCloture.every((x) => x === 'accepté'))
  const c1 = await ok('CLOTURER', {})
  const c2 = await envoyer(A, bar, 'CLOTURER', {})
  T('F8b', 'Clôturer, puis clôturer encore', '1re acceptée, 2e « deja_cloturee »', `${c1} | ${code(c2)}`, c1 === 'accepté' && c2.error?.message === 'deja_cloturee')
  const refus = { PRISE: await pasOk('PRISE', { panier: { beninoise: 1 } }), ENCAISSER_COMMANDE: await pasOk('ENCAISSER_COMMANDE', {}), AJOUTER_DEPENSE: await pasOk('AJOUTER_DEPENSE', {}), CAISSE_MOUVEMENT: await pasOk('CAISSE_MOUVEMENT', {}), ANNULER_VENTE: await pasOk('ANNULER_VENTE', {}), ARDOISE_PAYER: await pasOk('ARDOISE_PAYER', {}), REMISE: await pasOk('REMISE', {}), PERSONNEL_MVT_tiroir: await pasOk('PERSONNEL_MVT', { source: 'tiroir' }), FACTURE_PAYER_tiroir: await pasOk('FACTURE_PAYER', { source: 'tiroir' }), COMMANDE_RECUE_tiroir: await pasOk('COMMANDE_RECUE', { paiement: 'tiroir' }), AVOIR_rembourse: await pasOk('ARDOISE_AVOIR_SOLDER', { mode: 'rembourse' }) }
  T('F8c', 'Écriture dans une journée clôturée', 'chacune refusée « soiree_cloturee » (dont les gestes qui touchent le tiroir)', Object.entries(refus).map(([k, v]) => `${k}:${v}`).join(' '), Object.values(refus).every((v) => v === 'soiree_cloturee'))
  const libres = [await ok('PERSONNEL_MVT', { source: 'autre' }), await ok('PRODUIT_SAUVER', {}), await ok('NOM_BAR', {}), await ok('STOCK_COMPTER', {}), await ok('AJOUTER_CASIERS', {})]
  T('F8d', 'Ce qui ne touche pas à la journée reste possible (réglages, stock, avance hors tiroir)', 'acceptés', libres.join(' | '), libres.every((x) => x === 'accepté'))
  const sansCloture = await envoyer(A, await creerBar(A, 'Bar F8 bis'), 'CORRECTION_OUVRIR', { motif: 'x' })
  T('F8e', 'Ouvrir une correction sur une journée pas clôturée', 'refusé « correction_impossible »', code(sansCloture), sansCloture.error?.message === 'correction_impossible')
  const o = await ok('CORRECTION_OUVRIR', { motif: 'Dépense oubliée' })
  const dansCorrection = [await ok('AJOUTER_DEPENSE', { label: 'Oubli', montant: 500 }), await ok('ANNULER_VENTE', {}), await ok('PERSONNEL_MVT', { source: 'tiroir' })]
  const priseEnCorrection = await pasOk('PRISE', { panier: { beninoise: 1 } })
  T('F8f', 'Correction ouverte par le gérant : dépenses et annulations repassent, mais pas de nouvelle prise', 'correction + 3 acceptés ; PRISE refusée', `${o} ; ${dansCorrection.join(' | ')} ; PRISE:${priseEnCorrection}`, o === 'accepté' && dansCorrection.every((x) => x === 'accepté') && priseEnCorrection === 'soiree_cloturee')
  const f = await ok('CORRECTION_FERMER', {})
  const apresFermeture = await pasOk('AJOUTER_DEPENSE', {})
  const fermerEncore = await envoyer(A, bar, 'CORRECTION_FERMER', {})
  T('F8g', 'Correction terminée : la journée est de nouveau figée', 'fermée ; dépense refusée ; fermer encore refusé', `${f} ; ${apresFermeture} ; ${code(fermerEncore)}`, f === 'accepté' && apresFermeture === 'soiree_cloturee' && fermerEncore.error?.message === 'pas_de_correction')
  const nj = await ok('NOUVELLE_JOURNEE', {})
  const priseNouvelle = await ok('PRISE', { panier: { beninoise: 1 } })
  T('F8h', 'Nouvelle journée : tout repart', 'acceptés', `${nj} | ${priseNouvelle}`, nj === 'accepté' && priseNouvelle === 'accepté')
  const e = await admin('select cloture, correction from public.etat_soiree where etablissement_id = $1', [bar])
  T('F8i', 'L’état tenu par la base est cohérent avec ce qui précède', 'ni clôturée ni en correction', JSON.stringify(e.rows[0]), e.rows[0].cloture === false && e.rows[0].correction === false)
}

// ---------- F8 en concurrence : aucune prise ne passe après la clôture ----------
{
  const bar = await creerBar(A, 'Bar course')
  await envoyer(A, bar, 'AJOUTER_SERVEUR', { nom: 'Jean' })
  const envois = []
  for (let i = 0; i < 25; i++) envois.push(envoyer(A, bar, 'PRISE', { panier: { beninoise: 1 }, i }))
  envois.push(envoyer(A, bar, 'CLOTURER', {}))
  for (let i = 25; i < 50; i++) envois.push(envoyer(A, bar, 'PRISE', { panier: { beninoise: 1 }, i }))
  const rep = await Promise.all(envois)
  const cl = (await admin("select seq from public.operation where etablissement_id = $1 and type = 'CLOTURER'", [bar])).rows
  const apres = (await admin("select count(*) n from public.operation where etablissement_id = $1 and type = 'PRISE' and seq > $2", [bar, cl[0]?.seq ?? 0])).rows[0].n
  const autres = rep.filter((r) => r.error && r.error.message !== 'soiree_cloturee')
  const seqs = (await admin('select seq from public.operation where etablissement_id = $1 order by seq', [bar])).rows.map((r) => Number(r.seq))
  T('F8j', '50 prises envoyées en même temps qu’une clôture', 'une seule clôture ; aucune prise enregistrée APRÈS elle ; seul refus possible : « soiree_cloturee »', `clôtures=${cl.length} prises après la clôture=${apres} autres erreurs=${autres.length} (${[...new Set(autres.map((a) => a.error.message))]}) acceptées=${rep.filter((r) => !r.error).length}/51`, cl.length === 1 && apres === '0' && autres.length === 0)
  T('F8k', 'Les numéros d’ordre du journal sont tous distincts et croissants', 'aucun doublon', `${seqs.length} opérations, doublons=${seqs.length - new Set(seqs).size}`, seqs.length === new Set(seqs).size && seqs.every((s, i) => i === 0 || s > seqs[i - 1]))
}

// ---------- F9 : on n'efface rien, on ne modifie rien ----------
{
  const bar = await creerBar(A, 'Bar F9')
  await envoyer(A, bar, 'AJOUTER_SERVEUR', { nom: 'Jean' })
  const v = await envoyer(A, bar, 'ENCAISSER_COMMANDE', { montant: 1400 })
  const avant = await compter(bar)
  const sup = await req(A, 'delete from public.operation where id = $1', [v.id])
  const maj = await req(A, 'update public.operation set charge = \'{"montant":1}\' where id = $1', [v.id])
  const vid = await req(A, 'truncate public.operation')
  const supServeur = await req(S, 'delete from public.operation', [])
  const supBar = await req(A, 'delete from public.etablissement where id = $1', [bar])
  const supAdh = await req(A, 'delete from public.adhesion where etablissement_id = $1', [bar])
  T('F9a', 'Le gérant tente DELETE, UPDATE, TRUNCATE sur le journal, et DELETE du bar et de ses membres', 'tout refusé', [sup, maj, vid, supBar, supAdh].map(code).join(' | '), [sup, maj, vid, supBar, supAdh].every((r) => !!r.error) && !!supServeur.error)
  const viaApi = await req(A, 'delete from public.operation where id = $1', [v.id], 'service_role')
  const viaApi2 = await req(A, "update public.operation set type = 'REMISE' where id = $1", [v.id], 'service_role')
  const viaSuper = await admin('delete from public.operation where id = $1', [v.id]).then(() => 'SUPPRIMÉ', (e) => e.message)
  const apres = await compter(bar)
  T('F9b', 'Même la clé « service » de l’API (qui ignore les règles RLS) et un administrateur de la base ne peuvent pas effacer ni modifier', 'refusés « immuable » ; le journal garde ses lignes', `service: ${code(viaApi)} | ${code(viaApi2)} | admin: ${viaSuper} ; lignes avant=${avant} après=${apres}`, viaApi.error?.message === 'immuable' && viaApi2.error?.message === 'immuable' && viaSuper === 'immuable' && avant === apres)
}

// ---------- Le journal se relit dans l'ordre ----------
{
  const bar = await creerBar(A, 'Bar ordre')
  for (let i = 0; i < 30; i++) await envoyer(A, bar, 'AJOUTER_SERVEUR', { i })
  const r = await req(A, 'select charge from public.operation where etablissement_id = $1 order by seq', [bar])
  T('B1', 'Le gérant relit son journal dans l’ordre où la base l’a validé', '30 lignes, dans l’ordre 0..29', `${r.rows.length} lignes, ordre respecté=${r.rows.every((x, i) => x.charge.i === i)}`, r.rows.length === 30 && r.rows.every((x, i) => x.charge.i === i))
}

await pool.end()
process.exit(bilan('base-droits') ? 0 : 1)
