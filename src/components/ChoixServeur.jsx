import { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { Feuille } from './ui.jsx'

// « Quel serveur vient prendre ? »
// Jusqu'à 6 serveurs : tous les noms sont là, en 3 colonnes. Au-delà (jusqu'à des dizaines), une rangée de ceux qui ont pris en dernier
// (les plus probables) et un bouton « Tous les serveurs » qui ouvre une fenêtre : on cherche par le nom, ou on choisit dans la liste en ordre alphabétique.
const SEUIL = 6
const RECENTS = 4
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' })

function Bouton({ s, actif, onChoisir, large = false }) {
  return (
    <button
      type="button"
      onClick={() => onChoisir(s.id)}
      aria-pressed={actif}
      className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border-2 py-1 text-lg font-bold transition active:scale-95 ${large ? 'px-2 ' : ''}${s.fin ? 'opacity-40 ' : ''}${
        actif ? 'border-braise bg-braise/15 text-white shadow-[0_0_22px_-8px_rgba(255,122,0,0.8)]' : 'border-white/10 bg-white/5'
      }`}
    >
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-base font-bold ${actif ? 'btn-braise' : 'bg-white/15'}`}>{s.nom[0]}</span>
      <span className="max-w-full truncate">{s.fin ? `${s.nom} (parti)` : s.nom}</span>
    </button>
  )
}

function ListeComplete({ liste, choisi, onChoisir, onFermer }) {
  const [q, setQ] = useState('')
  const trouves = useMemo(() => {
    const n = sansAccent(q).trim()
    const f = n ? liste.filter((s) => sansAccent(s.nom).includes(n)) : liste
    return [...f].sort((a, b) => (!!a.fin - !!b.fin) || parNom(a, b)) // les serveurs partis en dernier
  }, [liste, q])
  return (
    <Feuille titre={`Tous les serveurs (${liste.length})`} onFermer={onFermer}>
      <input
        aria-label="Chercher un serveur" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher par le nom…" autoComplete="off"
        className="mb-3 h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/35"
      />
      {trouves.length === 0
        ? <p className="py-4 text-center text-lg text-white/55">Aucun serveur ne s’appelle comme ça.</p>
        : <div data-testid="tous-les-serveurs" className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto pb-1">
            {trouves.map((s) => <Bouton key={s.id} s={s} actif={choisi === s.id} large onChoisir={(id) => { onChoisir(id); onFermer() }} />)}
          </div>}
    </Feuille>
  )
}

export default function ChoixServeur() {
  const { etat, calc, dispatch } = useStore()
  const [ouvert, setOuvert] = useState(false)
  const liste = calc.lignesVente
  const choisir = (id) => dispatch({ type: 'CHOISIR_SERVEUR', id })
  const grand = liste.length > SEUIL

  // Les serveurs qui ont pris en dernier (le journal range la plus récente en premier), puis celui qui est choisi s'il n'y est pas
  const recents = useMemo(() => {
    if (!grand) return []
    const vus = []
    for (const c of etat.journal) { if (!vus.includes(c.serveurId) && liste.some((s) => s.id === c.serveurId && !s.fin)) vus.push(c.serveurId); if (vus.length >= RECENTS) break }
    if (etat.serveurId && !vus.includes(etat.serveurId)) vus.unshift(etat.serveurId)
    return vus.slice(0, RECENTS).map((id) => liste.find((s) => s.id === id)).filter(Boolean)
  }, [grand, etat.journal, etat.serveurId, liste])

  if (!grand) {
    return (
      <div className="grid grid-cols-3 gap-2">
        {liste.map((s) => <Bouton key={s.id} s={s} actif={etat.serveurId === s.id} onChoisir={choisir} />)}
      </div>
    )
  }
  return (
    <div>
      {recents.length > 0 && (
        <>
          <p className="mb-1.5 text-base font-semibold uppercase tracking-wider text-white/45">Derniers serveurs</p>
          <div className="grid grid-cols-4 gap-2" data-testid="serveurs-recents">
            {recents.map((s) => <Bouton key={s.id} s={s} actif={etat.serveurId === s.id} large onChoisir={choisir} />)}
          </div>
        </>
      )}
      <button type="button" onClick={() => setOuvert(true)} className="btn-verre mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-3 text-lg font-semibold text-braise active:scale-95">
        Tous les serveurs ({liste.length}) ›
      </button>
      {ouvert && <ListeComplete liste={liste} choisi={etat.serveurId} onChoisir={choisir} onFermer={() => setOuvert(false)} />}
    </div>
  )
}
