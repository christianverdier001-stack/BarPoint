import { useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { estEmailTelephone, telephoneLisible } from '../domaine/index.js'
import { messageAuth } from '../auth.js'
import { Bouton } from './ui.jsx'

const champ = 'h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/30'

// Paramètres : la sécurité du compte connecté.
//  - compte ouvert avec un NUMÉRO : on explique pourquoi ajouter une adresse e-mail maintenant, et on la prend (elle devient l'adresse du compte).
//    Tout de suite après, un code envoyé à cette adresse sert à vérifier qu'elle est bien écrite et qu'elle arrive (« email_verifie » dans les infos du compte : un garde-fou contre la faute de frappe, pas une preuve pour le serveur).
//    Une adresse fausse ? « Je me suis trompé d'adresse » (delier_email) redonne le numéro comme adresse du compte.
//  - tout compte : changer son mot de passe
export default function SecuriteCompte() {
  const { nuage } = useStore()
  const adresse = nuage.session?.user?.email || ''
  const parNumero = estEmailTelephone(adresse)
  const meta = nuage.session?.user?.user_metadata || {}
  const aVerifier = !parNumero && !!meta.telephone && !meta.email_verifie
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [email2, setEmail2] = useState('')
  const [mdp, setMdp] = useState('')
  const [ouvertMdp, setOuvertMdp] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [ok, setOk] = useState(null)
  if (!client || !nuage.session) return null

  const ajouter = async (e) => {
    e.preventDefault(); setErreur(null); setOk(null)
    const a = email.trim().toLowerCase()
    if (a !== email2.trim().toLowerCase()) { setErreur('Les deux adresses ne sont pas les mêmes. Relis-les bien : une faute et tu ne pourras pas récupérer ton compte.'); return }
    setOccupe(true)
    try {
      const r = await client.rpc('lier_email', { p_email: a })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      try { await client.auth.refreshSession() } catch { /* la session se mettra à jour toute seule */ }
      setEmail(''); setEmail2('')
      setOk(`Adresse ajoutée : ${a}. Pour te connecter, utilise maintenant cette adresse (onglet « E-mail »).`)
      await envoyerCode(a, true)
    } catch (x) { setErreur(messageAuth(x)) } finally { setOccupe(false) }
  }

  // le code (6 chiffres) arrive par e-mail ; il faut que le modèle « Magic Link » de Supabase contienne {{ .Token }}
  const envoyerCode = async (a = adresse, premier = false) => {
    try {
      const r = await client.auth.signInWithOtp({ email: a, options: { shouldCreateUser: false } })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      setOk(premier ? `Adresse ajoutée : ${a}. Un code vient de partir par e-mail : écris-le plus bas pour vérifier ton adresse.` : `Un nouveau code vient de partir vers ${a}.`)
    } catch (x) { setErreur(messageAuth(x)) }
  }

  const verifier = async (e) => {
    e.preventDefault(); setErreur(null); setOk(null)
    setOccupe(true)
    try {
      const v = await client.auth.verifyOtp({ email: adresse, token: code.replace(/\s/g, ''), type: 'email' })
      if (v.error) { setErreur(/expired|invalid/i.test(`${v.error.code} ${v.error.message}`) ? 'Ce code n’est pas bon, ou il n’est plus valable. Touche « Renvoyer le code ».' : messageAuth(v.error)); return }
      const m = await client.auth.updateUser({ data: { email_verifie: true } })
      if (m.error) { setErreur(messageAuth(m.error)); return }
      try { await client.auth.refreshSession() } catch { /* la session se mettra à jour toute seule */ }
      setCode(''); setOk('Adresse vérifiée. Tu pourras récupérer ton compte par e-mail.')
    } catch (x) { setErreur(messageAuth(x)) } finally { setOccupe(false) }
  }

  const memeNumero = async () => {
    setErreur(null); setOk(null); setOccupe(true)
    try {
      const r = await client.rpc('delier_email')
      if (r.error) { setErreur(messageAuth(r.error)); return }
      try { await client.auth.refreshSession() } catch { /* la session se mettra à jour toute seule */ }
      setCode(''); setOk('C’est annulé : ton compte s’ouvre de nouveau avec ton numéro. Ajoute la bonne adresse.')
    } catch (x) { setErreur(messageAuth(x)) } finally { setOccupe(false) }
  }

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
      {parNumero && (
        <form onSubmit={ajouter} className="carte !border-braise/50 !p-4" data-testid="ajout-email">
          <div className="text-xl font-bold">Ajoute une adresse e-mail à ton compte</div>
          <p className="mt-1 text-lg text-white/75">Ton compte est ouvert avec ton numéro, <b>{telephoneLisible(adresse)}</b>. Si un jour tu perds ton numéro de téléphone et ton mot de passe, personne ne pourra te redonner l’accès. <b>Ajoute dès maintenant une adresse e-mail</b> pour pouvoir récupérer ton compte ou changer ton mot de passe.</p>
          <label htmlFor="ajout-email-1" className="mb-1 mt-3 block text-base font-bold uppercase tracking-wider text-white/55">Ton adresse e-mail</label>
          <input id="ajout-email-1" type="email" inputMode="email" autoComplete="email" required placeholder="vous@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} className={champ} />
          <label htmlFor="ajout-email-2" className="mb-1 mt-3 block text-base font-bold uppercase tracking-wider text-white/55">Écris-la encore une fois</label>
          <input id="ajout-email-2" type="email" inputMode="email" autoComplete="off" required placeholder="vous@exemple.com" value={email2} onChange={(e) => setEmail2(e.target.value)} className={champ} />
          <Bouton type="submit" brille className="mt-3" disabled={occupe || !email.trim() || !email2.trim()}>Ajouter mon adresse e-mail</Bouton>
        </form>
      )}
      {aVerifier && (
        <form onSubmit={verifier} className="carte !border-braise/50 !p-4" data-testid="verif-email">
          <div className="text-xl font-bold">Vérifie ton adresse e-mail</div>
          <p className="mt-1 text-lg text-white/75">Un code est envoyé à <b>{adresse}</b>. Écris-le ici : on saura que l’adresse est bonne.</p>
          <label htmlFor="verif-code" className="mb-1 mt-3 block text-base font-bold uppercase tracking-wider text-white/55">Code reçu par e-mail</label>
          <input id="verif-code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} className={champ} />
          <Bouton type="submit" brille className="mt-3" disabled={occupe || code.replace(/\s/g, '').length < 6}>Vérifier mon adresse</Bouton>
          <div className="mt-1 flex flex-wrap justify-between gap-x-3">
            <button type="button" disabled={occupe} onClick={() => { setErreur(null); envoyerCode() }} className="min-h-11 text-lg font-bold text-braise underline underline-offset-4">Renvoyer le code</button>
            <button type="button" disabled={occupe} onClick={memeNumero} className="min-h-11 text-lg font-bold text-white/70 underline underline-offset-4">Je me suis trompé d’adresse</button>
          </div>
        </form>
      )}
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
        <p className="mt-3 text-base text-white/55">{parNumero
          ? 'Retiens bien ton mot de passe. Si tu le perds, écris-nous sur WhatsApp : nous te remettons un mot de passe provisoire. Avec une adresse e-mail ajoutée, tu le récupères toi-même.'
          : 'Si tu perds ton mot de passe, touche « Mot de passe oublié ? » sur l’écran de connexion : un code arrive par e-mail.'}</p>
      </div>
      {erreur && <p role="alert" className="text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      {ok && <p role="status" className="text-lg font-semibold text-argent" data-testid="securite-ok">{ok}</p>}
    </section>
  )
}
