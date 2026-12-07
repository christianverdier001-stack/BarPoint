// Envoi des notifications push. Le fichier commence par « _ » : Vercel n'en fait pas une adresse, seul notifier.js l'est.
//
// Ce que fait cette fonction, dans l'ordre :
//   1. elle vérifie que la demande est bien formée (type connu, texte court) ;
//   2. elle demande à la BASE qui doit recevoir, avec le jeton de la personne qui signale : la base vérifie qu'elle fait partie du bar,
//      applique les droits (le caissier ne reçoit pas les dépenses...) et refuse les doublons ;
//   3. elle envoie à chaque téléphone, avec la clé privée VAPID (jamais dans la base, jamais dans l'app) ;
//   4. elle fait oublier à la base les abonnements morts.
// Le texte de la notification est fabriqué ICI à partir du type et d'un objet court : le téléphone qui signale ne peut pas écrire n'importe quoi.
import { TYPES_NOTIF, texteNotif } from '../src/domaine/notifications.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAR_TYPE = { stock_bas: 'texte', ecart_stock: 'nombre', depense_elevee: 'nombre', ecart_caisse: 'nombre', invitation_acceptee: 'aucun', remise_serveur: 'nombre', paiement_serveur: 'nombre', retour_boisson: 'nombre' }
const MAX_DESTINATAIRES = 100

