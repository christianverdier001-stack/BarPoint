import { useEffect, useRef, useState } from 'react'
import { useStore, vendable } from '../store.jsx'
import { Segment } from '../components/ui.jsx'
import ParServeur from '../components/ParServeur.jsx'
import { TablesEnCours } from '../components/Commandes.jsx'
import { Art } from '../components/Art.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

export default function Caisse({ initial, allerA }) {
  const { etat, calc, dispatch } = useStore()
  const [vue, setVue] = useState(initial === 'encaisser' || initial === 'payees' || initial === 'tickets' ? 'encaisser' : 'prise')
  const [cat, setCat] = useState('Tout')
  const refServeur = useRef(null)
  const [secoue, setSecoue] = useState(false)

  useEffect(() => {
    if (!etat.attention) return
    refServeur.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setSecoue(true)
    const t = setTimeout(() => setSecoue(false), 600)
    return () => clearTimeout(t)
  }, [etat.attention])

  const lignes = Object.entries(etat.panier).map(([id, q]) => ({ ...calc.produits.find((p) => p.id === id), q }))
  const nbArticles = lignes.reduce((s, l) => s + l.q, 0)
  const vide = calc.panierTotal === 0

  const encaisser = () => {
    dispatch({ type: 'PRISE', heure: heureMaintenant() })
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-4 pb-4 pt-1 sans-barre">
        <Segment options={[['prise', 'Nouvelle prise'], ['encaisser', 'À encaisser', calc.nbOuvertes]]} valeur={vue} onChange={setVue} />

        {vue === 'encaisser' && <ParServeur initialTous={initial === 'tickets' || initial === 'payees'} />}
        {vue === 'prise' && calc.promosEnCours.length > 0 && (
          <div className="mt-1 rounded-xl border border-braise/40 bg-braise/10 px-3 py-2 text-lg">
            <b className="text-braise">Promo en cours :</b> {calc.promosEnCours.map((p) => p.nom).join(', ')}{calc.promosEnCours.length === 1 && calc.promosEnCours[0].mode === 'horaire' ? ` (jusqu’à ${calc.promosEnCours[0].fin})` : ''}
          </div>
        )}

        {vue === 'prise' && (<>
        {etat.cloture && (
          <div className="mt-3 rounded-2xl border border-argent/40 bg-argent/10 p-4 text-lg font-bold text-argent">
            ✓ La soirée est clôturée. Va dans Point du Soir pour en lancer une nouvelle.
          </div>
        )}

        <div className="lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4">
        <div ref={refServeur} className={`mt-4 rounded-2xl border p-3 transition ${etat.serveurId ? 'border-white/10 bg-white/[0.03]' : 'border-braise/60 bg-braise/10 shadow-[0_0_30px_-10px_rgba(255,122,0,0.7)]'} ${secoue ? 'secoue' : ''}`}>
          <div className="flex items-center gap-2.5"><span aria-hidden="true" className="badge-etape">1</span><h2 className="text-2xl font-bold tracking-tight">Quel serveur vient prendre ?</h2></div>
          <p className="mb-2 text-lg text-white/60">{etat.serveurId ? 'Tout ce qui sort du comptoir est noté au nom du serveur.' : 'Obligatoire : choisis le serveur qui demande les boissons.'}</p>
          {calc.lignesVente.length === 0 && (
            <button onClick={() => allerA('equipe')} className="btn-verre min-h-12 w-full rounded-xl px-3 text-lg font-semibold text-braise active:scale-95">Aucun serveur pour le moment : en ajouter un ›</button>
          )}
          <div className={calc.lignesVente.length > 6 ? 'flex gap-2 overflow-x-auto pb-1 sans-barre' : 'grid grid-cols-3 gap-2'}>
            {calc.lignesVente.map((s) => {
              const actif = etat.serveurId === s.id
              return (
                <button
                  key={s.id}
                  onClick={() => dispatch({ type: 'CHOISIR_SERVEUR', id: s.id })}
                  aria-pressed={actif}
                  className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border-2 py-1 text-lg font-bold transition active:scale-95 ${calc.lignesVente.length > 6 ? 'min-w-[88px] shrink-0 px-2 ' : ''}${s.fin ? 'opacity-40 ' : ''}${
                    actif ? 'border-braise bg-braise/15 text-white shadow-[0_0_22px_-8px_rgba(255,122,0,0.8)]' : 'border-white/10 bg-white/5'
                  }`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-base font-bold ${actif ? 'btn-braise' : 'bg-white/15'}`}>{s.nom[0]}</span>
                  {s.fin ? `${s.nom} (parti)` : s.nom}
                </button>
              )
            })}
          </div>
        </div>

        <div className="carte mt-3 !rounded-2xl p-3 lg:mt-4">
          <div className="flex items-center gap-2.5"><span aria-hidden="true" className="badge-etape">2</span><label htmlFor="table-prise" className="block text-xl font-bold">Pour quelle table ?</label></div>
          <p className="mb-1.5 text-base text-white/55">Facultatif : une table ou le nom du client, pour le retrouver quand il paie.</p>
          <div className="flex items-center rounded-xl border-2 border-white/15 bg-white/5 pr-2 focus-within:border-braise">
            <input id="table-prise" value={etat.table} onChange={(e) => dispatch({ type: 'SET_TABLE', table: e.target.value })} placeholder="Ex : Table 4, Monsieur Koffi" autoComplete="off" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-xl font-bold text-white placeholder:text-white/30 focus:outline-none" />
            {etat.table && <button type="button" aria-label="Effacer la table" onClick={() => dispatch({ type: 'SET_TABLE', table: '' })} className="h-9 w-9 rounded-lg text-xl text-white/60">✕</button>}
          </div>
          <TablesEnCours onChoisir={(t) => dispatch({ type: 'SET_TABLE', table: t })} actuelle={etat.table} />
        </div>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-6">
        <div className="min-w-0">
        <div className="mt-3 flex gap-2 overflow-x-auto sans-barre">
          {['Tout', ...new Set(calc.produits.map((p) => p.categorie))].map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`min-h-10 shrink-0 rounded-full border px-4 text-lg font-semibold transition ${cat === c ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>
              {c}
            </button>
          ))}
        </div>

        <div className={`cascade mt-3 flex flex-col gap-2 grille-pc grille-pc-3 transition ${etat.serveurId ? '' : 'opacity-50'}`}>
          {calc.produits.filter((p) => cat === 'Tout' || p.categorie === cat).map((p) => {
            const q = etat.panier[p.id] || 0
            const st = p.stockId ? calc.stocks.find((x) => x.id === p.id) : null
            const reste = vendable(etat, p)
            const epuise = reste === 0
            return (
              <div key={p.id} className={`carte flex items-center gap-3 !rounded-2xl !p-3 transition ${epuise ? 'opacity-60' : ''} ${q ? '!border-braise shadow-[0_0_28px_-10px_rgba(255,122,0,0.7)]' : ''} `}>
                <div className="flex h-12 w-10 shrink-0 items-center justify-center drop-shadow-[0_6px_8px_rgba(0,0,0,0.5)]">
                  <div className={p.etiquette ? 'h-12 w-6' : 'h-9 w-10'}><Art produit={p} /></div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold leading-tight">{p.nom}</div>
                  <div className="chiffres flex items-baseline gap-1.5 text-lg font-semibold text-braise">
                    {p.promo && <span className="text-base font-medium text-white/40 line-through">{fcfa(p.prixNormal)}</span>}
                    {fcfa(p.prix)}
                    {p.promo && <span className="rounded bg-braise px-1.5 text-sm font-extrabold tracking-wider text-fond">PROMO</span>}
                  </div>
                  {epuise && <div className="text-base font-bold text-[#ff7b7b]">Épuisé : on ne peut pas en vendre</div>}
                  {!epuise && st && st.alerte && <div className="text-base font-semibold text-white/60">Il en reste {reste}</div>}
                </div>
                <div className="text-right">
                  <input
                    id={`cmd-${p.id}`}
                    aria-label={`Quantité de ${p.nom}`}
                    inputMode="numeric"
                    enterKeyHint="done"
                    autoComplete="off"
                    disabled={epuise}
                    value={q || ''}
                    onChange={(e) => dispatch({ type: 'SET_QTE', id: p.id, qte: parseInt(e.target.value.replace(/\D/g, '').slice(0, 3), 10) || 0 })}
                    placeholder="0"
                    className={`h-12 w-[72px] rounded-xl border-2 bg-white/5 px-2 text-center text-[22px] font-bold text-white placeholder:text-white/30 ${q ? 'border-braise' : 'border-white/15'}`}
                  />
                  {q > 0 && <div className="chiffres mt-0.5 text-base text-white/60">{fcfa(p.prix * q)}</div>}
                </div>
              </div>
            )
          })}
        </div>

        </div>
        <div className="lg:sticky lg:top-0">
        <div className="carte mt-4 p-4 lg:mt-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-2xl font-bold tracking-tight">{etat.serveurId ? `Prise de ${etat.serveurs.find((x) => x.id === etat.serveurId).nom}` : 'Prise en cours'}{etat.table.trim() && <span className="text-braise"> · {etat.table.trim()}</span>}</h2>
            {!vide && (
              <button onClick={() => dispatch({ type: 'VIDER_PANIER' })} className="min-h-11 rounded-xl px-2 text-lg font-bold text-[#ff7b7b]">
                Tout effacer
              </button>
            )}
          </div>
          {vide ? (
            <p className="py-2 text-lg text-white/55">{etat.serveurId ? 'Écris la quantité de chaque produit dans les cases ci-dessus.' : "Choisis d'abord un serveur."}</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {lignes.map((l) => (
                <li key={l.id} className="flex items-baseline justify-between gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate text-xl"><b className="chiffres">{l.q}</b> × {l.nom}</span>
                  <span className="chiffres text-xl font-semibold">{nombre(l.prix * l.q)} FCFA</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex items-baseline justify-between border-t border-white/10 pt-3">
            <span className="text-xl text-white/65">Total à encaisser plus tard</span>
            <span className="chiffres text-[19px] font-bold">{fcfa(calc.panierTotal)}</span>
          </div>
        </div>

        <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg  text-white/65">Le client paiera plus tard. Quand il aura payé, tu encaisseras dans l'onglet « À encaisser ».</p>
        </div>
        </div>
        </>)}
      </div>

      {vue === 'prise' && (
      <div className="px-3 pb-2 pt-2" style={{ background: 'linear-gradient(180deg, transparent, #121212 40%)' }}>
        <button
          onClick={encaisser}
          className={`flex min-h-[50px] w-full flex-col items-center justify-center rounded-2xl px-2 transition active:scale-[0.97] lg:ml-auto lg:w-[23rem] ${
            vide || etat.cloture ? 'btn-verre text-white/50' : 'btn-braise brille'
          }`}
        >
          <span className="text-[14px] font-bold leading-tight tracking-tight">VALIDER LA PRISE</span>
          <span className="chiffres text-base font-bold opacity-80">{vide ? 'Écris les quantités' : `${fcfa(calc.panierTotal)} · ${nbArticles} article${nbArticles > 1 ? 's' : ''}`}</span>
        </button>
      </div>
      )}
    </>
  )
}
