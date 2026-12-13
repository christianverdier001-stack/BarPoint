import { useEffect, useState } from 'react'
import { useStore, useDroits } from './store.jsx'
import { client } from './donnees/clientSupabase.js'

// Plusieurs caissiers : la liste des caissiers du bar, pour le promoteur.
// Un caissier = un compte actif qui a le droit « Ne voit que ses propres prises » (sa_caisse). Sans réseau ou hors promoteur : liste vide.
// Chaque caissier : { id (son compte), etiquette (« Caissier 1 · Awa »), nom }
export const etiquetteCaissier = (c) => (c.nom ? `${c.libelle} · ${c.nom}` : c.libelle)

function useComptes(garder) {
  const { nuage } = useStore()
  const { promoteur } = useDroits()
  const eid = nuage.bar?.etablissementId
  const connecte = !!nuage.session
  const [liste, setListe] = useState([])
  useEffect(() => {
    if (!client || !eid || !nuage.actif || !promoteur || !connecte) { setListe([]); return }
    let vivant = true
    ;(async () => {
      try {
        const r = await client.rpc('liste_comptes', { p_etablissement: eid })
        if (!vivant || r.error) return
        setListe((r.data || []).filter((c) => c.role === 'utilisateur' && c.actif && garder(c.droits || []))
          .map((c) => ({ id: c.utilisateur, nom: c.nom || '', etiquette: etiquetteCaissier(c), restreint: (c.droits || []).includes('sa_caisse') })))
      } catch { /* hors ligne : pas de liste, on garde ce qui est déjà attribué */ }
    })()
    return () => { vivant = false }
  }, [eid, nuage.actif, promoteur, connecte])
  return liste
}

// Les caissiers « avec leur propre caisse » (droit sa_caisse)
export const useCaissiers = () => useComptes((d) => d.includes('sa_caisse'))
// Tous les comptes qui peuvent faire des prises et encaisser (gérants, caissiers, autres), même ceux qui n'ont encore rien fait
export const useComptesCaisse = () => useComptes((d) => d.includes('caisse'))
