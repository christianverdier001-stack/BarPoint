import { useEffect, useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { marquerSortie } from '../deconnexion.js'
import { accesTermine, etatAcces, numeroLisible, texteRenouveler, titreFin } from '../domaine/index.js'
import { TARIFS, WHATSAPP_DEMANDES } from '../config.js'
import { fcfa } from '../utils.js'
import { lienRenouvellement } from '../screens/Offre.jsx'
import { LogoHorizontal } from './ui.jsx'

// LA PÉRIODE GRATUITE (OU L'ABONNEMENT PAYÉ) EST FINI : un écran qui prend toute la place, avec le numéro à contacter pour renouveler son accès.
// La base refuse déjà tout nouveau geste (code « essai_termine » ou « abonnement_termine ») ; ce mur explique pourquoi, au lieu de laisser le bar taper dans le vide.
// Il ne s'affiche que pour une personne connectée à un bar en ligne : déconnectée, elle retrouve la page d'accueil et peut se reconnecter.
// La date de fin est gardée sur le téléphone : le mur marche aussi sans réseau. Dès que le fondateur prolonge ou passe le bar en « actif »,
// « Vérifier mon accès » (ou la vérification automatique, chaque minute) le fait disparaître.
export default function MurFinEssai() {
  const { nuage, etat } = useStore()
  const { promoteur } = useDroits()
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const [occupe, setOccupe] = useState(false)
  const [encoreFini, setEncoreFini] = useState(false)
  const etatBar = etatAcces({ statut: nuage.statutBar, essaiFin: nuage.essaiFin, abonnementFin: nuage.abonnementFin }, maintenant).etat
  const termine = nuage.actif && !!nuage.session && accesTermine(etatBar)
  const { recaler } = nuage
  useEffect(() => {
    const t = setInterval(() => { setMaintenant(Date.now()); if (termine) recaler() }, 60000)
    return () => clearInterval(t)
  }, [termine, recaler])
  if (!termine) return null
  const numero = numeroLisible(WHATSAPP_DEMANDES)
  const verifier = async () => { setOccupe(true); setEncoreFini(false); await recaler(); setMaintenant(Date.now()); setOccupe(false); setEncoreFini(true) }
  const sortir = async () => { marquerSortie(); try { await client.auth.signOut({ scope: 'local' }) } catch { /* la session reste, l'écran Compte le dira */ } }
  return (
    <div role="alertdialog" aria-labelledby="mur-titre" data-testid="mur-fin-essai" className="absolute inset-0 z-[90] flex flex-col items-center justify-center overflow-y-auto bg-[#0a0a0b] px-6 py-10 text-center">
      <LogoHorizontal hauteur={44} />
      <h1 id="mur-titre" className="mt-8 text-4xl font-bold leading-tight">{titreFin(etatBar)}</h1>
      <p className="mt-3 max-w-sm text-xl text-white/75">
        {promoteur ? texteRenouveler(numero) : `Dis au promoteur du bar de contacter le ${numero} pour renouveler l’accès.`}
      </p>
      {promoteur && (
        <div data-testid="mur-tarifs" className="mt-5 w-full max-w-xs rounded-2xl border border-white/12 bg-white/5 p-4 text-left">
          <p className="text-lg font-bold">Abonnement BarPoint</p>
          <p className="mb-2 text-base text-white/55">Toutes les fonctions comprises.</p>
          <ul>
            {TARIFS.map(([mois, prix]) => {
              const gain = TARIFS[0][1] * mois - prix
              return (
                <li key={mois} className="flex items-baseline justify-between gap-3 border-t border-white/10 py-2 text-xl">
                  <span className="font-semibold">{mois} mois{gain > 0 && <span className="block text-base font-normal text-argent">{fcfa(gain)} d’économie</span>}</span>
                  <span className="chiffres font-bold">{fcfa(prix)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <p className="mt-3 max-w-sm text-lg text-white/55">Tes données sont gardées. Dès que l’accès est renouvelé, tout reprend, y compris ce que tu as déjà tapé.</p>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
        <a href={lienRenouvellement(etat.nomBar)} target="_blank" rel="noopener noreferrer" className="btn-braise brille flex min-h-12 items-center justify-center rounded-2xl px-4 text-xl font-bold">Écrire sur WhatsApp</a>
        <a href={`tel:+${String(WHATSAPP_DEMANDES).replace(/\D/g, '')}`} className="btn-verre flex min-h-12 items-center justify-center rounded-2xl px-4 text-xl font-semibold text-white">Appeler le {numero}</a>
        <button type="button" onClick={verifier} disabled={occupe} className="min-h-12 rounded-2xl border border-white/20 px-4 text-xl font-semibold text-white/85 disabled:opacity-60">{occupe ? 'Vérification…' : 'J’ai renouvelé : vérifier mon accès'}</button>
        {encoreFini && !occupe && <p role="status" className="text-lg font-semibold text-braise">Pas encore renouvelé. Écris-nous, on s’en occupe.</p>}
        <button type="button" onClick={sortir} className="min-h-11 text-lg font-semibold text-white/55 underline underline-offset-4">Me déconnecter</button>
      </div>
    </div>
  )
}
