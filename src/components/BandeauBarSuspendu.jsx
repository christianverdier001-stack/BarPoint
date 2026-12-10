import { useEffect } from 'react'
import { useStore } from '../store.jsx'
import { lienQuestion } from '../screens/Offre.jsx'

// BarPoint a suspendu (ou résilié) ce bar : la base refuse tout nouveau geste, mais le bar reste lisible.
// Ce que le bar tape en attendant est gardé sur le téléphone et part tout seul à la réactivation : rien n'est perdu.
// Tant que le bandeau est là, l'app revérifie toute seule chaque minute : il disparaît dès que le bar est réactivé.
const TEXTES = {
  suspendu: ['Ton bar est suspendu', 'Tu peux tout consulter. Ce que tu enregistres reste sur ce téléphone et partira dès la réactivation.'],
  resilie: ['Ton abonnement est terminé', 'Tu peux tout consulter, mais plus rien ne s’enregistre. Écris-nous pour reprendre.'],
}
export default function BandeauBarSuspendu() {
  const { nuage, etat } = useStore()
  const statut = nuage.actif ? nuage.statutBar : null
  const concerne = statut === 'suspendu' || statut === 'resilie'
  const { recaler } = nuage
  useEffect(() => {
    if (!concerne) return undefined
    const t = setInterval(() => { recaler() }, 60000)
    return () => clearInterval(t)
  }, [concerne, recaler])
  if (!concerne) return null
  const [titre, texte] = TEXTES[statut]
  return (
    <div role="alert" data-testid="bar-suspendu" className="mx-4 mb-2 shrink-0 rounded-2xl border border-alerte/60 bg-alerte/15 p-3">
      <p className="text-xl font-bold text-alerte">{titre}</p>
      <p className="mt-0.5 text-lg text-white/80">{texte}</p>
      <div className="mt-2 flex gap-2">
        <a href={lienQuestion(etat.nomBar)} target="_blank" rel="noopener noreferrer" className="btn-braise flex min-h-10 flex-1 items-center justify-center rounded-xl px-3 text-lg font-bold">Écrire sur WhatsApp</a>
        <button type="button" onClick={() => recaler()} className="min-h-10 rounded-xl bg-white/10 px-3 text-lg font-semibold text-white/80">Vérifier</button>
      </div>
    </div>
  )
}
