// Crée N codes de création de TEST dans la vraie base (note « test-barpoint… », supprimés par le nettoyage final) et les écrit sur une ligne, séparés par des virgules.
// Les tests qui ouvrent un bar par l'écran en ont besoin : sans code du fondateur, la base refuse de créer un bar.
// Il faut dans l'environnement (jamais dans un fichier) : SUPABASE_KEY et FOND_MDP.
import { createClient } from '@supabase/supabase-js'
const url = process.env.SUPABASE_URL || 'https://pjugenjfdrsdnwdflcch.supabase.co'
const n = Number(process.argv[2] || 4)
if (!process.env.SUPABASE_KEY || !process.env.FOND_MDP) { console.error('CODES NON CRÉÉS : SUPABASE_KEY ou FOND_MDP absent'); process.exit(2) }
const c = createClient(url, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
const s = await c.auth.signInWithPassword({ email: process.env.FOND_EMAIL || 'barpoiint@gmail.com', password: process.env.FOND_MDP })
if (s.error) { console.error('CODES NON CRÉÉS : connexion fondateur refusée :', s.error.message); process.exit(2) }
const codes = []
for (let i = 0; i < n; i++) { const r = await c.rpc('admin_creer_code_ouverture', { p_note: `test-barpoint-${Date.now().toString(36)}-${i}` }); if (r.error) { console.error('CODES NON CRÉÉS :', r.error.message); process.exit(2) } codes.push(r.data) }
console.log(codes.join(','))
