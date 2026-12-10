import { useEffect, useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { etatAcces, numeroLisible, rappelAMontrer, texteRappel, texteRenouveler } from '../domaine/index.js'
import { WHATSAPP_DEMANDES } from '../config.js'
import { lienRenouvellement } from '../screens/Offre.jsx'
import { Bouton, Feuille } from './ui.jsx'

// RAPPEL DE FIN DE PÉRIODE GRATUITE : un message quand la personne utilise l'app, une seule fois à 7 jours de la fin, une seule fois à 3 jours.
// Réservé au promoteur (c'est lui qui renouvelle). « Déjà montré » est retenu sur ce téléphone, bar par bar.
const cle = (eid) => `barpoint-rappel-essai-${eid}`
const lire = (eid) => { try { const v = JSON.parse(localStorage.getItem(cle(eid)) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const ecrire = (eid, v) => { try { localStorage.setItem(cle(eid), JSON.stringify(v)) } catch { /* sans stockage : le rappel pourra revenir, sans gravité */ } }

export default function RappelEssai({ masque = false }) {
  const { nuage, etat } = useStore()
  const { promoteur } = useDroits()
  const [rappel, setRappel] = useState(null) // { jours }
  const eid = nuage.bar?.etablissementId
  const a = etatAcces({ statut: nuage.statutBar, essaiFin: nuage.essaiFin })
  const pret = nuage.actif && !!nuage.session && promoteur && a.etat === 'essai' && !masque && !!eid
  useEffect(() => {
    if (!pret || rappel) return
    const r = rappelAMontrer(a.jours, lire(eid))
    if (!r) return
    ecrire(eid, [...new Set([...lire(eid), ...r.marquer])]) // retenu dès l'affichage : jamais deux fois, même si la personne ferme l'app
    setRappel({ jours: a.jours })
  }, [pret, a.jours, eid, rappel])
  if (!rappel || !pret) return null
  const numero = numeroLisible(WHATSAPP_DEMANDES)
  return (
    <Feuille titre={texteRappel(rappel.jours)} onFermer={() => setRappel(null)}>
      <div data-testid="rappel-essai">
        <p className="mb-4 text-xl text-white/80">{texteRenouveler(numero)}</p>
        <div className="flex flex-col gap-2">
          <a href={lienRenouvellement(etat.nomBar)} target="_blank" rel="noopener noreferrer" className="btn-braise flex min-h-12 items-center justify-center rounded-2xl px-4 text-xl font-bold">Écrire sur WhatsApp</a>
          <Bouton variante="fantome" onClick={() => setRappel(null)}>Plus tard</Bouton>
        </div>
      </div>
    </Feuille>
  )
}
