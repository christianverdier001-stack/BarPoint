import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { raisonLisible, RAISONS } from '../donnees/depotSupabase.js'
import { Retour, Bouton } from '../components/ui.jsx'
import { marquerSortie } from '../deconnexion.js'

const heure = (t) => (t ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')

// Ce que dit la pastille de l'en-tête, en un mot. Sert aussi à l'écran Compte.
export function resume(nuage) {
  if (!nuage.actif) return null
  const { sync, lecture, session } = nuage
  if (lecture.phase === 'refuse') return { ton: 'alerte', texte: 'Bar inaccessible' }
  if (sync.refus.length) return { ton: 'alerte', texte: 'Action refusée' }
  if (sync.connexionRequise || (session === null && sync.nbEnAttente)) return { ton: 'alerte', texte: 'Reconnecte-toi' }
  if (sync.nbEnAttente) return { ton: 'braise', texte: `${sync.nbEnAttente} à envoyer` }
  if (lecture.phase === 'demarrage') return { ton: 'neutre', texte: 'Lecture…' }
  if (sync.horsLigne || lecture.phase === 'copie') return { ton: 'braise', texte: 'Hors ligne' }
  return { ton: 'argent', texte: 'Synchronisé' }
}

const TONS = { alerte: 'bg-alerte/20 text-[#ff7b7b] border-alerte/50', braise: 'bg-braise/15 text-braise border-braise/40', argent: 'bg-argent/15 text-argent border-argent/40', neutre: 'bg-white/10 text-white/70 border-white/15' }
export function Pastille({ nuage, onClick }) {
  const r = resume(nuage)
  if (!r) return null
  return <button onClick={onClick} data-testid="pastille-synchro" className={`shrink-0 rounded-full border px-2 text-sm font-bold ${TONS[r.ton]}`}>{r.texte}</button>
}

const messageAuth = (e) => {
  const m = String(e?.message || e || '')
  if (RAISONS[m]) return RAISONS[m]
  if (/invalid login/i.test(m)) return 'Adresse ou mot de passe incorrect.'
  if (/already registered|already been registered/i.test(m)) return 'Cette adresse a déjà un compte : connecte-toi.'
  if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'Mot de passe trop court (6 caractères au moins).'
  if (/rate limit|too many/i.test(m)) return 'Trop d’essais. Attends quelques minutes.'
  if (/fetch|network|failed/i.test(m)) return 'Pas de connexion à internet.'
  return m || 'Ça n’a pas marché.'
}

const Champ = ({ id, label, ...p }) => (
  <>
    <label htmlFor={id} className="mb-1 block text-lg font-bold text-white/70">{label}</label>
    <input id={id} className="mb-3 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" {...p} />
  </>
)

export default function Compte({ allerA, portail = false, mode = null, onSansCompte = null }) {
  const { etat, nuage } = useStore()
  const { disponible, actif, bar, session, lecture, sync } = nuage
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [bars, setBars] = useState(null)
  const [nomNouveau, setNomNouveau] = useState('')
  const [confirmer, setConfirmer] = useState(null)
  // venu de la page d'accueil avec « Créer mon bar » : un seul formulaire (nom du bar, e-mail, mot de passe)
  const [vue, setVue] = useState(mode === 'creer' ? 'creer' : 'connexion')

  const connecte = !!session
  const lireBars = useCallback(async () => {
    if (!client || !connecte) return
    const a = await client.from('adhesion').select('role, etablissement_id, etablissement(id, nom, type)')
    if (a.error) { setErreur(messageAuth(a.error)); return }
    setBars((a.data || []).filter((x) => x.etablissement).map((x) => ({ id: x.etablissement.id, nom: x.etablissement.nom, role: x.role })))
  }, [connecte])
  useEffect(() => { lireBars() }, [lireBars])

  if (!disponible) {
    return (
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
        {!portail && <Retour onClick={() => allerA('reglages')} label="Paramètres" />}
        <h1 className="mb-3 entre-doux text-[26px] font-bold leading-tight tracking-tight">Compte et synchronisation</h1>
        <p className="text-xl text-white/70">Cette version de BarPoint n’a pas la synchronisation. Ton bar reste sur ce téléphone.</p>
      </div>
    )
  }

  const entrer = async (creer) => {
    setOccupe(true); setErreur(null)
    try {
      const r = creer ? await client.auth.signUp({ email: email.trim(), password: mdp }) : await client.auth.signInWithPassword({ email: email.trim(), password: mdp })
      if (r.error) setErreur(messageAuth(r.error))
      else if (creer && !r.data.session) setErreur('Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis connecte-toi.')
      else setMdp('')
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }
  // Création en une fois : le compte, puis le bar. Si l'e-mail doit être confirmé, le nom du bar reste prêt pour la suite.
  const creerTout = async () => {
    setOccupe(true); setErreur(null)
    try {
      const r = await client.auth.signUp({ email: email.trim(), password: mdp })
      if (r.error) { setErreur(messageAuth(r.error)); return }
      if (!r.data.session) { setVue('connexion'); setErreur('Compte créé. Ouvre le message reçu par e-mail pour le confirmer, puis connecte-toi : ton bar « ' + nomNouveau.trim() + ' » se crée juste après.'); return }
      const b = await client.rpc('creer_etablissement', { p_nom: nomNouveau.trim(), p_type: '' })
      if (b.error) { setErreur(messageAuth(b.error)); return }
      setMdp(''); nuage.choisirBar({ etablissementId: b.data, nom: nomNouveau.trim() })
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }
  const sortir = async () => { setOccupe(true); marquerSortie(); try { await client.auth.signOut() } finally { setOccupe(false); setConfirmer(null) } }
  const creerBar = async () => {
    setOccupe(true); setErreur(null)
    try {
      const r = await client.rpc('creer_etablissement', { p_nom: nomNouveau.trim(), p_type: '' })
      if (r.error) setErreur(messageAuth(r.error)); else nuage.choisirBar({ etablissementId: r.data, nom: nomNouveau.trim() })
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }
  const resumeNuage = resume(nuage)

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      {!portail && <Retour onClick={() => allerA('reglages')} label="Paramètres" />}
      <h1 className="mb-4 entre-doux text-[26px] font-bold leading-tight tracking-tight">Compte et synchronisation</h1>

      {actif && (
        <section className="carte mb-4 !p-4" data-testid="bloc-synchro">
          <div className="text-lg text-white/60">Bar ouvert sur ce téléphone</div>
          <div className="mb-2 text-2xl font-bold">{bar.nom || etat.nomBar}</div>
          {resumeNuage && <div className="mb-2"><Pastille nuage={nuage} /></div>}
          <ul className="mb-3 flex flex-col gap-1 text-lg text-white/75">
            <li>À envoyer à la base : <b data-testid="nb-attente">{sync.nbEnAttente}</b></li>
            {sync.derniere && <li>Dernier envoi confirmé à {heure(sync.derniere)}</li>}
            {lecture.le && <li>Bar relu depuis la base à {heure(lecture.le)}</li>}
            {lecture.phase === 'copie' && lecture.erreur && lecture.erreur !== 'non_connecte' && <li className="text-braise">La base ne répond pas : tu travailles sur la copie du téléphone.</li>}
            {lecture.phase === 'refuse' && <li className="text-[#ff7b7b]">{lecture.erreur === 'lecture_reservee_au_gerant' ? 'Seul le gérant peut ouvrir ce bar pour l’instant.' : 'Ce bar est introuvable avec ce compte.'}</li>}
            {sync.connexionRequise && <li className="text-[#ff7b7b]">Ta connexion a expiré. Connecte-toi : rien n’est perdu, tout part ensuite.</li>}
            {!sync.stockageOk && <li className="text-[#ff7b7b]">Le téléphone n’a plus de place : ne ferme pas l’app avant que « à envoyer » soit à 0.</li>}
          </ul>
          {sync.refus.length > 0 && (
            <div className="mb-3 rounded-xl border border-alerte/50 bg-alerte/10 p-3 text-lg">
              <div className="mb-1 font-bold text-[#ff7b7b]">La base a refusé {sync.refus.length} action{sync.refus.length > 1 ? 's' : ''} :</div>
              {sync.refus.slice(-5).map((r) => <div key={r.id} className="text-white/80">• {r.texte || raisonLisible(r.raison)}</div>)}
            </div>
          )}
          <Bouton variante="neutre" disabled={occupe} onClick={() => { nuage.recaler() }}>Synchroniser maintenant</Bouton>
          {sync.refus.length > 0 && <Bouton variante="fantome" className="mt-2" onClick={() => nuage.effacerRefus()}>J’ai lu, effacer les refus</Bouton>}
          <Bouton variante="fantome" className="mt-2" onClick={() => setConfirmer('local')}>Revenir au bar de ce téléphone (sans compte)</Bouton>
        </section>
      )}

      <section className="carte mb-4 !p-4" data-testid="bloc-compte">
        <div className="mb-2 text-xl font-bold">Compte</div>
        {connecte ? (
          <>
            <p className="mb-3 text-lg text-white/75">Connecté : <b data-testid="email-connecte">{session.user?.email}</b></p>
            <Bouton variante="fantome" disabled={occupe} onClick={() => (sync.nbEnAttente ? setConfirmer('sortir') : sortir())}>Me déconnecter</Bouton>
          </>
        ) : vue === 'creer' ? (
          <form onSubmit={(e) => { e.preventDefault(); creerTout() }} data-testid="form-creer-bar">
            <p className="mb-3 text-lg text-white/70">Un compte, un nom de bar, et c'est parti. Ton bar est gardé en ligne et ne se perd pas avec le téléphone.</p>
            <Champ id="creer-nom-bar" label="Nom du bar" placeholder="Ex : Chez Maman Adèle" autoComplete="off" required value={nomNouveau} onChange={(e) => setNomNouveau(e.target.value)} />
            <Champ id="compte-email" label="Adresse e-mail" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Champ id="compte-mdp" label="Mot de passe (6 caractères au moins)" type="password" autoComplete="new-password" required minLength={6} value={mdp} onChange={(e) => setMdp(e.target.value)} />
            <Bouton type="submit" brille disabled={occupe || nomNouveau.trim().length < 2 || !email || mdp.length < 6}>Créer mon bar</Bouton>
            <Bouton type="button" variante="fantome" className="mt-2" onClick={() => { setErreur(null); setVue('connexion') }}>J'ai déjà un compte</Bouton>
            {!portail && <Bouton type="button" variante="fantome" className="mt-2" onClick={() => allerA('sauvegarde')}>Plutôt sans compte, sur ce téléphone seulement</Bouton>}
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); entrer(false) }}>
            <p className="mb-3 text-lg text-white/70">Connecte-toi pour que ton bar soit gardé en ligne et ne se perde pas avec le téléphone.</p>
            <Champ id="compte-email" label="Adresse e-mail" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Champ id="compte-mdp" label="Mot de passe" type="password" autoComplete="current-password" required minLength={6} value={mdp} onChange={(e) => setMdp(e.target.value)} />
            <Bouton type="submit" disabled={occupe || !email || mdp.length < 6}>Me connecter</Bouton>
            <Bouton type="button" variante="fantome" className="mt-2" disabled={occupe || !email || mdp.length < 6} onClick={() => entrer(true)}>Créer mon compte</Bouton>
            {onSansCompte && <Bouton type="button" variante="neutre" className="mt-2" onClick={onSansCompte}>Ouvrir mon bar sans me connecter</Bouton>}
          </form>
        )}
        {erreur && <p role="alert" className="mt-3 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      </section>

      {connecte && !actif && (
        <section className="carte mb-4 !p-4" data-testid="bloc-bars">
          <div className="mb-2 text-xl font-bold">Mes bars</div>
          {bars === null ? <p className="text-lg text-white/60">Lecture…</p> : bars.length === 0 ? <p className="mb-3 text-lg text-white/70">Tu n’as pas encore de bar en ligne.</p> : (
            <div className="mb-3 flex flex-col gap-2">
              {bars.map((b) => (
                <button key={b.id} onClick={() => nuage.choisirBar({ etablissementId: b.id, nom: b.nom })} className="btn-verre flex min-h-[52px] items-center justify-between rounded-2xl px-4 text-left text-xl font-bold active:scale-[0.98]">
                  <span className="truncate">{b.nom}</span><span className="shrink-0 text-base font-semibold text-white/55">{b.role === 'gerant' ? 'gérant' : 'serveur'} ›</span>
                </button>
              ))}
            </div>
          )}
          <Champ id="compte-nouveau" label="Créer un nouveau bar" placeholder="Nom du bar" value={nomNouveau} onChange={(e) => setNomNouveau(e.target.value)} />
          <Bouton disabled={occupe || nomNouveau.trim().length < 2} onClick={creerBar}>Créer ce bar en ligne</Bouton>
          <p className="mt-3 text-base text-white/50">Le nouveau bar part vide : le bar déjà noté sur ce téléphone n’est pas copié en ligne.</p>
        </section>
      )}

      <details className="carte mb-4 !p-4" data-testid="bloc-donnees">
        <summary className="cursor-pointer text-xl font-bold">Où sont mes données ?</summary>
        <div className="mt-3 flex flex-col gap-2 text-lg text-white/75">
          <p>Avec un compte, les ventes, le stock et les chiffres de ton bar sont gardés en ligne, sur des serveurs en Europe, et aussi dans ton téléphone pour travailler sans internet.</p>
          <p>Seul ton compte peut relire les données de ton bar. Les serveurs de ton équipe n’ont pas de compte : ce sont des fiches.</p>
          <p>Ce qui est écrit ne s’efface pas : une erreur se corrige en laissant une trace, pas en effaçant.</p>
          <p>Fais quand même une copie de temps en temps (Paramètres, Sauvegarde et copies) et garde-la ailleurs, par exemple sur WhatsApp. Pour effacer ton compte et ton bar, demande-le sur WhatsApp au numéro du formulaire « Je veux BarPoint ».</p>
        </div>
      </details>

      {confirmer && (
        <div className="carte mb-4 !border-braise/50 !p-4" role="alertdialog">
          {confirmer === 'sortir' ? (
            <>
              <p className="mb-3 text-lg font-semibold">{sync.nbEnAttente} action{sync.nbEnAttente > 1 ? 's' : ''} n’{sync.nbEnAttente > 1 ? 'ont' : 'a'} pas encore été envoyée{sync.nbEnAttente > 1 ? 's' : ''}. Elles restent sur ce téléphone et partiront quand tu te reconnecteras.</p>
              <Bouton variante="alerte" onClick={sortir}>Me déconnecter quand même</Bouton>
            </>
          ) : (
            <>
              <p className="mb-3 text-lg font-semibold">{sync.nbEnAttente ? `${sync.nbEnAttente} action${sync.nbEnAttente > 1 ? 's' : ''} attend${sync.nbEnAttente > 1 ? 'ent' : ''} d’être envoyée${sync.nbEnAttente > 1 ? 's' : ''} : elles resteront sur ce téléphone et ne partiront que si tu rouvres ce bar.` : 'Tu retrouves le bar noté sur ce téléphone. Le bar en ligne reste intact.'}</p>
              <Bouton onClick={() => nuage.choisirBar(null)}>Revenir au bar du téléphone</Bouton>
            </>
          )}
          <Bouton variante="fantome" className="mt-2" onClick={() => setConfirmer(null)}>Annuler</Bouton>
        </div>
      )}
    </div>
  )
}
