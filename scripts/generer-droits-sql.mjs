// Génère les migrations de droits de supabase/migrations/ à partir de src/domaine/droits.js.
//   node scripts/generer-droits-sql.mjs             écrit les fichiers
//   node scripts/generer-droits-sql.mjs --verifier  échoue si un fichier n'est plus à jour
// UNE MIGRATION DÉJÀ JOUÉE NE SE RÉÉCRIT JAMAIS. Les gestes ajoutés plus tard vont donc dans un NOUVEAU fichier : ajouter un lot ci-dessous
// (un nom de fichier daté + la liste de ses gestes). Le premier lot reçoit tous les gestes que les autres lots ne réclament pas.
import { readFileSync, writeFileSync } from 'node:fs'
import { LOCAUX, SERVEUR_PEUT, GERANT_SEUL, GELEES, GEL_TOTAL, GEL_TIROIR, TOUS_LES_GESTES, DROIT_DU_GESTE, DROITS_SECRETS, CLES_DROITS } from '../src/domaine/droits.js'

const LOTS = [
  { fichier: '20261203000100_droits.sql', gestes: null },
  { fichier: '20261205000000_droits_charges.sql', gestes: ['CHARGE_ANNULER_PAIEMENT', 'CHARGE_PAYER', 'CHARGE_SAUVER', 'CHARGE_SUPPRIMER'] },
  { fichier: '20261206000000_droits_imprevus.sql', gestes: ['IMPREVU_AJOUTER', 'IMPREVU_ANNULER'] },
  { fichier: '20261207000000_droits_logo.sql', gestes: ['LOGO_BAR'] },
  { fichier: '20261219000000_droits_releve.sql', gestes: ['RELEVE', 'RELEVE_ANNULER'] },
  { fichier: '20261220000000_droits_caissiers.sql', gestes: ['AFFECTER_CAISSIER'] },
  { fichier: '20261221000000_droits_caisses_cloture.sql', gestes: ['CAISSE_CLOTURER', 'CAISSE_ROUVRIR'] },
]
const lit = (v) => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const reclames = new Set(LOTS.flatMap((l) => l.gestes || []))
const tous = TOUS_LES_GESTES.filter((t) => !LOCAUX.has(t)).sort()
const ligne = (type) => {
  const serveur = SERVEUR_PEUT.has(type)
  let gel = 'aucun', cle = null, valeur = null
  if (GEL_TOTAL.has(type)) gel = 'cloture'
  else if (GELEES.has(type)) gel = 'sauf_correction'
  else if (GEL_TIROIR[type]) { gel = 'sauf_correction'; [cle, valeur] = GEL_TIROIR[type] }
  return `  (${lit(type)}, ${serveur}, ${lit(gel)}, ${lit(cle)}, ${lit(valeur)})`
}
const fabriquer = (lot) => {
  const gestes = lot.gestes ? tous.filter((t) => lot.gestes.includes(t)) : tous.filter((t) => !reclames.has(t))
  return { gestes, sql: `-- GÉNÉRÉ par scripts/generer-droits-sql.mjs à partir de src/domaine/droits.js.
-- NE PAS MODIFIER À LA MAIN : changez droits.js, puis relancez « npm run base:generer ».
-- Un geste absent de cette table est REFUSÉ par la base (type_inconnu).
-- gel : 'aucun' | 'cloture' (refusé dès que la soirée est clôturée) | 'sauf_correction' (refusé une fois clôturée, sauf correction ouverte).
-- gel_cle / gel_valeur : si renseignés, le gel ne s'applique que quand charge->>gel_cle = gel_valeur (geste qui touche le tiroir).

insert into public.type_operation (type, serveur_autorise, gel, gel_cle, gel_valeur) values
${gestes.map(ligne).join(',\n')}
on conflict (type) do update
  set serveur_autorise = excluded.serveur_autorise, gel = excluded.gel, gel_cle = excluded.gel_cle, gel_valeur = excluded.gel_valeur;
` }
}
const manquants = LOTS.flatMap((l) => l.gestes || []).filter((t) => !tous.includes(t))
if (manquants.length) { console.error(`ÉCHEC : gestes inconnus dans un lot : ${manquants.join(', ')}`); process.exit(1) }
let ok = true
for (const lot of LOTS) {
  const sortie = new URL(`../supabase/migrations/${lot.fichier}`, import.meta.url)
  const { gestes, sql } = fabriquer(lot)
  if (process.argv.includes('--verifier')) {
    let actuel = ''
    try { actuel = readFileSync(sortie, 'utf8') } catch { /* absent */ }
    if (actuel !== sql) { console.error(`ÉCHEC : ${lot.fichier} n’est plus à jour (lance npm run base:generer).`); ok = false } else console.log(`OK : ${lot.fichier} est à jour (${gestes.length} gestes).`)
  } else {
    writeFileSync(sortie, sql)
    console.log(`écrit : ${lot.fichier} (${gestes.length} gestes)`)
  }
}

