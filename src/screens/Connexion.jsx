import { useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { signalerAppareil } from '../donnees/appareil.js'
import { signaler } from '../donnees/push.js'
import { messageAuth } from '../auth.js'
import { prenomPropre } from '../domaine/index.js'
import Braises from '../components/Braises.jsx'
import { Bouton, LogoHorizontal } from '../components/ui.jsx'

// L'écran pour se connecter ou ouvrir un compte : e-mail et mot de passe, rien d'autre.
// modes : 'connexion' | 'creer' (nom du bar + e-mail + mot de passe, le compte et le bar naissent ensemble) | 'invitation' (code reçu du promoteur) | 'nouveau-mdp' (après le lien reçu par e-mail)
// onRetour = null : la connexion est obligatoire (pas de bouton retour).
const Oeil = ({ ouvert }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{ouvert && <path d="M3 3l18 18" />}
  </svg>
)

const Champ = ({ id, label, droite, ...p }) => (
  <div className="mb-4">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-base font-bold uppercase tracking-wider text-white/55">{label}</label>
      {droite}
    </div>
    <input id={id} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/30" {...p} />
  </div>
)

export default function Connexion({ mode: modeDepart = 'connexion', allerA, onRetour = null, onTermine, onSansCompte = null }) {
  const { nuage } = useStore()
  const [mode, setMode] = useState(modeDepart)
  const [nom, setNom] = useState('')
  const [prenom, setPrenom] = useState('')
  const [codeInv, setCodeInv] = useState('')
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [voir, setVoir] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [info, setInfo] = useState(null)
  const changer = (m) => { setMode(m); setErreur(null); setInfo(null) }

  const entrer = async () => {
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const r = await client.auth.signInWithPassword({ email: email.trim(), password: mdp })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      setMdp('')
      const a = await client.from('adhesion').select('etablissement_id, etablissement(id, nom)')
      const bars = (a.data || []).filter((x) => x.etablissement)
      // Le téléphone a déjà un bar ouvert. Si ce compte n'en fait pas partie (autre compte sur le même téléphone), on ouvre le sien s'il n'en a qu'un ;
      // s'il en a plusieurs, l'écran « ChoixBar » (App) lui laisse choisir.
      if (nuage.actif) {
        if (!a.error && bars.length === 1 && bars[0].etablissement.id !== nuage.bar.etablissementId) nuage.choisirBar({ etablissementId: bars[0].etablissement.id, nom: bars[0].etablissement.nom })
        onTermine(null); return
      }
      // un seul bar en ligne : on l'ouvre direct, quoi qu'il y ait d'autre sur ce téléphone (un ancien bar sans compte reste proposé dans Compte).
      // Plusieurs bars (rare) ou aucun : l'écran Compte laisse choisir ou créer.
      if (bars.length === 1) { onTermine(null); nuage.choisirBar({ etablissementId: bars[0].etablissement.id, nom: bars[0].etablissement.nom }); return }
      onTermine('compte')
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  const creer = async () => {
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const r = await client.auth.signUp({ email: email.trim(), password: mdp, options: { data: { prenom: prenomPropre(prenom) } } })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      if (!r.data.session) { changer('connexion'); setInfo(`Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis connecte-toi. Ton bar « ${nom.trim()} » se crée ensuite depuis Paramètres, Compte.`); return }
      const b = await client.rpc('creer_etablissement', { p_nom: nom.trim(), p_type: '' })
      if (b.error) { setErreur(messageAuth(b.error)); return }
      await signalerAppareil(client, b.data)
      setMdp(''); onTermine(null); nuage.choisirBar({ etablissementId: b.data, nom: nom.trim() })
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  // Invité par le promoteur : on ouvre son propre compte (ou on se connecte s'il existe déjà), puis le code nous fait entrer dans le bar.
  const rejoindre = async () => {
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const ident = { email: email.trim(), password: mdp }
      let r = await client.auth.signUp({ ...ident, options: { data: { prenom: prenomPropre(prenom) } } })
      if (r.error && /already registered|already been registered/i.test(r.error.message || '')) r = await client.auth.signInWithPassword(ident)
      else if (!r.error && !r.data.session) r = await client.auth.signInWithPassword(ident)
      // un compte qui existait déjà : on y inscrit quand même le prénom donné ici
      if (!r.error) { try { await client.auth.updateUser({ data: { prenom: prenomPropre(prenom) } }) } catch { /* sans conséquence */ } }
      if (r.error) { setErreur(/confirm/i.test(r.error.message || '') ? 'Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis reviens ici avec le même code.' : messageAuth(r.error)); return }
      const a = await client.rpc('accepter_invitation', { p_code: codeInv })
      if (a.error) { setErreur(messageAuth(a.error)); return }
      // prévient le promoteur (notification push) : sans conséquence si ça n'aboutit pas
      try {
        const moi = await client.from('adhesion').select('nom').eq('etablissement_id', a.data).maybeSingle()
        const uid = (await client.auth.getSession()).data.session?.user?.id || ''
        signaler(a.data, { type: 'invitation_acceptee', cle: `invitation:${a.data}:${uid}`, objet: moi.data?.nom || '', montant: 0 })
      } catch { /* rien */ }
      const b = await client.from('etablissement').select('nom').eq('id', a.data).maybeSingle()
      setMdp(''); onTermine(null); nuage.choisirBar({ etablissementId: a.data, nom: b.data?.nom || '' })
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  const oublie = async () => {
    if (!email.trim()) { setErreur('Écris d’abord ton adresse e-mail, puis touche « Mot de passe oublié ».'); return }
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const r = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
      if (r.error) setErreur(messageAuth(r.error))
      else setInfo('Si cette adresse a un compte, un e-mail vient de partir. Ouvre-le et touche le lien pour choisir un nouveau mot de passe.')
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  const nouveauMdp = async () => {
    setOccupe(true); setErreur(null)
    try {
      const r = await client.auth.updateUser({ password: mdp })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      setMdp(''); try { window.history.replaceState(null, '', window.location.pathname) } catch { /* rien */ }
      onTermine('compte')
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  const envoyer = (e) => { e.preventDefault(); if (mode === 'connexion') entrer(); else if (mode === 'creer') creer(); else if (mode === 'invitation') rejoindre(); else nouveauMdp() }
  const titre = mode === 'creer' ? 'Crée ton bar en une minute' : mode === 'invitation' ? 'Rejoins un bar avec le code du promoteur' : mode === 'nouveau-mdp' ? 'Choisis un nouveau mot de passe' : 'Connexion à ton espace de gestion de bar'
  const invalide = occupe || mdp.length < 6 || (mode !== 'nouveau-mdp' && !email.trim()) || (mode === 'creer' && nom.trim().length < 2) || ((mode === 'creer' || mode === 'invitation') && prenomPropre(prenom).length < 2) || (mode === 'invitation' && codeInv.replace(/[^A-Za-z0-9]/g, '').length < 8)

  return (
    <div className="absolute inset-0 z-[62] overflow-y-auto bg-[#0a0a0b]" data-testid="ecran-connexion">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px]" style={{ background: 'radial-gradient(90% 50% at 50% 0%, rgba(255,122,0,.18), transparent 70%)' }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden"><Braises densite={22} /></div>
      {onRetour && (
        <button onClick={onRetour} className="absolute left-3 top-3 z-20 flex min-h-11 items-center gap-1 rounded-xl px-3 text-xl font-bold text-braise active:scale-95">‹ Retour</button>
      )}
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-5 py-16">
        <div className="entre flex justify-center"><LogoHorizontal hauteur={52} /></div>
        <p className="entre mt-4 text-center text-xl text-white/65" style={{ animationDelay: '0.08s' }}>{titre}</p>

        {!nuage.disponible ? (
          <div className="carte entre mt-8 !p-5 text-center" style={{ animationDelay: '0.15s' }}>
            <p className="text-xl text-white/75">Cette version de BarPoint n’a pas la synchronisation. Ton bar reste sur ce téléphone.</p>
            {onRetour && <Bouton className="mt-4" onClick={onRetour}>Retour</Bouton>}
          </div>
        ) : (
          <form onSubmit={envoyer} className="entre mt-8 rounded-3xl border border-white/20 bg-[#16161a] p-5 shadow-[0_20px_60px_-20px_rgba(255,106,0,0.35)]" style={{ animationDelay: '0.15s' }}>
            {mode === 'creer' && <Champ id="creer-nom-bar" label="Nom du bar" placeholder="Ex : Chez Maman Adèle" autoComplete="off" required value={nom} onChange={(e) => setNom(e.target.value)} />}
            {(mode === 'creer' || mode === 'invitation') && <Champ id="compte-prenom" label="Ton prénom" placeholder="Ex : Céline" autoComplete="given-name" maxLength={20} required value={prenom} onChange={(e) => setPrenom(e.target.value)} />}
            {mode === 'invitation' && <Champ id="invitation-code" label="Code d'invitation" placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" required value={codeInv} onChange={(e) => setCodeInv(e.target.value)} />}
            {mode !== 'nouveau-mdp' && <Champ id="compte-email" label="E-mail" type="email" autoComplete="email" inputMode="email" placeholder="vous@exemple.com" required value={email} onChange={(e) => setEmail(e.target.value)} />}
            <div className="mb-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="compte-mdp" className="text-base font-bold uppercase tracking-wider text-white/55">{mode === 'nouveau-mdp' ? 'Nouveau mot de passe' : 'Mot de passe'}</label>
                {mode === 'connexion' && <button type="button" onClick={oublie} disabled={occupe} className="min-h-8 text-base font-bold text-braise">Mot de passe oublié ?</button>}
              </div>
              <div className="relative">
                <input id="compte-mdp" type={voir ? 'text' : 'password'} autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'} required minLength={6} placeholder={mode === 'connexion' ? '' : '6 caractères au moins'} value={mdp} onChange={(e) => setMdp(e.target.value)} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 pl-4 pr-12 text-xl text-white placeholder:text-white/30" />
                <button type="button" onClick={() => setVoir((v) => !v)} aria-label={voir ? 'Cacher le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-xl text-white/60 active:scale-95"><Oeil ouvert={voir} /></button>
              </div>
            </div>
            <Bouton type="submit" brille disabled={invalide}>{mode === 'creer' ? 'Créer mon bar' : mode === 'invitation' ? 'Rejoindre le bar' : mode === 'nouveau-mdp' ? 'Enregistrer' : 'Continuer'}</Bouton>
            {erreur && <p role="alert" className="mt-3 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
            {info && <p role="status" className="mt-3 text-lg font-semibold text-argent">{info}</p>}
          </form>
        )}

        {nuage.disponible && mode !== 'nouveau-mdp' && (
          <div className="entre mt-5 flex flex-col items-center text-center text-xl text-white/60" style={{ animationDelay: '0.25s' }}>
            {mode === 'connexion'
              ? <p>Nouveau bar ? <button onClick={() => changer('creer')} className="min-h-11 font-bold text-braise underline underline-offset-4">Créer un bar</button></p>
              : <p>Déjà un compte ? <button onClick={() => changer('connexion')} className="min-h-11 font-bold text-braise underline underline-offset-4">Se connecter</button></p>}
            {mode !== 'invitation' && <button onClick={() => changer('invitation')} className="min-h-11 text-lg font-bold text-white/70 underline underline-offset-4">J'ai un code d'invitation</button>}
          </div>
        )}
        {onSansCompte && (
          <button onClick={onSansCompte} className="mx-auto mt-1 min-h-11 text-xl font-bold text-white/70 underline underline-offset-4">Ouvrir mon bar sans me connecter</button>
        )}
      </div>
    </div>
  )
}
