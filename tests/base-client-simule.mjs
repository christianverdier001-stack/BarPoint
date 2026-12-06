// CLIENT SIMULÉ au format de supabase-js, branché sur le vrai PostgreSQL local, en tant qu'un utilisateur donné.
// Reproduit : les règles RLS (rôle authenticated + jeton), la limite de 1000 lignes par requête, la forme des réponses { data, error },
// les nombres bigint rendus en nombres, les dates en texte ISO. Peut simuler une coupure de réseau.
// CE N'EST PAS supabase-js ni PostgREST : l'authentification réelle, le format exact des erreurs HTTP et les en-têtes ne sont pas testés ici.
import { req } from './base-lib.mjs'

const NOM = /^[a-z_]+(\s*,\s*[a-z_]+)*$/
const PLAFOND = 1000

export function clientSimule(uid, options = {}) {
  const etat = { coupure: false, appels: [] }
  const reseau = async () => { if (etat.coupure) { const e = new TypeError('Failed to fetch'); throw e } }
  const erreur = (e) => ({ code: e.code, message: e.message.split('\n')[0], details: null, hint: null })
  const vers = (ligne) => { const o = { ...ligne }; if (typeof o.seq === 'string') o.seq = Number(o.seq); if (o.saisi_le instanceof Date) o.saisi_le = o.saisi_le.toISOString().replace('Z', '+00:00'); return o }

  const client = {
    simulation: etat,
    // la session : la bibliothèque réelle sait qui est connecté, le simulateur le sait par uid
    auth: { async getSession() { return { data: { session: uid ? { user: { id: uid } } : null }, error: null } } },
    from(table) {
      if (!/^[a-z_]+$/.test(table)) throw new Error('table invalide')
      const q = { table, colonnes: '*', filtres: [], tri: null, debut: 0, fin: PLAFOND - 1 }
      const b = {
        select(cols = '*') { if (cols !== '*' && !NOM.test(cols)) throw new Error('colonnes invalides'); q.colonnes = cols; return b },
        eq(col, val) { if (!/^[a-z_]+$/.test(col)) throw new Error('colonne invalide'); q.filtres.push([col, val]); return b },
        order(col, { ascending = true } = {}) { if (!/^[a-z_]+$/.test(col)) throw new Error('colonne invalide'); q.tri = `${col} ${ascending ? 'asc' : 'desc'}`; return b },
        range(a, z) { q.debut = a; q.fin = z; return b },
        async executer(un) {
          await reseau()
          etat.appels.push(`select ${table} ${q.debut}-${q.fin}`)
          const params = q.filtres.map(([, v]) => v)
          const lim = Math.min(q.fin - q.debut + 1, PLAFOND)
          const sql = `select ${q.colonnes} from public.${table}${q.filtres.length ? ' where ' + q.filtres.map(([c], i) => `${c} = $${i + 1}`).join(' and ') : ''}${q.tri ? ' order by ' + q.tri : ''} limit ${lim} offset ${q.debut}`
          const r = await req(uid, sql, params)
          if (r.error) return { data: null, error: erreur(r.error) }
          const data = r.rows.map(vers)
          return un ? { data: data[0] ?? null, error: null } : { data, error: null }
        },
        maybeSingle() { return b.executer(true) },
        then(ok, ko) { return b.executer(false).then(ok, ko) },
        async insert(ligne) {
          await reseau()
          etat.appels.push(`insert ${table}`)
          const cols = Object.keys(ligne)
          if (!cols.every((c) => /^[a-z_]+$/.test(c))) throw new Error('colonnes invalides')
          const r = await req(uid, `insert into public.${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, cols.map((c) => (ligne[c] !== null && typeof ligne[c] === 'object' ? JSON.stringify(ligne[c]) : ligne[c])))
          return r.error ? { error: erreur(r.error) } : { error: null }
        },
      }
      return b
    },
    async rpc(nom, args = {}) {
      await reseau()
      etat.appels.push(`rpc ${nom}`)
      if (!/^[a-z_]+$/.test(nom)) throw new Error('fonction invalide')
      const cles = Object.keys(args)
      const r = await req(uid, `select public.${nom}(${cles.map((c, i) => `${c} => $${i + 1}`).join(', ')}) as v`, cles.map((c) => args[c]))
      return r.error ? { data: null, error: erreur(r.error) } : { data: r.rows[0].v, error: null }
    },
  }
  return client
}