// ---- Le droit de chaque geste (comptes utilisateurs) : un fichier à part, qui met à jour la colonne « droit » ----
// Un geste ajouté plus tard : le mettre dans DROIT_DU_GESTE, puis ajouter un fichier daté dans DROITS_PAR_GESTE ci-dessous.
// Les droits (clés) déjà connus de la base quand chaque fichier a été joué : un fichier déjà joué ne change jamais, un nouveau droit va dans le NOUVEAU fichier.
const DROITS_ANCIENS = ['caisse', 'equipe', 'stock', 'ardoise', 'momo', 'point', 'carte', 'parametres', 'benefice', 'tiroir', 'fournisseurs', 'personnel', 'charges']
const DROITS_PAR_GESTE = [
  { fichier: '20261208000100_droits_par_geste.sql', gestes: null, droits: DROITS_ANCIENS },
  { fichier: '20261219000100_droits_par_geste_releve.sql', gestes: ['RELEVE', 'RELEVE_ANNULER'], droits: DROITS_ANCIENS },
  { fichier: '20261220000100_droits_par_geste_caissiers.sql', gestes: ['AFFECTER_CAISSIER'], droits: CLES_DROITS },
  { fichier: '20261221000100_droits_par_geste_caisses_cloture.sql', gestes: ['CAISSE_CLOTURER', 'CAISSE_ROUVRIR'], droits: CLES_DROITS },
]
const dejaDroit = new Set(DROITS_PAR_GESTE.flatMap((l) => l.gestes || []))
for (const lot of DROITS_PAR_GESTE) {
  const gestes = (lot.gestes || tous.filter((t) => !dejaDroit.has(t))).filter((t) => tous.includes(t))
  const manque = gestes.filter((t) => !DROIT_DU_GESTE[t])
  if (manque.length) { console.error(`ÉCHEC : geste sans droit dans DROIT_DU_GESTE : ${manque.join(', ')}`); process.exit(1) }
  const sql = `-- GÉNÉRÉ par scripts/generer-droits-sql.mjs à partir de src/domaine/droits.js (DROIT_DU_GESTE, DROITS_SECRETS).
-- NE PAS MODIFIER À LA MAIN : changez droits.js, puis relancez « npm run base:generer ».
-- droit  : la clé du droit qu'un compte utilisateur doit avoir pour écrire ce geste (le promoteur les a tous).
-- secret : les lignes de ce geste ne sont pas envoyées aux comptes qui n'ont pas ce droit.

update public.type_operation as t set droit = v.droit, secret = v.secret
from (values
${gestes.map((g) => `  (${lit(g)}, ${lit(DROIT_DU_GESTE[g])}, ${DROITS_SECRETS.includes(DROIT_DU_GESTE[g])})`).join(',\n')}
) as v (type, droit, secret)
where t.type = v.type;

insert into public.droit_connu (cle) values
${lot.droits.map((c) => `  (${lit(c)})`).join(',\n')}
on conflict (cle) do nothing;
`
  const sortie = new URL(`../supabase/migrations/${lot.fichier}`, import.meta.url)
  if (process.argv.includes('--verifier')) {
    let actuel = ''
    try { actuel = readFileSync(sortie, 'utf8') } catch { /* absent */ }
    if (actuel !== sql) { console.error(`ÉCHEC : ${lot.fichier} n’est plus à jour (lance npm run base:generer).`); ok = false } else console.log(`OK : ${lot.fichier} est à jour (${gestes.length} gestes)`)
  } else { writeFileSync(sortie, sql); console.log(`écrit : ${lot.fichier} (${gestes.length} gestes)`) }
}
if (!ok) process.exit(1)
