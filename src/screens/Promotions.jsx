import { useState } from 'react'
import { useStore, promoEnCours } from '../store.jsx'
import { JOURS } from '../data'
import { Retour, Bouton, Puce } from '../components/ui.jsx'
import PromoForm from '../components/PromoForm.jsx'
import { fcfa } from '../utils'

export const quand = (p) => {
  if (p.mode === 'manuel') return 'Je l’allume moi-même'
  const j = p.jours.length === 7 ? 'Tous les jours' : JOURS.filter((x) => p.jours.includes(x.id)).map((x) => x.court).join(', ')
  return `${j} · ${p.debut} - ${p.fin}`
}

function Interrupteur({ actif, onChange, label }) {
  return (
    <button role="switch" aria-checked={actif} aria-label={label} onClick={(e) => { e.stopPropagation(); onChange(!actif) }} className={`relative h-8 w-14 shrink-0 rounded-full transition ${actif ? 'bg-argent' : 'bg-white/15'}`}>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${actif ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

export default function Promotions({ allerA, initial }) {
  const { etat, dispatch } = useStore()
  const [form, setForm] = useState(typeof initial === 'string' && initial.startsWith('nouveau:') ? { __preset: initial.slice(8) } : undefined) // undefined fermé, null nouveau, objet = modifier
  const nom = (id) => etat.produits.find((p) => p.id === id)?.nom ?? id

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Promotions</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Casse le prix de certaines boissons à certaines heures, ou allume une promo quand tu veux. Le prix promo s’applique tout seul à la caisse.</p>

      <Bouton brille onClick={() => setForm(null)}>+ Nouvelle promotion</Bouton>

      <div className="mt-4 flex flex-col gap-3 grille-pc">
        {etat.promos.length === 0 && <p className="carte p-4 text-xl text-white/55">Aucune promotion pour le moment.</p>}
        {etat.promos.map((p) => {
          const enCours = promoEnCours(p)
          const statut = !p.actif ? ['neutre', 'Désactivée'] : enCours ? ['argent', p.mode === 'manuel' ? 'Allumée' : 'En cours'] : ['braise', 'Prévue']
          return (
            <div key={p.id} role="button" tabIndex={0} onClick={() => setForm(p)} onKeyDown={(e) => e.key === 'Enter' && setForm(p)} className={`carte cursor-pointer !rounded-2xl p-3 text-left ${enCours ? '!border-argent/50 shadow-[0_0_30px_-12px_rgba(34,197,94,0.7)]' : ''}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold">{p.nom}</div>
                  <div className="text-lg text-white/60">{quand(p)}</div>
                </div>
                <Puce ton={statut[0]}>{statut[1]}</Puce>
                <Interrupteur actif={p.actif} label={`${p.actif ? 'Désactiver' : 'Activer'} ${p.nom}`} onChange={(v) => dispatch({ type: 'PROMO_ACTIF', id: p.id, actif: v })} />
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {Object.entries(p.lignes).map(([pid, px]) => {
                  const normal = etat.produits.find((x) => x.id === pid)?.prix
                  return (
                    <li key={pid} className="flex items-baseline gap-1 text-lg">
                      <span>{nom(pid)}</span>
                      <span className="pointille" />
                      {normal && <span className="chiffres text-white/40 line-through">{fcfa(normal)}</span>}
                      <span className="chiffres font-bold text-braise">{fcfa(px)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      {form !== undefined && <PromoForm key={form?.id || form?.__preset || 'nouvelle'} promo={form?.__preset ? null : form} preset={form?.__preset} onFermer={() => setForm(undefined)} />}
    </div>
  )
}
