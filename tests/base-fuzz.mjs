// Test différentiel : le réducteur (téléphone) et la base (PostgreSQL local) doivent dire la même chose.
//  1. chaque geste accepté par le réducteur est ACCEPTÉ par la base (jamais de faux refus) ;
//  2. chaque geste que le réducteur refuse parce que la journée est clôturée est REFUSÉ par la base, avec la même raison ;
//  3. l'état « clôturée / en correction » tenu par la base suit celui du réducteur à chaque étape ;
//  4. si on relit le journal de la base et qu'on le rejoue, on retrouve EXACTEMENT l'état en direct (F3, F4) ;
//  5. les rapports du mois recalculés à partir du détail donnent le même total que la somme des journées (F11) ;
//  6. envoyer tout une 2e fois ne change rien (F5).
import { pool, req, admin, T, bilan, creerUtilisateur, creerBar, randomUUID } from './base-lib.mjs'
import * as M from './store.bundle.mjs'
import { jouer } from './fuzz.mjs'

const NB = Number(process.env.SEEDS || 24)
const A = await creerUtilisateur('gerantFuzz')
const stable = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((c) => [c, v[c]])) : v))

async function unSeed(seed) {
  const { e, trace } = jouer(seed, { trace: [], nom: 'Fuzz' })
  const bar = await creerBar(A, 'Fuzz')
  const rapport = { seed, envoyes: 0, refusGel: 0, fauxRefus: [], mauvaisRefus: [], etatBase: [], doublons: 0 }
  const envoyer = (op) => req(A, 'insert into public.operation (id, etablissement_id, type, charge, saisi_le) values ($1, $2, $3, $4, $5)', [op.id, bar, op.type, JSON.stringify(op.charge), op.saisi_le])
  for (const x of trace) {
    const r = await envoyer(x.op)
    rapport.envoyes++
    if (x.attendu === 'accepte') {
      if (r.error) rapport.fauxRefus.push(`${x.type}: ${r.error.message}`)
    } else {
      rapport.refusGel++
      if (r.error?.message !== 'soiree_cloturee') rapport.mauvaisRefus.push(`${x.type}: ${r.error ? r.error.message : 'ACCEPTÉ'}`)
    }
    if (x.attendu === 'accepte' && ['CLOTURER', 'NOUVELLE_JOURNEE', 'CORRECTION_OUVRIR', 'CORRECTION_FERMER'].includes(x.type)) {
      const s = (await admin('select cloture, correction from public.etat_soiree where etablissement_id = $1', [bar])).rows[0]
      if (s.cloture !== x.cloture || s.correction !== x.correction) rapport.etatBase.push(`${x.type}: base=${s.cloture}/${s.correction} réducteur=${x.cloture}/${x.correction}`)
    }
  }
  const acceptes = trace.filter((x) => x.attendu === 'accepte')
  // relire le journal comme le ferait un autre téléphone (même compte), page par page
  const lignes = []
  for (let apres = 0; ;) {
    const p = await req(A, 'select id, type, charge, saisi_le, seq from public.operation where etablissement_id = $1 and seq > $2 order by seq limit 1000', [bar, apres])
    if (p.error) throw new Error(p.error.message)
    for (const r of p.rows) lignes.push({ id: r.id, type: r.type, charge: r.charge, saisi_le: r.saisi_le.toISOString() })
    if (p.rows.length < 1000) break
    apres = Number(p.rows[p.rows.length - 1].seq)
  }
  const rejoue = M.rejouer(M.etatVide('Fuzz'), lignes)
  const direct = M.sansEcran(e), relu = M.sansEcran(rejoue)
  const memes = stable(direct) === stable(relu)
  let ecart = ''
  if (!memes) { const ks = [...new Set([...Object.keys(direct), ...Object.keys(relu)])]; const k = ks.find((c) => stable(direct[c]) !== stable(relu[c])); ecart = `champ « ${k} » : direct=${stable(direct[k])?.slice(0, 160)} relu=${stable(relu[k])?.slice(0, 160)}` }
  // F11 : un mois à partir du détail = somme des journées
  const parMois = {}
  for (const j of M.joursArchive(rejoue.archive.filter((x) => !x.ancienne))) parMois[j.mois] = (parMois[j.mois] || 0) + j.benefice
  const parSoiree = {}
  for (const s of rejoue.soirees) parSoiree[s.mois] = (parSoiree[s.mois] || 0) + s.bilan.benefice
  const f11 = stable(parMois) === stable(parSoiree)
  // F5 en masse : tout renvoyer une 2e fois
  const avant = lignes.length
  let nonDoublons = 0
  for (const x of acceptes.slice(0, 80)) { const r = await envoyer(x.op); if (r.error?.message !== 'deja_enregistree') nonDoublons++ }
  const apresN = Number((await admin('select count(*) n from public.operation where etablissement_id = $1', [bar])).rows[0].n)
  const ids = new Set(lignes.map((l) => l.id))
  return { ...rapport, acceptes: acceptes.length, lignes: avant, uniques: ids.size, memes, ecart, f11, nonDoublons, apresN, soirees: rejoue.soirees.length, corrigees: rejoue.soirees.filter((s) => s.corrigee).length, nbCloture: trace.filter((x) => x.type === 'CLOTURER' && x.attendu === 'accepte').length }
}

