import { useEffect, useState } from 'react'
import { appliquer, ecouter, miseAJourDisponible, plusTard } from '../miseAJour.js'

// Bandeau bien visible en haut de l'écran dès qu'une nouvelle version de BarPoint est en ligne.
// « masque » : pendant la présentation de la première visite, le bandeau recouvrirait le bouton « Passer » : il attend la fin.
export default function MiseAJour({ masque = false }) {
  const [, maj] = useState(0)
  const [attente, setAttente] = useState(false)
  useEffect(() => ecouter(() => maj((n) => n + 1)), [])
  if (masque || !miseAJourDisponible()) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[95] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div role="alert" aria-live="assertive" className="apparait pointer-events-auto w-full max-w-md rounded-3xl border border-braise/60 bg-[#1b1208]/95 p-4 shadow-[0_20px_60px_-10px_rgba(255,122,0,0.55)]" style={{ backdropFilter: 'blur(14px)' }}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="btn-braise flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={attente ? 'animate-spin' : ''}><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 3v6h-6" /></svg>
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold leading-tight">Nouvelle version disponible</div>
            <div className="text-base text-white/70">BarPoint vient d'être amélioré. Tes données sont gardées.</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
          <button
            disabled={attente}
            onClick={() => { setAttente(true); appliquer() }}
            className="btn-braise brille flex min-h-11 items-center justify-center rounded-2xl px-4 text-lg font-bold transition active:scale-[0.97] disabled:opacity-80"
          >
            {attente ? 'Mise à jour…' : 'Mettre à jour maintenant'}
          </button>
          <button disabled={attente} onClick={() => plusTard()} className="min-h-11 rounded-2xl px-4 text-lg font-semibold text-white/65 active:text-white">Plus tard</button>
        </div>
      </div>
    </div>
  )
}
