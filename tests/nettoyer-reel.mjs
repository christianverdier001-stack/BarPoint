// Supprime de la VRAIE base les bars et comptes de test (test-barpoint-…) créés par les tests réels. Appelé à la fin de lancer-ui-nuage.sh.
// Il faut dans l'environnement (jamais dans un fichier) : SUPABASE_KEY et FOND_MDP (le mot de passe du compte fondateur).
// Les vrais bars ne sont jamais touchés : la base ne supprime que les adresses « test-barpoint-…@gmail.com / @example.com ».
import { createClient } from '@supabase/supabase-js'
const url = process.env.SUPABASE_URL || 'https://pjugenjfdrsdnwdflcch.supabase.co'
if (!process.env.SUPABASE_KEY || !process.env.FOND_MDP) { console.log('NETTOYAGE NON FAIT : SUPABASE_KEY ou FOND_MDP absent (les bars de test restent dans la base)'); process.exit(0) }
const c = createClient(url, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
const s = await c.auth.signInWithPassword({ email: process.env.FOND_EMAIL || 'barpoiint@gmail.com', password: process.env.FOND_MDP })
if (s.error) { console.log('NETTOYAGE NON FAIT : connexion fondateur refusée :', s.error.message); process.exit(0) }
const r = await c.rpc('admin_nettoyer_tests')
if (r.error) { console.log('NETTOYAGE NON FAIT :', r.error.message); process.exit(0) }
const l = Array.isArray(r.data) ? r.data[0] : r.data
console.log(`NETTOYAGE : ${l?.bars_supprimes ?? '?'} bar(s) de test et ${l?.comptes_supprimes ?? '?'} compte(s) de test supprimés`)
