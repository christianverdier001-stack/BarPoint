// Garde le projet Supabase éveillé : le plan gratuit met un projet en pause après environ une semaine sans activité.
// Vercel appelle cette adresse une fois par jour (voir « crons » dans vercel.json). Elle fait UNE requête à la base, sans rien lire ni écrire.
// Elle n'utilise que la clé publique, déjà présente dans l'app : aucun secret ici.
export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL, cle = process.env.VITE_SUPABASE_KEY
  res.setHeader('Cache-Control', 'no-store')
  if (!url || !cle) return res.status(500).json({ ok: false, raison: 'configuration_absente' })
  try {
    // Sans compte, la base répond « droit refusé » (c'est voulu : tout est protégé), mais la requête a bien atteint PostgreSQL.
    const r = await fetch(`${url}/rest/v1/etablissement?select=id&limit=1`, { headers: { apikey: cle }, signal: AbortSignal.timeout(8000) })
    return res.status(200).json({ ok: r.status < 500, base: r.status })
  } catch (e) {
    return res.status(502).json({ ok: false, raison: 'base_injoignable' })
  }
}
