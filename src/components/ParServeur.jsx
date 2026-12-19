import { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { Ticket, FeuillesCommande, EncaisserTable, trierPrises } from './Commandes.jsx'
import Facture from './Facture.jsx'
import { fcfa, cleTable } from '../utils'

const sansAccent = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const LIMITE = 5 // prises montrées d'abord dans un groupe

// Les prises, rangées par serveur OU par table : un menu déroulant par groupe
export default function ParServeur({ initialTous = false }) {
  const { etat, calc } = useStore()
  const [regroupe, setRegroupe] = useState('serveur') // 'serveur' | 'table'
  const [filtre, setFiltre] = useState(initialTous ? 'tous' : 'ouvertes') // 'ouvertes' | 'tous'
  const [recherche, setRecherche] = useState('')
  const [ouverts, setOuverts] = useState({})
  const [tousAffiches, setTousAffiches] = useState({})
  const [action, setAction] = useState(null)
  const [tablePaie, setTablePaie] = useState(null)
  const [aFacturer, setAFacturer] = useState(null)

  const groupes = useMemo(() => {
    const q = sansAccent(recherche.trim())
    const base = []
    if (regroupe === 'serveur') {
      for (const s of calc.lignesVente) {
        const prises = trierPrises(etat.journal.filter((c) => c.serveurId === s.id))
        if (prises.length === 0) continue
        base.push({ cle: s.id, nom: s.nom, badge: s.nom[0], prises, nbOuvertes: s.nbOuvertes, aEncaisser: s.aEncaisser, texteRecherche: sansAccent(s.nom) + ' ' + sansAccent(prises.map((c) => c.table).join(' ')) })
      }
    } else {
      const map = new Map()
      for (const c of etat.journal) {
        const cle = cleTable(c.table) || '_sans'
        if (!map.has(cle)) map.set(cle, { cle, nom: c.table || 'Sans table', prises: [] })
        map.get(cle).prises.push(c)
      }
      for (const g of map.values()) {
        g.prises = trierPrises(g.prises)
        const ouvertes = g.prises.filter((c) => c.statut === 'ouverte')
        g.nbOuvertes = ouvertes.length
        g.aEncaisser = ouvertes.reduce((t, c) => t + c.total, 0)
        g.serveurs = [...new Set(g.prises.map((c) => c.serveur))]
        g.badge = (g.nom.match(/\d+/) || [g.nom[0].toUpperCase()])[0]
        g.texteRecherche = sansAccent(g.nom) + ' ' + sansAccent(g.serveurs.join(' '))
        base.push(g)
      }
    }
    return base
      .filter((g) => filtre === 'tous' || g.nbOuvertes > 0)
      .filter((g) => !q || g.texteRecherche.includes(q))
      .sort((a, b) => b.aEncaisser - a.aEncaisser || a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
  }, [regroupe, calc.lignesVente, etat.journal, filtre, recherche])

  const nbConcernes = (() => {
    if (regroupe === 'serveur') return calc.lignesVente.filter((s) => s.nbOuvertes > 0).length
    return new Set(etat.journal.filter((c) => c.statut === 'ouverte').map((c) => cleTable(c.table) || '_sans')).size
  })()
  const nbTotal = regroupe === 'serveur' ? calc.lignesVente.length : new Set(etat.journal.map((c) => cleTable(c.table) || '_sans')).size
  const mot = regroupe === 'serveur' ? 'Serveurs' : 'Tables'
  const basculer = (id) => setOuverts((o) => ({ ...o, [id]: !o[id] }))
  const toutOuvrir = groupes.some((g) => !ouverts[g.cle])
  const fermerOuvrirTout = () => setOuverts(toutOuvrir ? Object.fromEntries(groupes.map((g) => [g.cle, true])) : {})

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        {[
          ['À encaisser', fcfa(calc.totalAEncaisser), calc.totalAEncaisser > 0 ? 'text-braise' : 'text-argent'],
          ['Prises ouvertes', `${calc.nbOuvertes}`, ''],
          [`${mot} concernés`, `${nbConcernes} / ${nbTotal}`, ''],
        ].map(([l, v, t]) => (
          <div key={l} className="carte !rounded-xl p-2">
            <div className="text-sm leading-tight text-white/55">{l}</div>
            <div className={`chiffres text-lg font-bold leading-tight ${t}`}>{v}</div>
          </div>
        ))}
      </div>

      <div className="verre mb-2 flex gap-1 rounded-xl p-1" role="tablist" aria-label="Ranger par">
        {[['serveur', 'Par serveur'], ['table', 'Par table']].map(([id, l]) => (
          <button key={id} role="tab" aria-selected={regroupe === id} onClick={() => { setRegroupe(id); setOuverts({}); setTousAffiches({}) }} className={`min-h-10 flex-1 rounded-lg text-lg font-semibold transition ${regroupe === id ? 'btn-braise' : 'text-white/60'}`}>{l}</button>
        ))}
      </div>

      <div className="mb-2 flex items-center gap-2 rounded-xl border-2 border-white/10 bg-white/5 pl-3 champ-cadre">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-white/50" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input id="recherche-serveur" aria-label="Chercher un serveur ou une table" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un serveur ou une table" autoComplete="off" className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-xl text-white placeholder:text-white/35 focus:outline-none" />
        {recherche && <button aria-label="Effacer la recherche" onClick={() => setRecherche('')} className="mr-1 h-9 w-9 rounded-lg text-xl text-white/60">✕</button>}
      </div>

      <div className="mb-3 flex items-center gap-2">
        {[['ouvertes', `À encaisser (${nbConcernes})`], ['tous', `Tous (${nbTotal})`]].map(([id, l]) => (
          <button key={id} onClick={() => setFiltre(id)} aria-pressed={filtre === id} className={`min-h-10 rounded-full border px-4 text-lg font-semibold transition ${filtre === id ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>
            {l}
          </button>
        ))}
        {groupes.length > 1 && (
          <button onClick={fermerOuvrirTout} className="ml-auto min-h-10 rounded-lg px-1 text-lg font-semibold text-white/60">
            {toutOuvrir ? 'Tout ouvrir' : 'Tout fermer'}
          </button>
        )}
      </div>

      {groupes.length === 0 ? (
        <div className="carte p-4 text-xl font-semibold text-argent">
          {recherche ? `Rien ne correspond à « ${recherche} ».` : '✓ Tous les clients ont payé. Aucune prise en attente.'}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5 grille-pc">
          {groupes.map((g) => {
            const ouvert = !!ouverts[g.cle]
            const encaissees = g.prises.filter((c) => c.statut === 'payee').length
            const totalG = g.prises.filter((c) => c.statut === 'payee').reduce((t, c) => t + c.total, 0) + g.aEncaisser
            const part = totalG > 0 ? ((totalG - g.aEncaisser) / totalG) * 100 : 100
            const visibles = tousAffiches[g.cle] ? g.prises : g.prises.slice(0, LIMITE)
            return (
              <li key={g.cle} className={`carte !rounded-2xl ${g.nbOuvertes > 0 ? '!border-braise/30' : ''}`}>
                <button onClick={() => basculer(g.cle)} aria-expanded={ouvert} aria-controls={`prises-${g.cle}`} className="flex w-full items-center gap-3 p-3 text-left">
                  <div className={`btn-braise flex h-10 w-10 shrink-0 items-center justify-center text-xl font-bold ${regroupe === 'table' ? 'rounded-xl' : 'rounded-full'}`}>{g.badge}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xl font-bold">{g.nom}</span>
                      {g.nbOuvertes > 0 ? <span className="chiffres shrink-0 text-xl font-bold text-braise">{fcfa(g.aEncaisser)}</span> : <span className="shrink-0 text-lg font-semibold text-argent">✓ Tout encaissé</span>}
                    </div>
                    <div className="text-base text-white/55">
                      {g.nbOuvertes > 0 ? <><b className="text-braise">{g.nbOuvertes} à encaisser</b> · {encaissees} encaissée{encaissees > 1 ? 's' : ''}</> : `${encaissees} prise${encaissees > 1 ? 's' : ''} encaissée${encaissees > 1 ? 's' : ''}`}
                      {regroupe === 'table' && g.serveurs.length > 0 && <> · {g.serveurs.join(', ')}</>}
                    </div>
                    <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                      <div className="bg-argent" style={{ width: `${part}%` }} />
                      <div className="bg-braise" style={{ width: `${100 - part}%` }} />
                    </div>
                  </div>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-white/50 transition-transform ${ouvert ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>

                {ouvert && (
                  <div id={`prises-${g.cle}`} className="px-3 pb-3">
                    {regroupe === 'table' && g.nbOuvertes > 0 && !etat.cloture && (
                      <button onClick={() => setTablePaie(g)} className="btn-argent brille mb-2.5 flex min-h-11 w-full items-center justify-center rounded-2xl px-3 text-[15px] font-semibold active:scale-[0.97]">
                        Encaisser toute la table · {fcfa(g.aEncaisser)}
                      </button>
                    )}
                    <ul className="flex flex-col gap-2.5">
                      {visibles.map((c) => <Ticket key={c.id} c={c} cloture={etat.cloture && !etat.correction} montrerServeur={regroupe === 'table'} onAction={(type, cc) => setAction({ type, c: cc })} />)}
                    </ul>
                    {g.prises.length > LIMITE && (
                      <button onClick={() => setTousAffiches((t) => ({ ...t, [g.cle]: !t[g.cle] }))} className="btn-verre mt-2 min-h-10 w-full rounded-xl text-lg font-semibold text-braise active:scale-[0.98]">
                        {tousAffiches[g.cle] ? 'Réduire' : `Voir les ${g.prises.length - LIMITE} autres prises`}
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <FeuillesCommande action={action} setAction={setAction} onEncaisse={setAFacturer} />
      {tablePaie && <EncaisserTable groupe={tablePaie} onFermer={() => setTablePaie(null)} onEncaisse={setAFacturer} />}
      {aFacturer && <Facture ids={aFacturer} onFermer={() => setAFacturer(null)} />}
    </div>
  )
}
