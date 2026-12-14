import { useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { messageAuth } from '../auth.js'
import { Bouton } from './ui.jsx'

const champ = 'h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/30'

// Paramètres : la sécurité du compte connecté. Changer son mot de passe (il n'y a pas d'e-mail de récupération :
// un mot de passe perdu se récupère en écrivant au fondateur sur WhatsApp, qui remet un mot de passe provisoire).
export default function SecuriteCompte() {
  const { nuage } = useStore()
  const [mdp, setMdp] = useState('')
  const [ouvertMdp, setOuvertMdp] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [ok, setOk] = useState(null)
  if (!client || !nuage.session) return null

  const changerMdp = async (e) => {
    e.preventDefault(); setErreur(null); setOk(null)
    if (mdp.length < 6) { setErreur('Mot de passe trop court (6 caractères au moins).'); return }
    setOccupe(true)
    try {
      const r = await client.auth.updateUser({ password: mdp })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      setMdp(''); setOuvertMdp(false); setOk('Mot de passe changé.')
    } catch (x) { setErreur(messageAuth(x)) } finally { setOccupe(false) }
  }

  return (
    <section className="mb-3 flex flex-col gap-2" data-testid="securite-compte">
      <div className="carte !p-4" data-testid="changer-mdp">
        {!ouvertMdp
          ? <Bouton variante="neutre" onClick={() => { setOuvertMdp(true); setErreur(null); setOk(null) }}>Changer mon mot de passe</Bouton>
          : (
            <form onSubmit={changerMdp}>
              <label htmlFor="nouveau-mdp-param" className="mb-1 block text-base font-bold uppercase tracking-wider text-white/55">Nouveau mot de passe</label>
              <input id="nouveau-mdp-param" type="password" autoComplete="new-password" required minLength={6} placeholder="6 caractères au moins" value={mdp} onChange={(e) => setMdp(e.target.value)} className={champ} />
              <Bouton type="submit" className="mt-3" disabled={occupe || mdp.length < 6}>Enregistrer</Bouton>
              <Bouton type="button" variante="fantome" className="mt-1" onClick={() => { setOuvertMdp(false); setMdp('') }}>Annuler</Bouton>
            </form>
          )}
        <p className="mt-3 text-base text-white/55">Retiens bien ton mot de passe. Si tu le perds, écris-nous sur WhatsApp : nous te remettons un mot de passe provisoire.</p>
      </div>
      {erreur && <p role="alert" className="text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      {ok && <p role="status" className="text-lg font-semibold text-argent" data-testid="securite-ok">{ok}</p>}
    </section>
  )
}
