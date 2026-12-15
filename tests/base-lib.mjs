// Outils communs aux tests de la base : connexion locale, « agir comme tel utilisateur », enregistrement des résultats.
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
export { randomUUID }
export const pool = new pg.Pool({ max: 40 })
export const admin = (sql, params) => pool.query(sql, params)
export const resultats = []
export const T = (id, titre, attendu, observe, ok) => {
  resultats.push({ id, titre, attendu, observe, ok: !!ok })
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${id} ${titre}\n      attendu : ${attendu}\n      observé : ${observe}`)
}
export const bilan = (nom) => {
  const bons = resultats.filter((r) => r.ok).length
  console.log(`\nRÉSUMÉ ${nom} : ${bons} conformes / ${resultats.length}`)
  try { writeFileSync(`resultat-${nom}.json`, JSON.stringify(resultats, null, 1)) } catch { /* rien */ }
  return bons === resultats.length
}
// Exécute du SQL « comme » l'API de Supabase : rôle authenticated + jeton avec l'identifiant de l'utilisateur. uid = null : rôle anon.
export async function req(uid, sql, params = [], role = uid ? 'authenticated' : 'anon', entetes = null) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`set local role ${role}`)
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(uid ? { sub: uid, role } : { role })])
    if (entetes) await c.query("select set_config('request.headers', $1, true)", [JSON.stringify(entetes)])
    const r = await c.query(sql, params)
    await c.query('commit')
    return { rows: r.rows, n: r.rowCount }
  } catch (e) {
    try { await c.query('rollback') } catch { /* rien */ }
    return { error: { code: e.code, message: e.message } }
  } finally { c.release() }
}
export const creerUtilisateur = async (nom) => { const id = randomUUID(); await admin('insert into auth.users (id, email) values ($1, $2)', [id, `${nom}-${id.slice(0, 6)}@exemple.test`]); return id }
// Un bar « de départ » pour un test : inséré directement (comme le ferait creer_etablissement), SANS la limite d’un bar par compte,
// pour que les tests puissent en fabriquer beaucoup avec un seul compte. La vraie fonction est testée à part (base-durcissement : H1, H2).
export const creerBar = async (uid, nom = 'Bar test') => {
  const eid = randomUUID()
  await admin("insert into public.etablissement (id, nom, type, cree_par, carte_vide) values ($1, $2, 'Bar-Restau', $3, false)", [eid, nom, uid]) // carte de départ d'avant : ces tests jouent avec les produits d'exemple
  await admin("insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, 'gerant')", [uid, eid])
  await admin('insert into public.etat_soiree (etablissement_id) values ($1)', [eid])
  return eid
}
// Un code de création déjà réservé par ce compte (comme s'il avait donné le code du fondateur) : sans lui, creer_etablissement refuse
export const donnerCode = (uid) => admin("insert into public.code_ouverture (code, note, utilise_par, utilise_le) values ($1, 'test', $2, now())", [randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase(), uid])
export const creerBarViaApi = async (uid, nom = 'Bar test') => { await donnerCode(uid); const r = await req(uid, 'select public.creer_etablissement($1, $2) as id', [nom, 'Bar-Restau']); if (r.error) throw new Error(r.error.message); await admin('update public.etablissement set carte_vide = false where id = $1', [r.rows[0].id]); return r.rows[0].id }
export const ajouterMembre = (uid, eid, role) => admin('insert into public.adhesion (utilisateur, etablissement_id, role) values ($1, $2, $3)', [uid, eid, role])
export const envoyer = (uid, eid, type, charge = {}, id = randomUUID(), role) =>
  req(uid, 'insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, $3, $4, $5)', [id, eid, type, JSON.stringify(charge), new Date().toISOString()], role).then((r) => ({ ...r, id }))
export const compter = async (eid, filtre = '') => Number((await admin(`select count(*) n from public.operation where etablissement_id = $1 ${filtre}`, [eid])).rows[0].n)
export const code = (r) => (r.error ? `${r.error.code}:${r.error.message.split('\n')[0].slice(0, 70)}` : 'accepté')
