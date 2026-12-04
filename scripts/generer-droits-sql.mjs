// Génère supabase/migrations/20261203000100_droits.sql à partir de src/domaine/droits.js.
//   node scripts/generer-droits-sql.mjs             écrit le fichier
//   node scripts/generer-droits-sql.mjs --verifier  échoue si le fichier n'est plus à jour
import { readFileSync, writeFileSync } from 'node:fs'
import { LOCAUX, SERVEUR_PEUT, GERANT_SEUL, GELEES, GEL_TOTAL, GEL_TIROIR, TOUS_LES_GESTES } from '../src/domaine/droits.js'

const SORTIE = new URL('../supabase/migrations/20261203000100_droits.sql', import.meta.url)
const lit = (v) => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const lignes = TOUS_LES_GESTES.filter((t) => !LOCAUX.has(t)).sort().map((type) => {
  const serveur = SERVEUR_PEUT.has(type)
  let gel = 'aucun', cle = null, valeur = null
  if (GEL_TOTAL.has(type)) gel = 'cloture'
  else if (GELEES.has(type)) gel = 'sauf_correction'
  else if (GEL_TIROIR[type]) { gel = 'sauf_correction'; [cle, valeur] = GEL_TIROIR[type] }
  return `  (${lit(type)}, ${serveur}, ${lit(gel)}, ${lit(cle)}, ${lit(valeur)})`
})
const sql = `-- GÉNÉRÉ par scripts/generer-droits-sql.mjs à partir de src/domaine/droits.js.
-- NE PAS MODIFIER À LA MAIN : changez droits.js, puis relancez « npm run base:generer ».
-- Un geste absent de cette table est REFUSÉ par la base (type_inconnu).
-- gel : 'aucun' | 'cloture' (refusé dès que la soirée est clôturée) | 'sauf_correction' (refusé une fois clôturée, sauf correction ouverte).
-- gel_cle / gel_valeur : si renseignés, le gel ne s'applique que quand charge->>gel_cle = gel_valeur (geste qui touche le tiroir).

insert into public.type_operation (type, serveur_autorise, gel, gel_cle, gel_valeur) values
${lignes.join(',\n')}
on conflict (type) do update
  set serveur_autorise = excluded.serveur_autorise, gel = excluded.gel, gel_cle = excluded.gel_cle, gel_valeur = excluded.gel_valeur;
`
if (process.argv.includes('--verifier')) {
  let actuel = ''
  try { actuel = readFileSync(SORTIE, 'utf8') } catch { /* absent */ }
  if (actuel !== sql) { console.error('ÉCHEC : le fichier de droits SQL n’est plus à jour (lance npm run base:generer).'); process.exit(1) }
  console.log(`OK : le fichier de droits SQL est à jour (${lignes.length} gestes gardés).`)
} else {
  writeFileSync(SORTIE, sql)
  console.log(`écrit : ${SORTIE.pathname} (${lignes.length} gestes gardés)`)
}
