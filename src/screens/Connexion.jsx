import { useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { signalerAppareil } from '../donnees/appareil.js'
import { barsUniques } from '../donnees/adhesion.js'
import { signaler } from '../donnees/push.js'
import { messageAuth } from '../auth.js'
import { prenomPropre, PAYS, lireTelephone, emailDeTelephone, telephoneLisible, MESSAGES_TEL, codeOuverture } from '../domaine/index.js'
import { lienMotDePasse, lienCodeOuverture } from './Offre.jsx'
import Braises from '../components/Braises.jsx'
import { Bouton, LogoHorizontal } from '../components/ui.jsx'

// L'écran pour se connecter ou ouvrir un compte : une adresse e-mail OU un numéro de téléphone (pour qui n'a pas d'e-mail), et un mot de passe.
// Le numéro n'est pas vérifié par SMS (payant) : voir src/domaine/telephone.js.
// modes : 'connexion' | 'code-mdp' (mot de passe oublié : on tape le code reçu par e-mail ; une fois le code bon, l'app ouvre toute seule « nouveau-mdp », voir App.jsx) | 'creer' (nom du bar + code de création + e-mail ou numéro + mot de passe, le compte et le bar naissent ensemble) | 'invitation' (code reçu du promoteur) | 'nouveau-mdp'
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
  const [moyen, setMoyen] = useState('email') // 'email' | 'tel'
  const [pays, setPays] = useState('229')
  const [tel, setTel] = useState('')
  const [mdp, setMdp] = useState('')
  const [code, setCode] = useState('') // code reçu par e-mail (mot de passe oublié)
  const [codeOuv, setCodeOuv] = useState('') // code de création donné par le fondateur (pour créer un bar)
  const [voir, setVoir] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [info, setInfo] = useState(null)
  const changer = (m) => { setMode(m); setErreur(null); setInfo(null) }
  const lu = moyen === 'tel' ? lireTelephone(pays, tel) : null
  const identifiant = moyen === 'tel' ? (lu.ok ? emailDeTelephone(lu.complet) : '') : email.trim()
  // un numéro faux est refusé avant d'appeler le serveur ; renvoie true s'il est bon (ou si on est sur l'e-mail)
  const numeroBon = () => { if (moyen !== 'tel' || lu.ok) return true; setErreur(MESSAGES_TEL[lu.erreur] || MESSAGES_TEL.longueur); return false }
  // les messages du serveur, dits avec « numéro » quand c'est un numéro
  const dire = (e) => {
    const m = String(e?.message || e || '')
    if (moyen === 'tel' && /invalid login/i.test(m)) return 'Numéro ou mot de passe incorrect.'
    if (moyen === 'tel' && /already registered|already been registered/i.test(m)) return 'Ce numéro a déjà un compte : connecte-toi.'
    return messageAuth(e)
  }

  // Un numéro dont le compte a reçu une adresse e-mail n'est plus libre côté connexion : on ne laisse pas en ouvrir un second avec le même numéro
  const numeroLie = async () => {
    if (moyen !== 'tel') return false
    try { const a = await client.rpc('telephone_a_email', { p_telephone: lu.complet }); return a.data === true } catch { return false }
  }
  const MESSAGE_LIE = 'Ce numéro a déjà un compte, lié à une adresse e-mail. Connecte-toi avec cette adresse : touche l’onglet « E-mail ».'

  const entrer = async () => {
    if (!numeroBon()) return
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const r = await client.auth.signInWithPassword({ email: identifiant, password: mdp })
      if (r.error) {
        // un numéro dont le compte a reçu une adresse e-mail : on dit où se connecter (le serveur répond oui ou non, jamais l'adresse)
        if (moyen === 'tel' && /invalid login/i.test(r.error.message || '')) {
          const a = await client.rpc('telephone_a_email', { p_telephone: lu.complet })
          if (a.data === true) { setErreur('Ce numéro est lié à une adresse e-mail. Connecte-toi avec cette adresse : touche l’onglet « E-mail ».'); return }
        }
        setErreur(dire(r.error)); return
      }
      setMdp('')
      const a = await client.from('adhesion').select('etablissement_id, etablissement(id, nom)')
      // Un promoteur reçoit une ligne par membre de son bar : on regroupe par bar avant de compter.
      const bars = barsUniques(a.data)
      // Le téléphone a déjà un bar ouvert. Si ce compte n'en fait pas partie (autre compte sur le même téléphone), on ouvre le sien s'il n'en a qu'un ;
      // s'il en a plusieurs, l'écran « ChoixBar » (App) lui laisse choisir.
      if (nuage.actif) {
        if (!a.error && bars.length === 1 && bars[0].id !== nuage.bar.etablissementId) nuage.choisirBar({ etablissementId: bars[0].id, nom: bars[0].nom })
        onTermine(null); return
      }
      // un seul bar en ligne : on l'ouvre direct, quoi qu'il y ait d'autre sur ce téléphone (un ancien bar sans compte reste proposé dans Compte).
      // Plusieurs bars (rare) ou aucun : l'écran Compte laisse choisir ou créer.
      if (bars.length === 1) { onTermine(null); nuage.choisirBar({ etablissementId: bars[0].id, nom: bars[0].nom }); return }
      onTermine('compte')
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  const creer = async () => {
    if (!numeroBon()) return
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      if (await numeroLie()) { setErreur(MESSAGE_LIE); return }
      // le code de création est vérifié AVANT d'ouvrir le compte : un mauvais code ne laisse pas un compte vide derrière lui
      const cle = codeOuverture(codeOuv)
      if (!cle) { setErreur('Le code de création a 12 lettres et chiffres (par exemple 1A2B-3C4D-5E6F). Relis le message reçu.'); return }
      const v = await client.rpc('code_ouverture_valide', { p_code: cle })
      if (v.error) { setErreur(messageAuth(v.error)); return }
      if (v.data !== true) { setErreur('Ce code n’est pas valable : il est faux, déjà utilisé ou trop ancien. Demande-en un nouveau.'); return }
      const r = await client.auth.signUp({ email: identifiant, password: mdp, options: { data: { prenom: prenomPropre(prenom) } } })
      if (r.error) { setErreur(dire(r.error)); return }
      if (!r.data.session) { changer('connexion'); setInfo(`Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis connecte-toi. Ton bar « ${nom.trim()} » se crée ensuite depuis Paramètres, Compte, avec ton code de création.`); return }
      const u = await client.rpc('utiliser_code_ouverture', { p_code: cle })
      if (u.error) { setErreur(messageAuth(u.error)); return }
      const b = await client.rpc('creer_etablissement', { p_nom: nom.trim(), p_type: '' })
      if (b.error) { setErreur(messageAuth(b.error)); return }
      await signalerAppareil(client, b.data)
      setMdp(''); onTermine(null); nuage.choisirBar({ etablissementId: b.data, nom: nom.trim(), carteVide: true })
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }

  // Invité par le promoteur : on ouvre son propre compte (ou on se connecte s'il existe déjà), puis le code nous fait entrer dans le bar.
  const rejoindre = async () => {
    if (!numeroBon()) return
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      if (await numeroLie()) { setErreur(MESSAGE_LIE); return }
      const ident = { email: identifiant, password: mdp }
      let r = await client.auth.signUp({ ...ident, options: { data: { prenom: prenomPropre(prenom) } } })
      if (r.error && /already registered|already been registered/i.test(r.error.message || '')) r = await client.auth.signInWithPassword(ident)
      else if (!r.error && !r.data.session) r = await client.auth.signInWithPassword(ident)
      // un compte qui existait déjà : on y inscrit quand même le prénom donné ici
      if (!r.error) { try { await client.auth.updateUser({ data: { prenom: prenomPropre(prenom) } }) } catch { /* sans conséquence */ } }
      if (r.error) { setErreur(/confirm/i.test(r.error.message || '') ? 'Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis reviens ici avec le même code.' : dire(r.error)); return }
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

  // Mot de passe oublié. Adresse e-mail : un code de 6 chiffres arrive par e-mail. Numéro sans adresse ajoutée : WhatsApp, le fondateur remet un mot de passe provisoire.
  const oublie = async () => {
    if (moyen === 'tel') {
      setErreur(null)
      setInfo(<>Ton compte est créé avec un numéro de téléphone. Si tu y as ajouté une adresse e-mail (Paramètres), touche l’onglet « E-mail » puis « Mot de passe oublié ». Sinon, écris-nous sur WhatsApp : nous vérifions que c’est bien toi et nous te remettons un mot de passe provisoire, que tu changes ensuite dans Paramètres.{' '}
        <a href={lienMotDePasse(lu?.ok ? telephoneLisible(identifiant) : tel.trim(), true)} target="_blank" rel="noreferrer" className="font-bold text-braise underline underline-offset-4">Écrire sur WhatsApp</a></>)
      return
    }
    if (!email.trim()) { setErreur('Écris d’abord ton adresse e-mail, puis touche « Mot de passe oublié ».'); return }
    if (await envoyerCode()) { setCode(''); setMdp(''); setMode('code-mdp') }
  }

  // Envoie (ou renvoie) le code par e-mail. Le serveur répond « ok » même si l'adresse n'a pas de compte : on ne dit jamais si elle existe.
  const envoyerCode = async () => {
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const r = await client.auth.resetPasswordForEmail(email.trim())
      if (r.error) { setErreur(messageAuth(r.error)); return false }
      setInfo(`Si ${email.trim()} a un compte, un code vient de partir par e-mail. Écris-le ci-dessous.`)
      return true
    } catch (e) { setErreur(messageAuth(e)); return false } finally { setOccupe(false) }
  }

  const changerParCode = async () => {
    setOccupe(true); setErreur(null); setInfo(null)
    try {
      const v = await client.auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ''), type: 'recovery' })
      if (v.error) { setErreur(/expired|invalid/i.test(`${v.error.code} ${v.error.message}`) ? 'Ce code n’est pas bon, ou il n’est plus valable. Touche « Renvoyer le code ».' : messageAuth(v.error)); return }
      // code bon : Supabase ouvre une session de récupération, et l'app passe seule à l'écran « Choisis un nouveau mot de passe » (événement PASSWORD_RECOVERY)
      setCode('')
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

  const envoyer = (e) => { e.preventDefault(); if (mode === 'connexion') entrer(); else if (mode === 'creer') creer(); else if (mode === 'invitation') rejoindre(); else if (mode === 'code-mdp') changerParCode(); else nouveauMdp() }
  const titre = mode === 'creer' ? 'Crée ton bar en une minute' : mode === 'invitation' ? 'Rejoins un bar avec le code du promoteur' : mode === 'nouveau-mdp' ? 'Choisis un nouveau mot de passe' : mode === 'code-mdp' ? 'Écris le code reçu par e-mail' : 'Connexion à ton espace de gestion de bar'
  const invalide = occupe || (mode === 'code-mdp' && code.replace(/\s/g, '').length < 6) || (mode !== 'code-mdp' && mdp.length < 6) || (mode !== 'nouveau-mdp' && mode !== 'code-mdp' && (moyen === 'tel' ? !tel.trim() : !email.trim())) || (mode === 'creer' && (nom.trim().length < 2 || !codeOuverture(codeOuv))) || ((mode === 'creer' || mode === 'invitation') && prenomPropre(prenom).length < 2) || (mode === 'invitation' && codeInv.replace(/[^A-Za-z0-9]/g, '').length < 8)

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
            {mode === 'creer' && (
              <div className="mb-4">
                <Champ id="creer-code" label="Code de création" placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" required value={codeOuv} onChange={(e) => setCodeOuv(e.target.value)} />
                <p className="-mt-2 text-base text-white/60">Ce code te permet de créer ton bar : nous te le donnons par WhatsApp. Tu n’en as pas ? <a href={lienCodeOuverture(nom.trim())} target="_blank" rel="noreferrer" className="font-bold text-braise underline underline-offset-4">Demande-le sur WhatsApp</a>.</p>
              </div>
            )}
            {mode === 'invitation' && <Champ id="invitation-code" label="Code d'invitation" placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" required value={codeInv} onChange={(e) => setCodeInv(e.target.value)} />}
            {mode === 'code-mdp' && (
              <>
                <p className="mb-3 text-lg text-white/70">Code envoyé à <b>{email.trim()}</b>.</p>
                <Champ id="code-recup" label="Code reçu par e-mail" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={12} required value={code} onChange={(e) => setCode(e.target.value)} />
              </>
            )}
            {mode !== 'nouveau-mdp' && mode !== 'code-mdp' && (
              <>
                <div className="mb-4 flex gap-2" role="tablist" aria-label="Utiliser mon">
                  {[['email', 'E-mail'], ['tel', 'Téléphone']].map(([id, l]) => (
                    <button key={id} type="button" role="tab" aria-selected={moyen === id} data-testid={`moyen-${id}`} onClick={() => { setMoyen(id); setErreur(null); setInfo(null) }}
                      className={`min-h-12 flex-1 rounded-2xl border-2 text-xl font-bold transition active:scale-95 ${moyen === id ? 'border-braise bg-braise/20 text-white' : 'border-white/15 text-white/60'}`}>{l}</button>
                  ))}
                </div>
                {moyen === 'email'
                  ? <Champ id="compte-email" label="E-mail" type="email" autoComplete="email" inputMode="email" placeholder="vous@exemple.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
                  : (
                    <div className="mb-4">
                      <label htmlFor="compte-tel" className="mb-1.5 block text-base font-bold uppercase tracking-wider text-white/55">Téléphone</label>
                      <div className="flex gap-2">
                        <select id="compte-pays" aria-label="Pays" value={pays} onChange={(e) => setPays(e.target.value)} className="h-12 w-[44%] shrink-0 rounded-2xl border-2 border-white/15 bg-[#1e1e1e] px-2 text-lg text-white">
                          {PAYS.map((p) => <option key={p.code} value={p.code}>{p.drapeau} +{p.code} {p.nom}</option>)}
                        </select>
                        <input id="compte-tel" type="tel" inputMode="tel" autoComplete="tel-national" required placeholder={pays === '229' ? '01 97 20 19 09' : 'Ton numéro'} value={tel} onChange={(e) => setTel(e.target.value)} className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/30" />
                      </div>
                      {pays === '229' && <p className="mt-1.5 text-base text-white/50">Format béninois depuis nov. 2024 : 10 chiffres, toujours précédés de 01.</p>}
                      {mode !== 'connexion' && <p className="mt-1.5 text-base text-white/60">Pas d’e-mail ? Ce n’est pas grave. Retiens bien ton mot de passe. Plus tard, dans Paramètres, ajoute une adresse e-mail pour pouvoir le récupérer toi-même ; sinon, écris-nous sur WhatsApp.</p>}
                    </div>
                  )}
              </>
            )}
            {mode !== 'code-mdp' && <div className="mb-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="compte-mdp" className="text-base font-bold uppercase tracking-wider text-white/55">{mode === 'nouveau-mdp' ? 'Nouveau mot de passe' : 'Mot de passe'}</label>
                {mode === 'connexion' && <button type="button" onClick={oublie} disabled={occupe} className="min-h-8 text-base font-bold text-braise">Mot de passe oublié ?</button>}
              </div>
              <div className="relative">
                <input id="compte-mdp" type={voir ? 'text' : 'password'} autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'} required minLength={6} placeholder={mode === 'connexion' ? '' : '6 caractères au moins'} value={mdp} onChange={(e) => setMdp(e.target.value)} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 pl-4 pr-12 text-xl text-white placeholder:text-white/30" />
                <button type="button" onClick={() => setVoir((v) => !v)} aria-label={voir ? 'Cacher le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-xl text-white/60 active:scale-95"><Oeil ouvert={voir} /></button>
              </div>
            </div>}
            <Bouton type="submit" brille disabled={invalide}>{mode === 'creer' ? 'Créer mon bar' : mode === 'invitation' ? 'Rejoindre le bar' : mode === 'nouveau-mdp' ? 'Enregistrer' : mode === 'code-mdp' ? 'Valider le code' : 'Continuer'}</Bouton>
            {erreur && <p role="alert" className="mt-3 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
            {info && <p role="status" className="mt-3 text-lg font-semibold text-argent">{info}</p>}
          </form>
        )}

        {nuage.disponible && mode === 'code-mdp' && (
          <div className="entre mt-5 flex flex-col items-center text-center text-xl text-white/60" style={{ animationDelay: '0.25s' }}>
            <button type="button" onClick={envoyerCode} disabled={occupe} className="min-h-11 font-bold text-braise underline underline-offset-4">Renvoyer le code</button>
            <a href={lienMotDePasse(email.trim(), false)} target="_blank" rel="noreferrer" className="min-h-11 py-2 text-lg font-bold text-white/70 underline underline-offset-4">Pas de code ? Écrire sur WhatsApp</a>
            <button type="button" onClick={() => changer('connexion')} className="min-h-11 text-lg font-bold text-white/70 underline underline-offset-4">Retour à la connexion</button>
          </div>
        )}
        {nuage.disponible && mode !== 'nouveau-mdp' && mode !== 'code-mdp' && (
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
