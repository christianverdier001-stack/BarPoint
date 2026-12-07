// Notifications push : s'abonner sur ce téléphone, et prévenir les autres téléphones du bar.
//   - l'abonnement (adresse du service de push du navigateur + clés) est envoyé à la base par une fonction réservée aux membres du bar ;
//   - pour prévenir les autres, on appelle /api/notifier avec son jeton de connexion : le serveur d'hébergement demande à la base qui doit recevoir.
// Sans clé publique VAPID dans l'app (variable VITE_VAPID_PUBLIC_KEY au moment de construire), tout ça reste éteint.
import { client } from './clientSupabase.js'

const CLE_PUBLIQUE = import.meta.env?.VITE_VAPID_PUBLIC_KEY
export const pushConfigure = !!(CLE_PUBLIQUE && client)
export const pushSupporte = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const enOctets = (b64) => {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(s); const o = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i)
  return o
}
const marque = (eid) => `barpoint.push.${eid}`
const attendreSW = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('sw_indisponible')), 8000))])

// Où en est CE téléphone ? permission : 'granted' | 'denied' | 'default' ; abonne : vrai si abonné à ce bar
export async function etatPush(eid) {
  const base = { supporte: pushSupporte(), configure: pushConfigure, permission: 'default', abonne: false }
  if (!base.supporte) return base
  base.permission = Notification.permission
  try {
    const reg = await Promise.race([navigator.serviceWorker.getRegistration(), new Promise((r) => setTimeout(() => r(null), 3000))])
    const sub = reg ? await reg.pushManager.getSubscription() : null
    base.abonne = !!sub && localStorage.getItem(marque(eid)) === '1'
  } catch { /* pas abonné */ }
  return base
}

export async function activerPush(eid) {
  if (!pushSupporte()) throw new Error('non_supporte')
  if (!pushConfigure) throw new Error('non_configure')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'refuse' : 'ignore')
  const reg = await attendreSW()
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: enOctets(CLE_PUBLIQUE) })
  const j = sub.toJSON()
  const r = await client.rpc('enregistrer_appareil_push', { p_etablissement: eid, p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth })
  if (r.error) throw new Error(r.error.message || 'base_refuse')
  try { localStorage.setItem(marque(eid), '1') } catch { /* rien */ }
  return true
}

export async function desactiverPush(eid) {
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub) {
      await client.rpc('retirer_appareil_push', { p_endpoint: sub.endpoint, p_etablissement: eid })
      // on ne coupe l'abonnement du navigateur que si ce téléphone n'est abonné à aucun autre bar
      const autres = Object.keys(localStorage).some((k) => k.startsWith('barpoint.push.') && k !== marque(eid) && localStorage.getItem(k) === '1')
      if (!autres) await sub.unsubscribe()
    }
  } catch { /* même si ça échoue, on n'envoie plus rien d'ici */ }
  try { localStorage.removeItem(marque(eid)) } catch { /* rien */ }
}

// Un vrai test : le serveur envoie un message à tes téléphones inscrits (celui-ci compris), par le même chemin que les vraies alertes.
// Si ça arrive, tout marche (inscription dans la base, serveur, service de push, téléphone). Sinon on dit à quel endroit ça coince.
export async function testerPush(eid) {
  const { data } = await client.auth.getSession()
  const jeton = data.session?.access_token
  if (!jeton) throw new Error('non_connecte')
  let r
  try { r = await fetch('/api/notifier', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ etablissement: eid, type: 'test' }) }) } catch { throw new Error('reseau') }
  if (r.status === 501) throw new Error('non_configure')
  if (!r.ok) throw new Error('serveur')
  const c = await r.json().catch(() => ({}))
  if (!c.destinataires) throw new Error('pas_inscrit')
  if (!c.envoyes) throw new Error('envoi_echoue')
  return c
}

// ---- Prévenir les autres téléphones ----
const FILE = 'barpoint.push.attente'
const lireFile = () => { try { const l = JSON.parse(localStorage.getItem(FILE) || '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
const ecrireFile = (l) => { try { localStorage.setItem(FILE, JSON.stringify(l)) } catch { /* rien */ } }

// 'ok' | 'reessayer' (réseau ou panne du serveur : on gardera pour plus tard) | 'abandon' (refus : inutile de réessayer)
async function envoyerUn(corps) {
  try {
    const { data } = await client.auth.getSession()
    const jeton = data.session?.access_token
    if (!jeton) return 'abandon'
    const r = await fetch('/api/notifier', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify(corps) })
    if (r.ok) return 'ok'
    return r.status >= 500 && r.status !== 501 ? 'reessayer' : 'abandon'
  } catch { return 'reessayer' }
}

// L'adresse de push de CE téléphone (pour ne pas lui renvoyer ce qu'il vient de faire lui-même, sans priver les autres téléphones du même compte)
async function monAdresse() {
  try {
    if (!pushSupporte()) return null
    const reg = await Promise.race([navigator.serviceWorker.getRegistration(), new Promise((r) => setTimeout(() => r(null), 2000))])
    const sub = reg ? await reg.pushManager.getSubscription() : null
    return sub?.endpoint || null
  } catch { return null }
}

export async function signaler(eid, n) {
  if (!pushConfigure || !eid) return
  const corps = { etablissement: eid, type: n.type, cle: n.cle, objet: n.objet || '', montant: n.montant ?? 0 }
  const moi = await monAdresse()
  if (moi) corps.appareil = moi
  if ((await envoyerUn(corps)) === 'reessayer') ecrireFile([...lireFile(), { corps, le: Date.now() }].slice(-20))
}

// Au retour du réseau : on renvoie ce qui attendait (rien de plus vieux que 6 h : une alerte de stock d'hier n'a plus de sens)
export async function viderFile() {
  if (!pushConfigure) return
  const f = lireFile().filter((x) => Date.now() - x.le < 6 * 3600 * 1000)
  if (!f.length) { ecrireFile([]); return }
  const reste = []
  for (const x of f) if ((await envoyerUn(x.corps)) === 'reessayer') reste.push(x)
  ecrireFile(reste)
}
