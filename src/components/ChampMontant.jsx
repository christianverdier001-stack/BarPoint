import { nombre } from '../utils'

// Un montant en FCFA (chiffres seulement, espaces ajoutés tout seuls) et un choix à boutons : partagés par les fiches du personnel et l'ajout d'une personne.
export const entierDe = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

export function Montant({ id, label, valeur, set, autoFocus, suffixe = 'FCFA' }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="champ-cadre flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={entierDe(valeur) ? nombre(entierDe(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">{suffixe}</span>
      </div>
    </div>
  )
}

export const Choix = ({ options, valeur, set }) => (
  <div className="flex flex-wrap gap-2">
    {options.map(([id, l]) => (
      <button key={id} type="button" onClick={() => set(id)} aria-pressed={valeur === id} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${valeur === id ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{l}</button>
    ))}
  </div>
)
