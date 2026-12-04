import { useStore } from '../store.jsx'
import { BAR, PAIEMENTS } from '../data'
import { Retour, Bouton } from '../components/ui.jsx'
import { fcfa } from '../utils'

function Interrupteur({ actif, onChange, desactive }) {
  return (
    <button
      role="switch"
      aria-checked={actif}
      onClick={() => onChange(!actif)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition ${actif ? 'bg-argent' : 'bg-white/15'} ${desactive ? 'opacity-50' : ''}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${actif ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

function Rangee({ titre, sous, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-xl font-semibold">{titre}</div>
        {sous && <div className="text-base text-white/55">{sous}</div>}
      </div>
      {children}
    </div>
  )
}

function Stepper({ valeur, moins, plus, formater }) {
  return (
    <div className="flex items-center gap-2">
      <button aria-label="Moins" onClick={moins} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">−</button>
      <span className="chiffres min-w-[84px] text-center text-xl font-bold">{formater(valeur)}</span>
      <button aria-label="Plus" onClick={plus} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">+</button>
    </div>
  )
}

export default function Reglages({ allerA }) {
  const { etat, dispatch } = useStore()
  const r = etat.reglages
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="mb-3 entre-doux text-[26px] font-bold leading-tight tracking-tight">Réglages</h1>

      <div className="carte mb-3 p-4">
        <div className="text-lg text-white/60">Mon bar</div>
        <div className="text-xl font-bold">{etat.nomBar}</div>
        <div className="text-lg text-white/60">Monnaie : FCFA</div>
      </div>

      <div className="carte mb-3 divide-y divide-white/10 px-4 py-2">
        <Rangee titre="Alerte stock bas (par défaut)" sous="Pour les nouveaux produits. Chaque produit a son propre seuil.">
          <Stepper valeur={r.seuil} formater={(v) => `${v} casier${v > 1 ? 's' : ''}`} moins={() => dispatch({ type: 'REGLAGE', cle: 'seuil', valeur: Math.max(1, r.seuil - 1) })} plus={() => dispatch({ type: 'REGLAGE', cle: 'seuil', valeur: Math.min(10, r.seuil + 1) })} />
        </Rangee>
      </div>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Moyens de paiement</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        {PAIEMENTS.map((p) => (
          <Rangee key={p.id} titre={`${p.emoji} ${p.nom}`} sous={p.id === 'especes' ? 'Toujours actif' : p.momo ? 'Mobile Money (arrive directement chez toi)' : ''}>
            <Interrupteur actif={r.moyens[p.id]} desactive={p.id === 'especes'} onChange={(v) => dispatch({ type: 'MOYEN', id: p.id, valeur: v })} />
          </Rangee>
        ))}
      </div>

      {etat.reel ? (
        <Bouton variante="neutre" className="mt-4 text-braise" onClick={() => allerA('sauvegarde')}>Sauvegarde et copies ›</Bouton>
      ) : (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Démo</h2>
          <Bouton variante="neutre" className="mb-2 text-braise" onClick={() => dispatch({ type: 'SIMULER_EQUIPE' })}>Simuler une équipe de 20 serveurs</Bouton>
          <Bouton variante="fantome" onClick={() => dispatch({ type: 'NOUVELLE_JOURNEE' })}>Recommencer la démo</Bouton>
        </>
      )}
    </div>
  )
}
