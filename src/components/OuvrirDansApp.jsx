import { useEffect, useState } from 'react'
import { Logo } from './ui.jsx'
import { client } from '../donnees/clientSupabase.js'
import { dejaInstallee, marquerAppDetectee } from '../installer.js'
import { faitPause, installeeSelonCompte, installeeSelonNavigateur, mettreEnPause, oublier, plateforme, signalerOuverture } from '../appInstallee.js'

// Bandeau : « BarPoint est déjà installée, ouvre-la depuis son icône ». Il n'apparaît que dans un navigateur (jamais dans l'app installée).
// userId : le compte connecté (vide si personne n'est connecté).
export default function OuvrirDansApp({ userId = '' }) {
  const [source, setSource] = useState(null) // null | 'navigateur' (Android le sait) | 'compte' (l'app installée s'est signalée)
  const [ferme, setFerme] = useState(() => faitPause())
  const plat = plateforme()

  useEffect(() => {
    let vivant = true
    if (typeof window === 'undefined') return undefined
    if (dejaInstallee()) { signalerOuverture(client, userId, plat); return undefined } // on est DANS l'app : on le dit au compte
    if (navigator.webdriver && !window.__forcerOuvrirApp) return undefined // navigateur piloté par un test : pas de bandeau qui gêne
    ;(async () => {
      let s = null
      if (await installeeSelonNavigateur()) s = 'navigateur'
      else if (userId && (await installeeSelonCompte(client, userId, plat))) s = 'compte'
      if (!vivant) return
      setSource(s)
      marquerAppDetectee(!!s) // inutile de proposer de l'installer : elle l'est déjà
    })()
    return () => { vivant = false }
  }, [userId, plat])

  if (!source || ferme) return null
  const appareil = plat === 'pc' ? 'ton ordinateur' : 'ton téléphone'
  const ou = plat === 'pc' ? 'depuis ses raccourcis' : 'depuis son icône sur ton écran d’accueil'
  const compris = () => { mettreEnPause(); setFerme(true) }
  const plusLa = async () => { await oublier(client, userId, plat); marquerAppDetectee(false); setSource(null) }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[86] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div role="status" data-testid="ouvrir-dans-app" className="apparait pointer-events-auto w-full max-w-md rounded-3xl border border-braise/60 bg-[#1b1208]/95 p-4 shadow-[0_20px_60px_-10px_rgba(255,122,0,0.55)]" style={{ backdropFilter: 'blur(14px)' }}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10"><Logo taille={26} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold leading-tight">BarPoint est déjà installée sur {appareil}</div>
            <div className="text-base text-white/70">Ouvre-la {ou} : c’est là que tu reçois les notifications.</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-1">
          <button onClick={compris} className="btn-braise brille flex min-h-11 items-center justify-center rounded-2xl px-4 text-lg font-bold transition active:scale-[0.97]">Compris</button>
          {source === 'compte' && <button onClick={plusLa} className="min-h-11 rounded-2xl px-4 text-base font-semibold text-white/60 active:text-white">Je ne l’ai plus sur {appareil}</button>}
        </div>
      </div>
    </div>
  )
}
