import { useEffect, useState } from 'react'
import { identifiantLisible } from '../domaine/index.js'
import { client } from '../donnees/clientSupabase.js'
import { useStore } from '../store.jsx'
import { Bouton, LogoHorizontal } from '../components/ui.jsx'
import { marquerSortie } from '../deconnexion.js'

// Le bar ouvert sur ce téléphone n'est PAS à ce compte (cas : deux comptes sur le même téléphone, on s'est déconnecté de l'un pour entrer dans l'autre).
// Au lieu de rester bloqué sur « Bar inaccessible », on propose les bars de ce compte. Un seul : on l'ouvre. Aucun : on le dit.
// On ne montre cet écran que si la base confirme que ce compte n'a pas ce bar (jamais sur une simple panne de réseau).
export default function ChoixBar() {
  const { nuage } = useStore()
  const [bars, setBars] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const courant = nuage.bar?.etablissementId
  const eligible = nuage.actif && !!nuage.session && nuage.lecture?.phase === 'refuse' && nuage.lecture?.erreur === 'bar_introuvable'

  useEffect(() => {
    if (!eligible || !client) return undefined
    let vivant = true
    client.from('adhesion').select('etablissement(id, nom)').then((a) => {
      if (!vivant || a.error) return
      const liste = (a.data || []).filter((x) => x.etablissement).map((x) => x.etablissement)
      if (liste.some((b) => b.id === courant)) { nuage.recaler(); return } // c'est bien son bar : on relit, pas d'écran
      if (liste.length === 1) { nuage.choisirBar({ etablissementId: liste[0].id, nom: liste[0].nom }); return }
      setBars(liste)
    }).catch(() => {})
    return () => { vivant = false }
  }, [eligible, courant]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!eligible || !bars) return null
  const sortir = async () => { setOccupe(true); marquerSortie(); try { await client.auth.signOut({ scope: 'local' }) } finally { setOccupe(false) } }
  return (
    <div className="absolute inset-0 z-[63] overflow-y-auto bg-[#0a0a0b]" data-testid="choix-bar" role="dialog" aria-label="Choisir un bar">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-5 py-16">
        <div className="flex justify-center"><LogoHorizontal hauteur={52} /></div>
        <div className="carte mt-8 !p-5">
          <div className="mb-1 text-xl font-bold">Ce bar n’est pas à ce compte</div>
          <p className="mb-1 text-lg text-white/65">Connecté : <b>{identifiantLisible(nuage.session?.user?.email)}</b></p>
          <p className="mb-3 text-lg text-white/65">Le bar resté sur ce téléphone appartient à un autre compte.</p>
          {bars.length > 0 ? (
            <>
              <div className="mb-2 text-lg font-semibold text-white/80">Quel bar veux-tu ouvrir ?</div>
              <div className="mb-3 flex flex-col gap-2">
                {bars.map((b) => (
                  <button key={b.id} type="button" onClick={() => nuage.choisirBar({ etablissementId: b.id, nom: b.nom })} className="btn-verre flex min-h-[52px] items-center justify-between rounded-2xl px-4 text-left text-xl font-bold active:scale-[0.98]">
                    <span className="truncate">{b.nom}</span><span className="text-base font-semibold text-white/55">›</span>
                  </button>
                ))}
              </div>
            </>
          ) : <p className="mb-3 text-lg text-white/75">Ce compte n’a pas encore de bar en ligne. Reconnecte-toi avec le bon compte, ou crée un bar depuis « Paramètres, Compte ».</p>}
          <Bouton variante="fantome" disabled={occupe} onClick={sortir}>Me déconnecter</Bouton>
        </div>
      </div>
    </div>
  )
}
