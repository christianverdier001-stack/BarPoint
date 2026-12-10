import { useEffect, useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { accesAvecFin, etatAcces, numeroLisible, rappelAMontrer, texteRappel, texteRenouveler } from '../domaine/index.js'
import { WHATSAPP_DEMANDES } from '../config.js'
import { lienRenouvellement } from '../screens/Offre.jsx'
import { Bouton, Feuille } from './ui.jsx'

// RAPPEL DE FIN DE PÉRIODE GRATUITE (OU D'ABONNEMENT PAYÉ) : un message quand la personne utilise l'app, une seule fois à 7 jours de la fin, une seule fois à 3 jours.
// Réservé au promoteur (c'est lui qui renouvelle). « Déjà montré » est retenu sur ce téléphone, bar par bar.
// On retient la date de fin vue en dernier et les seuils déjà montrés. Si la date de fin RECULE de plus d'une heure... rien ne change ;
// si elle AVANCE (le fondateur a prolongé ou renouvelé), c'est une nouvelle période : les messages de 7 jours puis 3 jours reviennent pour sa fin.
const cle = (eid) => `barpoint-rappel-essai-${eid}`
const lire = (eid) => {
  try {
    const v = JSON.parse(localStorage.getItem(cle(eid)) || 'null')
    if (Array.isArray(v)) return { fin: null, vus: v }
    return v && Array.isArray(v.vus) ? { fin: Number.isFinite(v.fin) ? v.fin : null, vus: v.vus } : { fin: null, vus: [] }
  } catch { return { fin: null, vus: [] } }
}
const ecrire = (eid, v) => { try { localStorage.setItem(cle(eid), JSON.stringify(v)) } catch { /* sans stockage : le rappel pourra revenir, sans gravité */ } }
const HEURE = 3600000
// Les seuils déjà montrés pour la période en cours (vides si la date de fin a avancé depuis la dernière fois)
const dejaVus = (eid, finMs) => { const m = lire(eid); return m.fin !== null && finMs > m.fin + HEURE ? [] : m.vus }

export default function RappelEssai({ masque = false }) {
  const { nuage, etat } = useStore()
  const { promoteur } = useDroits()
  const [rappel, setRappel] = useState(null) // { jours, etat }
  const eid = nuage.bar?.etablissementId
  const a = etatAcces({ statut: nuage.statutBar, essaiFin: nuage.essaiFin, abonnementFin: nuage.abonnementFin })
  const fin = a.etat === 'abonnement' ? nuage.abonnementFin : nuage.essaiFin
  const pret = nuage.actif && !!nuage.session && promoteur && accesAvecFin(a.etat) && !masque && !!eid
  useEffect(() => {
    if (!pret || rappel) return
    const finMs = new Date(fin).getTime()
    const vus = dejaVus(eid, finMs)
    const r = rappelAMontrer(a.jours, vus)
    if (!r) return
    const m = lire(eid)
    ecrire(eid, { fin: m.fin !== null && finMs <= m.fin + HEURE ? m.fin : finMs, vus: [...new Set([...vus, ...r.marquer])] }) // retenu dès l'affichage : jamais deux fois, même si la personne ferme l'app
    setRappel({ jours: a.jours, etat: a.etat })
  }, [pret, a.jours, a.etat, eid, fin, rappel])
  if (!rappel || !pret) return null
  const numero = numeroLisible(WHATSAPP_DEMANDES)
  return (
    <Feuille titre={texteRappel(rappel.jours, rappel.etat)} onFermer={() => setRappel(null)}>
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