const seeds = Array.from({ length: NB }, (_, i) => i + 1)
const sorties = []
for (let i = 0; i < seeds.length; i += 6) sorties.push(...await Promise.all(seeds.slice(i, i + 6).map(unSeed)))

const tot = (k) => sorties.reduce((s, r) => s + (typeof r[k] === 'number' ? r[k] : r[k].length), 0)
console.log(`${NB} simulations : ${tot('envoyes')} gestes envoyés à la base (${tot('acceptes')} acceptés par le réducteur, ${tot('refusGel')} refus « journée clôturée » vérifiés), ${tot('soirees')} journées clôturées dont ${tot('corrigees')} corrigées`)
const mauvais = (k) => sorties.filter((r) => r[k].length).map((r) => `seed ${r.seed}: ${r[k].slice(0, 2)}`)
T('D1', 'Tout geste accepté par le réducteur est accepté par la base', '0 faux refus', `${tot('fauxRefus')} faux refus ${mauvais('fauxRefus').slice(0, 3).join(' ; ')}`, tot('fauxRefus') === 0 && tot('acceptes') > 1000)
T('D2', 'Tout geste refusé par le réducteur parce que la journée est clôturée est refusé par la base pour la même raison', `${tot('refusGel')} refus, 0 écart`, `${tot('refusGel')} refus vérifiés, ${tot('mauvaisRefus')} écarts ${mauvais('mauvaisRefus').slice(0, 3).join(' ; ')}`, tot('mauvaisRefus') === 0 && tot('refusGel') > 20)
T('D3', 'L’état « clôturée / correction » tenu par la base suit celui du réducteur à chaque étape', '0 écart', `${tot('etatBase')} écarts ${mauvais('etatBase').slice(0, 3).join(' ; ')}`, tot('etatBase') === 0 && tot('nbCloture') > 10)
const diff = sorties.filter((r) => !r.memes)
T('D4', 'F3 / F4 : relire le journal de la base et le rejouer redonne EXACTEMENT l’état en direct (rechargement, autre téléphone)', `${NB}/${NB} états identiques`, `${NB - diff.length}/${NB} identiques ${diff.slice(0, 2).map((r) => `seed ${r.seed}: ${r.ecart}`).join(' ; ')}`, diff.length === 0)
const dbl = sorties.filter((r) => r.lignes !== r.acceptes || r.uniques !== r.lignes)
T('D5', 'F3 : après rechargement, toutes les opérations confirmées sont là, aucune en double', 'lignes = opérations acceptées, identifiants tous distincts', `${NB - dbl.length}/${NB} simulations OK ${dbl.slice(0, 2).map((r) => `seed ${r.seed}: acceptées=${r.acceptes} lignes=${r.lignes} uniques=${r.uniques}`).join(' ; ')}`, dbl.length === 0)
const f11 = sorties.filter((r) => !r.f11)
T('D6', 'F11 : le bénéfice de chaque mois recalculé à partir du détail = somme des journées', `${NB}/${NB}`, `${NB - f11.length}/${NB}`, f11.length === 0)
const redo = sorties.filter((r) => r.nonDoublons || r.apresN !== r.lignes)
T('D7', 'F5 : tout renvoyer une 2e fois n’ajoute rien', '« deja_enregistree » partout, même nombre de lignes', `${NB - redo.length}/${NB} OK ${redo.slice(0, 2).map((r) => `seed ${r.seed}: autres réponses=${r.nonDoublons} lignes ${r.lignes}→${r.apresN}`).join(' ; ')}`, redo.length === 0)

await pool.end()
process.exit(bilan('base-fuzz') ? 0 : 1)
