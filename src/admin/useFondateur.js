// Est-ce que la personne connectée est le fondateur de BarPoint ? Si oui, l'app s'ouvre sur la console d'administration, jamais sur un bar.
// Règles : l'app normale s'affiche tout de suite pour tout le monde (un bar ne doit jamais attendre, ni être gêné hors ligne).
// La question est posée à la base (est_fondateur) en arrière-plan, une seule fois par compte et par téléphone pour les non-fondateurs.
// Le fondateur est reconnu au rechargement grâce à une marque sur l'appareil, pour ouvrir la console sans passer par un écran de bar.
import { useEffect, useState } from 'react'
import { client } from '../donnees/clientSupabase.js'

const CLE_OUI = 'barpoint-fondateur' // l'identifiant du fondateur connecté sur cet appareil
const CLE_NON = 'barpoint-pas-fondateur' // l'identifiant d'un compte déjà vérifié : pas fondateur
const lire = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const ecrire = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* sans stockage : on redemandera à la base */ } }

async function demander(uid, fixer) {
  try {
    const { data, error } = await client.rpc('est_fondateur')
    if (error) return // hors ligne, ou base pas à jour : on ne change rien
    if (data === true) { ecrire(CLE_OUI, uid); ecrire(CLE_NON, null); fixer(true) }
    else { ecrire(CLE_NON, uid); if (lire(CLE_OUI) === uid) ecrire(CLE_OUI, null); fixer(false) }
  } catch { /* hors ligne : on réessaiera à la prochaine ouverture */ }
}

// true : afficher la console. false : afficher l'app normale.
export function useFondateur() {
  const [fondateur, setFondateur] = useState(() => !!(client && lire(CLE_OUI)))
  useEffect(() => {
    if (!client) return undefined
    let vivant = true
    const fixer = (v) => vivant && setFondateur(v)
    const verifier = (session) => {
      const uid = session?.user?.id
      if (!uid) { ecrire(CLE_OUI, null); fixer(false); return }
      if (lire(CLE_OUI) === uid) { fixer(true); return } // déjà reconnu : la console s'ouvre tout de suite
      if (lire(CLE_NON) === uid) { fixer(false); return } // déjà vérifié : pas fondateur
      demander(uid, fixer)
    }
    client.auth.getSession().then(({ data }) => vivant && verifier(data?.session)).catch(() => {})
    const { data: abo } = client.auth.onAuthStateChange((evenement, session) => {
      if (evenement === 'SIGNED_OUT') { ecrire(CLE_OUI, null); fixer(false) }
      else if (evenement === 'SIGNED_IN' || evenement === 'INITIAL_SESSION') verifier(session)
    })
    return () => { vivant = false; abo?.subscription?.unsubscribe() }
  }, [])
  return fondateur
}
