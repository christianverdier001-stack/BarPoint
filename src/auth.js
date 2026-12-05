// Les messages d'erreur de la connexion, en français simple. Partagé par l'écran de connexion et l'écran Compte.
import { RAISONS } from './donnees/depotSupabase.js'

export const messageAuth = (e) => {
  const m = String(e?.message || e || '')
  if (RAISONS[m]) return RAISONS[m]
  if (/invalid login/i.test(m)) return 'Adresse ou mot de passe incorrect.'
  if (/already registered|already been registered/i.test(m)) return 'Cette adresse a déjà un compte : connecte-toi.'
  if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'Mot de passe trop court (6 caractères au moins).'
  if (/rate limit|too many/i.test(m)) return 'Trop d’essais. Attends quelques minutes.'
  if (/fetch|network|failed/i.test(m)) return 'Pas de connexion à internet.'
  return m || 'Ça n’a pas marché.'
}
