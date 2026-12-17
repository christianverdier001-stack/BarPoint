// Installer BarPoint comme une vraie application : détection de l'appareil + mémoire « déjà proposé ».
// Chrome / Edge (Android et ordinateur) donnent un vrai bouton d'installation (événement beforeinstallprompt) ;
// l'iPhone et l'iPad (Safari ou Chrome) n'en ont pas : on explique les 3 gestes à faire.
// L'événement peut arriver AVANT que l'écran soit dessiné : on l'attrape dès le chargement du fichier (importé en premier par main.jsx).
const CLE = 'barpoint.install'
const RAPPEL_JOURS = 7 // si la personne dit « plus tard », on lui reparle dans 7 jours

let evenement = null
const ecouteurs = new Set()
const prevenir = () => ecouteurs.forEach((f) => f())

const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || '{}') || {} } catch { return {} } }
const ecrire = (o) => { try { localStorage.setItem(CLE, JSON.stringify({ ...lire(), ...o })) } catch { /* navigation privée : on reproposera, sans gravité */ } }

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evenement = e; prevenir() })
  window.addEventListener('appinstalled', () => { evenement = null; ecrire({ installe: true }); prevenir() })
}

export const ecouter = (f) => { ecouteurs.add(f); return () => ecouteurs.delete(f) }

// L'app est-elle déjà ouverte comme une application installée ?
export const dejaInstallee = () => {
  if (typeof window === 'undefined') return false
  try { if (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: window-controls-overlay)').matches) return true } catch { /* ancien navigateur */ }
  return navigator.standalone === true
}

// Quelle explication donner ? 'natif' (bouton), 'ios', 'ios-appli' (navigateur intégré à une autre appli), 'mac-safari', 'android' (menu du navigateur), ou null (rien à proposer)
export function modeInstallation(ua = navigator.userAgent, plateforme = navigator.platform, tactile = navigator.maxTouchPoints || 0) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (plateforme === 'MacIntel' && tactile > 1) // un iPad récent se présente comme un Mac
  if (ios) return /FBAN|FBAV|Instagram|MicroMessenger|TikTok|Line\/|Snapchat|; wv\)/i.test(ua) ? 'ios-appli' : 'ios'
  if (evenement) return 'natif'
  if (/Android/.test(ua)) return /FBAN|FBAV|Instagram|MicroMessenger|TikTok|; wv\)/i.test(ua) ? 'android-appli' : 'android'
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)) return 'mac-safari'
  return null // Firefox ordinateur, ou Chrome qui ne propose rien (déjà installée) : on ne dit rien
}

export const peutProposer = () => {
  if (typeof window === 'undefined' || dejaInstallee()) return false
  if (!/^https?:$/.test(location.protocol)) return false
  if (navigator.webdriver && !window.__forcerInstallation) return false // navigateur piloté par un test : pas de fenêtre qui gêne
  if (appDetectee) return false
  const m = lire()
  if (m.installe) return false
  if (m.plusTard && Date.now() - m.plusTard < RAPPEL_JOURS * 86400000) return false
  return true
}

// Depuis Paramètres : la personne veut réinstaller / revoir les explications
let demande = 0
export const derniereDemande = () => demande
export const reproposer = () => { ecrire({ plusTard: 0, installe: false }); demande++; prevenir() }

export const plusTard = () => ecrire({ plusTard: Date.now() })
export const marquerInstallee = () => ecrire({ installe: true })
// L'app est déjà installée sur cet appareil (détectée depuis le navigateur) : inutile de proposer de l'installer.
let appDetectee = false
export const marquerAppDetectee = (v) => { if (appDetectee !== v) { appDetectee = v; prevenir() } }

export const aBoutonNatif = () => !!evenement

// Ouvre la vraie fenêtre d'installation du navigateur. Renvoie 'accepted' | 'dismissed' | null.
export async function installer() {
  if (!evenement) return null
  const e = evenement
  evenement = null
  try {
    await e.prompt()
    const { outcome } = await e.userChoice
    if (outcome === 'accepted') marquerInstallee(); else plusTard()
    prevenir()
    return outcome
  } catch { prevenir(); return null }
}
