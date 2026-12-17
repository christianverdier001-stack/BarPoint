// BarPoint est installée sur ton téléphone, mais tu l'ouvres dans le navigateur : on te dit de l'ouvrir depuis son icône
// (c'est là que les notifications arrivent). Deux façons de le savoir :
//   - Android (Chrome) : le navigateur sait lui-même si l'app est installée (getInstalledRelatedApps, grâce au manifeste) ;
//   - iPhone (et tout le reste) : Safari ne dit rien. Alors c'est l'app installée qui se signale à ton compte quand elle s'ouvre ;
//     quand le même compte se connecte dans un navigateur, on le sait. On retient aussi le genre d'appareil (ios, android, pc),
//     pour ne pas dire « ouvre l'app » sur un ordinateur à quelqu'un qui ne l'a installée que sur son iPhone.
// Tout est protégé : si quelque chose manque (pas de connexion, pas de fonction côté base), on ne dit rien et l'app reste comme avant.
const CLE = 'barpoint.ouvrirApp'
export const PAUSE_JOURS = 3 // « Compris » : on ne reparle pas avant 3 jours
const UNE_FOIS_PAR_JOUR = 86400000

const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || '{}') || {} } catch { return {} } }
const ecrire = (o) => { try { localStorage.setItem(CLE, JSON.stringify({ ...lire(), ...o })) } catch { /* navigation privée : sans gravité */ } }

// Quel genre d'appareil ? 'ios' (iPhone, iPad), 'android' ou 'pc'
export function plateforme(ua = navigator.userAgent, plat = navigator.platform, tactile = navigator.maxTouchPoints || 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (plat === 'MacIntel' && tactile > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'pc'
}

export const faitPause = (maintenant = Date.now()) => { const f = lire().ferme; return typeof f === 'number' && maintenant - f < PAUSE_JOURS * 86400000 }
export const mettreEnPause = (maintenant = Date.now()) => ecrire({ ferme: maintenant })

// Android / Chrome : l'app est-elle installée sur cet appareil ?
export async function installeeSelonNavigateur(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  try {
    if (typeof nav.getInstalledRelatedApps !== 'function') return false
    const l = await Promise.race([nav.getInstalledRelatedApps(), new Promise((r) => setTimeout(() => r([]), 3000))])
    return Array.isArray(l) && l.some((a) => a && a.platform === 'webapp')
  } catch { return false }
}

const avecDelai = (p) => Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(() => null)

// L'app installée vient de s'ouvrir avec ce compte : on le dit à la base (au plus une fois par jour et par compte)
export async function signalerOuverture(client, userId, plat, maintenant = Date.now()) {
  try {
    if (!client || !userId) return false
    const cle = `vu:${userId}:${plat}`
    const dernier = lire()[cle]
    if (typeof dernier === 'number' && maintenant - dernier < UNE_FOIS_PAR_JOUR) return false
    const r = await avecDelai(client.rpc('signaler_app_installee', { p_plateforme: plat }))
    if (r && !r.error) { ecrire({ [cle]: maintenant }); return true }
  } catch { /* sans conséquence */ }
  return false
}

// Ce compte a-t-il l'app installée sur ce genre d'appareil ?
export async function installeeSelonCompte(client, userId, plat) {
  try {
    if (!client || !userId) return false
    const r = await avecDelai(client.rpc('app_installee_connue', { p_plateforme: plat }))
    return !!r && !r.error && r.data === true
  } catch { return false }
}

// « Je ne l'ai plus »
export async function oublier(client, userId, plat) {
  try {
    if (client && userId) await avecDelai(client.rpc('oublier_app_installee', { p_plateforme: plat }))
    const o = lire(); delete o[`vu:${userId}:${plat}`]
    try { localStorage.setItem(CLE, JSON.stringify(o)) } catch { /* rien */ }
  } catch { /* rien */ }
}