export function verifier(corps) {
  const c = corps && typeof corps === 'object' ? corps : {}
  if (typeof c.etablissement !== 'string' || !UUID.test(c.etablissement)) return { erreur: 'etablissement_invalide' }
  if (typeof c.type !== 'string' || !Object.hasOwn(TYPES_NOTIF, c.type)) return { erreur: 'type_inconnu' }
  if (typeof c.cle !== 'string' || c.cle.length < 1 || c.cle.length > 120) return { erreur: 'cle_invalide' }
  const objet = c.objet == null ? '' : c.objet
  if (typeof objet !== 'string' || objet.length > 60) return { erreur: 'objet_invalide' }
  let montant = c.montant
  const genre = PAR_TYPE[c.type]
  if (genre === 'nombre') { if (typeof montant !== 'number' || !Number.isFinite(montant) || Math.abs(montant) > 1e9) return { erreur: 'montant_invalide' } }
  else if (genre === 'texte') { if (montant == null) montant = ''; if (typeof montant !== 'string' || montant.length > 40) return { erreur: 'montant_invalide' } }
  else montant = 0
  let appareil = null
  if (c.appareil != null) {
    if (typeof c.appareil !== 'string' || c.appareil.length > 1000 || !/^https:\/\//.test(c.appareil)) return { erreur: 'appareil_invalide' }
    appareil = c.appareil
  }
  return { etablissement: c.etablissement, type: c.type, cle: c.cle, objet, montant, appareil }
}

// Envoi réel : web-push, chargé seulement ici (les tests donnent leur propre « envoyer »)
async function envoyerVraiment(abonnement, charge, env) {
  const wp = (await import('web-push')).default
  wp.setVapidDetails(env.VAPID_SUJET || `https://${env.VERCEL_PROJECT_PRODUCTION_URL || 'bar-poiint.vercel.app'}`, env.VITE_VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
  return wp.sendNotification(abonnement, JSON.stringify(charge), { TTL: 6 * 3600, urgency: 'high' })
}

export async function traiter({ corps, jeton, env, fetchFn = fetch, envoyer }) {
  if (!env.VAPID_PRIVATE_KEY || !env.VITE_VAPID_PUBLIC_KEY || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_KEY) return { statut: 501, corps: { ok: false, raison: 'push_non_configure' } }
  if (!jeton) return { statut: 401, corps: { ok: false, raison: 'non_connecte' } }
  // Test de bout en bout : le message part par le même chemin que les vraies alertes, mais seulement vers les téléphones de la personne qui le demande.
  if (corps && typeof corps === 'object' && corps.type === 'test') return traiterTest({ corps, jeton, env, fetchFn, envoyer })
  const v = verifier(corps)
  if (v.erreur) return { statut: 400, corps: { ok: false, raison: v.erreur } }
  const texte = texteNotif(v.type, v.objet, v.montant)
  const appel = (nom, charge) => fetchFn(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${nom}`, {
    method: 'POST',
    headers: { apikey: env.VITE_SUPABASE_KEY, Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(charge),
    signal: AbortSignal.timeout(8000),
  })

  let r
  try { r = await appel('destinataires_push', { p_etablissement: v.etablissement, p_type: v.type, p_cle: v.cle, ...(v.appareil ? { p_exclure: v.appareil } : {}) }) } catch { return { statut: 502, corps: { ok: false, raison: 'base_injoignable' } } }
  if (!r.ok) {
    const t = await r.text().catch(() => '')
    if (r.status === 401 || r.status === 403 || /pas_membre|non_authentifie|permission denied/.test(t)) return { statut: 403, corps: { ok: false, raison: 'refuse' } }
    if (/type_inconnu|cle_invalide/.test(t)) return { statut: 400, corps: { ok: false, raison: 'demande_invalide' } }
    return { statut: 502, corps: { ok: false, raison: 'base_refuse' } }
  }
  const liste = (await r.json().catch(() => [])).filter((d) => d && typeof d.endpoint === 'string').slice(0, MAX_DESTINATAIRES)
  if (!liste.length) return { statut: 200, corps: { ok: true, destinataires: 0, envoyes: 0, morts: 0 } }

  const charge = { titre: texte.titre, detail: texte.detail, vers: texte.vers, cle: v.cle, type: v.type }
  const envoi = envoyer || ((ab, ch) => envoyerVraiment(ab, ch, env))
  const morts = []
  let envoyes = 0
  await Promise.all(liste.map(async (d) => {
    try { await envoi({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, charge); envoyes++ }
    catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) morts.push(d.endpoint) }
  }))
  if (morts.length) { try { await appel('oublier_appareils_push', { p_endpoints: morts }) } catch { /* sans gravité : on réessaiera au prochain envoi */ } }
  return { statut: 200, corps: { ok: true, destinataires: liste.length, envoyes, morts: morts.length } }
}

// « Envoyer un test » : rend combien de téléphones de cette personne sont inscrits (destinataires) et combien ont bien reçu l'envoi (envoyes).
async function traiterTest({ corps, jeton, env, fetchFn, envoyer }) {
  if (typeof corps.etablissement !== 'string' || !UUID.test(corps.etablissement)) return { statut: 400, corps: { ok: false, raison: 'etablissement_invalide' } }
  let r
  try {
    r = await fetchFn(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/destinataires_test`, {
      method: 'POST',
      headers: { apikey: env.VITE_SUPABASE_KEY, Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_etablissement: corps.etablissement }),
      signal: AbortSignal.timeout(8000),
    })
  } catch { return { statut: 502, corps: { ok: false, raison: 'base_injoignable' } } }
  if (!r.ok) {
    const t = await r.text().catch(() => '')
    if (r.status === 401 || r.status === 403 || /pas_membre|non_authentifie|permission denied/.test(t)) return { statut: 403, corps: { ok: false, raison: 'refuse' } }
    return { statut: 502, corps: { ok: false, raison: 'base_refuse' } }
  }
  const liste = (await r.json().catch(() => [])).filter((d) => d && typeof d.endpoint === 'string').slice(0, MAX_DESTINATAIRES)
  if (!liste.length) return { statut: 200, corps: { ok: true, destinataires: 0, envoyes: 0, morts: 0 } }
  const charge = { titre: 'Test BarPoint', detail: 'Ce message vient du serveur : les notifications marchent sur ce téléphone.', vers: [], cle: `test-${Date.now()}`, type: 'test' }
  const envoi = envoyer || ((ab, ch) => envoyerVraiment(ab, ch, env))
  const morts = []
  let envoyes = 0
  await Promise.all(liste.map(async (d) => {
    try { await envoi({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, charge); envoyes++ }
    catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) morts.push(d.endpoint) }
  }))
  if (morts.length) {
    try { await fetchFn(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/oublier_appareils_push`, { method: 'POST', headers: { apikey: env.VITE_SUPABASE_KEY, Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_endpoints: morts }), signal: AbortSignal.timeout(8000) }) } catch { /* sans gravité */ }
  }
  return { statut: 200, corps: { ok: true, destinataires: liste.length, envoyes, morts: morts.length } }
}
