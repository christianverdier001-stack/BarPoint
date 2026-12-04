// « Une nouvelle version de BarPoint est disponible ». Marche pareil sur ordinateur, Android et iPhone (pas besoin d'un navigateur précis).
// Principe : chaque construction a un identifiant unique, écrit dans l'app (__BUILD_ID__) et dans /version.json. On redemande
// /version.json (jamais gardé en cache) : si l'identifiant en ligne n'est plus celui de l'app qui tourne, une mise à jour existe.
// On regarde : peu après l'ouverture, chaque minute tant que l'app est visible, et à chaque retour dans l'app (on la rouvre,
// on revient d'un autre onglet, le réseau revient). Sans réseau, on ne dit rien.
export const VERSION_ICI = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'

let disponible = false
let enCours = false
let repousseJusqua = 0 // « Plus tard » : on ne redit rien avant cette heure
const ecouteurs = new Set()
const prevenir = () => ecouteurs.forEach((f) => f())

export const ecouter = (f) => { ecouteurs.add(f); return () => ecouteurs.delete(f) }
export const miseAJourDisponible = () => disponible && Date.now() >= repousseJusqua
export const plusTard = (minutes = 10) => { repousseJusqua = Date.now() + minutes * 60000; prevenir(); setTimeout(prevenir, minutes * 60000 + 50) }

async function versionEnLigne() {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    const j = await r.json()
    return typeof j?.id === 'string' ? j.id : null
  } catch { return null } // pas de réseau, ou pas de fichier (version « un seul fichier ») : silence
}

export async function verifier() {
  if (enCours || VERSION_ICI === 'dev') return
  enCours = true
  try {
    const enLigne = await versionEnLigne()
    if (enLigne && enLigne !== VERSION_ICI && !disponible) { disponible = true; prevenir() }
  } finally { enCours = false }
}

// Au clic : on demande au service worker de rapporter la nouvelle version, puis on recharge l'app.
export async function appliquer() {
  try {
    const sw = (await navigator.serviceWorker?.getRegistration())?.active
    if (sw) {
      await new Promise((fini) => {
        const canal = new MessageChannel()
        canal.port1.onmessage = () => fini()
        setTimeout(fini, 8000)
        sw.postMessage({ type: 'RAFRAICHIR' }, [canal.port2])
      })
    }
  } catch { /* on recharge quand même */ }
  location.reload()
}

export function surveiller() {
  if (typeof window === 'undefined' || !/^https?:$/.test(location.protocol)) return
  setTimeout(verifier, 1500)
  setInterval(() => { if (document.visibilityState === 'visible') verifier() }, 60000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier() })
  window.addEventListener('focus', verifier)
  window.addEventListener('online', verifier)
  window.addEventListener('pageshow', verifier) // iPhone : retour dans l'app installée
}
