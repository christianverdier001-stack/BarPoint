// L'interface et les données se parlent ici, et seulement ici.
//   règles et calculs : src/domaine/   (purs, sans React ni stockage)
//   où vivent les données : src/donnees/depot.js
// Les écrans importent toujours depuis ce fichier (useStore, joursArchive...) : ils ne changent pas.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { calculer, maintenant, etatDepart, nouvelId } from './domaine/index.js'
import { depot } from './donnees/depot.js'

export * from './domaine/index.js'
export const testerStockage = () => depot.tester()

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }) {
  const [etat, dispatchBrut] = useReducer(depot.executer, null, () => {
    const s = depot.charger()
    return s ? s.etat : etatDepart()
  })
  const [tick, setTick] = useState(0)
  const [sauvegarde, setSauvegarde] = useState({ ok: true, heure: null })
  const dernier = useRef(etat)
  dernier.current = etat
  const ecrire = useCallback(() => {
    const e = dernier.current
    try {
      if (!e.reel) return // en démo, rien n'est gardé
      depot.enregistrer(e)
      setSauvegarde({ ok: true, heure: Date.now() })
    } catch {
      setSauvegarde((x) => ({ ...x, ok: false }))
    }
  }, [])
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000)
    return () => clearInterval(t)
  }, [])
  // La façade : c'est ici, et nulle part ailleurs, qu'un geste reçoit son identifiant unique et sa date.
  // Un écran qui veut pouvoir réessayer le même geste garde l'objet action et le renvoie tel quel (même opId : une seule opération).
  const dispatch = useCallback((a) => {
    if (['PRISE', 'ENCAISSER_COMMANDE', 'REMISE', 'CLOTURER'].includes(a.type)) {
      try { navigator.vibrate?.(25) } catch { /* rien */ }
    }
    if (a.type === 'REMETTRE_DEMO') {
      depot.effacer()
    }
    dispatchBrut(a.opId && a.le ? a : { ...a, opId: a.opId || nouvelId(), le: a.le || Date.now() })
  }, [])

  // le vrai bar est gardé quelques instants après chaque changement, et tout de suite quand on quitte la page
  const premierePasse = useRef(true)
  useEffect(() => {
    if (premierePasse.current) { premierePasse.current = false; return }
    if (!etat.reel) return
    const t = setTimeout(ecrire, 400)
    return () => clearTimeout(t)
  }, [etat, ecrire])
  useEffect(() => {
    const quitter = () => ecrire()
    window.addEventListener('pagehide', quitter)
    document.addEventListener('visibilitychange', quitter)
    return () => { window.removeEventListener('pagehide', quitter); document.removeEventListener('visibilitychange', quitter) }
  }, [ecrire])

  useEffect(() => {
    if (!etat.toast) return
    const t = setTimeout(() => dispatch({ type: 'FERMER_TOAST' }), 2800)
    return () => clearTimeout(t)
  }, [etat.toast, dispatch])

  useEffect(() => {
    if (!etat.succes) return
    const t = setTimeout(() => dispatch({ type: 'FERMER_SUCCES' }), 1700)
    return () => clearTimeout(t)
  }, [etat.succes, dispatch])

  const calc = useMemo(() => {
    void tick // les promos horaires se recalculent avec l'heure
    return calculer(etat, maintenant())
  }, [etat, tick])

  const value = useMemo(() => ({ etat, calc, dispatch, sauvegarde }), [etat, calc, dispatch, sauvegarde])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
