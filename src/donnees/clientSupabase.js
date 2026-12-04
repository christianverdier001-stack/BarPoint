// La connexion à Supabase. Sans adresse ni clé (variables VITE_SUPABASE_URL et VITE_SUPABASE_KEY au moment de construire l'app),
// il n'y a pas de client : le mode « compte et synchronisation » est caché et l'app reste telle qu'elle était (démo + bar sur le téléphone).
// La clé « publishable » est faite pour être publique : ce sont les règles de la base (RLS) qui protègent les données.
import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env?.VITE_SUPABASE_URL
const CLE = import.meta.env?.VITE_SUPABASE_KEY

export const nuageDisponible = !!(URL && CLE)
export const client = nuageDisponible
  ? createClient(URL, CLE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'barpoint-compte' } })
  : null
