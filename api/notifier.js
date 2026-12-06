// Adresse appelée par l'app (POST /api/notifier) quand un téléphone voit quelque chose qui mérite de prévenir les autres.
// Les secrets (clé privée VAPID) sont dans les variables d'environnement de l'hébergement, jamais dans le code. Voir docs/notifications.md.
import { traiter } from './_notifier.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, raison: 'methode' }) }
  const jeton = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
  const r = await traiter({ corps: req.body, jeton, env: process.env })
  return res.status(r.statut).json(r.corps)
}
